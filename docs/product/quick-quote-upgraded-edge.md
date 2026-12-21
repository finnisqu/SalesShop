# Quick Quote — upgraded edge profile selling charge (2026-12-21)

## Scope and behavior

- Opt-in specialty selling charge, default **$6 per linear foot (LF)**. Uses the existing quantity × rate line, with an editable customer sell rate and no invented internal cost.
- In Build Quote → Takeoffs, open a piece's details, enter the profile name in the existing Edge profile field, select the upgraded front/back/left/right edges, and choose **Add upgraded edge charge**. Alternatively use the Area's **More charge types → Upgraded edge profile · $6/LF**. One linked charge per measured Area covers all its selected edges.
- The LF source sums checked lengths and widths in inches across included pieces, multiplies by each piece count, then divides by 12. Preserve exact LF for currency calculation. Do not assume that every perimeter edge or a non-flat profile is an upgrade. Exclude splashes and the separately selected miter measurements.
- Areas without measured takeoffs (and General charges) get manual quantity entry with the same $6/LF rate. Standard scopes and prior issued revisions do not gain charges automatically.
- Changes to geometry, counts, strikeouts, and restoration refresh the linked quantity without resetting the selling rate. Deleting the charge is explicit; area/line selling and customer-document totals use the existing specialty-line model. Detaching the measured Area freezes the last quantity as a manual snapshot.
- Reuse existing takeoff scope and quantity-source JSON and line metadata; no schema, RLS, auth, or customer-data changes. No changes to Pricing Schedules or Rate Book settings.

## Acceptance and release

Base: `8c6caea5ba0a4d7eebd0e5e81fb91aafe8a9e8c7`. Candidate branch: `review/quick-quote-upgraded-edge`. No production deployment authorized/verified in this batch. Rollback is a revert of the atomic commit; existing quote scope keys are additive.

- [x] Regression for exact LF, repeated pieces, sides, opt-in default rate, exclusions, restoration, manual mode, edited rate, snapshot detachment, customer itemized/hidden totals and simulated normalized reload with frozen revision.
- [x] Local TypeScript, build and unit checks (see PR for final test counts). Local dependencies copied from an existing installation matching the lock's primary versions; Bun was unavailable, so no fresh frozen install was performed.
- [ ] Browser acceptance: run `npx playwright test e2e/quote-upgraded-edge.pw.ts --project=desktop-1280 --project=phone-390 --project=tablet-768`. Added coverage for selections, exact charge, duplicate prevention, dimension edits, manual LF, and local save/reload. The execution host lacked a functioning Chromium and the Playwright download returned HTTP 403. Do not claim UI acceptance.
- [ ] Before publishing, verify the above workflow and authenticated save/reload, Pricing Review and customer print with a synthetic quote. For a 72 × 24 inch piece, quantity 2, selecting front and right is 16 LF × $6 = $96; changing length to 84 gives 18 LF × $6 = $108. A manual 5 LF charge is $30. Confirm no standard-edge or miter price changes.
- [ ] Confirm the Cloudflare build and loaded source SHA after approved merge; no quota-consuming manual Actions run was requested.
