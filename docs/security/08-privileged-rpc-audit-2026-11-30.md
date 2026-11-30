# Privileged database RPC review — November 30, 2026

Status: database catalog/SQL-source review completed against the production
project. New manual staging read checks and local synthetic tests prepared.
**No production RPC was called, no customer rows were queried, no schema,
grants, credentials, RLS, or Auth settings were changed.** No new hosted
staging project was provisioned and no billable workflow was dispatched.

## Current production policy is not the older private-record proposal

The live catalog confirms that Companies, Contacts, and Projects are
organization-readable; CRM writes require the area-specific permission.
The live quote helpers allow Owner/Admin access, and allow members to edit
their own quotes when their department can edit Quotes. Read grants/team
membership apply to reads. The older `staging-role-matrix.mjs` deliberately
tests the separate **private-record proposal** (including Owner/Admin denial
for private quotes and CRM records); it is not a passing test of today's
production policy. Do not conflate these modes or change production access
to satisfy the old script.

## Highest-priority review: cross-record quote changes through CRM merges

The two live `SECURITY DEFINER` merge functions authorize callers by
organization plus CRM editing permission, lock the selected same-organization
Companies/Contacts, and directly update associated quotes and signatures.
The functions' source does not call `private.can_edit_quote` for affected
quotes. Direct quote updates have a narrower policy, and the observed quote
issuance/assignment/numbering triggers do not appear to check authorization
for company/contact reference changes. This is a credible authorization
boundary mismatch: a salesperson may be able to change references on
another salesperson's quote through an authorized CRM merge even though
a direct edit would be denied. It is a code-review finding, **not an
executed production exploit**.

Before permitting a security patch, reproduce against isolated disposable
fixtures: (1) A and B own different draft quotes that reference a shared
duplicate company/person, (2) confirm B cannot update A's quote directly,
(3) attempt the merge as B and verify the entire operation is denied or
preserves A's quote, related immutable signatures and relationship integrity,
(4) verify approved same-owner/Owner/Admin merge and rollback behavior,
(5) test wrong organization and concurrent link creation. Decide with the
owner whether to reject the whole merge when protected dependencies exist
or design a separate authorized merge flow. A UI-only disable is not a
server-side fix. Do not change the current live merge behavior or grants
until the migration and regression matrix have explicit review.

## Inventory: all 22 public SECURITY DEFINER functions callable by authenticated

The catalog shows all 22 have explicit search paths; only
`preview_team_invite` is also callable by anonymous users. Code review
is not proof of all helper/trigger behavior. Test role authorization in
disposable staging, not live accounts. The following matrix specifies
the positive and negative tests (and distinguishes read checks from
mutating ones). All allowed outcomes are proposed regression contracts
based on current source, not a completed real-JWT result.

| RPC | Intended authorization / fixture proof |
| --- | --- |
| accept_ownership_transfer | Named verified pending successor only; reject other roles, expired/cancelled transfer, developer, wrong-org and concurrent acceptance; check one Owner and prior role atomically. |
| accept_team_invite | Verified exact invited email, token pending and unexpired, never other users or replay; confirm exactly one membership and correct role/job function. |
| cancel_ownership_transfer | Participating still-authorized Owner or successor; reject nonparticipants, expired/completed and wrong org; no ownership change. |
| create_team_invite | Owner/Admin; Admin cannot invite Admin; member/viewer/outsider forbidden; valid target role/email; previous invite revocation scoped. |
| create_team_invite_with_department | Same as create; Member-only valid department; ensure delegated call cannot bypass role guards. |
| get_ownership_transfer | Read-only; participating Owner/successor see seeded pending request; other members receive null; outsider/anonymous denied; exact response fields. **Read gate implemented.** |
| list_team_invites | Read-only; Owner/Admin see seeded invite; all other roles denied; no token hash or raw token in response. **Read gate implemented.** |
| manage_team_member | Owner/Admin; only Owner manages Admin; cannot alter self or Owner; wrong-org denied; removal affects subsequent access. |
| merge_crm_company_identity | CRM editor in same org; test affected cross-owner quotes/signatures and transactional protection as above; no silent reassignment or record loss. **Priority review.** |
| merge_crm_contact_identity | Same cross-owner protections; incompatible account links rejected; keep unique relationships intact. **Priority review.** |
| merge_supplier_profiles | Supplier-area edit permission; both suppliers scoped; no cross-org writes, correct dependent references and rollback. |
| platform_console_overview | Active platform developer only; all customer roles including Owner/Admin and anon denied. **Negative read gate implemented; developer positive pending.** |
| platform_hq_get_document | Active developer only, own document and allowed kind; all customer roles denied. **Negative read gate implemented; developer positive pending.** |
| platform_hq_save_document | Active developer only, own document, valid kind and optimistic revision; no stale overwrite, cross-account or tenant-role writes. |
| preview_team_invite | Anon and signed-in valid token preview; invalid/unmatched tokens return no rows; masked email, matching-account boolean, allowlisted fields; expired/revoked/accepted states separately seeded. **Pending-token read gate implemented.** |
| publish_supplier_import | Owner/Admin; invalid, duplicate or stale source rejected; no other organization writes; atomic published inventory/history. |
| purge_archived_practice_quote | Owner/Admin with Quote/CRM authority; eligible own/unassigned archived practice only, exact confirmation, connected signatures/revisions/share/backlinks protected; atomic rollback. |
| request_ownership_transfer | Current Owner, distinct verified existing successor, not developer; reject duplicate pending, invalid fallback, cross-org and expired races. |
| revoke_team_invite | Owner/Admin of invite org; outsider/member/viewer rejected; only pending invitation revoked; replay and unknown IDs safe. |
| select_team_workspace | Current membership required, reject outsider and stale removed member; only actor's active workspace changes. |
| set_team_job_function | Owner/Admin, another Member only, valid job function; cross-org/self/invalid role denied. |
| sync_supplier_name_references | Trigger-returning function, not a normal RPC; verify direct invocation rejected and trigger only affects scoped supplier history/reference data. |

