import { createClient } from "@libsql/client/web";
import { readFileSync } from "node:fs";
export function adapter(client) {
  return {
    prepare(sql) {
      return {
        bind(...args) {
          const execute = () => client.execute({ sql, args });
          return {
            async first() {
              return (await execute()).rows[0] ?? null;
            },
            async all() {
              return { results: (await execute()).rows };
            },
            async run() {
              return { meta: { changes: (await execute()).rowsAffected } };
            },
          };
        },
      };
    },
  };
}
let cached;
export async function initialize(client) {
  const sql = readFileSync(process.cwd() + "/schema.sql", "utf8");
  await client.batch(
    sql
      .split(";")
      .map((x) => x.trim())
      .filter(Boolean),
    "write",
  );
  return adapter(client);
}
export function connect(env) {
  if (!cached) {
    const client = createClient({
      url: env.TURSO_DATABASE_URL.replace(/^libsql:/, "https:"),
      authToken: env.TURSO_AUTH_TOKEN,
    });
    cached = initialize(client).catch((e) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}
