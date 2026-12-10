# Remember CAD drawing links across SalesShop sessions

Status: design and disposable local proof, December 10, 2026. Not an app feature,
a Supabase migration, or an authorization implementation. The decision is to retain
the association across sign-out and device changes on an eligible SalesShop draft,
not to retain or synchronize CAD files. No live storage or message contracts change.

## Proposed smallest useful slice

- Keep one association per SalesShop organization and draft in private, server-side
  storage, outside the quote content that feeds PDFs, issued history or customer
  shares. Use the quote's actual stored owner and organization, not IDs or role
  claims from the CAD message. Do not offer search by drawing ID, and do not add
  durable access merely because an actor can view a quote.
- Create the association only at a future, separately approved, successful
  draft import explicitly confirmed by an authenticated eligible owner. Persist
  a CAD saved-entry ID, accepted revision number, minimal canonical baseline
  measurements and the precise one-to-one mapping to SalesShop draft row IDs.
  Store exact lengths and seam offsets, stable member IDs, placement and quantity,
  not the original file, title, links, notes, prices, client data, or raw transfer.
  Store row associations alongside their canonical CAD member keys. Existing
  drafts lacking identity remain unlinked; v2/v3 positional IDs cannot backfill.
- The preview is read-only. The actual SalesShop user must be the current eligible
  owner and the link must belong to the same quote, organization and owner.
  Re-resolve active membership/quote edit permission for every request. Deny
  stale selections against a server-authoritative opaque draft version; do not
  rely on the current client-supplied `updatedAt` as the concurrency token.
  CRM edits may change that version without changing the last accepted CAD revision.
  Load real current draft geometry and conflict flags only on the SalesShop side,
  preserving manual edits and CRM-only values. Return a minimal diff to SalesShop,
  never the draft, row IDs, or baseline back to CAD.
- Choose a draft first. Its link never opens or authenticates a drawing. Send only
  allowlisted CAD measurements over a separately reviewed versioned channel,
  keeping current v2/v3 behavior and exact direct-frame checks. A matching source
  on reopen is usable only if the CAD drawing still exists with the matching saved
  identity. Save a Copy and cross-origin imports must not accidentally relink;
  treat DEV and MAIN as separate source scopes unless an explicit migration is
  later designed. No automatic matching or relinking by name or geometry.
- Quote issuance makes the lookup inaccessible; reassignment invalidates access
  for both prior and new owner until an explicit re-association flow is approved.
  No old link should automatically revive on a later reassignment. Review the
  exact invalidation, purge and hard-delete lifecycle before migration. A
  fabrication-only seam on issued work must not update issued quantity, price,
  area or PDF; any private slab-cost review belongs outside this preview.
- The baseline is the last accepted import, not the last preview. Cancel/reopen
  leaves it unchanged. The empty/failed transfer is never a last-top deletion.
  Apply, conflict decisions, relink/unlink UX, and atomic compare/recheck/update
  are separate approvals after the signed-in read-only path is verified.

## Local proof and what it cannot establish

`scripts/qc/cad-durable-draft-link.fixture.mjs` creates a disposable Postgres data
directory. It seeds one seam assembly and synthetic quote/organization/member
rows, closes the process, opens it again, and repeats the scoped lookup. A third
process verifies the baseline and issued quote are unchanged. Negative checks cover
an unlinked draft, copy, stale version, issued quote, unauthenticated and same-org admin
access, viewer/expired membership, different organizational scope, ownership
reassignment, direct client access, private fields, duplicate association and
read-role writes.

The fixture's claims are set by the local harness, **not** authenticated JWTs,
and its tables and policy are not the real schema. Its single browser role
represents no grants to any browser or anonymous actor. No cloud is contacted;
the directory is removed on completion. The canary for an issued PDF is stored
synthetic text, not a real PDF export. The paired CAD contract still covers the
real measurement/preview logic independently; this fixture does not call an API
or create a real draft.

Run with the pinned local fixture-only dependency (do not add it to the app):

```sh
QC_DIR=$(mktemp -d)
npm install --prefix "$QC_DIR" --no-audit --no-fund @electric-sql/pglite@0.6.3
CAD_PGLITE_ENTRY="$QC_DIR/node_modules/@electric-sql/pglite/dist/index.cjs" \
  node scripts/qc/cad-durable-draft-link.fixture.mjs
```

## Before staging or release

Review actual quote sync/versioning, normalized rows, role and Data API exposure,
existing customer-share and PDF projection, audit and retention needs, and
allowed source namespaces. Select the least-privilege, authenticated backend
path before writing a migration. Verify link creation and owner/organization
invalidations transactionally, define request freshness, and test genuine
signed-in session expiry/relaunch and cross-account denial on synthetic staging.
Check issued PDF contents/total and absence of stored link fields on public
surfaces. No hosted schema work, feature wiring or deployment is authorized by
this design proof. See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
and [Data API exposure controls](https://supabase.com/docs/guides/api/securing-your-api).

The [staging acceptance brief](cad-revision-staging-gate.md) records the
normalized quote sync findings and the exact read-only test order. It also
extends the disposable proof to reject archived, Ready and non-quote documents
and stale selections after separately committed geometry changes.
