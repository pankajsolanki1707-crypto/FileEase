import { settings } from "../server/config.mjs";
import { siteOrigin } from "../server/site.mjs";
import { billing } from "../server/billing.mjs";
import { connect } from "../server/db.mjs";
import { session } from "../server/auth.mjs";
export async function handle(request, env = process.env, database = connect) {
  env = { ...settings(env), SITE_URL: siteOrigin(env) };
  const url = new URL(request.url);
  const action = url.pathname.slice(5);
  const reply = (body, status) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  const login = Boolean(
    env.SITE_URL === url.origin &&
      url.protocol === "https:" &&
      env.SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") &&
      env.DATABASE_URL &&
      env.VERCEL_ENV !== "preview",
  );
  const ready = Boolean(
    login &&
      env.CASHFREE_ENABLED === "true" &&
      env.CASHFREE_APP_ID &&
      env.CASHFREE_SECRET_KEY &&
      !/^TEST/i.test(env.CASHFREE_APP_ID) &&
      (!env.VERCEL_ENV || env.VERCEL_ENV === "production"),
  );
  if (!login) {
    if (action === "account")
      return reply({ signed: false, ready: false, login: false }, 200);
    return reply(
      {
        error:
          "Accounts and payments require server configuration on the primary domain.",
      },
      503,
    );
  }
  let stage = "auth";
  try {
    if (Number(request.headers.get("content-length")) > 65536)
      return reply({ error: "Request too large" }, 413);
    if (action === "webhook")
      return await billing(request, { ...env, ready, login, DB: ready ? await database(env) : null });
    const client = session(request, env);
    if (["login", "callback", "logout", "email"].includes(action))
      return await client.route(action);
    if (!["account", "checkout", "verify", "usage"].includes(action))
      return reply({ error: "Unknown endpoint" }, 404);
    const user = await client.identity();
    stage = "database";
    const DB = user ? await database(env) : null;
    stage = "account";
    return client.finish(await billing(request, { ...env, DB, ready, login }, user));
  } catch (error) {
    // Log only the failure stage and standard error code, never connection details.
    const code = String(error?.code || error?.cause?.code || error?.name || "");
    const safeCode = /^[A-Z0-9_]{2,60}$/.test(code) ? code : "UNKNOWN";
    console.error("FileEase service failure", stage, safeCode);
    const ref = stage === "database" ? ({
      SELF_SIGNED_CERT_IN_CHAIN: "TLS1",
      UNABLE_TO_VERIFY_LEAF_SIGNATURE: "TLS2",
      UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "TLS3",
      ERR_TLS_CERT_ALTNAME_INVALID: "TLS4",
      ENOENT: "SCHEMA", "28P01": "DBAUTH", "42501": "GRANT",
      CONNECT_TIMEOUT: "TIMEOUT", ENOTFOUND: "HOST",
      ECONNREFUSED: "CONNECTION", "XX000": "POOL", "08P01": "PROTOCOL",
      ERR_INVALID_URL: "CONFIG",
    })[safeCode] || "DB" : "SESSION";
    return reply(
      {
        error:
          "Account unavailable. Please try again shortly. Reference " + ref,
      },
      503,
    );
  }
}
export default {
  fetch(request) {
    return handle(request);
  },
};
