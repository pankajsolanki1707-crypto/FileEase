import { settings } from "../server/config.mjs";
import { existsSync } from "node:fs";
import { connect } from "../server/db.mjs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = settings(process.env);
if (!env.DATABASE_URL) throw Error("Missing DATABASE_URL");
try {
  await connect(env);
  console.log("FileEase PostgreSQL tables initialized.");
} catch {
  console.error("Check your transaction pooler URL and database permissions.");
  process.exitCode = 1;
}
