# CAD Lite handoff: compare saved drawing revisions before changing a quote

**Review only, December 9, 2026.** Based on SalesShop main `1ec3fc0` and CAD Lite App main `bc5cc85`. This adds a comparison function and synthetic contract tests only; it is not wired into the app, quote storage, sender/receiver, or hosting. See the [existing seam release](cad-lite-seam-transfer-release.md) for the live v3 contract.

## Finding

The sender constructs positional IDs such as `piece-1` and `area-1`; reorder/insert can change what those IDs refer to. The receiver validates the existing drawing ID and positional row IDs but does not retain them in a quote. Neither old positional IDs nor names establish identity across revisions. Never match a v2/v3 resend to a saved quote by those values. Existing v2/v3 payloads continue unchanged.

## First batch

The pure planner accepts only saved drawing lineage plus explicitly stable Layout and Piece membership, scoped to that drawing. It checks exact dimensions, area/group moves, layout quantity and seam reference data. It does not compare or alter pricing. Resending the same saved revision with the same measured data is a no-op. A newer revision produces a read-only added/changed/removed/unchanged list; an older or inconsistent same-number revision, unsupported source, duplicate membership, different drawing, or issued quote is blocked. Storage and UI adapters must require explicit confirmation before any write and keep a split/rejoined assembly as a proposed change, not infer matching fragments.

## Next batch and release gates

1. Paired versioned contract: have CAD export stable, namespaced IDs for the saved entry, Layout, Area, Group and the source Piece member set. Working drawings cannot reconcile a quote; Save a Copy uses a different saved-entry identity. Preserve v2/v3 strict schemas and the current origin checks.
2. Add private draft source metadata and a review UI only with privacy tests for PDFs/customer views and with an explicit policy for manually edited rows. Do not copy raw drawings, descriptions, customer data or prices. Do not mutate issued history or infer a quote price. Legacy/unlinked drafts keep their existing import workflow.
3. Exercise real sender → receiver on synthetic drawings after authorization: 81.997-inch top, layout quantity counted once, seam changes with no added area/charge, same revision resend, reorder, missing ID, multiple Areas, Save a Copy, draft compare, and issued quote protection. Later add a trade-supplied sink, field-cut opening, and pending supplier template as separate no-charge fixtures.
