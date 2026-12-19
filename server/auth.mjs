import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";

export const project = "https://bdpitmqnfzocymxsprvm.supabase.co";
const back = value => /^\/\?pass=(day|pro|year|business)$/.test(value)
  ? value : "/?account=1";

export function session(req, env) {
  const cookies = parseCookieHeader(req.headers.get("cookie") || "");
  const changes = new Map();
  const set = (name, value, options = {}) => {
    changes.set(name, serializeCookieHeader(name, value, {
      ...options, path: "/", secure: true, httpOnly: true, sameSite: "lax",
    }));
  };
  const auth = createServerClient(project, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { name: "__Host-fe_session" },
    cookies: {
      getAll: () => cookies,
      setAll: updates => updates.forEach(c => set(c.name, c.value, c.options)),
    },
  }).auth;
  function finish(response) {
    response.headers.set("Cache-Control", "private, no-store");
    for (const cookie of changes.values()) response.headers.append("Set-Cookie", cookie);
    return response;
  }
  function redirect(location) {
    return finish(new Response(null, { status: 303, headers: {
      location, "Referrer-Policy": "no-referrer",
    }}));
  }
  async function identity() {
    if (!cookies.some(c => /^__Host-fe_session(\.\d+)?$/.test(c.name))) return null;
    const { data: { user }, error } = await auth.getUser();
    if (error && (!error.status || error.status >= 500)) throw error;
    return user?.email_confirmed_at && user.email && !user.is_anonymous
      ? { uid: user.id, email: user.email } : null;
  }
  async function route(action) {
    const q = new URL(req.url).searchParams;
    const callback = env.SITE_URL + "/api/callback";
    const isPost = action === "logout" || action === "email";
    if (req.method !== (isPost ? "POST" : "GET"))
      return finish(new Response(null, { status: 405 }));
    if (isPost && req.headers.get("origin") !== env.SITE_URL)
      return finish(new Response(null, { status: 403 }));
    if (action === "logout") {
      await auth.signOut({ scope: "local" });
      for (const c of cookies)
        if (c.name.startsWith("__Host-fe_session")) set(c.name, "", { maxAge: 0 });
      return redirect("/");
    }
    if (action === "callback") {
      const target = back(cookies.find(c => c.name === "__Host-fe_back")?.value);
      set("__Host-fe_back", "", { maxAge: 0 });
      const code = q.get("code");
      if (code) {
        const { data, error } = await auth.exchangeCodeForSession(code);
        if (!error && data.user?.email_confirmed_at) return redirect(target);
      }
      return redirect("/?login_failed=1");
    }
    if (action === "email") {
      if (env.EMAIL_LOGIN_ENABLED !== "true" ||
          !req.headers.get("content-type")?.startsWith("application/json"))
        return finish(Response.json({ error: "Email sign-in is unavailable." }, { status: 403 }));
      const { email, path } = await req.json();
      if (typeof email !== "string" || email.length > 254 || !email.includes("@"))
        return finish(Response.json({ error: "Enter a valid email." }, { status: 400 }));
      set("__Host-fe_back", back(path), { maxAge: 3600 });
      const { error } = await auth.signInWithOtp({ email: email.trim(),
        options: { emailRedirectTo: callback } });
      return finish(error
        ? Response.json({ error: "Could not send a link. Try again later." }, { status: 429 })
        : Response.json({ sent: true }));
    }
    set("__Host-fe_back", back(q.get("return_to")), { maxAge: 600 });
    const { data, error } = await auth.signInWithOAuth({
      provider: "google", options: { redirectTo: callback, skipBrowserRedirect: true },
    });
    return redirect(error || !data.url ? "/?login_failed=1" : data.url);
  }
  return { identity, finish, route };
}
