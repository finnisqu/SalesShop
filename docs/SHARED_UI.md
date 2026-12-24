# Shared UI foundation

The first shared UI batch is limited to anchored popup positioning and command-menu keyboard intent. SalesShop's `src/ui-shared` is the canonical portable source; CAD Lite's `src/browser/shared-ui` contains a byte-identical, version-locked vendor snapshot. Both apps build independently, with no private registry, new service, or dependency on either app being online. Application-specific adapters own rendering, focus, storage, permissions, CAD commands, and business logic.

## Update workflow
1. Edit the canonical portable source only. Add behavior regression tests there.
2. Copy the exact portable files into the CAD snapshot and increment the shared lock version in both repositories with the new SHA-256 digests. Do not hand-edit the CAD copies.
3. Compare the two locks and files byte-for-byte before opening the paired review branches; the integrity test in each app rejects accidental changes without a lock update.
4. Run both app suites and real browser desktop/mobile flows. Release only the tested pair through each repository's existing release gates.
5. Record exact deployed commits and preserve independent rollback.

A shared primitive does not make all popovers command menus: record pickers and form disclosures retain their own semantics and focus behavior. CAD geometry and SalesShop record persistence are unaffected.

Future batches: search/create fields, tokens, modal and sheet surfaces, record pages, cards, tables, navigation, headings, forms, state feedback, file controls and a component gallery. Prefer existing portable code; do not introduce a private package or restructure repositories without an explicit architecture decision.
