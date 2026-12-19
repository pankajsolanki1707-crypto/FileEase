import assert from "node:assert/strict";
import { handle } from "../api/[action].js";
import { project } from "../server/config.mjs";
const origin = "https://filease.vercel.app";
const env = {
  VERCEL_ENV: "production", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  DATABASE_URL: "postgres://test:dummy@localhost/postgres",
};
const database = () => ({ prepare: () => ({ bind: () => ({
  first: async () => null, all: async () => ({ results: [] }),
}) }) });
const call = (action, opts = {}, config = env) =>
  handle(new Request(origin + "/api/" + action, opts), config, database);
const jar = new Map();
function save(res) {
  for (const c of res.headers.getSetCookie()) {
    assert.match(c, /HttpOnly/i);
    assert.match(c, /Secure/i);
    const pair = c.split(";")[0];
    jar.set(pair.split("=")[0], pair);
  }
}
const cookie = () => [...jar.values()].join("; ");
const user = { id: "test-user", email: "user@example.org", email_confirmed_at: new Date().toISOString() };
let verified = false;
global.fetch = async (url, init) => {
  const path = new URL(url).pathname;
  if (path.endsWith("/token")) {
    const { auth_code, code_verifier } = JSON.parse(init.body);
    assert.ok(code_verifier);
    if (auth_code !== "ok") return Response.json({message:"invalid code"}, {status:400});
    return Response.json({access_token:"access", refresh_token:"refresh", expires_in:3600, token_type:"bearer", user});
  }
  if (path.endsWith("/user")) {
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access");
    return Response.json(verified ? user : {...user, email_confirmed_at:null});
  }
  if (path.endsWith("/logout") || path.endsWith("/otp")) return Response.json({});
  throw Error("Unexpected test request");
};
assert.equal((await (await call("account", {}, {})).json()).login, false);
assert.equal((await (await call("account", {}, {...env,VERCEL_ENV:"preview"})).json()).login,false);
assert.equal((await (await call("account")).json()).signed,false);
assert.equal((await call("callback")).headers.get("location"),"/?login_failed=1");
const login = await call("login?return_to=%2F%3Fpass%3Dday");
const location = new URL(login.headers.get("location"));
assert.equal(location.origin,project);
assert.equal(location.searchParams.get("provider"),"google");
assert.equal(location.searchParams.get("redirect_to"),origin+"/api/callback");
assert.ok(location.searchParams.get("code_challenge"));
save(login);
const callback = await call("callback?code=ok", {headers:{cookie:cookie()}});
assert.equal(callback.headers.get("location"),"/?pass=day");
save(callback);
const headers = { cookie:cookie(),origin,"content-type":"application/json" };
assert.equal((await (await call("account",{headers})).json()).signed,false);
verified = true;
const account = await (await call("account",{headers})).json();
assert.equal(account.email,user.email);
assert.equal(account.ready,false);
assert.equal((await call("checkout",{method:"POST",headers,body:"{}"})).status,503);
assert.equal((await call("logout",{method:"POST"})).status,403);
assert.equal((await call("logout",{method:"POST",headers})).status,303);
const mail = {method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:user.email})};
assert.equal((await call("email",mail)).status,403);
assert.equal((await call("email",mail,{...env,EMAIL_LOGIN_ENABLED:"true"})).status,200);
console.log("PASS: Supabase login, cookie flags, provider identity, pass selection, email, logout and disabled billing");
const linked = { VERCEL_ENV: "production", SUPABASE_URL: project,
  POSTGRES_URL: env.DATABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY };
assert.equal((await (await call("account", {}, linked)).json()).login, true);
assert.equal((await (await call("account", {}, {...linked, SUPABASE_URL:"https://different.supabase.co"})).json()).login, false);
