# CAD Lite ↔ SalesShop bridge — December 7, 2026

## Goal and release status

The user resumed P5 because drafting-to-quoting is now a daily friction
point. Geometry should have one owner (CAD Lite); quote material, labor,
charges, margins, customer ownership, revision, and delivery remain in
SalesShop. The immediate solution must work without waiting for the CAD
App parity cutover.

- SalesShop review inputs: `cc2ef5f68ed3f00f85aacc2b627ba7e597a7f29c`, based on previously deployed `5879f1faf1895d9bdac69e223eec3824d029f17e` (Cloudflare Worker version `d7238957-02a7-449a-a37b-a27cbda0ea02`). The compact CAD header is retained.
- CAD App review inputs: `f1a39ff682ed3c77753b8a2cd55f856d25f5f351`, based on previously deployed Dev `c17f7a22daa46a9acb6b73e6f1fb425b62186d75` (Dev Worker version `aa0dbd1f-6ce6-4759-9dec-3e15f38f9d34`). Project Builder Area rows and embedded confirmations are retained.
- Frozen references: Classic `77728eed327f144b0b1c5d4b9562747d8d62074e`, CAD App stable `95e4c366d7bd60c339c6c8114837eb9676218b07`.

Track source, local build/test evidence, authenticated disposable acceptance, and exact Cloudflare runtime evidence separately. Never use existing customer quotes as automated fixtures. Keep the unauthenticated staging build separate from a real authenticated workspace.

## Phase 1 — usable takeoff import

1. In CAD Lite choose Export → Project JSON. No special export or CAD update
   is required. The separate `cad-lite-takeoffs` version 1 JSON format
   (name, lengthIn, widthIn, count per piece) is also supported.
2. In an editable SalesShop Quote, Build Quote → Takeoffs → Import CAD Lite.
3. Choose the local JSON file or paste an export. Native Project JSON supports
   selecting multiple Layout/Area pairs; supported areas are selected initially.
   Review the piece rows, per-layout quantity, total piece counts and gross SF.
4. Confirm Add areas and pieces. The importer creates new Areas under their
   Layouts and retains piece Groups. It does not assign imported geometry to
   existing Areas or overwrite their materials/rates. Explicitly acknowledge
   matching Area names and excluded unsupported/empty groups.
5. Check selections/pricing and any skipped fabrication work. Use the
   immediate Undo import action before doing other work if needed.
6. For the dedicated flat takeoff format, the existing per-Area import action
   can append pieces to an existing Area. The quote-wide entry can create a
   new standalone Area instead. Native Project JSON always creates new Areas.

### Optional hierarchy

SalesShop Takeoffs now supports **Layout → Area → Group → Piece** without
making Layouts or Groups mandatory for a simple quote.

- Layouts share a quote-local ID, name, and whole-unit quantity across Areas.
  Area names include the layout name to distinguish e.g. A1 Kitchen from A2
  Kitchen in the quote. Each Area retains independent selections and pricing.
- Groups organize pieces within their Area; they have no pricing or quantity
  multiplier. Source group identity is scoped to its Layout. No source CAD IDs
  or raw files are persisted.
- + Layout creates a layout with its first Area; + Layout Area adds another
  Area. The piece-details dialog can assign a piece to a new/existing Group.
  Standalone Areas and ungrouped pieces continue to work as before.
- The Layout quantity defaults to the CAD multiplicity. All stored piece
  counts represent the entire job; e.g. a 10 SF piece in 48 units contributes
  480 SF, not 23,040 SF. Change units recalculates each measured piece's total
  count and linked takeoff pricing once, as a single undoable action. It refuses
  inconsistent layout metadata, manual-only Areas or nonintegral per-unit
  counts. Manual flat charges, sinks, manual quantities and slab overrides
  must be reviewed after a unit count change.
- Layout and Group metadata use the existing private quote scope JSON, travel
  with draft/revision snapshots and are remapped when Areas are copied to a
  different quote. Existing quote ownership, commercial edit and customer-share
  rules remain intact; no migration is needed. Customer documents do not
  reveal internal scope/group metadata.

### Data contract

- Classic Project JSON: top-level `project`, `layouts`, `ui`.
- App v1 canonical JSON: `schemaVersion: 1`, `appVersion`, `project.meta`,
  `project.layouts`, `editor`. Verified against both App main/dev schema
  and serializer source.
