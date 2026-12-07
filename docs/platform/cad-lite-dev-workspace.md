# CAD Lite Dev workspace

SalesShop has a top-level `/cad-lite` destination on desktop and in the mobile navigation. It opens the separate CAD Lite Dev app at `https://cadlitedev.salesshop.work/`. This workspace does not copy files, connect quotes, pass SalesShop credentials, or replace CAD Lite's native project saving.

## Launch-only is the default

Without an exact configured parent origin, the workspace only offers **Open CAD Lite in new tab**. CAD Lite authenticates and retains its own data. The link opens without handing the new tab a reference to SalesShop.

## Opt-in staging

1. Use a same-site HTTPS SalesShop staging origin under `salesshop.work`, other than the CAD Lite origin itself. A `workers.dev` origin remains launch-only.
2. Configure the CAD Dev gateway and build SalesShop with the same exact parent origin (e.g. `VITE_CAD_LITE_EMBED_ORIGIN=https://sales-staging.salesshop.work`). This is a public, build-time setting, not a secret.
3. Sign into CAD Dev top-level first. Return to SalesShop and use **Load CAD Lite here**. A sandboxed iframe preserves CAD's own origin and supports script execution and downloads. It does not get access to the SalesShop document, nor permission to navigate the parent window. The standalone link remains available if the session or browser cannot load the frame.
4. On the real staging hosts, verify signed-out and signed-in behavior, origin-scoped headers, opening an existing CAD project, saving a copy, export downloads, and switching between the CAD tab and a SalesShop draft without state loss. Desktop and mobile synthetic tests do not replace this signed-in smoke check.

If framing must be reverted, unset the SalesShop setting and restore the CAD gateway's launch-only framing policy. No SalesShop quote or CAD project data migration is involved.
