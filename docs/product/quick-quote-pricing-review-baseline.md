# Quick Quote pricing review: baseline estimates, costs, and slabs

Open **Pricing Review → Costs & margin**. **Preview baseline** fills missing
shop and installation costs in the private what-if calculation. It starts
with the requested $14.50/SF and $5.00/SF and can be adjusted. **Save missing
costs** writes only blanks on the selected draft, in one undoable operation.
Existing totals and rates, including deliberately entered zero, win. Pricing
scenarios and target gross margin do not write the quote's selling prices.

The material table shows measured SF and estimated slabs to buy by material
and purchasing variant. Shared purchases are counted once. Incomplete slab
data and non-slab formats are labeled rather than coerced to zero.

**Saved area costs** shows what the estimate includes or lacks. **Edit costs**
opens on the row, with production rates, per-area material buying overrides,
slab inputs, charged sink costs and other private work costs. General charges
also have an inline cost editor. Existing customer prices, quantities and
inclusion are unchanged. A blank override falls back to a valid catalog or
per-SF cost; genuinely missing items stay unknown and continue to block any
misleading gross-margin claim.

The calculations and writes use existing Scope JSON and private quote lines.
No schema, sharing, ownership rule, catalog default, customer pricing, or
historical quote changes. Release gates: focused calculations, mobile and
desktop reviews, disposable authenticated persistence and owner isolation,
explicit production approval and exact Cloudflare verification.
