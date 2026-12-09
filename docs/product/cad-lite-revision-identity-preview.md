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
