# Ascension Parish News Now

[APNN](https://ascensionparishnewsnow.net/) is a static website published by GitHub Pages from the root of `main`. Keep the CNAME, the custom domain and the existing mail records intact. The app is in beta. Change the availability notice only once store links are verified.

## Reader and business pages

The home page uses screenshots from the APNN beta. Capture new screenshots without private account information when the layout changes. Keep the directory, menu, pricing and agreement content in the WCM. The QR image opens [List Your Business](https://ascensionparishnewsnow.net/business/).

On the public domain the business form reads visible group and category names. The applicant can preview a listing, download a draft, or review an email in their email app. Signing, charging, automated email and publishing are disabled there. The form never persists card details, invitation codes or signatures. A downloaded draft contains business and contact details and should be handled accordingly.

## Local verification

Use Node 24 to run `node --test tests/*.test.mjs`. Start the WCM business lab with its QA catalog loaded. Serve a local checkout of this site with `python3 -m http.server 55174 --bind 127.0.0.1` and open `http://127.0.0.1:55174/business/`. This exact origin uses the isolated simulator. Opening it via `localhost` tests public inquiry mode. Never use real data in the local test.

## Private sandbox

For a separately hosted private HTTPS preview only, set the public configuration object `squareSandbox` in a private build to contain `origin`, `api`, `key` (publishable), `appId` (sandbox) and `locationId`. The APNN domain cannot enable this switch. Do not commit or embed any private credentials. Use an isolated API with the checkout origin allowlisted, a test recipient list, a pilot code digest and the separate Square Sandbox secrets configured on the server. Restrict preview access at the host. Verify the test charge, renewal, webhook, invitation and second login before any rollout. This repository does not enable live charges.
