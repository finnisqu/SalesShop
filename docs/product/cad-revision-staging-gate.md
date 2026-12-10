# Signed-in CAD revision preview: staging acceptance brief

December 10, 2026. Review-only prep. The live CAD-to-quote handoff is untouched;
no preview endpoint, hosted fixture, database migration, or setting is included.

## Findings from the current SalesShop source

- `normalizedQuoteSync.ts` maps `updated_at` from the local quote and writes
  the quote header, sections, and lines in separate operations. A header's
  timestamp or quote revision alone cannot establish that the measurements in
  the selected draft are still the ones the preview would compare.
- The normalized status is `Draft` (capital D). Start the pilot with exactly
  that status, unarchived standard quotes and current, active owners who can
  edit quotes. Do not infer CAD access from admin, share or read permissions.
  Disallow `Ready`, issued revisions, change orders and pricing schedules in
  this narrow pilot. These can be reconsidered after acceptance.
- The public quote-share handler reads an issued revision with elevated access
  and constructs a safe public projection. Test its response and PDF with
  canaries. Keep association and measured baseline out of quote row JSON,
  `quote_sections.scope`, issued snapshots, PDF and portal payloads.

## What the local fixture proves

The disposable durable-link fixture now uses real normalized status spellings
and rejects archived, Ready and change-order quotes. It models a server-scoped
read in a read-only repeatable-read transaction, resolving authorization before
producing a fixture eligibility stamp. A separate section measurement write
changes 81.997 to 81.998 in without moving the header version; it makes the
previous selection stale while a fresh selection works. The fake roles, claim
settings, version and stamp are not production authentication or a new protocol.
A coherent read alone also cannot make the current multi-request sync atomic.
A hosted candidate must refuse preview on unsaved or in-flight sync and recheck
the authoritative selected dataset before showing a stale result. Any future
apply must atomically revalidate and persist; it is out of scope.

## Acceptance run order

1. Pin both reviewed repo SHAs, matching allowed CAD and SalesShop staging
   origins, and the isolated database target. Verify that the exact artifact
   cannot load production Supabase or production frame URLs. No billable
   infrastructure, key changes or reuse of the pricing test fixtures; get
   separate approval for any staging setup or synthetic seeding.
2. Prepare two isolated test actors in one synthetic org and one actor in
   another, an eligible linked Draft, an unlinked draft, an issued control and
   an archived or Ready control. Use synthetic drawing identifiers/evidence
   canaries only, no copies of real customer drawings or quotes. Record what
   will be removed or disabled when the test ends before creating anything.
3. In the signed-in CAD tab, load the deliberately selected linked draft as its
   owner. Open and cancel comparison; sign out and restart the browser, then
   sign back in. Same verified saved drawing still matches after relaunch.
   Check a reorder/resend, one 0.001-inch edit, a seam move on one logical top,
   quantity 2 counted once per top row, and manual SalesShop edit conflict.
4. Deny wrong actor/org, unsigned/expired actor, non-direct frame, wrong origin,
   unsupported or copied drawing, stale selection and same-request replay.
   Confirm the copied drawing does not auto-link and no empty/failed transfer
   means deletion. Verify a separately saved geometry change invalidates the
   selected comparison even when the header version is unchanged. Keep
   draft existence and private data out of failure responses.
5. Inspect the customer-share response and rendered issued PDF for canaries:
   no baseline, row IDs, private link, price assumptions or notes added.
   Compare to the pretest issued amount, billable area and logical top
   quantity. Verify the preview wrote neither quote/history nor link state.
6. Record the exact builds, fixture lifecycle and tests (desktop plus phone).
   If any gate fails, keep it in review. There is no apply, production launch
   or change to the live v2/v3 payload in this brief.

See [durable link design](cad-durable-draft-link.md) and
[PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html).
