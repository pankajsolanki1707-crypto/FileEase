const offers = {
  day: ["Pro · 1 day", 19, "One day of Pro access"],
  pro: [
    "Pro · 30 days",
    99,
    "100 files per batch · 100 Smart Fix runs per month",
  ],
  year: [
    "Pro · 365 days",
    699,
    "Pro for a year · 100 Smart Fix runs per month",
  ],
  business: [
    "Business · 30 days",
    299,
    "500 files per batch · 1,000 Smart Fix runs per month",
  ],
};
let profile = null,
  selected = Object.hasOwn(offers, params.get("pass"))
    ? params.get("pass")
    : "pro";
const dateStr = (n) =>
  new Date(n).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }) + " IST";
const loginLink = (path, label) =>
  !profile?.login
    ? '<div class="setupnote">Sign-in and paid passes are temporarily unavailable. You can still use the free tools.</div>'
    : '<a class="cta paylink" target="_top" href="/api/login?return_to=' +
      encodeURIComponent(path) +
      '">' +
      label +
      "</a>" + (profile.emailLogin ?
        '<form class="pay" onsubmit="emailLogin(event)"><label>Email address<input type="email" autocomplete="email" name="email" required maxlength="254" placeholder="you@example.com"></label><button type="submit" class="outline">Email me a sign-in link</button><small role="status"></small></form>' : "");

