# December 1, 2026 — reconcile regression coverage with current SalesShop

Base: `ce9a059286f36964a5e0719fc0a78b612ccdd86c`.
This is a test/documentation-only batch. No production components, CSS,
store mutations, database schema/permissions, OAuth, billing, dependencies,
or deployment/workflow configuration change.

## Baseline and cause review

On unchanged main, `npm test` reported 2,289 passing and 29 failing tests
across 411 files (2,318 tests). The obsolete source assertions were checked
against the current code and relevant newer contracts before reconciliation.
No tests skipped or deleted, fixtures weakened, or production behavior changed
merely to pass a test.

| Area | Reconciled contract |
| --- | --- |
| Board / Records / workspace chrome | Board lives in Records; shared WorkspaceHeader, RecordsSectionNav and WorkspaceMoreMenu own navigation, filters, search, and creation. Deal and company creation retains in-place success and explicit partial-save recovery. |
| Preview and record editor | Shared mobile-sheet action classes and validation; Person owns contact email validation; task save guard lives in taskEditorSave351e with observed update verification and draft preservation. |
| Quote | Detailed Editor retirement (353b) is intentional, including hidden old preference; retain Quick Quote and normalized-cloud ownership/insert guards. Keyboard contract checks committed blur, editable destination, modifier/IME handling and focus without scroll jump. |
| Settings | The current shared header remains connected to real role management, profile and branding; optional Project Timeline is the beta. |
| HOME / Catalog | Recents no longer has a Notes tab; Quick Create opens Notebook pages, calendar-linked notes still preview, and private Post-its remain in Notebook. Suppliers are a Records directory rather than a duplicate Catalog workspace. |
| Actions | All checked-in check workflows currently declare manual dispatch; credentialed staging remains manual-only with its isolated environment. Correct stale AGENTS.md text and assert only the actual event name (allow workflow_dispatch inputs). Do not enable automatic triggers without quota/policy review. |

## Browser coverage

The old HOME journey selected a retired Recents Notes tab. The revised
journey creates a due Task, a new Notebook page with text and title, verifies
both after reload, then creates a Deal and Company. The quote journey uses the
current New SalesShop Quote entry and reopens the same recent quote; returning
to the library is verified by the editor being closed and the saved quote row
being visible (not a desktop-only title or hidden duplicate mobile/desktop
markup).

The Board journey now uses actual Records tabs and the viewport-appropriate
layout switch. Both Deals and Companies must render nonzero-height stage and
card containers, retain Board layout on tab switches, and create a synthetic
Deal in place. The latter also verifies cancellation and persistence on reload.
No live CRM data, credentials, or network calls to a production database are
used in these browser tests.

## Verification

- Clean archive and `npx --yes bun@1.4.4 install --frozen-lockfile`: 434
  packages installed; Bun lock SHA-256 unchanged
  (`af0f184e1189d624303293ab2c5b4333bc503b2f1a3ae20d37eed4f4b78edd9f`).
- Complete unit suite: 411/411 files, 2,318/2,318 tests passing, zero skipped
  and zero failed. Repeated after the HOME selector reconciliation and
  manual-workflow event-name refinement.
- Local Chromium: four HOME journey and four Board viewport/create tests
  passed at phone-390 and desktop-1280. Early test authoring runs identified
  retired labels, hidden desktop headers and duplicate hidden mobile markup;
  final assertions check visible current UI and persistence.
- Build remains on the same TypeScript, targeted hardening, Quick Quote,
  record and Gmail gates. Cloudflare deployment, authenticated production
  workflows and manual staging/hosted checks are not verified here.

Next: use production bundle analysis to identify a contained startup split,
then address multi-device Task conflict handling with a reviewed database
contract if needed. Do not infer atomic writes from the previous client
sync improvements.
