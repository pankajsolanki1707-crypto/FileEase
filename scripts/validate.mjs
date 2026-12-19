import { settings } from "../server/config.mjs";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function check(env, live = false) {
  env = settings(env);
  const required = [
    "SITE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "DATABASE_URL",
  ];
  if (live) required.push("CASHFREE_APP_ID", "CASHFREE_SECRET_KEY");
  for (const name of required)
    if (!env[name]?.trim()) throw Error("Missing " + name);
  const u = new URL(env.SITE_URL);
  if (u.protocol !== "https:" || u.origin !== env.SITE_URL)
    throw Error(
      "Use an exact HTTPS origin without a trailing slash for SITE_URL.",
    );
  if (!env.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_"))
    throw Error("Use the Supabase publishable key.");
  const db = new URL(env.DATABASE_URL);
  if (!["postgres:", "postgresql:"].includes(db.protocol) || !db.password)
    throw Error("Use a PostgreSQL connection URI with a password.");
  if (
    live &&
    (/^TEST/i.test(env.CASHFREE_APP_ID) || env.CASHFREE_ENABLED !== "true")
  )
    throw Error(
      "Live mode requires approved production keys and CASHFREE_ENABLED=true.",
    );
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  check(process.env, true);
  console.log(
    "Production variable format checks passed. No external services were contacted.",
  );
}
