import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function check(env, live = false) {
  const required = [
    "SITE_URL",
    "SESSION_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "TURSO_DATABASE_URL",
    "TURSO_AUTH_TOKEN",
  ];
  if (live) required.push("CASHFREE_APP_ID", "CASHFREE_SECRET_KEY");
  for (const name of required)
    if (!env[name]?.trim()) throw Error("Missing " + name);
  const u = new URL(env.SITE_URL);
  if (u.protocol !== "https:" || u.origin !== env.SITE_URL)
    throw Error(
      "Use an exact HTTPS origin without a trailing slash for SITE_URL.",
    );
  if (env.SESSION_SECRET.length < 32)
    throw Error("SESSION_SECRET must be at least 32 characters.");
  if (!/^(libsql|https):\/\//.test(env.TURSO_DATABASE_URL))
    throw Error("Check TURSO_DATABASE_URL.");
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
