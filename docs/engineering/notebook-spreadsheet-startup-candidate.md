# Notebook spreadsheet startup optimization — November 30, 2026

Base: `6b9a58dc9327f4e00db9c5ce5af39459e1a2ff59` (quote PDF header/footer fix).
Rollback: revert this atomic release commit, or redeploy the last known-good
Cloudflare build. Verify the currently loaded build badge after deployment.

## Changes

- Move the embedded Notebook Univer editor and its CSS behind an object-local
  lazy/Suspense/error boundary. Existing props, snapshot callbacks, selection
  and non-spreadsheet objects are unchanged. A failed module download is
  contained in the object frame, without an automatic reload or workbook reset.
- Remove a second eager Univer runtime import from shared pricing schedule
  serialization. New and imported workbooks still use the actual serialized
  enUS locale; a round-trip test checks against the installed library's enum.
- Construct the merged native/external quote registry only when its Records
  tab is selected; existing independent relationship counts are unchanged.
- Extend the production build's hardening gate with loading, quote directory,
  and pricing workbook regression checks. Reconcile three stale source
  assertions with the existing online retry, calendar badge and mobile quote
  navigation behavior. Keep the privacy and release gates unchanged.

## Measured production build

Same installed dependencies, Vite production build with --manifest, sum each
entry's static import closure and associated CSS exactly once, measuring each
file individually with gzip. Dynamic imports intentionally excluded.

| Initial assets | Base bytes | Candidate bytes |
| --- | ---: | ---: |
| JS (raw) | 9,479,630 | 3,035,275 |
| JS (gzip) | 2,363,808 | 816,340 |
| CSS (raw) | 2,304,096 | 2,176,305 |
| CSS (gzip) | 315,168 | 296,385 |
| JS + CSS (gzip) | 2,678,976 | 1,112,725 |

Initial JavaScript is 68.0% smaller raw, 65.5% smaller gzip. Combined initial
compressed JS/CSS is 58.5% smaller. These are asset size measurements, not
real-world load-time measurements. Spreadsheet users still download the
deferred editor when opening a sheet. Vite still warns about large chunks;
the application entry remains a future optimization target.

## Validation

- Production build (TypeScript, hardening, quick-quote, record gate, Gmail
  suites, Vite) passes. The expanded hardening gate passes all 137 tests.
- Full suite comparison before adding the final two build-gate assertions:
  baseline 2,261 passed / 35 failed; candidate 2,266 passed / 31 failed.
  Four failures resolved, one locale round-trip test added; all remaining
  failures matched baseline names. Both new build-gate assertions pass.
  This is not an all-green full test suite.
- Local Chromium QC: Notebook editor not requested on HOME or blank Notebook;
  inserted sheet edits persist through reload, duplication preserves cell
  data, side-by-side pages render existing and duplicate workbooks.
- Local Chromium QC: failed Notebook module download is contained on
  representative desktop and phone; existing workbook data stays intact.
- Local Chromium pricing schedule QC passes on desktop and phone, including
  XLSX import/export, cached formulas/recalculation, mapped pricing, privacy
  and reload. Updated an outdated mobile document button selector.
- Four existing quote print browser regressions pass. All browser tests used
  local demo/synthetic data, not live customer accounts.

No database, customer-record, dependency, credential, OAuth, billing, or CI
trigger changes. This is local acceptance, not confirmation of an authenticated
production deployment. Confirm Cloudflare and smoke-test login/HOME/Quotes/Notebook.

## Follow-up

- Main has no committed dependency lockfile. Generate and verify a frozen
  install using the intended installer before changing deployment resolution.
- The SalesShop CI workflow is manual-only despite AGENTS.md describing
  automatic checks. Resolve the user's quota and install policy before
  changing workflow triggers. Do not fabricate a lockfile.
- Continue reconciling older failing source contracts by actual workflow;
  do not hide failures or relax privacy and security requirements.
