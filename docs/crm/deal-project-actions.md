# Project Actions on a Deal

**Release:** approved for direct SalesShop production rollout on December 10. Replaces the need for a Gantt in the simple milestone workflow. The existing opt-in timeline beta is untouched. Verify the exact Cloudflare deployment independently of this document.

## Using the checklist

From a Deal, choose **Project Actions** next to Tasks. Start with a blank checklist, or add named groups:

- **Phase:** Order material and Material delivery.
- **Building:** Install countertops, Invoice customer, and Pay installer.
- **General:** Add any milestone individually, e.g. approve shop drawings or collect deposit.

Set a due date or notes on any item; no dates are guessed or imported. The next milestone is the earliest unfinished dated item, then the first unfinished undated item. Completion advances that display without rewriting the Deal's existing manual Next action, bid due date, or pipeline. Completed items can be shown and reopened. Removing a milestone needs confirmation and never deletes a linked Task.

**Add to Tasks** explicitly adds one personal Task with the deadline and Deal link. Checklist and Task completion are independent. Notes are not copied into the personal Task. Checking off Invoice customer or Pay installer only records a milestone; it does not invoice, pay, send, or notify anyone.

## Storage and verification

- Local development uses the existing loopback-only QC configuration and browser storage per synthetic Deal. The tab is enabled by default for this release. Setting the build-time `VITE_SALES_SHOP_PROJECT_ACTIONS=0` disables it.
- Signed-in mode uses a proposed separate checklist table with the same visibility as the underlying Deal and CRM-area permissions for edits. Lists are keyed by organization and Deal. Only the list document and its revision are updatable. Saves compare the loaded revision and must read back the acknowledged document; stale saves do not overwrite. An unreadable document is not treated as an empty list.
- The additive migration is `supabase/migrations/20261210183738_deal_project_action_lists.sql`. The disposable PostgreSQL check in `scripts/qc-deal-project-action-policy.mjs` uses synthetic roles mirroring the upstream Deal/read and CRM/write predicates. It is not proof of hosted Auth or of the exact deployed Supabase policy.
- No live Deals, existing Gantt records, quotes, bid Tasks, invoices, staging environment or production settings are changed by the review branch.

## Release gate

1. With explicit staging authorization, promote the reviewed SQL through the migration workflow and apply only to an approved isolated SalesShop staging database with synthetic Deals. Verify the real policies, existing roles and Data API table exposure; no production fallback credentials.
2. Configure `VITE_SALES_SHOP_PROJECT_ACTIONS=1` for the isolated test build only. Verify editor save/reload on a second session, viewer read-only access, shared visibility for an authorized teammate and isolation from outsiders, revoked membership, duplicate promotion and a stale two-session edit. Check both desktop and phone, unchanged Quotes/PDF, and that there are no external side effects.
3. Obtain separate production approval and capture known-good Cloudflare version. Run the approved migration before enabling the app flag. Verify the exact Cloudflare deployment and owner smoke check. For rollback, disable the feature or restore the known-good bundle without dropping checklist records. Never seed Jamestown from the old schedule automatically.

## December 10 staging preflight (historical)

The approved Sales Shop Staging project's catalog was checked read-only. It is still serving a previous isolated CAD/quote fixture. Its Deal visibility policy serves that fixture, and the production CRM permission helper and its private schema are absent. The Project Actions table is absent. Applying the checklist SQL to that database as it stands would not exercise the permissions SalesShop uses. Do not replace the existing policies, authenticate as a previous fixture user, or treat this preflight as staging acceptance.

The enhanced disposable PostgreSQL test `scripts/qc-deal-project-action-canonical-roles.mjs` loads the exact SalesShop membership and permission helper definitions from the repository. It passed the owner/admin/project-manager write cases, viewer and estimator read-only cases, other-organization isolation including matching Deal IDs, revoked membership, anonymous denial, and stale edits. The JWT subjects were simulated; hosted sign-in, the real API, and second-session persistence still need acceptance.

The owner subsequently approved a direct production rollout and explicitly waived the staging test for this release. The production database prerequisites and existing Deal policies were verified before applying the separate checklist table. Migration receipt: `20261210183738`. Row-level security, the three authenticated policies, no anonymous read or unauthenticated writes, and zero starting checklist rows were confirmed after migration. The prior staging fixture remained untouched. The rollback target before release was Worker version `9fc0b788`, Git commit `75b4d54`. Roll back the bundle without dropping the new table or its records.
