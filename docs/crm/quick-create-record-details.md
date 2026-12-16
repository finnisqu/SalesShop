# Quick Create record details (December 16, 2026)

Starting point and rollback source: `7547aa30ebe68884cc379ddb253fb411fa5b2f4f` (last known Cloudflare Worker version `b467c2b5`).

The global Quick Create and contextual New Related Record sheets share the same optional fields as Log Activity: bid date, pipeline, and next action for Deals; role, email, and phone for People; relationship and alternate name for Accounts. Nothing new is required. Back/close resets unsaved details, but collapsing does not. Existing Account details are never overwritten via creation. Existing contextual association logic, CRM permissions and duplicate recovery remain in place. No migration or infrastructure changes.

Release checks: `npm test`, `npm run build`, and Playwright's `quick-create-details`, `activity-inline-more-details`, and `activity-inline-company-field` specs on desktop, tablet, and phone. Verify the exact Cloudflare Worker version and signed-in Quick Create panel without saving a live record. Local synthetic test records must not reach production.
