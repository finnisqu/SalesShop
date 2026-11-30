# Notebook spreadsheet startup candidate

Base: `6b9a58dc9327f4e00db9c5ce5af39459e1a2ff59`.

Source inspection found an eager path from App to NotebookObjectLayer to
SpreadsheetObjectEditor, which statically loads Univer presets, locale and
CSS. This candidate makes that last edge lazy and places a local Suspense
and error boundary around each spreadsheet object. Existing editor props,
snapshot callbacks, object frames and non-spreadsheet objects are unchanged.
A loading error does not automatically reload the workspace or reset stored
workbook data. No dependency or database configuration changes.

## Required acceptance before merge

- Run the full production build and compare the emitted initial JS/CSS
  dependency closure and compressed sizes with the base commit, using the
  same dependency resolution and build environment. Verify no alternate
  eager import pulls Univer into the initial bundle. Do not claim measured
  savings without this comparison.
- Open HOME, Quotes and a Notebook page without a spreadsheet; verify that
  the spreadsheet chunk is not requested. Open an existing spreadsheet,
  edit cells, navigate away, reopen and verify persistence; also insert
  a new spreadsheet, duplicate it, and test both Notebook panes on desktop.
- Exercise phone sizing and a blocked spreadsheet chunk: the loading/error
  placeholder must remain within its object frame, with surrounding Notebook
  controls usable. Verify no automatic reload or deletion of workbook data.
- Run the existing full suite, compare remaining failures against the last
  documented 35-test baseline, and verify the quote print regressions.

This session can access GitHub source but cannot fetch repository/dependencies
into a local build environment (network unavailable). This is a source-reviewed
candidate, not a validated release. Keep it off main until the checks pass.
No hosted jobs or database changes were requested.

## Reproducibility follow-up

At the base commit, bun.lock, bun.lockb and package-lock.json are absent.
The SalesShop CI workflow is manual-only despite AGENTS.md describing automatic
checks. Do not change triggers or install policy without resolving the quota
and lockfile question. Generate the actual lock with the intended installer in
an isolated environment; validate a frozen install and full build, then align
Cloudflare and manual CI. Do not fabricate a lockfile from partial build logs.
