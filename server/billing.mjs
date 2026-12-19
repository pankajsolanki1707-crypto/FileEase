const day = 86400000;
const passes = {
  day: [19, 1, "Pro"],
  pro: [99, 30, "Pro"],
  year: [699, 365, "Pro"],
  business: [299, 30, "Business"],
};
const response = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
const error = (message, code = 400) => response({ error: message }, code);
const enc = new TextEncoder();
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function cash(keys, id, order) {
  const res = await fetch(
    "https://api.cashfree.com/pg/orders" +
      (order ? "" : "/" + encodeURIComponent(id)),
    {
      method: order ? "POST" : "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        "x-api-version": "2025-01-01",
        "x-client-id": keys.app,
        "x-client-secret": keys.secret,
        ...(order ? { "x-idempotency-key": id.slice(3) } : {}),
      },
      body: order ? JSON.stringify(order) : undefined,
    },
  );
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
async function verify(db, keys, row) {
  const { data: d, ok, status } = await cash(keys, row.id);
  if (!ok) {
    if (
      status === 404 &&
      row.state === "creating" &&
      Date.now() - row.created > 120000
    ) {
      await db
        .prepare(
          "UPDATE fileease.orders SET state='failed',hold=NULL WHERE id=? AND state='creating'",
        )
        .bind(row.id)
        .run();
      return "failed";
    }
    throw Error("gateway");
  }
  if (
    d.order_id !== row.id ||
    d.order_currency !== "INR" ||
    Number(d.order_amount) !== row.amount ||
    d.customer_details?.customer_id !== row.id
  )
    throw Error("mismatch");
  if (d.order_status === "PAID") {
    const now = Date.now();
    await db
      .prepare(
        "UPDATE fileease.orders SET state='paid',paid=?,ends=?,hold=NULL WHERE id=? AND paid IS NULL",
      )
      .bind(now, now + passes[row.plan][1] * day, row.id)
      .run();
    return "paid";
  }
  if (["EXPIRED", "TERMINATED"].includes(d.order_status)) {
    await db
      .prepare(
        "UPDATE fileease.orders SET state='expired',hold=NULL WHERE id=? AND paid IS NULL",
      )
      .bind(row.id)
      .run();
    return "expired";
  }
  return d.payment_session_id
    ? { session: d.payment_session_id, id: row.id }
    : "pending";
}
async function hook(req, db, keys) {
  const raw = await req.text(),
    stamp = req.headers.get("x-webhook-timestamp"),
    sig = req.headers.get("x-webhook-signature");
  if (!stamp || !sig) return error("Missing signature", 401);
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keys.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      "HMAC",
      key,
      bytes(sig),
      enc.encode(stamp + raw),
    );
  } catch {}
  if (!valid) return error("Invalid signature", 401);
  const event = JSON.parse(raw);
  const id = event.data?.order?.order_id;
  if (id && event.type === "PAYMENT_SUCCESS_WEBHOOK") {
    const row = await db
      .prepare("SELECT * FROM fileease.orders WHERE id=? AND paid IS NULL")
      .bind(id)
      .first();
    if (row && (await verify(db, keys, row)) !== "paid")
      return error("Pending", 503);
  }
  return response({ ok: true });
}
export async function billing(req, env, user) {
  try {
    const url = new URL(req.url),
      action = url.pathname.slice(5),
      db = env.DB;
    const { uid, email } = user || {};
    const signed = Boolean(uid && email);
    const post = req.method === "POST";
    if (!post && !(action === "account" && req.method === "GET"))
      return error("Method unavailable", 405);
    if (
      post &&
      action !== "webhook" &&
      (req.headers.get("origin") !== url.origin ||
        req.headers.get("content-type") !== "application/json")
    )
      return error("Invalid request", 403);
    const ready = env.ready,
      keys = { app: env.CASHFREE_APP_ID, secret: env.CASHFREE_SECRET_KEY };
    if (action === "webhook")
      return ready ? await hook(req, db, keys) : error("Not configured", 503);
    if (!signed)
      return action === "account"
        ? response({ signed: false, ready, login: env.login, emailLogin: env.EMAIL_LOGIN_ENABLED === "true" })
        : error("Please sign in.", 401);
    const data = post ? await req.json() : {};
    const current = () =>
      db
        .prepare(
          "SELECT id,plan,ends FROM fileease.orders WHERE uid=? AND state='paid' AND ends>? ORDER BY ends DESC LIMIT 1",
        )
        .bind(uid, Date.now())
        .first();
    const pending = () =>
      db
        .prepare("SELECT * FROM fileease.orders WHERE uid=? AND hold=?")
        .bind(uid, uid)
        .first();
    if (action === "account") {
      const active = await current();
      const history = (
        await db
          .prepare(
            "SELECT id,plan,state,amount,created,ends FROM fileease.orders WHERE uid=? ORDER BY created DESC LIMIT 8",
          )
          .bind(uid)
          .all()
      ).results;
      return response({
        signed: true,
        email,
        ready,
        login: true,
        active,
        history,
      });
    }
    if (action === "usage") {
      const active = await current(),
        tier = active ? passes[active.plan][2] : "Free";
      const [batch, limit] =
        tier === "Business"
          ? [500, 1000]
          : tier === "Pro"
            ? [100, 100]
            : [3, 3];
      if (
        !Number.isSafeInteger(data.files) ||
        data.files < 1 ||
        data.files > batch
      )
        return error(
          "Your " + tier + " plan allows " + batch + " files per batch.",
          429,
        );
      if (data.smart) {
        const date = new Date(Date.now() + 19800000).toISOString();
        const bucket =
          uid +
          "|" +
          (active ? active.id + "|" + date.slice(0, 7) : date.slice(0, 10));
        const r = await db
          .prepare(
            "INSERT INTO fileease.usage AS u (id,count) VALUES (?,1) ON CONFLICT(id) DO UPDATE SET count=u.count+1 WHERE u.count<?",
          )
          .bind(bucket, limit)
          .run();
        if (!r.meta.changes)
          return error(
            "Smart Fix allowance reached for this " +
              (active ? "month." : "day."),
            429,
          );
      }
      return response({ ok: true });
    }
    if (!ready)
      return error("Cashfree checkout is awaiting merchant setup.", 503);

    if (action === "verify") {
      const row = await db
        .prepare("SELECT * FROM fileease.orders WHERE id=? AND uid=?")
        .bind(String(data.id), uid)
        .first();
      if (!row) return error("Order not found in this account.", 404);
      if (row.paid) return response({ state: "paid" });
      const r = await verify(db, keys, row);
      return response({ state: typeof r === "string" ? r : "pending" });
    }
    if (action !== "checkout") return error("Unknown endpoint", 404);
    if (typeof data.plan !== "string" || !Object.hasOwn(passes, data.plan))
      return error("Select a pass.");
    if (await current())
      return error("You already have an active pass. Renew after expiry.", 409);
    const open = await pending();
    if (open) {
      const result = await verify(db, keys, open);
      if (result === "paid") return response({ paid: true });
      if (typeof result === "object" && open.plan === data.plan)
        return response(result);
      if (!["expired", "failed"].includes(result))
        return error(
          "A payment is pending. Resume the existing pass in My account or wait for the order to expire.",
          409,
        );
    }
    if (typeof data.phone !== "string" || !/^[6-9]\d{9}$/.test(data.phone))
      return error("Enter your 10-digit Indian mobile number.");
    const [amount, days, tier] = passes[data.plan],
      id = "fe_" + crypto.randomUUID(),
      now = Date.now();
    const created = await db
      .prepare(
        "INSERT INTO fileease.orders (id,uid,plan,amount,created,state,hold) SELECT ?::text,?::text,?::text,?::integer,?::bigint,'creating',?::text WHERE NOT EXISTS (SELECT 1 FROM fileease.orders WHERE uid=? AND state='paid' AND ends>?) ON CONFLICT DO NOTHING",
      )
      .bind(id, uid, data.plan, amount, now, uid, uid, now)
      .run();
    if (!created.meta.changes)
      return error("Check your account for an existing order.", 409);
    const order = {
      order_id: id,
      order_amount: amount,
      order_currency: "INR",
      customer_details: {
        customer_id: id,
        customer_email: email,
        customer_phone: data.phone,
      },
      order_note: "FileEase " + tier + " " + days + " day prepaid pass",
      order_expiry_time: new Date(now + 30 * 60000).toISOString(),
      order_meta: {
        return_url: url.origin + "/?payment=" + id,
        notify_url: url.origin + "/api/webhook",
      },
    };
    const result = await cash(keys, id, order);
    if (!result.ok || !result.data.payment_session_id) {
      if ([400, 401, 403, 422].includes(result.status))
        await db
          .prepare(
            "UPDATE fileease.orders SET state='failed',hold=NULL WHERE id=? AND state='creating'",
          )
          .bind(id)
          .run();
      return error(
        "Unable to open Cashfree. Check your account before retrying.",
        502,
      );
    }
    await db
      .prepare(
        "UPDATE fileease.orders SET state='pending' WHERE id=? AND state='creating'",
      )
      .bind(id)
      .run();
    return response({ session: result.data.payment_session_id, id });
  } catch {
    return error(
      "Unable to confirm your request. If payment was started, check My account before retrying.",
      503,
    );
  }
}
