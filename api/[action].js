import { siteOrigin } from "../server/site.mjs";
import { billing } from "../server/billing.mjs";
import { connect } from "../server/db.mjs";
import { auth, identity } from "../server/auth.mjs";
export async function handle(request, env = process.env, database = connect) {
  env = { ...env, SITE_URL: siteOrigin(env) };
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
      env.GOOGLE_CLIENT_ID &&
      env.GOOGLE_CLIENT_SECRET &&
      env.SESSION_SECRET?.length >= 32 &&
      env.TURSO_DATABASE_URL &&
      env.TURSO_AUTH_TOKEN,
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
  try {
    if (["login", "callback", "logout"].includes(action))
      return await auth(request, env);
    if (!["account", "checkout", "verify", "webhook", "usage"].includes(action))
      return reply({ error: "Unknown endpoint" }, 404);
    if (Number(request.headers.get("content-length")) > 65536)
      return reply({ error: "Request too large" }, 413);
    const user = identity(request, env);
    const DB =
      user || (action === "webhook" && ready) ? await database(env) : null;
    return await billing(request, { ...env, DB, ready, login }, user);
  } catch {
    return reply(
      {
        error:
          "Account service unavailable. Check your database and deployment settings.",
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
