import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { handle } from "../api/[action].js";
import { initialize } from "../server/db.mjs";
import { createClient } from "@libsql/client";
const db = createClient({ url: "file::memory:" });
const origin = "https://example.org";
const env = {
  SITE_URL: origin,
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "test",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  TURSO_DATABASE_URL: "test",
  TURSO_AUTH_TOKEN: "test",
};
const call = (path, opts = {}) =>
  handle(new Request(origin + "/api/" + path, opts), env, () => initialize(db));
const noConfig = await handle(new Request(origin + "/api/account"), {});
assert.equal((await noConfig.json()).login, false);
assert.equal(
  (
    await call("account", {
      headers: {
        "oai-authenticated-user-id": "forged",
        "oai-authenticated-user-email": "test@example.org",
      },
    }).then((r) => r.json())
  ).signed,
  false,
);
const login = await call("login?return_to=%2F%3Fpass%3Dday");
const authURL = new URL(login.headers.get("location"));
assert.equal(authURL.hostname, "accounts.google.com");
assert.equal(
  authURL.searchParams.get("redirect_uri"),
  origin + "/api/callback",
);
assert.ok(authURL.searchParams.get("code_challenge"));
const flow = login.headers.get("set-cookie").split(";")[0];
const req = { headers: { cookie: flow } };
const callback =
  "callback?code=sample&state=" + authURL.searchParams.get("state");
assert.equal(
  (await call("callback?state=wrong", req)).headers.get("location"),
  "/?login_failed=1",
);
let verified = false;
global.fetch = async (url) =>
  Response.json(
    url.endsWith("/token")
      ? { access_token: "test" }
      : {
          sub: "identity",
          email: "test@example.org",
          email_verified: verified,
        },
  );
assert.equal(
  (await call(callback, req)).headers.get("location"),
  "/?login_failed=1",
);
verified = true;
const session = await call(callback, req);
assert.equal(session.headers.get("location"), "/?pass=day");
const cookie = session.headers
  .getSetCookie()
  .find((x) => x.startsWith("__Host-fe_auth="))
  .split(";")[0];
assert.equal(
  (
    await call("account", { headers: { cookie: cookie + "x" } }).then((r) =>
      r.json(),
    )
  ).signed,
  false,
);
const account = await call("account", { headers: { cookie } }).then((r) =>
  r.json(),
);
assert.equal(account.email, "test@example.org");
assert.equal(account.ready, false);
assert.equal(
  (await call("logout", { method: "POST", headers: { cookie, origin } }))
    .status,
  303,
);
assert.equal(
  (
    await call("checkout", {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json" },
      body: "{}",
    })
  ).status,
  503,
);
db.close();
console.log(
  "PASS: OAuth state, verified email, session integrity, selected plan, disabled payments and logout",
);

const production = { ...env, SITE_URL: "", VERCEL_ENV: "production",
  CASHFREE_APP_ID: "dummy", CASHFREE_SECRET_KEY: "dummy", CASHFREE_ENABLED: "true" };
const primary = "https://filease.vercel.app";
const statusAt = (host, config) =>
  handle(new Request(host + "/api/account"), config).then(res => res.json());
assert.equal((await statusAt(primary, production)).ready, true);
assert.equal((await statusAt(origin, production)).login, false);
assert.equal((await statusAt(primary, { ...production, VERCEL_ENV: "preview" })).ready, false);
assert.equal((await statusAt(primary, { ...production, GOOGLE_CLIENT_SECRET: "" })).ready, false);
assert.equal((await statusAt(origin, { ...production, SITE_URL: origin + "/" })).ready, true);
const redirect = await handle(new Request(primary + "/api/login"), production);
assert.equal(new URL(redirect.headers.get("location")).searchParams.get("redirect_uri"),
  primary + "/api/callback");