async function emailLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = form.querySelector("small");
  const button = form.querySelector("button");
  button.disabled = true;
  message.textContent = "Sending…";
  const path = $("paySummary") ? "/?pass=" + selected : "/?account=1";
  try {
    await api("email", { email: form.elements.email.value, path });
    message.textContent = "Open the link from your inbox in this browser to finish signing in.";
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
  }
}
async function api(action, data) {
  const r = await fetch(
    "/api/" + action,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("Account unavailable. Refresh the page to sign in again.");
  const x = await r.json();
  if (!r.ok) throw Error(x.error || "Please try again.");
  return x;
}
async function refreshAccount() {
  profile = await api("account");
  $("accountBtn").innerHTML =
    icon("circle-user-round") + (profile.signed ? "My account" : "Sign in");
  $("proBtn").innerHTML =
    icon("crown") +
    (profile.active
      ? profile.active.plan === "business"
        ? "Business"
        : "Pro active"
      : "Go Pro");
  paint();
  return profile;
}
function alertPay(s) {
  const a = $("payMsg");
  if (a) a.textContent = s;
  else show("Account update", "<p>" + esc(s) + "</p>");
}
let paying = false;
function choosePass(id) {
  if (paying || !Object.hasOwn(offers, id)) return;
  selected = id;
  for (const el of modal.querySelectorAll("[data-pass]"))
    el.setAttribute("aria-pressed", String(el.dataset.pass === id));
  const [label, amount] = offers[id];
  $("paySummary").textContent = label + " · ₹" + amount + " total";
  const pay = $("payNow");
  if (pay) pay.textContent = "Pay ₹" + amount + " with Cashfree";
  const signin = modal.querySelector("a.paylink");
  if (signin)
    signin.href = "/api/login?return_to=" + encodeURIComponent("/?pass=" + id);
}
const pendingOrder = (p) =>
  p?.history?.find((r) => ["creating", "pending"].includes(r.state));
async function pricing() {
  if (paying) return;
  show("Go Pro", "<p>Loading your plan…</p>");
  try {
    const p = await refreshAccount();
    if (!modal.open) return;
    if (p.active) return accountView();
    const pending = pendingOrder(p);
    if (pending) selected = pending.plan;
    let body =
      '<div class="pay"><p>One payment. No automatic renewal. Your pass follows your signed-in account.</p><div class="passgrid">' +
      Object.entries(offers)
        .map(
          ([k, [n, amt, detail]]) =>
            '<button data-pass="' +
            k +
            '" onclick="choosePass(\'' +
            k +
            "')\" " +
            (pending && pending.plan !== k ? "disabled" : "") +
            "><span>" +
            n +
            "</span><strong>₹" +
            amt +
            "</strong><small>" +
            detail +
            "</small></button>",
        )
        .join("") +
      '</div><div class="summary"><strong id="paySummary"></strong><small>' +
      (p.signed
        ? "Account · " + esc(p.email)
        : "Sign in before payment to keep access on every device.") +
      "</small></div>";
    if (!p.signed)
      body += loginLink("/?pass=" + selected, "Sign in with Google");
    else if (!p.ready)
      body +=
        '<div class="setupnote">Live checkout is awaiting Cashfree setup. You can keep using the free tools.</div>';
    else if (pending)
      body +=
        "<p>Your previous order is still open. Check its status before resuming payment.</p>" +
        btn(
          "recheck('" + pending.id + "')",
          "refresh-cw",
          "Check payment",
          "outline",
        ) +
        btn(
          "checkout(true)",
          "lock-keyhole",
          "Resume Cashfree checkout",
          "cta",
        );
    else
      body +=
        '<label>Indian mobile number for Cashfree<input id="mobilePay" inputmode="numeric" type="tel" autocomplete="tel-national" placeholder="10-digit mobile number" maxlength="15"></label><button class="cta" id="payNow" onclick="checkout(false)"></button><small>Choose an available payment method on Cashfree’s secure page. We share your number, email and order details with Cashfree.</small>';
    body +=
      '<div role="alert" class="error" id="payMsg"></div><div class="freeLine">Free · 3 files per batch, 3 Smart Fix runs per day, 2 saved templates. All passes include unlimited templates on this device.</div>' +
      btn("modal.close()", "", "Continue free", "subtle") +
      "</div>";
    show("Choose a prepaid pass", body);
    choosePass(selected);
  } catch (e) {
    alertPay(e.message);
  }
}
async function account() {
  show("My account", "<p>Loading your account…</p>");
  try {
    await refreshAccount();
    if (modal.open) accountView();
  } catch (e) {
    alertPay(e.message);
  }
}
function accountView(note = "") {
  const p = profile;
  if (!p.signed)
    return show(
      "Sign in to FileEase",
      "<p>Use the same account each time to restore your prepaid pass and view your orders. Your files stay on this device.</p>" +
        loginLink("/?account=1", "Sign in with Google"),
    );
  const a = p.active,
    wait = pendingOrder(p);
  const items = p.history
    .map(
      (x) =>
        '<div class="entry"><span>' +
        offers[x.plan][0] +
        " · ₹" +
        x.amount +
        "<br><small>" +
        dateStr(x.created) +
        " · " +
        esc(x.id) +
        "</small></span><strong>" +
        esc(x.state === "paid" && x.ends <= Date.now() ? "expired" : x.state) +
        "</strong></div>",
    )
    .join("");
  show(
    "My account",
    '<div class="pay"><p>' +
      esc(p.email) +
      '</p><div class="summary"><strong>' +
      (a ? offers[a.plan][0] : "Free plan") +
      "</strong><small>" +
      (a
        ? "Access ends " + dateStr(a.ends) + ". Renew manually after expiry."
        : "Sign in with this account on any device to restore paid access.") +
      '</small></div><div id="payMsg" role="status">' +
      esc(note) +
      "</div>" +
      (wait
        ? btn(
            "recheck('" + wait.id + "')",
            "refresh-cw",
            "Check payment",
            "outline",
          )
        : "") +
      (!a
        ? btn(
            "pricing()",
            "crown",
            wait ? "Resume order" : "Choose a pass",
            "cta",
          )
        : "") +
      (items ? "<h3>Recent orders</h3>" + items : "") +
      '<form method="post" action="/api/logout"><button class="outline">Sign out</button></form></div>',
  );
}
async function checkout(resume) {
  if (paying) return;
  const phone = resume
    ? ""
    : $("mobilePay").value.replace(/[\s-]/g, "").replace(/^\+91/, "");
  if (!resume && !/^[6-9]\d{9}$/.test(phone))
    return alertPay("Enter a valid 10-digit Indian mobile number.");
  const controls = [...modal.querySelectorAll("button:enabled, input:enabled")];
  const plan = selected;
  let redirecting = false;
  paying = true;
  controls.forEach(el => el.disabled = true);
  alertPay("Confirming your ₹" + offers[plan][1] + " order…");
  try {
    const r = await api("checkout", { plan, phone });
    if (r.paid) {
      await refreshAccount();
      return accountView("Payment verified. Your pass is active.");
    }
    if (!r.session) throw Error("Check My account before retrying payment.");
    if (!modal.open || !controls[0]?.isConnected) return;
    sessionStorage.setItem("fe-checkout", r.session);
    location.assign("/cashfree-checkout");
    redirecting = true;
  } catch (e) {
    if (modal.open && controls[0]?.isConnected) alertPay(e.message);
  } finally {
    paying = redirecting;
    if (!redirecting) controls.forEach(el => el.disabled = false);
  }
}
async function recheck(id) {
  show("Checking payment", "<p>Confirming your order with Cashfree…</p>");
  try {
    const r = await api("verify", { id });
    await refreshAccount();
    accountView(
      r.state === "paid"
        ? profile.active
          ? "Payment verified. Your pass is active."
          : "This pass has expired."
        : r.state === "pending"
          ? "Payment is pending. If debited, check again before retrying."
          : "Order closed. No access was granted.",
    );
  } catch (e) {
    show(
      "Payment not confirmed",
      "<p>" +
        esc(e.message) +
        "</p>" +
        btn("account()", "circle-user-round", "My account", "outline"),
    );
  }
}
async function allowedRun() {
  const smart = ["smart", "bulk"].includes(tool);
  if (!smart && files.length <= 3) return true;
  if (!profile) await refreshAccount();
  if (profile.signed) {
    await api("usage", { files: files.length, smart });
    return true;
  }
  const key =
    "fe-day-" + new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  if (files.length > 3 || Number(localStorage.getItem(key)) >= 3) {
    await pricing();
    return false;
  }
  if (smart)
    localStorage.setItem(key, String(Number(localStorage.getItem(key)) + 1));
  return true;
}
async function startAccount() {
  try {
    const p = await refreshAccount();
    if (params.has("payment") || params.has("pass") || params.has("account"))
      history.replaceState({}, "", location.pathname);
    if (params.has("login_failed")) {
      history.replaceState({}, "", location.pathname);
      return show(
        "Sign-in incomplete",
        "<p>Try signing in again in the same browser.</p>" +
          loginLink("/?account=1", "Sign in with Google"),
      );
    }
    if (params.has("payment")) {
      if (p.signed) return recheck(params.get("payment"));
      return accountView();
    }
    const wait = pendingOrder(p);
    if (wait && p.ready) {
      try {
        await api("verify", { id: wait.id });
        await refreshAccount();
      } catch {}
    }
    if (params.has("pass")) return pricing();
    if (params.has("account")) return accountView();
  } catch {
    $("accountBtn").textContent = "Account";
  }
}
startAccount();
window.addEventListener("pageshow", (event) => {
  if (event.persisted && paying) {
    paying = false;
    account();
  }
});
