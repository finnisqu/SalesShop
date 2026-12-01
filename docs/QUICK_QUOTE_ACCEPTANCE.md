# Quick Quote acceptance checklist

Scope: Quick Quote only (not Builder Rate Schedules or Plan Pricing). The guided stages remain Deal Details → Build Quote → Pricing Review → Contract Review. Treat build, pricing parity, persistence, preview and printing as release gates.

## Automated verification

From the repository root:

```sh
bun install --frozen-lockfile
npm run build
npm run test
```

The `build` script runs TypeScript checking, targeted hardening, Quick Quote, record and Gmail regressions, and then Vite. Any failed stage stops the build. Cloudflare Workers Git integration independently publishes production; manual GitHub CI uses the committed Bun lock. **Dependency reproducibility:** the December 1, 2026 audit generated `bun.lock` with Bun 1.4.4 and validated a clean frozen install and full build. Use the same frozen install for local and manual CI checks. Cloudflare's existing automatic dependency-install settings remain unchanged; verify the deployment log and configure strict frozen production installation separately if desired. New targeted tests:

```sh
npm run test:quick-quote
```

Do not claim a release is verified until the current commit passes. Source inspection and successful dependency installation are **not** a substitute for passing build/tests.

## Keyboard and direct edit acceptance (desktop)

- Areas: click the Area name, billable SF and single selling totals; edit and commit on blur. Verify no accidental line is added.
- Focus a supported cell and press **Enter** to edit. Inside the editor **Enter** commits and advances down (when a lower editable cell exists).
- **Tab** / **Shift+Tab** move to the next / prior editable cell. **Arrow keys** move through display cells and skip read-only calculated cells.
- Once editing, arrow keys move the text cursor; they must not change cells or page tabs.
- Focus a display cell and press Ctrl+C (or Cmd+C) to copy its visible value; text inputs keep native copy behavior. Type digits to replace a focused numeric cell, or paste a **single value** with Ctrl+V; invalid numbers must not be committed. Names permit pasted text.
- **Escape** restores the original value instead of saving a partial edit.
- The keyboard must never trigger Delete, Strike out, or an approval action just by traversing cells.
- Repeat on Takeoffs: piece name, length/width/quantity; sink name/quantity/price; extra charge/price; splash height.
- Mobile/touch still opens the same fields by tap; scrolling horizontally must not edit values.

## Floating bulk actions and reorder-only mode

- Phone and desktop: selecting any Area or Takeoff checkbox must show a horizontal, icon-centric floating action strip, never add a toolbar row or shift the table headers. Verify action tooltips/accessible names, horizontal overflow, and clearing selections.
- Areas: bulk duplicate, itemize, lump sum, hide/show, SF-rate edit and delete. Numeric SF-rate edits are permitted only for existing live-SF Areas; a failed mixed selection must leave every rate unchanged. Deleting multiple Areas must be one Undo operation.
- Takeoffs: bulk duplicate, strike through, restore, move, and delete. Splash duplication still explicitly includes its parent piece; never detach managed sink or live-SF charges.
- From the persistent tab-adjacent More menu in either Areas or Takeoffs, enter **Reorder rows**. Checkboxes must become grab handles and ordinary inputs, prices, item pickers and contract controls must be unavailable.
- Drag on a 390px iPhone and on desktop using the grab handle; test moving the first item to the last position. Also test keyboard focus plus Up/Down/Home/End, the attached splash moving with its parent, and General charge ordering.
- **Done** commits the entire session in a single Undo; **Cancel** or Escape leaves the original sequence unchanged. No amount, geometry, material identity, price mode or contract selection changes due to reordering.
- Open Calculator for two compatible Catalog Areas: they should auto-share buying slabs. The Shared slab buying disclosure permits review and manual compatible-pool override without automatically repricing customer selling totals.

## Pricing parity scenario

Use a fresh 2-Area Quick Quote:

1. Kitchen: 73 × 36 island and 120 × 25.5 perimeter, plus a 120 × 4 backsplash.
2. Bathroom: 68 × 22.5 vanity and 68 × 4 backsplash.
3. Select a material and an SF selling rate. Compare measured SF and billed SF, including rounded-billing modes. Physical costs must remain based on measured SF.
4. Add 3218 kitchen sink × 1 and 1813 vanity sink × 2. Confirm sink totals occur once, not again as Specialty.
5. Add a $90 freight charge under General and a per-Area specialty line.
6. Every time, verify **sum of Area totals + General = quote total = Pricing Review total = customer preview total**.
7. Strike out a splash, a sink and a piece separately. No measurement is deleted; no excluded selling line is charged. Restore each and verify original selections.
8. Confirm a manual selling price is not silently recalculated when geometry is excluded. Pricing Review should require the exclusion decision to be acknowledged.
9. Undo, redo, bulk move, bulk delete, then undo. Check totals after every action.

## Duplicate Areas and Takeoffs (desktop release pass)