- For native JSON, each layout's integer multiplicity becomes the count
  on each included countertop piece. Preserve piece-local `w` and `h`
  in inches (including .001-inch precision); rotate or SLAB placement does
  not alter those dimensions. Group by native layout and area; preserve native piece grouping and do not
  automatically combine groups. Missing native dimensions/identity, unknown
  schema/types, custom curved outlines/extensions or unsupported quantity
  values are rejected or block the entire affected group, not silently
  partially quoted. Rounded corners use gross rectangles. Overlaps are
  not merged. Separate backsplash pieces are excluded with an explicit
  count. Seams, sink/cutout deductions, finishes, materials, slab and
  edge fabrication require review. CAD pricing, notes, IDs, images,
  coordinates, project contacts, and other unrecognized fields are not
  persisted on imported rows.
- Cap native file at 25 MB, 1,000 pieces, 1,000 layouts, 1,000 quantity per
  row and existing SalesShop dimension bounds. Dedicated paste up to 1 MB.
  Raw project data stays on the device during the review. Only the mapped
  rows enter the existing quote store when the user confirms.

### Safety and behavior

- Append, not replace; no automatic sync or issue/delivery. The existing
  quote rate may recalculate from imported quantities. Warn explicitly.
- Existing Draft/Ready commercial edit guard is rechecked immediately before
  adding or undoing. Sent/archived quotes are not edited by this feature.
  The portal additionally checks the existing own-quote, ready organization
  and department write scope, including owner-role preview denial, and
  matches the scope captured when opened. This is a local UI mirror;
  existing cloud authorization/RLS and customer-share gates are unchanged.
- The import adds one existing quote history entry. The import-specific
  Undo button is only available if the exact post-import quote object and
  top history snapshot still match, and the scope is unchanged. No later
  edit or cloud refresh may be silently undone from this banner.
- This is a reviewed one-way snapshot transfer, not live linking. CAD
  project source IDs and actual file are not yet attached to saved Quotes.
  No credentials, provider API, Supabase schema/RLS/Auth, billing, CI
  trigger, or cloud deployment configuration changes.

## Verification / handoff

- Built and downloaded an actual blank synthetic Classic v1.5.99 project
  with one 40 × 25.5 inch piece using the unmodified exporter in local
  Chromium; fixture `src/services/fixtures/cad-lite-classic-v159-project.json`.
  Additional synthetic representative Classic and canonical App layouts
  exercise quantities, area partitioning, rotation, splashes, rounded
  corners, malformed data, unknown shapes/versions, scope and duplicates.
- Desktop and phone regression journeys cover multi-layout import, preview,
  supported-area selection, invalid input, cancel, duplicate warnings, Undo,
  reload preservation, distinct layouts and Groups, unit count changes,
  manual Layout/Area creation, group assignment, and flat append. Tests use
  synthetic records with external requests blocked.
- Unit coverage includes the 48→50 quantity change, fixed manual charges,
  different layouts, malformed input, duplicate prevention, historical
  snapshots, cross-quote copy and the normalized storage JSON round trip with
  an independent owner-denial check (mocked storage, not live RLS).
- Existing frozen Bun lockfile unchanged. No dependencies added.
- Production authenticated save, organization scoping, real device and
  Cloudflare acceptance still require owner-approved release and smoke test.

## Cross-app handoff and drawing revisions — matched protocol v2

The paired review branch extends the earlier JSON import. CAD Lite App DEV
stays an independent browser application. In the embedded CAD Lite workspace
inside SalesShop, **Export → Send to SalesShop** is shown only after a direct
parent/child handshake at the exact allowed SalesShop HTTPS origin. The
receiver opens a review dialog with all Layouts/Areas/Groups/Pieces, dimensions,
total counts, gross SF and the drawing revision label (or Working drawing).
It can atomically create a new draft or append new Areas to a selected editable
own quote. No quote is written on message receipt or sent to a customer; duplicate
Area names require confirmation. Unsupported countertop geometry blocks the
entire direct handoff; empty Areas require acknowledgment. The manual JSON
import remains available.

Protocol: salesShop:cadTakeoffHierarchy:{ready,init}:v2 and
salesShop:cadTakeoffHierarchy:v2. Both sides check the exact source window
and origin; CAD additionally requires a real user click; the receiver
strictly allowlists all fields, caps layouts/areas/pieces at 1,000, rejects
duplicate IDs/repeat count mismatches, guards account/organization/preview
scope on review and commit, and never persists the message or native drawing
IDs. A browser library saved entry ID and exact checkpoint number are sent
only as request metadata; no durable linked drawing is established yet.
No raw geometry, customer record, notes, photo, pricing, token or storage
contents cross the boundary. The previous active-layout-only v1 sender patch
is not a compatible receiver and should not be applied on top of this batch.

