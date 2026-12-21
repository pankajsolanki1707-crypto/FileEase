import { siteOrigin } from "../server/site.mjs";
import {
  cpSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { check } from "./validate.mjs";
const env = { ...process.env, SITE_URL: siteOrigin(process.env) };
const live =
  env.CASHFREE_ENABLED === "true" &&
  (!env.VERCEL_ENV || env.VERCEL_ENV === "production");
if (live) check(env, true);
rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
const pages = [
  "/",
  ...readdirSync("dist", { withFileTypes: true })
    .filter(
      (d) => d.isDirectory() && existsSync("dist/" + d.name + "/index.html"),
    )
    .map((d) => "/" + d.name + "/"),
];
const policies = [
  ["CONTACT_URL", "Contact us", "/contact/"],
  ["TERMS_URL", "Terms and conditions", "/terms/"],
  ["REFUND_URL", "Refunds and cancellations", "/refunds/"],
  ["PRIVACY_URL", "Privacy policy", "/privacy/"],
];
const policyRoutes = new Set(policies.map(([, , route]) => route));
if (pages.length !== 9 + policies.length || [...policyRoutes].some(p => !pages.includes(p)))
  throw Error("Missing a FileEase page");
// Keep public search URLs independent of optional account and payment configuration.
const domain = env.SITE_URL;
const indexable =
  domain &&
  new URL(domain).origin === domain &&
  domain.startsWith("https://") &&
  env.VERCEL_ENV !== "preview";
const links = policies
  .map(([k, title, route]) => {
    if (!env[k]) return '<a href="' + route + '">' + title + '</a>';
    const u = new URL(env[k]);
    if (u.protocol !== "https:" || u.username || u.password)
      throw Error("Use a public HTTPS page for " + k);
    return (
      '<a href="' +
      u.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;") +
      '">' +
      title +
      "</a>"
    );
  })
  .join("");
const googleTag = `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-T7BLZ324"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>`;
for (const route of pages) {
  const path = "dist" + route + "index.html";
  let html = readFileSync(path, "utf8");
  for (const [, asset] of html.matchAll(
    /(?:src|href)="([a-z0-9.-]+\.(?:css|js|woff2|svg))"/gi,
  ))
    if (!existsSync("dist/" + asset)) throw Error("Missing asset " + asset);
  if (env.VERCEL_ENV === "production")
    html = html.replace(/<meta charset="utf-8"\s*\/?>/i, "  if (!policyRoutes.has(route))\n" + googleTag);
  if (!policyRoutes.has(route))
    html = html.replace(
      "</footer>",
      '<div class="flex legal-links">' + links + "</div></footer>",
    );
  if (indexable)
    html = html.replace(
      "</head>",
      '<link rel="canonical" href="' + domain + route + '"></head>',
    );
  writeFileSync(path, html);
}
if (indexable)
  writeFileSync(
    "dist/sitemap.xml",
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      pages.map((p) => "<url><loc>" + domain + p + "</loc></url>").join("\n") +
      "</urlset>",
  );
writeFileSync(
  "dist/robots.txt",
  indexable
    ? "User-agent: *\nDisallow: /api/\nDisallow: /cashfree-checkout\nSitemap: " +
        domain +
        "/sitemap.xml\n"
    : "User-agent: *\nDisallow: /\n",
);
console.log(
  "Built " +
    pages.length +
    " FileEase pages plus checkout. Production billing " +
    (live ? "enabled" : "disabled") +
    ".",
);
