# FileEase

A GitHub source project for Vercel. This export preserves the orange FileEase interface, 19 browser tools, eight quick-task pages, Standard and Custom modes, English and Hindi controls, on-device OCR, saved templates and bulk ZIP downloads.

## First deployment

1. Extract the ZIP on your computer. Create a new private GitHub repository and upload the **contents** of the extracted folder. Include the hidden files. The repository root should show `package.json`, `vercel.json`, `api/` and `public/`. GitHub Desktop is a convenient way to include dotfiles. Keep `.env.local` out of Git.
2. On [Vercel](https://vercel.com/new), import the repository. Choose **Other** for the framework, the repository root for the root directory and Node.js 24.x. The project uses npm, `npm run build` and the `dist` output directory. Vercel runs the API in `api/[action].js`. Uploading only the built HTML or using GitHub Pages would omit this API.
3. Deploy without secrets to try the free tools. Sign-in and checkout remain unavailable until configured. Check the homepage and a sample file. On the initial deployment `/api/account` should return JSON with signed, ready and login all false.
4. Choose one stable production origin. For example, if your address is https://your-domain.example, use that exact value as SITE_URL without a trailing slash. Use the same host for the Google callback, the Cashfree review, and the webhook. Redirect aliases to it. Add variables in Vercel project settings for **Production** and redeploy after changes.

## Accounts and order storage

This deployment uses Supabase Auth and PostgreSQL. Use a dedicated project. Previous Turso or hosted accounts and orders are not automatically imported. Reconcile any existing paid passes before launch.

If using the Supabase Vercel integration, link this exact project to the production Vercel project named `file-ease`. With SUPABASE_URL, POSTGRES_URL (password-based) and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY supplied, skip steps 1 and 2.

1. In Supabase project `bdpitmqnfzocymxsprvm`, copy the publishable key from Settings → API Keys to Vercel Production as `SUPABASE_PUBLISHABLE_KEY`. The project URL is pinned in server/auth.mjs. Never substitute a secret or service-role key.
2. In Supabase Connect → Transaction pooler copy the PostgreSQL URI (port 6543). Replace the password placeholder with the URL-encoded database password. Save as sensitive `DATABASE_URL` in Vercel Production. Keep it out of Git. The first authenticated account request initializes the private fileease schema in a transaction. Use the default database owner for initialization. The tables use row-level security and are accessed only by the backend. To initialize explicitly, run npm run db:setup with a private .env.local.
3. Set Supabase Authentication → URL Configuration → Site URL to https://filease.vercel.app and add https://filease.vercel.app/api/callback under Redirect URLs.
4. Create a Web application OAuth client in Google Cloud with https://bdpitmqnfzocymxsprvm.supabase.co/auth/v1/callback as the authorized redirect URI. In Supabase Authentication → Providers → Google, enable the provider and enter that client ID and secret. Set the consent audience and test users before publishing. These credentials belong in Supabase. No separate session secret is needed in FileEase.
5. Optional email links require a working SMTP provider, email rate limits and the default Supabase email confirmation link template. Set EMAIL_LOGIN_ENABLED=true only when ready. Users open the link in the same browser.
6. Redeploy with CASHFREE_ENABLED=false. Verify Google sign-in, sign-out, returning to the chosen plan, and order history before enabling payments. Use the same account on every device. If a Supabase project is paused, resume it before taking payments.

## Cashfree production launch

Keep CASHFREE_ENABLED=false until the final domain has been approved. The integration uses live Payment Gateway endpoints. All tests use simulated responses.

1. Provide your own approved business contact, terms, refund and cancellation information, and privacy notice. Set CONTACT_URL, TERMS_URL, REFUND_URL and PRIVACY_URL to their public HTTPS links to show them in the footer. You can host those documents under `public/`. Confirm the correct merchant business category. Display and review INR prices before requesting [Cashfree domain whitelisting](https://merchant.cashfree.com/).
2. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY in Vercel production secrets using **fresh, unexposed** Payment Gateway credentials for the approved merchant account. The old owner's credential form has been removed. The application never needs keys in the browser.
3. The server sends `https://your-domain.example/api/webhook` as the order notification URL. Ensure Cashfree can reach this POST endpoint without deployment protection. Use payment-success notifications. The app checks the raw webhook signature and independently queries Cashfree for order status, amount, currency and customer binding. Keep the original body intact. [Checkout documentation](https://www.cashfree.com/docs/payments/online/web/redirect) · [Signature verification](https://www.cashfree.com/docs/payments/online/webhooks/signature-verification)
4. Only after approval, set CASHFREE_ENABLED=true and redeploy. The build rejects missing live variables. Preview deployments keep billing off. Make a controlled purchase only if you intend to incur the charge. Check the receipt in Cashfree, My account, expiry, and access after signing in on another device. Recheck a pending order before paying again.
5. Access begins at first verified payment confirmation. Plans are one-time prepaid passes. There is no automatic renewal. The app prevents another purchase during an active pass. Manage refunds and disputes manually and reconcile access in the database. No automatic refund processing is included.

| Pass | Price | Duration |
|---|---:|---:|
| Pro day | ₹19 | 1 day |
| Pro | ₹99 | 30 days |
| Pro annual | ₹699 | 365 days |
| Business | ₹299 | 30 days |

Prices are enforced in `server/billing.mjs`. Keep the labels in `public/billing.js` aligned. Free users get 3 Smart Fix runs per IST day and 3 files per batch. Pro and Business offer 100 and 1,000 runs per calendar month respectively. Anonymous quotas and template counts are browser-side convenience limits and can be reset. Files are processed on the visitor's device. Users can run browser-side code independently. Do not treat browser restrictions as strong copy protection.

## Development and checks

Install Node.js 24. From the repository root run

```sh
npm ci
npm test
npm run build
npm run dev
```

Open http://127.0.0.1:3000 for a local free-tools preview. Production sign-in requires the configured HTTPS origin. To check environment variable formatting offline, copy `.env.example` to `.env.local`, fill it privately and run `npm run check:live`. This command does not activate payments or confirm credentials. GitHub Actions runs the clean install, mock tests and build on pushes and pull requests.

The build generates a sitemap and canonical URLs when SITE_URL is configured. The public folder contains local libraries, fonts, OCR language data, and license notices. PDF compression can flatten text and remove links and interactive forms. Background removal supports plain backgrounds. Keep the original files.

## Troubleshooting

- **Sign-in unavailable** — Check SITE_URL against the exact host, Supabase variables, both redirect URLs and the current deployment.
- **Broken Link in Cashfree** — Check the approved production hostname and merchant account. Approval of a previous hostname does not transfer to the Vercel URL.
- **Pending payment** — Use My account to recheck the order. Confirm the webhook is reachable, review Vercel function errors and compare the same order ID in the merchant dashboard.
- **Database connection error** — Verify the pooler URI, password encoding and database availability. Avoid logging tokens, request bodies, cookies or customer data.

