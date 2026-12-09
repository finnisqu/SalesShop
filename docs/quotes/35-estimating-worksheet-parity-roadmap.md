# Quote Builder estimating parity roadmap

Date: 2026-12-07. Baseline: main `1ec3fc0f6b1103be550d6b6c00a40964b7a880c9`.

## Goal and boundaries

Replace the former spreadsheet estimating workflow (Amenities Template and Heritage Pineville) with one authoritative quote estimate, not additional disconnected calculators. Preserve simple Quick Quote, catalog pricing, deliberate manual overrides, CAD Lite hierarchy, draft undo/redo and frozen issued revisions. Private costs never become customer-visible. Historic inputs are regression fixtures, not current supplier prices or company defaults. Do not check in the customer's worksheets or identifiable bid records. Defer production scheduling, billing and broader CRM expansion until estimating parity.

## Current status

Phases 1–8 are implemented on the December worksheet review branch. [The 8B handoff](#phase-8b-cross-viewport-acceptance-and-release-handoff) separates the finished local checks from authenticated acceptance and production approval. Earlier verification notes below are historical.

## Milestones and gates

| Phase | Deliverables | Acceptance gate |
|---|---|---|
| 1A, quantity integrity | Atomically resize managed piece and fixture counts and their existing charges, including excluded/spec-only sinks. Recompute area fixture aggregates after direct managed-line edits. Validate every area before any write; keep manual charges and captured quantities fixed. | Upsize/downsize/reload, invalid/nonintegral quantities, unrelated areas, frozen revisions, exclusions, no duplicate charges. |
| 1B, measurement/quantity basis | Explicit inch/LF/SF and each conversion; distinguish per-job, per-unit and captured quantities. Offer explicit linked miter LF rate without altering existing IN lines; check rounding at boundaries, splash and cutout quantities. Define opt-in hardware/drilling counts so exclusions do not create charges. | Conversion regressions, independent quantities and totals, no price changes on reload or existing issued quotes; no ambiguous basis. |
| 2, material purchasing | Measured vs purchased SF, assumed vs resulting yield, effective material cost per usable SF, physical pools, variant/thickness, whole/fractional purchases, snapshot/date and overrides. | An anonymized slab with dimensions 130 x 65 in, cost $39/SF and measured SF 21.958333333 yields $104.22 effective material cost/SF, 37.42% resultant yield. Shared pools cost once. |
| 3, linked selling rates | Project/category margin assumptions, optional material/area overrides, derived per-material rates, editable draft preview with explicitly applied updates and manual/catalog/multiplier alternatives. | Baseline material/shop/install at 25% margin produces $164.9626818/SF and $3,630 with 22 billable SF and dollar roundup. Independent per-category margins and tax treatment; no unexplained repricing. |
| 4, project cost ledger | Defined cost categories and bases: SF, slab, each, LF, container, building, flat, percentage-of-cost. Transparent allocations and cost dependencies, validation (no circular references or duplicated costs), estimated vs confirmed values. | Shared cost splits sum to original total; changes recalculate only dependent entries; costs remain private and missing inputs stay unknown. |
| 5, sourcing alternatives | Assign supplier quotations and cost snapshots to purchasing pools/scope; domestic vs cut-to-size/freight/tariff scenarios reference same geometry. Selected scenario is explicit and frozen on issue. | Compare independently estimated sourcing methods and their price/margin without duplicating scope. Historical parity benchmarks approximately $368,898 vs $616,807 cost, $501,512 vs $904,955 unrounded sell; no assumption that old rates are current. |
| 6, multifamily | Keep Layout > Area > Group > Piece; add occurrence matrix by building and floor, per-layout count and pricing, variants, unit-level SF and currency rounding, consolidated quantities and building/floor rollups. | Anonymized fixture based on 3 buildings, 12 floors, 29 layouts (28 active), 241 units; 15,485.690972 measured SF; 241 kitchen/484 vanity sinks; $501,671 unit-rounded selling total using the historical example. Distinguish physical SF from billing. |
| 7, issue/reconcile | Derive customer presentation/rollups from same estimate; compare selected scenario, quote total, unit/floor/building quantities; missing/stale prices, exclusions, source snapshot, no double counts; preserve original and revision values. | Reconcile before issue: no omitted floor or hidden amount, accurate tax/rounding, public payload contains no private estimate. |
| 8, workflow consolidation | Progressive disclosure in existing Setup, Takeoffs, Estimate/Review and Contract; compact column groups, reusable defaults, no extra mandatory screen for small quotes. | Test residential, commercial and multifamily workflows on desktop/phone, navigation, keyboard edit, persistence, accessibility, actual operator review. |

## Batch 1A (historical)

- `changeLayoutQuantity` validates all affected piece and managed fixture counts as whole multiples of the previous layout quantity, with existing 1–1,000 row limits. Ambiguous/mismatched managed charges stop the operation with an Area-specific explanation.
- Rescale only existing managed sink charges and preserve IDs, rates, inclusion, specifications, exclusions and manual/captured charges. No creation of missing legacy fixture charge; the seller reviews those and other unlinked quantities.
- `withTakeoffSinkCounts` shares the scope-count derivation between managed sink edits and layout resizing.
- No database schema, auth, public quote format or issued history changes.

Future work: 1B before starting phase 2; add anonymized worksheet-derived fixtures incrementally. Code change gates: focused tests, build, broad tests, browser regression, explicit release review if needed, verify actual Cloudflare/runtime separately from the Git push. Update this document after each accepted phase.

### Batch 1A verification

- Focused tests: 60 passed across six files (hierarchy, sink and piece takeoffs, exclusion, area cost, rounding).
- Full suite: 2,406 tests passed across 425 files.
- Production build: TypeScript, all build gates (1,363 tests) and Vite passed.
- Store regression verifies persisted managed fixture quantities, one undo entry, undo/redo, project price rounding and rejected out-of-range managed charge edits.
- Browser regression added for imported repeat layout, priced and specification-only fixtures, actual layout editor resize and reload, desktop and phone. Execution blocked before navigation: local Chromium launcher points to a missing browser binary. Browser/production acceptance remains outstanding.
- Release status: review candidate only; no production publication intended in this batch.

### Phase 1B progress

- Draft Area charge menus offer **Mitered edge · LF** alongside the existing inch-based option. Both follow the same selected, included miter edges. The menu prevents a second live miter charge for the Area in either unit.
- Linear feet are calculated from total billable inches before rounding to two decimals. Existing inch-based quantities and rates keep their original basis. Detaching measured takeoffs captures the most recent quantity in the chosen unit.
- Verification for the miter LF change included all 2,407 unit tests and the production build. Desktop and phone Playwright checks were blocked before navigation by a missing Chromium executable. Production deployment and authenticated acceptance are pending.


### Phase 1B quantity basis and fixture work

- Piece and sink details expose **Per job** and **Per unit** in repeated layouts. The worksheet displays total job quantities. Changing basis preserves the existing total, and changing the layout size scales per-unit rows and leaves fixed job quantities in place. A legacy row with no explicit basis retains the prior whole-multiple rule. Moving a per-unit row to a different layout keeps its total as a per-job quantity.
- Sink details can count cutouts, selected faucet drilling positions and hardware per sink. Counts alone do not create charges. The Area charge menu adds an explicit quantity-rate line in eaches, which follows eligible fixture counts and excludes struck-through sinks. Unlinked captured charges remain fixed.
- Splash regression covers inch-to-LF rounding after totaling, exclusion, independent material height and the existing SF rounding selection. Existing selling SF rounding rules are preserved.

### Phase 2 material purchasing review

- Private **Pricing Review → Saved area costs → Material purchasing** shows purchased SF, assumed yield, measured SF as a percentage of purchased SF, and material cost per measured SF. A pooled Area reports its allocated portion of the pool’s SF and cost.
- The 130 × 65 in worksheet fixture at $39/SF yields 58.68 purchased SF, 37.42% resulting yield and $104.22 effective material cost per measured SF. Fractional purchases and pooled SF reconciliation are covered. This view reuses existing purchase inputs and makes no selling price edits.
- Material purchasing also displays the captured supplier, variant, thickness, format, purchase option and supplier price effective date. Missing dates remain unknown, and older prices use the existing review indicator.
- Area costs and automatic pools now share the captured size, buying rate and yield inputs. A matching slab priced by the supplier in $/SF enters one physical pool at the derived per-slab cost. Different thicknesses and purchase choices stay separate. Manual whole or fractional purchase counts keep the Area outside automatic pools, and clearing the override allows it to rejoin.
- A regression checks pooled purchasing, different thicknesses, a saved fractional override, reload and override removal. Browser acceptance remains open. Phase 3 can next use these purchasing estimates for linked selling-rate previews with explicit Apply.

- Verification: the production build and all 2,410 unit tests passed. Browser and production acceptance remain open.

- Supplier purchasing verification passed the production build and all 2,411 unit tests.

### Phase 3 countertop rate preview

- **Pricing Review → Saved area costs → Derive countertop selling rate** uses the Area's saved material, fabrication and installation costs per measured SF. The preview starts with the Area's saved margin target or 30%. Editing the target in the preview does not write a preference.
- The preview prices the existing countertop line's billable SF and shows the updated quote total with existing dollar rounding. The Area must already use SF pricing. Incomplete saved costs and invalid shared pools block Apply.
- Apply saves only the selected draft countertop rate as one undoable change, with existing quote rounding reconciled. Recorded tax, other charges, cost snapshots and quantity links are preserved. Catalog and multiplier options remain available through the existing pricing controls.
- The worksheet test verifies approximately $164.9627/SF at 25% margin and a $3,630 rounded total for 22 billable SF.

- Verification passed the production build and all 2,414 unit tests. Browser acceptance remains open.


### Phase 3 quote-wide rate preview

- **Pricing Review → Saved area costs → Derive rates for multiple Areas** compares current and proposed countertop rates for all Areas. The quote-wide preview defaults to 30% for Areas without a saved target. Optional material, fabrication and installation percentages override the base margin for their respective costs. These percentages are preview inputs and are not stored as quote preferences.
- Choose the affected Areas and review the combined quote total before applying. Rates are derived from one snapshot of the saved estimate, and existing price rounding reconciles after the batch. Recorded tax and unselected lines are retained. A stale write or an invalid selection cannot partially apply.
- The batch is one Undo action. Existing per-Area pricing and catalog, fixed and multiplier workflows remain available. Future Phase 3 work includes durable margin presets or material-specific defaults if needed. The roadmap’s next phase is the project cost ledger.

- Verification passed the production build and all 2,417 unit tests. Browser and production acceptance remain open.

### Phase 4 project cost ledger

- **Pricing Review → Saved area costs → Project cost ledger** creates and edits quote-wide freight, tariff, handling, equipment, overhead and other costs. Enter a flat amount or a manual quantity and cost per square foot, slab, each, linear foot, container or building. Mark a cost estimated or confirmed. Confirmation requires the applicable quantity and amount.
- Ledger entries use existing private quote lines and feed the General cost subtotal and the quote's existing profitability estimate once. Missing inputs remain unknown, and each draft edit or removal is undoable. Customer receipts and selling totals exclude these expenses. Existing General cost edits remain available for other lines.
- Regression coverage verifies the existing normalized metadata format round trip, margin and receipt reconciliation, unknown cost handling, and an edit from per-unit to flat without creating a second expense.

- Verification passed the production build and all 2,419 unit tests. Browser and production acceptance remain open.


### Phase 4 linked costs and Area allocations

- **Project cost ledger** supports a rate per measured project SF and a percentage of measured material buying. These use measured takeoff SF and the same purchasing estimate as Pricing Review, including a shared pool’s buying cost once. Percentage costs never include the ledger itself.
- Linked costs stay estimated and recalculate from their upstream inputs. Incomplete geometry leaves both bases unknown. Missing buying costs or invalid pools leave the material basis unknown. A missing rate leaves only that cost unknown.
- **Allocation by measured SF** displays the Area shares of the known ledger subtotal, reconciled to cents. This is a breakdown of the existing project expense and does not post extra Area costs or change selling prices.
- Automated acceptance covers upstream quantity and buying changes, missing inputs, normalized quote reload, and cent reconciliation. The follow-up below completes the remaining Phase 4 implementation.

- Verification passed the production build and all 2,421 unit tests. Browser and production acceptance remain open.


### Phase 4 completion and verification

- The ledger supports manual flat and per-unit costs, linked measured SF, purchased slab units, billable backsplash LF, included takeoff sinks, and percentages of material buying, fabrication plus installation, or selected upstream ledger costs. Container and building counts remain manual inputs. A ledger percentage may depend on upstream expenses but cannot reference itself or another ledger percentage. Missing upstream costs keep the result unknown.
- Each expense can stay in General, split among selected Areas by measured SF, or split among selected Areas by custom positive weights. The private estimate transfers each valid share from General into the assigned Area's known cost and margin. Allocation rounds to cents and reconciles to the original expense. Invalid destinations leave known costs in General and raise a review finding. Customer totals and receipts remain unchanged.
- Quote duplication remaps cost dependencies and allocation Area IDs. Automated regressions cover linked quantities, invalid and deleted dependencies, custom weights, selected-Area SF allocation, incomplete costs, quote copying, and metadata round trips.
- Implementation is ready on the review branch. Authenticated browser acceptance and production deployment remain open. Phase 5 compares sourcing alternatives against the same takeoff.

- Verification passed the production build and all 2,425 unit tests. Local browser verification is blocked by the missing Playwright Chromium executable.

### Phase 5 sourcing alternatives

- **Pricing Review → Costs & margin → Sourcing alternatives** compares the original estimate with saved domestic slab, cut-to-size, and other options. Each option partitions the same measured takeoff into supplier offers. An offer records supplier, quote reference, effective price date, covered Areas, material cost per purchased slab, measured SF, or fixed lot, optional fabrication rate, freight, and an entered tariff percentage on supplier material. Slab offers can round up from usable SF or use a deliberate fractional purchase quantity that covers the measured scope.
- Comparison shows landed cost, margin at the current selling price, and target selling price before tax. Applying an option saves the selected private buying costs without repricing customer lines, and supports a single Undo. Applied freight and tariff replace the private costs on existing categorized freight and tariff lines. Their customer charges remain intact. The original estimate and supplier options are retained for comparison or restoration.
- The selected offer and Area cost allocations are captured in the issued revision. Geometry changes require an explicit refresh or return to the original estimate before issue. A copied quote retains supplier options with remapped Areas and requires a fresh selection. Supplier pricing and options stay out of customer receipts.
- Regression coverage includes whole-slab pooling, cut-to-size and mixed offers, material and landed costs counted once, incomplete or overlapping scopes, quote refresh and frozen revisions, cloud metadata, and copying. An anonymized synthetic fixture reconciles to the roadmap's historical benchmark totals of $368,898 and $616,807 cost and $501,512 and $904,955 target sell. Those totals are acceptance targets, and the fixture's component rates are synthetic.
- Phase 6 proceeds with the building and floor occurrence matrix. Authenticated browser acceptance and production deployment remain open.

- Verification passed the production build and all 2,431 unit tests. Local browser verification remains blocked by the missing Playwright Chromium executable.

### Phase 6 building and floor occurrences

- In **Takeoffs → Building and floor**, assign an existing layout to distinct building/floor pairs and optionally name its variant. Saving a changed total updates repeat geometry and linked quantities through the existing atomic resize workflow. Redistributing the same unit count keeps prices and quantities intact. Removing all assignments preserves the layout count.
- **Pricing Review → Costs & margin → Multifamily rollup** shows which layouts occur on each floor, consolidated building and floor quantities, and their share of saved repeat selling amounts. The view keeps fixed and per-job work in the unassigned subtotal, shows selling outside layouts, and reconciles floor selling shares to cents.
- Preview per-unit selling with optional whole-SF and whole-dollar rounding. Measured SF stays separate from billing. This phase's rounding preview does not write selling prices or change customer documents.
- The synthetic regression quotes 28 of 29 reference plans across 3 buildings and 12 floors, yielding 241 units, 15,485.690972 measured SF, 241 kitchen sinks, 484 vanity sinks (including two synthetic fixed vanities), and a $501,671 unit-rounded quote preview. Fixtures check immutable revisions, reload, floor reassignment, resizing, and nonrepeat costs.
- Phase 7 will reconcile the selected billing treatment and the published quote. Browser acceptance and production deployment remain open.

- Verification passed the production build and all 2,435 unit tests. Local browser verification remains blocked by the missing Playwright Chromium executable.

## Phase 5–6 browser acceptance and handoff (December 8, 2026)

- Local Chrome covered synthetic CAD import/undo, priced and specification-only sink quantity scaling, explicit layouts and areas, bulk materials, and saving baseline costs without changing selling prices. On phones, sink selling is verified in the row’s More options sheet instead of looking for a hidden desktop cell. Piece group and quantity editors now have separate React keys so opening a detail sheet does not produce duplicate-key warnings.
- New sourcing browser acceptance saves a dated fixed-lot offer, checks quoted material, freight and tariff, applies it without changing customer selling, then changes takeoff geometry and verifies the stale-option warning and recovery through the original estimate.
- New multifamily browser acceptance assigns a layout to two buildings, changes the linked unit total, moves an assignment without changing charge rows or selling, reloads, verifies actual rollup rows, and checks that rounding is only a preview.
- Local browser runs use invented data and no Supabase session or production writes. Use the standard Playwright configuration with `SALES_SHOP_CHROME_PATH` pointing to an installed Chromium or Chrome executable if Playwright’s bundled browser is unavailable. Test `phone-390` and `desktop-1280`; retain the ordinary bundled-browser default in hosted jobs.
- Next: reconcile Phase 7’s selected billing treatment with the actual issued customer total and immutable revisions. Recheck this browser coverage on the merged review candidate. Authenticated acceptance and production deployment are separate gates.

- Contract Review browser baseline (desktop 1440): approve and issue a synthetic $400 customer quote, then edit its replacement draft to $550. The historical customer document still shows the original title and $400, excludes private notes/cost, and matches the persisted frozen snapshot. This verifies current issue behavior before Phase 7 integration; it does not establish Phase 7 as complete.

- Sourcing-to-Contract cross-check (Chrome phone 390 and desktop 1280): the original synthetic $528 contract matched the saved price. After geometry increased the price to $616, a stale supplier option blocked approval and issuing. Restoring the original estimate or reviewing and applying the supplier option preserved selling; after acknowledgment the issued preview, reloaded document, and actual Chromium PDF all showed $616 without the supplier, quote reference, or private material, freight and tariff amounts. All 2,435 unit tests and the build remain green. This is a test-only handoff for Phase 7, not the new billing-treatment feature or production acceptance.

## Phase 7A: reconcile the multifamily preview to the cent

- With both rounding options off, the preview reuses the exact saved repeat charges rather than multiplying a rounded display average. A $100.01 three-unit charge is not silently turned into $100.02. One-time and unassigned charges stay in the saved total and are not multiplied.
- Pricing Review shows the saved total, preview total, and difference together. Rounding remains a preview: switching either option does not affect quote lines, customer documents, historical snapshots, or issued quotes.
- Phase 7B will add an explicit editable-draft Apply/Remove action with the exact before and after totals and a stale-basis check. Reuse the existing quote-line/persistence and privacy mechanisms where possible; do not combine project and per-unit adjustments accidentally. Phase 7C will verify issue, PDF, frozen revisions and repricing after scope changes. Phase 8 can then consolidate the workflow and validate phone/desktop use. Keep the feature on review pending separate production approval.

### Phase 7B: explicitly apply per-unit billing to a draft

- Pricing Review → Costs & margin → Multifamily rollup separates the unchanged saved total from the preview. **Apply per-unit billing** adds one clearly named selling adjustment, without editing measured quantities, original selling rates, one-time charges, or costs. Remove from the same panel and undo the latest change there.
- Existing project or Area price rounding must be removed before applying per-unit billing. Later edits that change the calculation make the adjustment stale: the draft keeps its last explicitly accepted amount, but Contract Review blocks issuance until the estimator reapplies or removes it. Draft copies omit the adjustment so they can select their own treatment.
- The choice uses the existing private line reference, without changes to schema or authentication. Customer projections preserve the selling adjustment and total but omit its calculation metadata. Phase 7C still needs a direct issued-quote/PDF/revision check for the selected treatment. Authenticated cloud persistence and production release are separate gates.

### Phase 7C: issuing, PDF, tax and revision reconciliation

- Real Chromium at phone and desktop sizes applied a per-unit billing choice, explicitly approved and issued a synthetic $129.53 quote, reloaded it, and rendered the actual PDF with the same total, the adjustment, and an existing tax line. Internal notes and rounding metadata never appeared in customer output. No document was sent.
- The $129.53 issued document remained frozen after creating a new draft and removing the option to return to $127.54. Invalid floor allocations fail closed; synthetic tests verify missing and duplicate occurrences do not change a quote.
- Next: Phase 8 progressively disclose advanced estimating in the existing quote workflow. No production release or authenticated cloud acceptance is implied by the local browser gate.

## Phase 8A: everyday work first in Pricing Review

- Costs & margin puts quote totals and baseline costs first, then material/slab totals and editable Area costs. Project cost ledger details and batch rate suggestions follow the Area cards. No extra required screen or hidden edit step for a simple estimate.
- Optional jump buttons move keyboard focus and scroll to Quote totals, Materials & slabs, Area costs, or Estimating tools. Supplier comparison and multifamily billing stay in the same Pricing Review step under Estimating tools, with a direct shortcut when an applied choice needs review.
- This layout-only batch does not apply prices, change quote math, create records or change issue permissions. Next: test complete small and multifamily paths, accessibility and persistence on desktop and phone. Do not release until authorized.

## Phase 8B: cross-viewport acceptance and release handoff

- Local Chromium covers the quick residential estimate, commercially sourced materials, and a repeated multifamily quote. At 320, 390, 1280 and 1440 CSS pixels, test that production cost and material/slab totals stay reachable, cost jumps do not cause horizontal page overflow, and keyboard activation lands focus on the target. Phone jumps have a 44-pixel minimum target.
- Baseline and Area-cost edits persist locally without repricing; bulk material and quote-column settings retain their undo or persistence behavior. A linked miter charge can't be duplicated by choosing the other unit. Multi-floor billing and surcharge decisions are explicit, with reapproval after stale pricing. Printed PDFs omit supplier/internal data, and an issued customer snapshot stays unchanged after a draft edit.
- Ready for release review, not production. Use an authorized, isolated authenticated workflow to verify saving costs and per-unit selection across sessions, issue a **synthetic** quote without sending it, compare the preview and PDF including tax, and verify that re-opening the issued revision does not expose private costs. Do not use customer records as fixtures, create paid staging, or apply database/auth changes for this batch.
- Before any separately approved production deployment, recheck the current main and review refs, capture the exact prior Cloudflare deployment, and confirm the intended quote-only diff. After deployment, match the Cloudflare commit to the loaded app build and check sign-in, Quotes and Pricing Review. Roll back to the captured deployment if these checks fail.

### Reconciled multifamily billing follow-up

- Keep the staged candidate's single applied quote-wide adjustment and private metadata. The parallel work's independent per-layout billing engine, automatic stacked rounding, and second persisted representation do not ship here.
- Keep the managed adjustment out of generic move, bulk and duplicate tools. Check that the sanitized receipt total matches the saved draft before issue. The floor table clearly excludes the quote-wide adjustment; the saved surcharge is labeled separately rather than redistributed or counted twice.
- This is a separate follow-up review. Prior authenticated staging evidence applies only to the original combined candidate; do not release or change production until the actual new candidate has passed its acceptance gates.
