import { rootCertificates } from "node:tls";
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

// Public Supabase Root 2021 CA, supplied by the project Database Settings.
// https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
// Renew before 2031-04-26. Trust only for Supabase PostgreSQL connections.
const supabaseCA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`;
export function databaseTLS(hostname) {
  if (!/^(?:[a-z0-9-]+\.pooler\.supabase\.com|db\.[a-z0-9]+\.supabase\.co)$/i.test(hostname))
    return "verify-full";
  return { ca: [...rootCertificates, supabaseCA], rejectUnauthorized: true,
    servername: hostname };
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
    ssl: databaseTLS(url.hostname), prepare: false, max: 1, idle_timeout: 15,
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
