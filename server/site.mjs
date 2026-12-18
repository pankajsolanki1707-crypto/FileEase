// Never derive payment callbacks from an arbitrary incoming Host header.
export function siteOrigin(env) {
  return env.SITE_URL?.trim().replace(/\/+$/, "") ||
    (env.VERCEL_ENV === "production" ? "https://filease.vercel.app" : "");
}
