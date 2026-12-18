import {
  createHmac,
  randomBytes,
  timingSafeEqual,
  createHash,
} from "node:crypto";
const authCookie = "__Host-fe_auth",
  stateCookie = "__Host-fe_flow";
const cookie = (name, value, age) =>
  name +
  "=" +
  value +
  "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
  age;
const tag = (name, data, secret) =>
  createHmac("sha256", secret)
    .update(name + ":" + data)
    .digest("base64url");
function signed(name, value, seconds, env) {
  const payload = Buffer.from(
    JSON.stringify({ ...value, exp: Date.now() + seconds * 1000 }),
  ).toString("base64url");
  return cookie(
    name,
    payload + "." + tag(name, payload, env.SESSION_SECRET),
    seconds,
  );
}
function read(req, name, env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return null;
  try {
    const token = req.headers
      .get("cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(name + "="));
    if (!token) return null;
    const [payload, sig] = token.slice(name.length + 1).split(".");
    if (
      !timingSafeEqual(
        Buffer.from(sig),
        Buffer.from(tag(name, payload, env.SESSION_SECRET)),
      )
    )
      return null;
    const value = JSON.parse(Buffer.from(payload, "base64url").toString());
    return value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}
export function identity(req, env) {
  return read(req, authCookie, env);
}
function redirect(to, ...cookies) {
  const h = new Headers({
    location: to,
    "cache-control": "private, no-store",
    "referrer-policy": "no-referrer",
  });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 303, headers: h });
}
export async function auth(req, env) {
  const { pathname, searchParams: q } = new URL(req.url);
  const callback = env.SITE_URL + "/api/callback";
  if (pathname === "/api/logout") {
    if (req.method !== "POST" || req.headers.get("origin") !== env.SITE_URL)
      return new Response(null, { status: 403 });
    return redirect("/", cookie(authCookie, "", 0));
  }
  if (req.method !== "GET") return new Response(null, { status: 405 });
  if (pathname === "/api/login") {
    const state = randomBytes(32).toString("base64url"),
      verifier = randomBytes(48).toString("base64url");
    const target = q.get("return_to") || "";
    const back = /^\/\?pass=(day|pro|business|year)$/.test(target)
      ? target
      : "/?account=1";
    const search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: callback,
      response_type: "code",
      scope: "openid email",
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      prompt: "select_account",
    });
    return redirect(
      "https://accounts.google.com/o/oauth2/v2/auth?" + search,
      signed(stateCookie, { state, verifier, back }, 600, env),
    );
  }
  const flow = read(req, stateCookie, env),
    clear = cookie(stateCookie, "", 0);
  try {
    if (!flow || flow.state !== q.get("state") || !q.get("code")) throw Error();
    const token = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(9000),
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        grant_type: "authorization_code",
        redirect_uri: callback,
        code_verifier: flow.verifier,
        code: q.get("code"),
      }),
    });
    if (!token.ok) throw Error();
    const { access_token } = await token.json();
    if (!access_token) throw Error();
    const result = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { authorization: "Bearer " + access_token },
        redirect: "error",
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!result.ok) throw Error();
    const { sub, email, email_verified } = await result.json();
    if (!sub || !email || email_verified !== true) throw Error();
    return redirect(
      flow.back,
      clear,
      signed(authCookie, { uid: "google:" + sub, email }, 604800, env),
    );
  } catch {
    return redirect("/?login_failed=1", clear);
  }
}
