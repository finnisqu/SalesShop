# CAD Lite handoff: compare saved drawing revisions before changing a quote

**Review only, December 9, 2026.** The initial comparison planner was based on SalesShop main `1ec3fc0` and CAD Lite App main `bc5cc85`. This follow-up includes a synthetic-only preview; it does not connect to real quotes, the sender/receiver, or hosting. See the [existing seam release](cad-lite-seam-transfer-release.md) for the live v3 contract.

## Finding

The sender constructs positional IDs such as `piece-1` and `area-1`; reorder/insert can change what those IDs refer to. The receiver validates the existing drawing ID and positional row IDs but does not retain them in a quote. Neither old positional IDs nor names establish identity across revisions. Never match a v2/v3 resend to a saved quote by those values. Existing v2/v3 payloads continue unchanged.

## First batch

The pure planner accepts only saved drawing lineage plus explicitly stable Layout and Piece membership, scoped to that drawing. It checks exact dimensions, area/group moves, layout quantity and seam reference data. It does not compare or alter pricing. Resending the same saved revision with the same measured data is a no-op. A newer revision produces a read-only added/changed/removed/unchanged list; an older or inconsistent same-number revision, unsupported source, duplicate membership, different drawing, or issued quote is blocked. Storage and UI adapters must require explicit confirmation before any write and keep a split/rejoined assembly as a proposed change, not infer matching fragments.

## Next batch and release gates

1. Paired versioned contract: have CAD export stable, namespaced IDs for the saved entry, Layout, Area, Group and the source Piece member set. Working drawings cannot reconcile a quote; Save a Copy uses a different saved-entry identity. Preserve v2/v3 strict schemas and the current origin checks.
2. Add private draft source metadata and a review UI only with privacy tests for PDFs/customer views and with an explicit policy for manually edited rows. Do not copy raw drawings, descriptions, customer data or prices. Do not mutate issued history or infer a quote price. Legacy/unlinked drafts keep their existing import workflow.
3. Exercise real sender → receiver on synthetic drawings after authorization: 81.997-inch top, layout quantity counted once, seam changes with no added area/charge, same revision resend, reorder, missing ID, multiple Areas, Save a Copy, draft compare, and issued quote protection. Later add a trade-supplied sink, field-cut opening, and pending supplier template as separate no-charge fixtures.

## Local review UI

On SalesShop main cutover commit 75b4d54, the CAD Lite tab now has a **synthetic-only** prototype in this review branch. Start a Vite development server with `VITE_SALES_SHOP_LOCAL_QC=1 npm run dev -- --host 127.0.0.1`, open its loopback address, and pick **CAD Lite → Drawing revision preview**. It is absent from normal development mode, non-loopback addresses, and production bundles. An isolated Playwright task covers the actual CAD Lite tab at desktop and phone sizes:

```sh
npx playwright test -c playwright.cad-preview-local.config.ts e2e/cad-lite-revision-preview.pw.ts --project=phone-390 --project=desktop-1280
```

The comparison shows exact old and new measurements, quantity, and seam positions, with summary counts and one row for the two-piece seamed top. Use the sample selector to check a no-op resend, an issued quote, a different saved drawing, unsupported geometry, or an older revision. None of these scenarios opens a real drawing or quote, touches local quote storage, calculates prices, or writes anything. Integrating the live sender and persisting source identity remain separate, gated batches.

## Offline paired evidence

This fixture imports the real CAD stable-ID measurement source (CAD Lite App checkout
`d9523d2203aefe2b430eea85396a5ec4edab4e80`) and the real SalesShop draft planner
(the `9c10cd0` preview). It uses only fabricated records, runs in Node, and needs no
app servers, Supabase, browser sessions, or customer files. Run from SalesShop:

```sh
CAD_LITE_REVIEW_CHECKOUT=/path/to/cad-lite-review npx vitest run -c scripts/qc/cad-revision-paired.config.ts
```

The JSON round trip verifies exactly which fields CAD emits; it is **not** a new
runtime message format or validation of arbitrary messages as trustworthy. The test
covers reorder, identical resend, a 0.001-inch edit, changed seam position with
stable assembly membership, a split that must be reviewed as separate removed/added
entries, older/same-number conflicts, unsupported geometry, copied or unsaved
drawings, and issued quotes. One seamed top with a repeat count of two is still one
top row, not one row per slab fragment. The v3 control stays positional and does not
expose native piece IDs.

