# Inline related-record creation in SalesShop forms

The shared Company, Person and Deal editor aligns fields and uses the standard
secondary Cancel and primary Create & link buttons. It is reused by Log Activity
(including Log & complete Task), Activity editing and the Task editor. Switching
types resets the inline fields and focuses the new name; cancel returns focus to
the initiating button without submitting the parent form.

Record pickers in compact forms opt into an anchored top-layer popover: it
doesn't reflow or get clipped by the parent sheet. Position uses the visible
viewport and Escape or an outside click closes the picker without closing the
form. Default inline uses outside those forms remain unchanged. No change to
record creation/linking, draft recovery, cloud permissions, or schema.

Verify with `npm run build`, `npm test`, and Playwright
`e2e/activity-inline-create-popover.pw.ts` on desktop-1280, phone-390 and
phone-320. Browser QA uses synthetic local records, not real customer data.
