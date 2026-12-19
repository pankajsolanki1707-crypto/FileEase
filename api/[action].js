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
    const DB = user ? await database(env) : null;
    return client.finish(await billing(request, { ...env, DB, ready, login }, user));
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
