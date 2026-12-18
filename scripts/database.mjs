import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
import { connect } from "../server/db.mjs";
if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN)
  throw Error("Set the Turso database URL and token.");
await connect(process.env);
console.log("Orders and usage tables initialized.");