CAD drawing revisions are browser-local: first named save is R0, autosave
updates the working copy, explicit Create Revision records a numbered immutable
snapshot plus optional notes; older revisions open as separately saved copies.
For an existing legacy saved drawing, the last saved content is R0 (earlier
history cannot be reconstructed). Quota/write conflicts preserve the prior
saved entry. No cross-device storage or cloud authentication change.

Only enable the sender through the compatible receiver handshake. Local exact-source SalesShop production-configured build and all 2,354 Vitest tests passed. The audit also fixed a narrow-phone Group editor overlap so the Create group control is tappable. CAD Dev passed full local architecture coverage (1,555 tests), React build, Worker gateway tests and standalone browser revision recovery. Paired browser tests use two real bundles with synthetic records and no external network: set CAD_V2_DIST to the exact CAD web dist and VITE_CAD_LITE_EMBED_ORIGIN to the private staging origin, then run e2e/cad-lite-v2-paired.pw.ts at phone-390 and desktop-1280. The tests verify R0 metadata, order and Groups, 81.997-inch precision, 53.04 gross SF, Cancel, and draft persistence on reload in the isolated browser.

**Authenticated staging gate passed December 7.** The owner approved extending the existing free Gmail staging project with a separate disposable quote workspace. The preflight used real Supabase Auth and persistence with two time-limited synthetic identities and the actual candidate frontend bundles. It created one test draft with two persisted Areas, reopened it after a fresh login and reload, and confirmed that the second same-organization account could not read the draft or its Areas. Existing Gmail fixtures, credentials policies and production data were not used or changed. Fixture policies are not proof of unchanged production RLS; production authorization and customer-share code are untouched and were independently source-reviewed and unit-tested.

**CAD Dev runtime:** commit `3b04dd59cfdac76123b90de719446168711e2f7e`, Cloudflare version `07acda39-fb57-43f3-a0d1-90f16bd0b0b0`, verified at the signed-in DEV workspace. Architecture/Worker check passed. Independent hosted Chrome reported one unrelated SLAB Height Enter focus case; the targeted local Chromium check passed all four display variants. Track the hosted-browser difference separately; do not claim the full remote suite was green. Verify exact SalesShop Cloudflare version and loaded SHA plus signed-in HOME/Quotes after release.

## Seam-aware direct transfer — v3 review

The SalesShop receiver accepts the previous v2 traffic and advertises a new
v3 init to CAD Dev. Only the matching sender sends the in-scope seam fields:
planned or cut, length/width axis, and the inch offset from the CAD-local
left/top. In a rectangular straight run, fragments are reassembled by CAD
into one full-size quote row; retaining seams does not change quantities or
gross square footage. Unknown, incomplete, and non-rectangular assemblies
still block direct quote transfer. Native file import remains unchanged and
warns that fabrication seams are not imported.

Seams appear in the transfer review and in a saved quote's Takeoffs →
Piece details. The existing private scope JSON keeps the original dimensions
so an edited quote cannot silently present CAD offsets as fresh measurements.
There is no customer-facing change, new charge, automatic quote delivery,
database migration, or production configuration change. Verify the paired
browser fixture on phone and desktop, normalized save/reopen and ownership;
run disposable authenticated preflight before any approved promotion.

## Next phases

| Phase | Workflow | Gate |
| --- | --- | --- |
| 2 | **Send to SalesShop** from CAD App; review all areas in SalesShop and add to a new or existing draft | Matched v2 review candidate. Full CAD App build and authenticated staging acceptance remain required. Preserve frozen Classic and App main cutover policy. |
| 3 | Persist a secure CAD project/revision association on the Deal/Quote, attach drawing PDF/thumbnail, **Review updated takeoffs** showing added/removed/changed rows | Identity-backed storage design, tenant authorization/RLS and negative-role tests; explicit owner review. Never silently modify sent or historical revisions. |
| 4 | Map sinks, cutouts, splashes, miter/edge lengths, material references and slab estimates | Real fabrication/quantity fixtures, catalog mapping and manual commercial review. CAD remains authoritative for geometry; SalesShop remains authoritative for pricing. |

Cloudflare green alone will not prove authenticated acceptance. After release,
open a disposable Draft, import a known multi-layout drawing, check exact
dimensions/qty/gross SF, change a layout unit count and check linked measured
pricing without double counting, save/reload, undo before further edits, verify
sent/other-owner views cannot import or change units, and check regular Quote
creation and HOME.