The comparison does not read manual edits, prices, or quote rows. Detecting manually
changed SalesShop values is explicitly **not verified or supported** by this test;
applying a revision stays out of scope until a separate review defines and tests a
conflict rule and private draft source tracking. Before exposing any runtime preview,
verify schema rejection for untrusted payloads, exact source and destination
authorization, privacy boundaries, and no mutation of quotes or their history.

## Proposed draft conflict guard (offline only)

Compare the last CAD snapshot to the linked CRM row and the incoming snapshot:

- CAD did not change: preserve any CRM measurement edit, including on a resend.
- CAD differs but CRM still matches the old CAD value: show the CAD change for review.
- CRM and CAD both differ from the old value: identical new values are already aligned;
  otherwise flag the location/dimensions/quantity/seam change. Even changes to different
  measured fields on the same top are flagged rather than silently merged.
- CAD removed a top: flag the removal if CRM altered its measurements or has CRM-only
  edits (or cannot establish whether those edits exist). A manually priced row must not
  silently disappear. New geometry is shown separately, without suggesting a sale price.

The prototype ignores CRM prices/material/notes values, never recalculates totals, has
no apply API, and does not receive unlinked rows. An adapter may only report whether
those manual fields changed, not share values with CAD. Unlinked/manual quote rows are
out of scope, never inferred as obsolete. One verified link per prior top and one unique
CRM row per link are required, including its exact saved drawing, revision, layout, and
sorted piece member set. Duplicate, missing, stale, or unverified links block all review.
The synthetic verified marker is a test precondition, **not** proof of ownership or a
wire field. Draft ownership, private association persistence, conflict-resolution UX and
revalidation just before applying are future design/release gates. Issued quote rejection
continues to happen before the guard considers links.

Observed boundary: the current CAD measurement candidate rejects a drawing with no
countertops rather than emitting an empty revision. The paired fixture removes an
assembly while another top remains. Removing the final CAD top will need an explicit
future policy; it may not be inferred from an empty or failed transfer.

## Prospective read-only boundary (fixture only)

The standalone boundary fixture validates exact own data fields and bounded lists, enforces
CAD ID namespaces, and projects the minimal snapshot shape before comparison. It has no
user, organization, draft, or trust claims in the message. A *separate simulated local
context* must already bind the direct CAD frame, the pending request, the selected draft
and its current version, and the verified owner and organization. Wrong draft or owner,
untrusted or unknown actors, stale versions, replay, cross-drawing IDs, issued quotes,
and unsupported or malformed measurements fail closed. Replay information is read from a
fixture set; the test does not consume, persist, or atomically reserve a request. The
positive case uses the real CAD measurement helper. Neither label/notes data from CAD nor
private pricing from SalesShop is used in the result.

Run standalone boundary tests with `npx vitest run scripts/qc/cad-revision-boundary.test.ts`.
The paired command above covers the same adapter with actual CAD-derived fixtures.
The simulated actor, frame and draft claims are **not authentication**. This is not a
ratified wire format or an adapter for any browser/production code.

### Live integration gate: owner review before making this operational

1. Choose the trusted source of private lineage. Decide whether revision linkage is
   session-only (cannot reconcile after reload/signout or on another device), or persists
   with private quote data for repeat use. Durable linkage needs an explicit storage/access
   design and migration approval before any writes. Do not use CAD messages or URL params
   to assert ownership, previous CAD state, link freshness, permissions, or manual-edit flags.
2. For a read-only prototype, bind the existing exact CAD host and real iframe WindowProxy
   to one authenticated SalesShop tab and a locally selected draft; resolve ownership and
   quote state through the chosen trusted CRM authorization/storage boundary. A worker/API
   if required must authorize independently for each targeted quote and keep CRM fields
   off the browser message. Define strict versioned schema, limits, one-time request lifecycle,
   and non-oracular errors without changing v2/v3. Do not assume the fixture trust flags
   have any live meaning.
3. In isolated signed-in staging, prove own draft vs different user/organization, issued
   and stale draft denial, known-origin/frame rejection, repeat/reorder, refresh and logout,
   exact seam/quantity, manual conflicts, and no customer/PDF/receipt data leakage. Show
   preview/cancel only first. No quote write, price calculation, or permissions change.
4. Design and approve Apply separately: explicit choices for conflicts, atomic recheck of
   owner, draft version, and request freshness, issued history immutability, rollback and
   safe stale handling. Decide last-top removal explicitly or keep it unsupported. Avoid
   deleting manual rows or replacing manual prices. No automatic write from a message.

## Across-session design

The durable private draft association was selected for design and local proof on
December 10, 2026. See [the storage boundary and disposable restart fixture](cad-durable-draft-link.md).
Live linkage, migrations and signed-in staging validation remain separate.
