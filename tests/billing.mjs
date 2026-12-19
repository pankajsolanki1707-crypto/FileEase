import { billing } from "../server/billing.mjs";
import { initialize, adapter } from "../server/db.mjs";
import { PGlite } from "@electric-sql/pglite";
import { randomBytes, createHmac } from "node:crypto";
import assert from "node:assert/strict";
const db = new PGlite();
const setup = () => db.transaction(tx => initialize(sql => tx.query(sql)));
await setup();
const database = adapter(async (sql, args) => {
  const result = await db.query(sql, args);
  return { rows: result.rows, count: result.affectedRows };
});
const keys = { app: "dummy-app", secret: randomBytes(24).toString("hex") };
const env = {
  login: true,
  ready: true,
  DB: database,
  CASHFREE_APP_ID: keys.app,
  CASHFREE_SECRET_KEY: keys.secret,
};
await setup();
const gateway = new Map();
global.fetch = async (url, init) => {
  assert(url.startsWith("https://api.cashfree.com/pg/orders"));
  if (init.body) {
    const d = JSON.parse(init.body);
    gateway.set(d.order_id, {
      ...d,
      payment_session_id: "session",
      order_status: "ACTIVE",
    });
    return Response.json(gateway.get(d.order_id));
  }
  const d = gateway.get(url.split("/").pop());
  return d
    ? Response.json(d)
    : Response.json(
        { code: "order_not_found", message: "Order not found" },
        { status: 404 },
      );
};
async function call(who, path, data, status = 200, extra = {}) {
  const headers = {
    origin: "https://file.test",
    "content-type": "application/json",
    ...extra,
  };
  const res = await billing(
    new Request("https://file.test/api/" + path, {
      method: data ? "POST" : "GET",
      headers,
      body: JSON.stringify(data),
    }),
    env,
    who ? { uid: who, email: who + "@example.test" } : null,
  );
  const obj = await res.json();
  assert.equal(res.status, status, path + " " + JSON.stringify(obj));
  return obj;
}
const form = { plan: "pro", amount: 1, phone: "9898989898" };
await call("", "checkout", form, 401);
await call("a", "checkout", form, 403, { origin: "https://other.test" });
await call("a", "checkout", { plan: "bogus" }, 400);
const { id } = await call("a", "checkout", form);
assert.equal((await call("a", "checkout", form)).id, id);
await call("b", "verify", { id }, 404);
assert.equal(gateway.get(id).order_amount, 99);
assert.equal(gateway.get(id).order_meta.notify_url, "https://file.test/api/webhook");
assert.equal(gateway.get(id).order_meta.return_url, "https://file.test/?payment=" + id);
await call("a", "checkout", { ...form, plan: "day" }, 409);
assert.equal((await call("a", "verify", { id })).state, "pending");
assert.equal((await call("a", "account")).active, null);
Object.assign(gateway.get(id), { order_status: "PAID", order_amount: 1 });
await call("a", "verify", { id }, 503);
assert.equal((await call("a", "account")).active, null);
gateway.get(id).order_amount = 99;
const body = {
  type: "PAYMENT_SUCCESS_WEBHOOK",
  data: { order: { order_id: id } },
};
await call("", "webhook", body, 401);
const stamp = Date.now().toString(),
  sig = createHmac("sha256", keys.secret)
    .update(stamp + JSON.stringify(body))
    .digest("base64");
const headers = { "x-webhook-timestamp": stamp, "x-webhook-signature": sig };
await call("", "webhook", body, 200, headers);
const one = (await call("a", "account")).active;
assert.equal(one.plan, "pro");
await call("", "webhook", body, 200, headers);
await call("a", "verify", { id });
assert.equal((await call("a", "account")).active.ends, one.ends);
assert.equal((await call("b", "account")).active, null);
await call("a", "checkout", form, 409);
await call("a", "usage", { smart: true, files: 100 });
await call("a", "usage", { smart: true, files: 101 }, 429);
for (let i = 0; i < 3; i++) await call("b", "usage", { smart: true, files: 1 });
await call("b", "usage", { smart: true, files: 1 }, 429);
await db.query("UPDATE fileease.orders SET ends=1");
assert.equal((await call("a", "account")).active, null);
for (const [plan, days, amount] of [
  ["day", 1, 19],
  ["year", 365, 699],
  ["business", 30, 299],
]) {
  const order = await call("a", "checkout", { ...form, plan });
  assert.equal(gateway.get(order.id).order_amount, amount);
  gateway.get(order.id).order_status = "PAID";
  await call("a", "verify", { id: order.id });
  const row = (
    await db.query("SELECT * FROM fileease.orders WHERE id=$1", [order.id])
  ).rows[0];
  assert.equal(row.ends - row.paid, days * 86400000);
  await db.query("UPDATE fileease.orders SET ends=1");
}
await db.close();
console.log(
  "PASS: account isolation, amount validation, checkout resumption, signed webhook, duplicate events, quota, expiry and manual renewals",
);
