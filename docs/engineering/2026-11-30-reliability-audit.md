# November 30, 2026 — reliability and hardening audit

Base production source: `f7134660a5b178cc38775f98cedfb3ab99975c7a`
(the preceding Person Deal count fix, operator confirmed looking good).

Scope: client reliability, safe regression-test maintenance, and read-only
production database diagnostics. No live CRM/Quote rows, credentials, Gmail
settings, database schema, grants, policies, extensions, or billing settings
were changed. Cloud API behavior was exercised with synthetic responses, not
customer writes.

## Fixed in this batch

| Area | Finding | Correction and evidence |
| --- | --- | --- |
| Deal–Person reads | One `.limit(5000)` request could silently truncate relationships at the API's response cap; concurrent callers awaiting an existing load could resume too early. | Deterministically ordered pages, offset advanced by the actual result length, shared in-flight promise, no partial publication on page failure, duplicate-pair detection, retry, scope/serial protection for late reads and mutation results. Real supabase-js request builder tested against a synthetic fetch API with 1,203 rows and 500/200-row caps. Production catalog confirms unique (organization_id, deal_id, person_id), so the sort's pair tie-breaker is valid. This is not a transactionally consistent server snapshot under arbitrary concurrent edits. |
| Reciprocal Deal record | People badge could count unavailable Person IDs and show a partial count while direct memberships were still loading. The clean-Deal action could appear before the relationship check completed. | One scoped link manager for the Deal page and People list; unique visible People counted, count deferred until loaded, raw link IDs and loading status keep the delete action conservative. Existing delete implementation and database authorization unchanged. |
| Dates | Board attention used 24-hour periods from local noon rather than calendar dates. A deal due yesterday could look non-overdue in the morning. | Calendar-date arithmetic on a UTC axis with local day labels, strict invalid-date rejection, regression tests around midnight, DST, urgency and stale contact thresholds. |
| Navigation | Malformed URI escapes could produce an empty quote/company/project identifier. | Shared record-ID decoder rejects malformed, blank and control-character IDs, preserving encoded valid IDs and legacy Board routes to Records. |
| Test isolation | A default unit-test run could construct the production-configured Supabase client and initialize cloud mode. | Explicit dev-only test isolation; cloud tests use mocked clients, external historical quote test has a local identity fixture. Production build still uses normal cloud configuration. |
| Test reliability | Broken obsolete record source gate and several tests asserting superseded markup or messages. | One canonical Records/Board gate used by build and full suite; updated contracts preserve actual confirmation, retry, protected-bid, SELF, historical quote and material-source behavior. No blanket skips or expectation weakening. |

## Verification

- Baseline full suite: 2,252 tests, 2,191 passed and 61 failed, plus the
  obsolete record gate suite's parse failure.
- Final full suite: 2,266 tests, 2,220 passed and 46 failed. Fifteen
  previously failing assertions and the malformed suite were resolved; no
  new failing assertions or suites compared with the baseline. The full
  suite remains red; no failures were suppressed.
- New build gate: `npm run test:hardening` runs 73 focused assertions covering
  relationship reads, dates, private route parsing, test isolation, external
  submissions, quote material source safety, and Calendar behavior.
- Date tests also run with America/New_York and Pacific/Auckland timezone
  settings.
- Browser checks: 11 passed, one desktop-only scenario intentionally skipped
  on phone; synthetic local-mode records, not live accounts.
- Local production build passed: all 73 hardening checks, 1,043 quick-quote
  checks, canonical record gate, Gmail gates (4 + 16 + 38), TypeScript and Vite.
  Existing large-entry-chunk and ineffective dynamic-import warnings remain.
  Cloudflare deploy confirmation and real-auth operator acceptance are
  separate from local test evidence.

## Production Supabase diagnostics (read-only, November 30)

Health advisor: no findings returned at audit time (not a guarantee of uptime).

Security advisor:
- 8 informational RLS-enabled/no-policy findings (seven private tables, plus
  the server-only encrypted Gmail credential table). Do **not** add permissive
  policies simply to clear these notices.
- 1 anonymous-executable SECURITY DEFINER finding (the invite-preview
  flow), 22 authenticated-executable findings (including invite preview),
  plus leaked-password protection disabled. These are review candidates,
  not 24 proven vulnerabilities.
- Metadata cross-check found all 22 exposed privileged functions had an
  explicit search_path and no direct reference to user_metadata in their
  function source. This is not proof of correct authorization in called
  helpers or functions.
- The Deal–Person table has RLS enabled; SELECT uses organization membership;
  write policies require CRM edit access. This confirms the configured
  policy predicates, not runtime role-matrix acceptance.

Performance advisor:
- 17 foreign keys lack covering indexes.
- 4 multiple-permissive-policy findings (profiles and three sales/team tables).
- 20 unused-index notices. Do not drop indexes on one observation window;
  usage may be sparse or statistics reset.

References:
- [Privileged functions callable by anonymous users](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
- [Privileged functions callable by signed-in users](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
- [Password strength / leaked passwords](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- [Foreign-key index review](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)
- [Multiple permissive policies](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies)
- [Unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index)

## Next hardening work, in order

1. **Security release gate:** in the approved disposable privacy staging
   workspace, exercise every exposed privileged RPC with anonymous, wrong-org,
   viewer, salesperson, admin and owner identities; verify the token-gated
   invite preview returns only intended information. Review leaked-password
   settings and availability with the owner. No changes to live access rules
   until that evidence and explicit review. Verify identity-switch caches and
   actual backend clean-Deal deletion protection as part of that gate.
2. **Retire stale tests by workflow, not by assertion count.** Remaining
   failures are dominated by older Board, Catalog, navigation, and workspace
   source contracts. Check the current behavior before reconciling each.
   Existing independent browser and privacy gates must remain intact.
3. **Build reproducibility:** main has no committed dependency lockfile.
   Establish the intended Bun/npm lock and frozen-install procedure in an
   isolated build before changing production dependency resolution. Vite
   reports a large entry bundle; measure startup and split a real workflow
   group rather than making blind chunk changes.
4. **CI policy:** the checked-in Actions files currently use manual dispatch,
   although AGENTS.md and an older test describe automatic checks. Confirm
   desired policy and quota before changing triggers (Cloudflare remains the
   independent deployer). Do not silently re-enable chargeable runs.
5. **Database performance:** prioritize foreign-key indexes using read-only
   query plans and representative staging workloads; consolidate policies
   only with equivalent role-matrix behavior. Do not remove unused indexes
   without a longer measurement window.
6. **Scaling follow-up:** investigate paginated CRUD readers and data freshness
   across concurrent edits; avoid broad cloud sync or credential changes
   in a routine client patch. Keep the pending Gmail runtime setup separate.
