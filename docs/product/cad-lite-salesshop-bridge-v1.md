# CAD Lite ↔ SalesShop bridge — December 7, 2026

## Goal and release status

The user resumed P5 because drafting-to-quoting is now a daily friction
point. Geometry should have one owner (CAD Lite); quote material, labor,
charges, margins, customer ownership, revision, and delivery remain in
SalesShop. The immediate solution must work without waiting for the CAD
App parity cutover.

SalesShop hierarchy candidate base: `5879f1faf1895d9bdac69e223eec3824d029f17e`.
Classic read-only reference: `finnisqu/CAD-Lite` at frozen v1.5.99
`77728eed327f144b0b1c5d4b9562747d8d62074e`.
App serializer references: stable `main` `95e4c366d7bd60c339c6c8114837eb9676218b07`
and `dev` `f611c9e3a9f03704a2bf4bdfcf7002a66019e087`.
Neither CAD repository, its hosting nor its authentication is changed.

**Status: hierarchy review candidate; not published to main.** This introduces a
new commercial quote-editing workflow. Under SalesShop AGENTS.md, obtain
the owner's explicit review before main/Cloudflare release and authenticated
acceptance. Never use production customer data for automated testing.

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

## Next phases

| Phase | Workflow | Gate |
| --- | --- | --- |
| 2 | **Send to SalesShop** from CAD App; **Open CAD Lite** from SalesShop; one-action transfer and optional multi-area mapping without manually saving files | Confirm user's daily CAD version. Preserve frozen Classic and App main cutover policy. Use exact origin and user-mediated transfer with strict version validation. Do not expose private quote IDs/data or session secrets in a URL; never weaken auth. |
| 3 | Persist a secure CAD project/revision association on the Deal/Quote, attach drawing PDF/thumbnail, **Review updated takeoffs** showing added/removed/changed rows | Identity-backed storage design, tenant authorization/RLS and negative-role tests; explicit owner review. Never silently modify sent or historical revisions. |
| 4 | Map sinks, cutouts, splashes, miter/edge lengths, material references and slab estimates | Real fabrication/quantity fixtures, catalog mapping and manual commercial review. CAD remains authoritative for geometry; SalesShop remains authoritative for pricing. |

Cloudflare green alone will not prove authenticated acceptance. After release,
open a disposable Draft, import a known multi-layout drawing, check exact
dimensions/qty/gross SF, change a layout unit count and check linked measured
pricing without double counting, save/reload, undo before further edits, verify
sent/other-owner views cannot import or change units, and check regular Quote
creation and HOME.
