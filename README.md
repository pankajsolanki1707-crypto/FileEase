# FileEase

A GitHub source project for Vercel. This export preserves the orange FileEase interface, 19 browser tools, eight quick-task pages, Standard and Custom modes, English and Hindi controls, on-device OCR, saved templates and bulk ZIP downloads.

## First deployment

1. Extract the ZIP on your computer. Create a new private GitHub repository and upload the **contents** of the extracted folder. Include the hidden files. The repository root should show `package.json`, `vercel.json`, `api/` and `public/`. GitHub Desktop is a convenient way to include dotfiles. Keep `.env.local` out of Git.
2. On [Vercel](https://vercel.com/new), import the repository. Choose **Other** for the framework, the repository root for the root directory and Node.js 24.x. The project uses npm, `npm run build` and the `dist` output directory. Vercel runs the API in `api/[action].js`. Uploading only the built HTML or using GitHub Pages would omit this API.
3. Deploy without secrets to try the free tools. Sign-in and checkout remain unavailable until configured. Check the homepage and a sample file. On the initial deployment `/api/account` should return JSON with signed, ready and login all false.
4. Choose one stable production origin. For example, if your address is https://your-domain.example, use that exact value as SITE_URL without a trailing slash. Use the same host for the Google callback, the Cashfree review, and the webhook. Redirect aliases to it. Add variables in Vercel project settings for **Production** and redeploy after changes.

## Accounts and order storage

This version uses Google sign-in and a Turso SQL database. It starts with an empty order ledger. The original hosted site's authentication, credentials, pending payments and account history are separate. Do not accept a new payment for an unresolved older purchase without reconciling it in Cashfree first.

1. Create a database in [Turso](https://app.turso.tech/) and generate a database-scoped token. Set TURSO_DATABASE_URL to the libsql or HTTPS database URL and TURSO_AUTH_TOKEN to the token. The server initializes the two tables from `schema.sql` on first use. To initialize them explicitly, run `npm run db:setup` with those values in a private `.env.local`.
2. Configure the OAuth consent screen in [Google Cloud](https://console.cloud.google.com/auth/clients) and create a Web application client. Register the exact authorized redirect URI `https://your-domain.example/api/callback`. Replace the example hostname. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel. Allow your users on the Google consent screen and publish the OAuth app before public use.
3. Set SESSION_SECRET using a newly generated random value. Run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` on your computer. Never commit or share the output. Changing it signs everyone out.
4. Set SITE_URL as above and redeploy. Test signing in, signing out and returning on another device with the same Google account. The session cookie lasts seven days. Pass ownership follows Google's stable user ID. Browser templates remain local.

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

- **Sign-in unavailable** — Check SITE_URL against the exact host, all six account variables, Google redirect URI and the current deployment.
- **Broken Link in Cashfree** — Check the approved production hostname and merchant account. Approval of a previous hostname does not transfer to the Vercel URL.
- **Pending payment** — Use My account to recheck the order. Confirm the webhook is reachable, review Vercel function errors and compare the same order ID in the merchant dashboard.
- **Database connection error** — Verify the URL, token permissions and database availability. Avoid logging tokens, request bodies, cookies or customer data.

