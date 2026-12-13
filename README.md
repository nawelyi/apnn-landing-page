# Ascension Parish News Now

[APNN](https://ascensionparishnewsnow.net/) is a static website published by GitHub Pages from the root of `main`. Keep the CNAME, the custom domain and the existing mail records intact. The app is in beta. Change the availability notice only once store links are verified.

## Reader and business pages

The home page uses screenshots from the APNN beta. Capture new screenshots without private account information when the layout changes. Keep the directory, menu, pricing and agreement content in the WCM. The QR image opens [List Your Business](https://ascensionparishnewsnow.net/business/).

The ordinary public business form reads visible groups, custom fields and categories. Until a payment service is activated, it shows an inquiry notice at the start. The applicant can preview a listing and copy or open an email to APNN. Sending the email requires a separate action in the mail app. No file download is required. Signing, charging, automated email and publishing are disabled on this route. The form never persists card details, invitation codes or signatures.

## Local verification

Use Node 24 to run `node --test tests/*.test.mjs`. Start the WCM business lab with its QA catalog loaded. Serve a local checkout of this site with `python3 -m http.server 55174 --bind 127.0.0.1` and open `http://127.0.0.1:55174/business/`. This exact origin uses the isolated simulator. Opening it via `localhost` tests public inquiry mode. Never use real data in the local test.

With the WCM repository next to this one and its lab dependencies installed, run `node --test tests/wcm-contract.mjs` to check prices, quote eligibility and renewal dates for all 45 tier and service combinations. The test creates an in-memory database. It never sends a payment or an email.

## Private sandbox

The optional pilot uses `/business/?pilot=sandbox` on the exact configured origin. The ordinary `/business/` path stays in inquiry mode on the public site. Set the public `squareSandbox` object in `business/config.js` to the exact HTTPS `origin`, the HTTPS Supabase project origin `api` (neither with a trailing slash), a Supabase publishable `key`, Square Sandbox `appId` and `locationId`. A separate HTTPS test site can additionally set `sandboxSite: true` to open test checkout directly from List Your Business. The invitation is still required. Keep private keys and the invitation outside the site. Set the configuration to `null` to disable this preview.

The connected local lab uses `http://localhost:55184` as both `origin` and `api`, with `wallets: false` and `localLab: true` in a server-supplied test configuration. The loopback-only lab must serve its own category and price tables, a fictional APNN sample at `/restaurant.json`, and the test checkout handler at `/functions/v1/apnn-square/checkout`. The form sends the single-use Square token to that handler. Require the expected request origin and an address ending in `@example.test` at the server, and route mail to the local inbox. Never serve the lab configuration on the public site.

The lab labels payment as simulated by default. Set `processor: 'square-sandbox'` only when the server processes the token through Square Sandbox. The payment form itself uses Square Sandbox in both cases. No production credentials or payments are supported.

To walk through the lab, select **List Your Business** and **Try a sample restaurant**, review the menu and choose **Review & pay**. Alternatively, visit `/business/?example=restaurant` to start at the review. Use only the test Visa information shown above the Square fields. After payment, open **Review in test WCM** and match the reference to the application. The local link provides no sign-in credentials. The receipt screen requires a matching response from the checkout handler. Plans that need a quote show the reason at category selection and cannot start a card payment. Local simulation on port 55174 does not use Square.

The opt-in link selects the interface. It is not an access control. The API must enforce the test origin, private pilot code digest and allowed test emails. Configure its separate Square Sandbox credentials, pricing and agreement through the APNN backend and WCM. Only use fictional listings and [Square test cards](https://developer.squareup.com/docs/devtools/sandbox/payments). Review the signature and recurring amount before paying. Square's [hosted card form](https://developer.squareup.com/docs/web-payments/charge-and-store-cards) supplies a single-use token. APNN receives no raw card details. An uncertain response displays the order reference for reconciliation. Check that reference before attempting a new order.

Digital wallets are off by default. Set `wallets: true` only after the backend accepts the separate wallet and renewal card tokens and the merchant has completed the required setup. [Google Pay](https://developer.squareup.com/docs/web-payments/google-pay) uses the SDK button on supported HTTPS devices. [Apple Pay](https://developer.squareup.com/docs/web-payments/apple-pay) also requires a merchant-approved and verified Sandbox domain and `applePayDomainVerified: true`. Each method only appears if its SDK initialization succeeds. The one-card option uses a single charge-and-store authorization. A wallet can cover today's payment after the buyer explicitly authorizes a separate card for future monthly charges. Verify the charge, renewal, signed webhook, approval, invitation and second login before any rollout. This repository does not enable live charges.