For the 16 mutating functions and trigger above, this is a review/test
specification, not an executable permission matrix. Execute in throwaway
fixtures with per-test reset/transaction rollback; do not call them as
negative probes against customer data. Positive control before each
negative assertion is required.

## Manual read gate

Existing protected workflow `Supabase Staging Privacy Role Matrix` remains
manual-only. It now has a `matrix` choice: `private-records` (original private
proposal) or `privileged-reads` (new read-only gate). Either can also be run
in a trusted disposable staging runner with environment-scoped secrets.

Common prerequisites for both modes:

- Explicitly approve a separate disposable project and set
  `STAGING_PROJECT_REF` to its actual 20-character project ref, and
  `STAGING_SUPABASE_URL` to the exact HTTPS endpoint. The live ref is
  rejected even if the separately supplied ref and URL both match it.
- `STAGING_SUPABASE_ANON_KEY` must be a publishable key or legacy anon
  JWT for that project, never a server/service-role key. A publishable key
  is not intrinsically project-decodable; the endpoint and actual sign-in
  remain independent validation.
- Confirm `STAGING_RELEASE_ACK=disposable-auth-fixtures`. Use six distinct
  verified fixture accounts with the existing Owner/Admin/Salesperson A/B/
  Viewer/Outsider credentials. Set `STAGING_ORG_ID` for the seeded
  organization and `STAGING_OUTSIDER_ORG_ID` for the second organization.
  The runner verifies actual user IDs, role and department, and positive
  outsider membership in that other organization before assertion execution.
- `privileged-reads` additionally requires `STAGING_INVITE_TOKEN` (pending
  member invitation created for the outsider's email), `STAGING_INVITE_ID`,
  and `STAGING_TRANSFER_REQUEST_ID` (a pending request from Owner to
  Salesperson A). Fixtures must not use real employee/customer identities.
  Do not paste tokens into issues, git, or ordinary logs.
- The read runner only performs five explicitly approved read RPCs, including
  anonymous invalid-token and valid-token previews; it verifies field
  allowlists and expected authorization errors, not arbitrary API errors.
  It does not accept the invitation, transfer ownership, or change records.
  Auth creates sessions only for staging fixtures; each created session is
  revoked locally in a finally block. Cleanup failure prevents a PASS.

Local synthetic tests exercise the exact preflight and assertion code,
including wrong project, wrong key, missing config, duplicate identities,
misassigned roles, wrong organization, unmasked emails, leaked requests,
unexpected authorization errors and platform-access leaks. They never
connect to Supabase. Actual staging release evidence still requires the
fixtures and successful real Auth run; no automatic or billable setup is
authorized by this patch.

References: [Supabase privileged function advisor](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable),
[anonymous privileged function advisor](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable).

## Local verification and related maintenance

Compared with the immediately preceding main source `2adbe7ab5b90887aaed1d9194e790ab2302a990d`:

- Full Vitest suite: 2,296 tests, 2,261 passed, 35 failed (previously
  2,266 / 2,220 / 46). Resolved 11 stale/failing Catalog regression
  assertions, added 30 synthetic staging-harness tests, no new failures.
  The broad suite is still not green. No failed expectations were skipped.
- Production build passed locally, including 125 hardening checks, 1,043
  quick-quote tests, record gate, 58 Gmail checks, TypeScript and Vite.
  Existing large-bundle warning remains. No production dependency versions
  or CI automatic triggers were changed.
- Catalog contracts now verify Tags as a current tab, Supplier navigation
  to Records, live variant quote launchers, shared sanitized pagination,
  and the correct migration path. Four browser scenarios passed (390px
  phone and 1280px desktop): all five sections, empty filtered page with
  navigation disabled and size selection available, search reset on tab
  change, and stable legacy Supplier URL redirect. These are local synthetic
  mode checks, not real customer/authenticated workflows.
- Next: execute the staged read/write permission matrix after approval of
  an isolated environment and fixtures, and resolve the remaining legacy
  tests by workflow. Do not equate a local build with Cloudflare deployment
  or live security acceptance.