- In Areas, hover or focus the Area name; use ⧉ to duplicate that Area next to the original, preserving material selection, measured pieces, sinks, specialty charges and current selling prices. Confirm the original keeps its own IDs.
- Open an Area settings panel and use **Duplicate this Area**. Verify it creates the same result without transferring charges to General.
- Select two Areas with checkboxes and choose **Duplicate** from the existing header. Confirm both copies appear and one Undo restores the original state.
- In Takeoffs, use the per-row ⧉ action on a piece, sink, manual charge and General fee. Verify the new row's pricing and measurements are independent of the source.
- Select a mixed set of rows and choose the header's **Duplicate** action; one Undo should remove all new rows together. Selecting a piece plus its splash must produce only one new parent piece.
- Duplicating a splash by itself must warn that the parent measured piece is copied as well; cancel should make no changes.
- Verify managed live-SF material lines and sink-managed price lines cannot be cloned as ordinary manual charges.
- Check **sum of Area totals + General = quote total** after every duplicate, and ensure existing exclusions/strikeouts are retained.
- Test a quote reload after duplicating, followed by Undo/Redo before and after a save. No duplicate sink charge or stale line ID should appear.
- Desktop first: confirm row action icons don't overlap when the table scrolls horizontally. Plan a dedicated narrow-screen/touch acceptance pass next.

## Phone acceptance: mobile Quick Quote

Test on iPhone Safari at a normal portrait viewport (~390 CSS px), then at 320px, landscape and at least one dark theme.

- Open an empty Quick Quote. The Add an Area call to action should be visible, and the General line should not require horizontal table scrolling.
- Add a Kitchen, select a material, edit manual SF and selling price. All Area fields—including total—must be readable without sideways scrolling. Confirm the original edit drawer remains reachable and the iPhone does not zoom unexpectedly on numeric entry.
- Open Takeoffs, add a piece, edit name/count/length/width, add a sink and charge, then duplicate the piece and sink. Check each compact row's Contract and Edit/Duplicate/Delete actions without horizontal scrolling.
- Select one or more Areas and Takeoffs rows. The bulk toolbar stays in the header as a compact button grid, not a tall vertical stack. One Undo reverses a grouped duplicate.
- The quote footer must show the full Back and next-stage button text and remain reachable when the keyboard opens. No floating Undo/Redo/More cluster should cover editing cells or review actions.
- Verify Undo, Redo and document More are in the quote's header. Open the More menu and ensure it appears above the quote identity and is scrollable/tappable.
- In Pricing Review, the oversized intro header and duplicate Back control must be absent. The three pricing sections use the same docked bottom Previous/Next bar as the main quote steps; scrolling the table must not hide the navigation.
- Stage 1 must present a compact phone table (Area/material, SF, stone, total, and a sinks/specialty breakdown when applicable), including General, without horizontal clipping.
- Check the Costs & margin and Pricing questions stages; navigate Forward/Previous and open customer preview without inaccessible buttons.
- Open material, sink, charge, Area settings, private Calculator and advanced Area editors. On mobile they should slide up with a rounded top and a visible grab handle; their internal content scrolls independently, and a downward swipe on the header or Close dismisses them. Desktop side drawers stay unchanged.
- Open Copy Area. It must display as a reachable, theme-aware sheet with Cancel and Copy visible; iOS selection should not zoom the page. Open Saved layouts and scroll a long list with close and footer actions accessible.
- Check cloud-save feedback, reloading and pricing totals after editing; compare with the same quote on desktop. The customer-facing print document must remain unchanged.

## Catalog-guided pricing and reusable Areas

- Select a material with a captured supplier cost. Verify the company Level recommendation is visible inside the selling-price editor, including SF price and margin only when costs are complete.
- Check a material whose current Catalog cost differs from the quote snapshot. Show the stale-cost warning and keep the existing customer price unchanged.
- Select **Use suggested rate**. Confirm the saved SF rate and snapshot, then Undo; no suggestion is applied merely by opening or closing a panel.
- Test a material without a known cost and an above-threshold slab-priced material. No invented Level rate should appear.
- Click **Copy Area**, select a quote already visible to the salesperson, and copy one Area with selling prices unchecked. Geometry, material selections, sinks and charge descriptions should copy; customer charges must not be retained automatically.
- Repeat with the explicit **Carry over previous selling prices** choice, then review rates and margin before issuing.
- Copy **All Areas** in one operation, then Undo once. The original quote and all of its child IDs must remain untouched.
- Verify a salesperson cannot browse another salesperson's hidden quotes through this picker.

## Persistence and delivery

- Save in cloud. Reload same quote and compare names, measurements, linked rates, exclusions, material/SKU, sink prices and total.
- Review pricing and acknowledge any optional questions. Reopen a changed quote and verify decisions are not silently inherited.
- Open Contract Review. Inspect customer-facing descriptions, columns, notes, date and totals.
- Approve and then change a customer-facing value: prior approval must become invalid. Reapprove the new version.
- Print Preview, Print, and browser Save as PDF: no private costs, editor toolbar or internal notes; long tables paginate and do not clip. Test light/dark theme.
- Issue only after reviewing current revision. Issuing must not send an email automatically.
- Verify Pricing Schedule workflows are unchanged by Quick Quote improvements.

## Deployment gate

- Record Git commit SHA, Cloudflare Pages build status, TypeScript outcome, targeted Vitest test counts, and Vite build output.
- If any check cannot run (offline tooling, no browser or unavailable Cloudflare logs), record it as **not verified**, not as passed.
