import postgres from "postgres";
import { readFileSync } from "node:fs";

export async function initialize(query) {
  const ddl = readFileSync(process.cwd() + "/schema.sql", "utf8");
  await query("SELECT pg_advisory_xact_lock(711038991)");
  for (const statement of ddl.split(";"))
    if (statement.trim()) await query(statement);
}

// Only fixed server SQL is accepted. Values are always bound separately.
export function adapter(query) {
  return {
    prepare(sql) {
      let index = 0;
      const statement = sql.replace(/\?/g, () => "$" + ++index);
      return {
        bind(...args) {
          if (args.length !== index) throw Error("Parameter mismatch");
          const execute = () => query(statement, args);
          return {
            async first() { return (await execute()).rows[0] ?? null; },
            async all() { return { results: (await execute()).rows }; },
            async run() { return { meta: { changes: (await execute()).count } }; },
          };
        },
      };
    },
  };
}

let cached;
export async function connect(env) {
  if (!cached) cached = open(env).catch(error => { cached = null; throw error; });
  return cached;
}

async function open(env) {
  const url = new URL(env.DATABASE_URL);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.password)
    throw Error("Invalid database configuration");
  url.search = "";
  const client = postgres(url.href, {
    ssl: "verify-full", prepare: false, max: 1, idle_timeout: 15,
    connect_timeout: 8, onnotice: () => {},
    types: { millis: { to: 20, from: [20], serialize: String, parse: Number } },
  });
  try {
    await client.begin(tx => initialize(sql => tx.unsafe(sql, [])));
    return adapter(async (sql, args) => {
      const rows = await client.unsafe(sql, args);
      return { rows, count: rows.count };
    });
  } catch (error) {
    await client.end({ timeout: 1 });
    throw error;
  }
}
