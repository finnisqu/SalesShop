# SalesShop CAD Lite tab: use CAD Lite App MAIN

- Production SalesShop's external link and sandboxed frame use `https://cad.salesshop.work/`. The explicit staging parent continues using DEV; local and otherwise unconfigured builds default to opening MAIN top-level.
- Keep the exact build setting `VITE_CAD_LITE_EMBED_ORIGIN=https://app.salesshop.work` in production. The CAD production Worker has a separate exact same-site setting, with only authenticated HTML frameable. The sender/receiver continue requiring the actual direct frame and exact peer origin.
- This is a matched release with CAD Lite App. Release the CAD child first; the existing SalesShop website keeps using DEV until the SalesShop patch ships. Capture both prior live versions for rollback. Run synthetic signed-in handoff in the app before calling rollout complete.
- DEV drawings and saved revisions stay on their original browser origin. The tab retains a DEV export link so the owner can move needed drawings intentionally. No migration, pricing, quote ownership, Cloudflare route, or customer data changes.
