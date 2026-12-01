# December 1, 2026 — reproducible installs and Records performance

Base: `92585462ba22df1351b1a431f17f82a63c1d44ba` (deferred spreadsheet runtime).
Routine source update only. No schema, auth, Gmail, customer data, deployment
variables or CI trigger changes. No hosted CI jobs or staging fixtures were run.

## Dependency resolution

- Captured the actual Bun 1.4.4 resolution with `bun install --lockfile-only`
  in an isolated checkout. The 541-package lock covers platform-specific
  optional dependencies; 434 packages installed on the local Linux machine.
- Verified `bun install --frozen-lockfile` and then a second clean installation
  using the exact `npx --yes bun@1.4.4 install --frozen-lockfile` command now
  used by manual CI. The lock hash remained unchanged. The direct dependency
  versions match the previously tested npm-installed checkout.
- Keep one lock, `bun.lock`, and the packageManager pin. The lock SHA-256
  at capture is
  `naf0f184e1189d624303293ab2c5b4333bc503b2f1a3ae20d37eed4f4b78edd9f`.
- Bun blocked protobufjs@7.6.6's postinstall, as expected from its lifecycle
  policy. Build/tests succeeded without trusting or running that script.
- Manual workflows previously using npm install now use the same frozen
  resolver. No dispatch, permission, environment or actual validation steps
  were changed; the credentialed staging workflow remains manual and isolated.
- Cloudflare Workers' automatic installer is still configured outside the
  repository; verify the next deployment log picks up bun.lock. A clean
  local frozen install does not establish that production is strictly frozen
  or confirm a production build. Do not use an unlocked second package manager
  when intentionally updating dependencies.

## Activity History

Audience filtering previously built company, person, deal and visible-quote
lookup maps per activity. The new per-pass predicate builds them once, caches
internal membership only within that snapshot, and bypasses audience indexing
altogether for All Relationships. No relationship classification or filter
choices were changed. The view continues to supply only its existing
owner-filtered quote set in cloud mode. No backend policy change.

Records search and matching now run only for the active directory (Companies,
People, Deals, Activity, and the existing on-demand Quote registry). People
attention indexes are also restricted to People. Board and timeline ID filters
and relationship count indexes remain intact.

Synthetic Bun benchmark (5,000 activities with contact, deal and quote links,
1,000 companies, 2,000 contacts, 1,200 deals, 800 quotes, prospect audience):
baseline 3,495.5 ms; indexed predicate 51.3 ms, including index construction.
Both returned the same 2,500 activity IDs in the same order. Roughly 68x
in this isolated benchmark, not a measured end-to-end page speedup.
A deterministic regression test checks the scan counts rather than timing.

## Acceptance

- Final clean frozen install and full production build passed, including
  150 hardening tests, 1,043 Quick Quote tests, record and Gmail regression
  gates. Cloudflare deployment not yet verified.
- Full suite: base 2,268 passing / 31 failing (2,299 total); candidate
  2,274 passing / 29 failing (2,303 total). Two stale assertions corrected
  (shared mixed-state checkbox/pager, and Tools in the primary navigation).
  Four new tests cover activity indexing, missing/visible links, and active
  directory guards. All remaining failure names match the base.
- Local Chromium: 10 applicable browser tests passed (6 designated
  viewport skips). Activity History on desktop and phone exercises customer,
  internal and unlinked filters, method filtering, clearing, People tab
  navigation and search. Companies/People/Deals newest-first and remembered
  sort, Notebook spreadsheet persistence/duplication/split view, desktop
  Excel import/export, phone pricing mapping and quote PDF margins pass.
  Synthetic browser data only.
- The old automatic-CI expectation still fails against the actual manual
  workflow policy. Do not change job triggers merely to make that test pass
  without resolving the quota decision.

Rollback: revert this atomic commit and verify the resulting Cloudflare build.
The tested source contains no live-data mutation or irreversible migration.
