> **December 24 — Shared UI family 1, popup standardization (local candidate, not live):** [Portable UI source contract](docs/SHARED_UI.md) on baseline `aa93b416`. SalesShop retains exact related-record placement, opts Record Actions into keyboard command semantics, and fixes the existing desktop overlap above personal record tabs. CAD uses the same portable kernels in its own candidate. Paired release checks, exact Cloudflare commit and signed-in live receipts remain required; no deployment claimed here. Next family: Search / Select / Create New fields after popup acceptance.

> **December 21 — Quick Quote upgraded edge profiles (review, not live):** [Upgraded edge profile charge](docs/product/quick-quote-upgraded-edge.md) defaults to $6/LF, with editable selling rate, opt-in countertop edge selections and a manual LF option. Linked lengths follow geometry and exclusions; no automatic changes to existing quotes or schema. Local build/unit verification completed; browser and authenticated acceptance pending.

> **December 10 — Email to milestones, Bid Due, and Home milestones (review, not live):** [Three review-first workflows](docs/product/email-project-workflow-dec10.md) use existing Deal, checklist, and Task permissions. Gmail remains read-only.

> **December 10 — Gmail inbox (live):** Cloudflare version `e2ab3235` serves SalesShop commit `6fc81b9`. Signed-in verification loaded 50 conversations without reconnecting; Inbox, Sent, Unread, Refresh, Previous/Next, and optional diagnostics are available.

> **December 10 — Deal Project Actions (production release approved):** [Phase and building checklists](docs/crm/deal-project-actions.md) with deadlines, notes, next milestone and opt-in personal Tasks. The additive storage migration was installed before enabling the tab; verify the exact Cloudflare release. No existing Deal records were changed.

> **December 7 — Quick Quote Pricing Review (review):** [Production baseline, editable costs, and material/slab totals](docs/product/quick-quote-pricing-review-baseline.md) in one private review step. Preserve selling prices and make unknowns visible.

> **December 7 — Quick Quote Bulk Area Materials (review):** [Select Areas and choose Material](docs/product/quick-quote-bulk-materials.md) to assign, copy, or clear a material in one undoable edit without changing selling prices.

> **December 7 seam transfer (review, not live):** [CAD-to-quote v3](docs/product/cad-lite-salesshop-bridge-v1.md#seam-aware-direct-transfer--v3-review) keeps planned/cut positions on full measured countertop rows without duplicating square footage or pricing. Existing v2 and other import paths stay compatible.

> **Batch #388b — Gmail popup focus-aware OAuth completion (November 18, 2026; source prepared, build/authenticated acceptance pending):** Follow-up diagnosis after the user confirmed SalesShop showed a popup-closed error **while Google's window remained open after account selection**. #388a had been rejecting 800 ms after `popup_closed`, even without proof that Google's foreground consent process was finished. OAuth now waits for SalesShop to regain focus and gives the successful token callback 4 seconds before treating a genuine closure as failure, while retaining the 90-second total limit and read-only scope. On-demand safe diagnostics include in-memory callback/error stages, elapsed time and SalesShop focus state—no Gmail tokens, messages or account details. See [#388b completion fix](docs/platform/90-gmail-focus-aware-oauth-388b.md). Google Cloud client authorization still requires real-account testing.

> **Batch #388a — Gmail popup authorization recovery (November 18, 2026; source prepared, Cloudflare/real-Google acceptance pending):** User reported **Google popup closed before SalesShop connected Gmail**. Improved token-client handling to allow a brief callback race while retaining 90-second failure recovery, and added **Tools → Email → Connection checks** with on-demand actual deployed COOP header probe, Google library readiness, public Web client ID, exact origin and safe copyable report. Popup closure alone is not proof of an origin mismatch; Google Cloud credentials/consent and Cloudflare build env remain externally managed. No Gmail scopes changed, no tokens stored, no messages sent, no database or account settings changed. See [#388a diagnosis and acceptance](docs/platform/89-gmail-oauth-recovery-388a.md).

> **Batch #387 — Proposed Records & Smart CRM Suggestions (November 18, 2026; source prepared; Cloudflare and authenticated browser acceptance pending):** Added a **Tools → Suggestions** review inbox with deterministic proposals from the current user's recent manual Activities, including Notebook-logged touchpoints: (1) create a Person only from an explicit Name + email, (2) link an Activity to an existing Person only on a unique email match without conflicting Company, and (3) create a private dated follow-up Task only from a literal `YYYY-MM-DD` commitment. Cards support Review, optional Edit, Accept and Dismiss with scoped browser-only dismissal IDs. Accept uses existing CRM/Task creation and server-confirmed Activity edit paths, repeated evidence and permissions checks, and stable Task source identity; **nothing automatically writes or messages customers**. Full Notebook-page scanning, Gmail inference, NLP/AI, and background monitoring are excluded pending separate review. No database migration or shared custom-field publishing. See [#387 acceptance guide](docs/platform/88-proposed-crm-suggestions-387.md).

> **Batch #385b — Deal–Person relationship imports (November 18, 2026; source prepared, Cloudflare and UI acceptance pending):** Extended **Tools → Import** with an explicit **Link People to Deals** mode using the existing CSV/Excel reader and `deal_people` store. Maps SalesShop record IDs or unambiguous Deal name/Company plus unique Person email, previews Ready/Already linked/Needs review, supports per-row selection and separate confirmation, optional relationship roles, exact-scope/role checks, and sequential confirmed saves with partial-failure handling. No new People, Deals, SQL tables, speculative links, overwrites, role resets or background jobs. See [#385b implementation](docs/platform/87-crm-relationship-import-386.md).

> **Batch #385 — Review-first CSV/Excel CRM Import (November 18, 2026; source prepared, Cloudflare and authenticated device QC pending):** Added **Tools → Import** for Company, Person, or Deal CSV/XLSX/XLS files (2 MB / 500-row limits), sample CSVs, editable field mapping, worksheet choice, row-level Ready/Existing/Needs review validation, conservative duplicate detection and exact Company-name/alias linking. Imports only reviewed new core records through existing CRM mutations and role/tenant gates, with explicit cloud confirmation and partial-save messaging. No overwrites, guessed links, automatic external actions, custom-field publishing or Supabase schema changes. [#385 implementation/acceptance](docs/platform/86-crm-data-import-385.md).

> **Batch #384 — Multiple custom automation workflows and templates (November 18, 2026; source prepared; Cloudflare/device QA pending):** Extends Tools → Automations v0.3 with up to eight independent personal Deal-stage-to-Task workflows, five opt-in starter templates, per-rule stage/delay/Task name/priority, enable/disable, duplicate, and confirmed removal. Each new rule starts off, reuses the existing private Task executor and app-open-only runtime, validates recent latest stage-change evidence and current Deal ownership, and has a stable task reference to prevent replays. The original four rules remain intact. No cloud scheduler, emails, stages, shared CRM data or Supabase migration. [#384 release notes](docs/platform/85-custom-workflows-templates-384.md).

> **Batch #383 — Configurable Deal-stage Task automation (November 18, 2026; source prepared; build and device QA pending):** Expanded the existing Tools → Automations prototype with a fourth opt-in rule: choose a supported live Deal stage, a 1–60-day Task offset, and a saved Task title. Requires a *recorded* recent transition, current matching stage, assigned owner, and private Task scope. Creates only a Task, with stable event-based de-duplication, preserving existing rules; no emails, CRM data changes, cloud scheduler or server migrations. See [#383 acceptance guide](docs/platform/84-stage-task-automation-383.md).

> **Batch #382 — Personal record tabs (November 2026; source ready, deployment check pending):** Saved CRM Setup now controls personal order/visibility of **About, Files and Notebook** tabs in Company, Person and Deal left panels. Hidden Files/Notebook remain fully accessible from a compact **More sections** menu, with existing content and actions intact. Unconfigured Forecast/Email tabs, Connections and Recents remain visible. Per-user/per-organization scoped browser profiles are read-only presentation settings; no shared schema, RLS, customer data, stage or automation mutation. Full cross-column placement remains preview-only. [#382 notes](docs/platform/83-personal-record-sections-382.md).

> **Batch #381 — Personal Records view defaults (November 2026, source prepared; Cloudflare and device QA pending):** Saved CRM Setup Table/Board preferences now supply the personal starting layout for Companies and Deals, without changing shared CRM data. Explicit Table/Board choices in Records take precedence as user/organization-scoped overrides. Records → More → View offers **Use my CRM Setup default** to clear an override. Old global layout storage is not silently applied to another cloud user; local offline preferences are migrated. This is the first *personal* activation of #380, not shared workflow/stage publishing. See [#381 acceptance guide](docs/platform/82-personal-record-layout-defaults-381.md).

> **Batch #380 — Guided plug-and-play CRM Setup (November 2026, source prepared; Cloudflare/device QA pending):** Introduced a working guided flow under Settings → CRM Setup, built on the existing opt-in starter field packs, scoped field blueprints and module plans. The guide supports Blank/General/Construction/Real Estate/Professional presets, editable draft terminology and pipeline stages, preferred Table/Board presentations, reorderable optional record-panel previews, and reviewed non-destructive local saving. Real Estate adds four optional field definitions. All configuration is per-browser/per-user/per-organization, not shared with the team or applied to live Records; no Supabase schema, production RLS, records, stages or automation were modified. Shared field publishing still requires approved disposable database tests. Acceptance and security details: [#380 implementation notes](docs/platform/81-guided-crm-setup-380.md). This is an additive UI prototype, not authorization for cloud activation.

> **Customer quote link & BYO document export proposal (November 16):** [parked Google Sheets templates + live Quote Share references in Files](docs/product/quote-links-files-and-google-sheets-template-exports.md). Google Sheets export is **deferred at user request**; secure Quote sharing already exists, automatic Files listing and Google OAuth do not. See sprint plan for queue.

> **Current sprint (November 16, 2026):** [Prototype & Polish Work Plan](docs/plans/2026-11-16-prototype-polish-work-plan.md). This tracks the active batches, status, issues, and verified release results. The 12-phase roadmap below is the historical long-term vision; its status summaries are not a substitute for the current work plan.

> **Batch #352d1 Plug-and-play CRM — reusable custom-field editor and sample record preview (November 16, 2026; prepared for `main`, Cloudflare/device QC pending):** After #352c3's staging-only RLS test kit, continued safe work without deploying untested Supabase schema. Added `crmFieldEditor352d1.ts` pure, typed conversion/validation helpers and `CrmCustomFieldEditor.tsx`, a reusable controlled component for Text, Number, Date, Single choice and Yes/No fields with nullable clearing, inline errors, field descriptions, no nested forms and strict active/record-target checks. **Settings → CRM Setup** now shows a **Sample Company/Person/Deal record preview** of currently active draft fields, supports trial entry and **Clear sample values**, separates targets and account/organization context, and uses theme-aware 44px mobile controls. Sample values are **React-session-only**—not saved to localStorage, cloud or customer records—and the UI says so explicitly. The underlying field definitions remain device-only blueprints, and intended visibility remains a draft pending actual RLS. Added **15 regression/SSR/source tests** registered in the existing Cloudflare quick-quote gate; source and actual Cloudflare/build status separately verified. **No production schema/RLS/Auth/customer data, Quotes or Tasks changed.** Next: address Cloudflare errors first; #352c4 real RLS tests once a disposable project is approved, then #352d2 authenticated record editor integration behind guarded cloud publishing; optional industry-neutral starter packs #352e can proceed in parallel without exposing data. #353 Proposed Records, #354 BYOS/email follow; multifamily Gantt deferred. See `docs/platform/78-custom-field-editor-preview-352d1.md`.
>
> **Batch #352c3 Plug-and-play CRM — disposable-only custom-field RLS kit (November 16, 2026; staged source artifacts, not a production migration):** Followed #352c2's visibility policy work by checking the available Supabase environments and production core-schema functions **read-only**. The sole Supabase project is the existing SalesShop production instance; **no disposable branch/project is attached**, so running SQL DDL or impersonated role writes there is not safe. Prepared a **staging-only SQL candidate** `docs/platform/sql/352c3-staging-only-schema.sql` guarded by an explicit disposable-session flag and refused if the custom-field tables already exist. Candidate creates separate tenant-scoped `crm_field_definitions` and `crm_field_values`, exact typed/record constraints, three composite organization+record foreign keys, per-record uniqueness, SECURITY INVOKER trigger validation, metadata+value visibility-aware RLS, admin-only definition management, CRM-area edit checks, explicit authenticated grants and deny-by-default anonymous access. Direct broadening of published field visibility is blocked pending audited server publication. Prepared `352c3-disposable-role-matrix.psql` to test real `authenticated`/ `anon` database roles under synthetic viewer/editor/admin/outsider fixtures with cross-tenant and widening negative cases and final transaction ROLLBACK. Added **15 source-contract tests**, registered once in Cloudflare `test:quick-quote`, plus a detailed staged deployment/QA runbook in `docs/platform/77-custom-field-disposable-rls-kit-352c3.md`. **SQL has NOT been executed against any DB and is NOT a verified production migration**; static tests are no substitute for real PostgreSQL/RLS tests. No Supabase schema/RLS/Auth/field-value or user data changed. Next: fix build results first, then #352c4 only after a manually approved disposable test target exists; thereafter #352d live custom-field rendering and #352e optional industry-neutral packs. #353 Proposed Records, #354 BYOS/email remain queued; multifamily Gantt deferred.
>
> **Batch #352c2 Plug-and-play CRM — field-level visibility groundwork (November 16, 2026; prepared for `main`, Cloudflare/device QC pending):** Resolved the open **custom-field privacy policy** before activating the shared CRM schema. New `CrmFieldVisibility` levels: `organization` (all members/viewers), `crm_editors` (CRM-area editors plus admins), `admins` (owner/admin only); **anonymous/nonmembers never get access**. Settings → CRM Setup now lets owners/admins select each field's **intended** visibility while drafting; labels explicitly warn this is not real privacy until database RLS is installed. Old device-only blueprints without a visibility property default to `crm_editors`, unknown/tampered values fail closed to `admins`. The shared definition row contract now carries `visibility` and flags any **audience-expanding** edit for future admin review before publication, without changing live data. Security design `docs/platform/76-custom-field-visibility-security-352c2.md` requires BOTH definition metadata and value rows to enforce field visibility in SELECT RLS; per-field write policy, composite tenant FKs, role/revocation negatives, cache/export/search leakage tests and controlled broadening are release blockers. Added 13 visibility regressions; updated #352b/#352c test fixtures, Cloudflare quick-quote gate, and annotated the earlier #352c matrix to avoid broad SELECT policy assumptions. **No production Supabase migrations, RLS, functions, data or client cloud operations were changed.** Next: fix Cloudflare/build regressions first; then disposable DB RLS and privacy-migration review before enabling shared fields, followed by #352d custom editor/table rendering and #352e optional industry-neutral template packs. #353 Proposed Records and #354 BYOS/email remain queued; multifamily Gantt deferred.
>
> **Batch #352c Plug-and-play CRM — shared custom-field storage and tenant-security groundwork (November 16, 2026; source review package prepared for `main`, no production migration):** Inspected the actual Supabase project with **read-only schema/RLS metadata queries**. Live Companies/People/Deals are keyed **(organization_id uuid, id text)**; existing CRM reads use `private.is_org_member`, edits `private.can_edit_org_area(...,'crm')`, and admin settings `private.is_org_admin`. No disposable Supabase branch exists. Prepared `crmSharedFieldContract352c.ts`, a **pure TypeScript client/SQL boundary contract** for organization-scoped custom field definition rows and typed value rows. Includes immutable published IDs/types, an additive-only publication preview, revision bump, choice-option removal warnings, nullable DELETE semantics, type-checked value writes, and defensive organization/record/field decode checks. Prepared a detailed **non-executable schema/RLS design and allow/deny test matrix** in `docs/platform/75-shared-custom-fields-design-352c.md`: separate `crm_field_definitions` and `crm_field_values`, composite tenant FKs to existing CRM tables, exact typed column constraints, admin-only definition publication, CRM-edit-permission value writes, member reads subject to an unresolved sensitive-field visibility policy, and explicit API grants/RLS. Added **14 regression tests** to the existing Cloudflare quick-quote gate. **NO PRODUCTION MIGRATION APPLIED:** no schema, policies, SQL functions, Supabase Edge or client cloud writes changed; Settings → CRM Setup still clearly says device-local design draft. Next: verify Cloudflare TypeScript/Vitest/Vite; review sensitive field visibility and activation policy, obtain disposable DB, generate/version migration through current CLI, execute negative RLS tests, secure explicit approval before applying shared schema. Only then implement **#352d** cloud-backed editor/table fields and **#352e** optional starter packs. #353 Proposed Records and #354 BYOS/email remain queued; multifamily Gantt deferred.
>
> **Batch #352b Plug-and-play CRM foundation — configurable field blueprints (November 15, 2026; source prepared for `main`, Cloudflare/phone acceptance pending):** Clarified the long-term direction: **SalesShop should have a stable, industry-neutral core and opt-in organization-specific fields, workflows, views, terminology and modules**. Do not force countertop/building defaults onto every new tenant or fork the CRM per business. Added a versioned, typed `crmFieldBlueprint352b.ts` model for Companies, People and Deals, supporting Text, Number, Date, Single choice and Yes/No, stable IDs/keys, reserved core properties, duplicate checks, field limits, active/paused lifecycle, safe normalization and future typed value validation. Added **Settings → CRM Setup** with an owner/admin-editable **field blueprint** designer: add optional fields, set descriptions and choice values, reorder and pause/enable definitions. These drafts are explicitly **browser- and account/organization-scoped**, not live record values, not team-synced and not an organization-wide published schema. No Supabase tables/RLS/Auth, real CRM fields, Quotes, tasks or signed documents changed. Fourteen regression tests registered in `test:quick-quote`. The rollout strategy is **#352c** shared field definitions + typed values with reviewed tenant isolation/RLS and migrations; **#352d** uniform record edit/table/search/export rendering; **#352e** optional starter packs, terminology/workflows/modules, always additive and reversible. Any Cloudflare regression first; do not silently deploy a security-sensitive cloud migration. #353 Proposed Records, #354 BYOS/email later, multifamily Gantt deferred. Details: `docs/platform/74-crm-field-blueprint-352b.md`.
>
> **Batch #352a Customizable Record Fields & Views — named Records presentations (November 15, 2026; prepared for `main`, Cloudflare/phone QC pending):** Started the larger November 12 customization roadmap after #351f Create & Link. The Records worktables already saved **one** device-only column order, sort and page size per directory; they lacked multiple named configurations. Introduced `recordSavedViews352a.ts` with safe parsing, mandatory Name, schema change fallback, case-insensitive unique names, 12-view limit and account/organization/directory-scoped localStorage keys. A **Views** popover in the shared Records toolbar lets users **Save view**, **Apply**, **Update selected view** and **Delete** with confirmation. It stores column visibility/order, sort direction and rows per page, identifies unsaved modifications, and resets page/selection on apply. Existing Columns/Filters/Sort/Pagination behavior and real CRM data are unchanged. These are **private browser presets**, not company-shared or cloud-synced views; external page filters and **custom field values** are deliberately not included in #352a. Ten behavioral/integration tests registered once in the existing Cloudflare quick-quote gate; source/Cloudflare status must be checked separately. Next **#352b**: plan and implement real custom CRM field definitions/values with ownership, permissions, validation and persistence reviewed before any production schema/RLS modification. Later #353 Proposed Records, #354 BYOS/email; multifamily Gantt deferred. See `docs/platform/73-record-named-views-352a.md`.
>
> **Batch #351f Universal Create & Link — unavailable relationship integrity (November 15, 2026; committed to `main`, Cloudflare/mobile QA pending):** Audited the shared Task/Activity relationship picker after #351e. Previously, links to deleted, archived, permission-hidden or otherwise unselectable People, Companies, Deals, Quotes or Notebook pages appeared as ordinary chips and could be resaved without warning. Added shared `taskAssociationIntegrity351f.ts`: compares **type + ID** (never name), checks only after each relevant CRM/Quote/Notebook collection reports initial hydration, and preserves stale links unless the user explicitly unlinks or replaces them. `TaskAssociationsField` now shows **Unavailable** chips with individual **Replace**, single unlink and **Unlink unavailable records** controls; Replace searches available records of the same type and swaps an ID only after selection. Escape/outside dismissal leaves the original link intact, with focus and mobile touch sizing handled. TaskEditor, new Activity logging and manual Activity correction check verified unavailable associations before save, returning a clear error **without erasing the draft**. Already-logged Activities may still complete the previous #351d follow-up recovery without rewriting historical links. No RLS/Auth, CRM schema, Quote/signed-document, bid Task completion or Gantt changes. Thirteen regression cases in `taskAssociationIntegrity351f.test.ts` registered once in Cloudflare `test:quick-quote`; source checks to be recorded separately. **Cloudflare TypeScript/Vitest/Vite and real authenticated device QA remain unverified.** Next: fix any build regression first, then pursue the original **#352 customizable record fields and views**, **#353 Proposed Records**, and **#354 BYOS/email** planning. See `docs/platform/72-stale-relationship-integrity-351f.md`.
>
> **Batch #351e Universal Create & Link — Task stale-save recovery (November 15, 2026; committed to `main`, Cloudflare/mobile QA pending):** Followed #351d's Activity idempotency with a concrete **Task editor data-loss fix**. The personal Task store's `updateTask` intentionally ignores missing/deleted IDs and unloaded/foreign scopes, but the Task editor previously closed, reported success, and cleared the recovered Task draft after those silent no-ops. Introduced `taskEditorSave351e.ts` to preflight the loaded account/organization scope and live Task identity, then verify that an existing Task's `updatedAt` advanced after saving before dismissing the editor. Missing/deleted/foreign Tasks and workspace changes now surface a readable error and **preserve the open editor and its scoped draft**, including #351c's newly created CRM associations. New Task creation keeps the established store path and requires an assigned ID. Nine behavioral/source regressions in `taskEditorSave351e.test.ts` registered once in Cloudflare `test:quick-quote`; source contracts checked. This validates the in-memory Task save only: later asynchronous cloud sync may still fail, and a multi-device conflict strategy is separate. **Cloudflare build green and authenticated browser/mobile QA remain unverified.** Next **#351f**: fix any reported build errors, then audit stale CRM association links and their unlink/reselect workflows in Tasks and Activities. Next larger roadmap #352 customizable record fields/views, #353 Proposed Records, #354 BYOS/email; multifamily Gantt deferred. See `docs/platform/71-task-stale-editor-save-recovery-351e.md`.
>
> **Batch #351d Universal Create & Link — Activity partial-save retry safety (November 15, 2026; committed to `main`, Cloudflare/device QA pending):** Inspected Task/Activity inline creation recovery after #351c and identified a concrete duplicate-record bug: **manual** Activity logging used a new ID on each retry, so if the CRM interaction was recorded but its optional follow-up Task failed, retrying could append a second Activity. Added `activitySaveRecovery351d.ts` to assign a stable `activity_manual_` attempt ID (preserving the existing deterministic Task-completion ID), save it synchronously in the existing account-scoped draft **before** the CRM write, and skip recording if that ID is already present. Follow-up Task creation keeps its existing `activity-followup:<id>` dedupe. Added an immediate double-submit ref guard, recovery notice **Activity already logged**, read-only logged details, actionable **Finish pending work**, explicit discard confirmation, and clear Task/Activity inline CRM-create semantics. Reopening an unfinished manual draft preserves its retry ID; only confirmed replacement, successful completion or discard resets it. Ten new behavioral/source regressions registered once in the Cloudflare `test:quick-quote` gate, and source contract checks passed. This is **client/draft-scoped retry idempotency**, not an atomic cloud transaction or cross-device server guarantee. **Cloudflare TypeScript/Vitest/Vite green and authenticated browser QA remain unverified.** Next **#351e**: fix any reported build errors, then audit Task parent-save partial recovery and stale association handling; larger #352 custom fields/views, #353 Proposed Records, #354 BYOS/email remain queued; multifamily Gantt deferred. Details: `docs/platform/70-activity-save-retry-recovery-351d.md`.
>
> **Batch #351c Universal Create & Link — Activity Company staging + Task inline CRM creator (November 15, 2026; source committed to `main`, Cloudflare/browser QA pending):** Continued the original November 12 Create & Link initiative after #351b. Activity → new Person/Deal → Company picker previously created a real Company immediately on selection, leaving unused CRM records if canceled. Added reusable `activityCompanyStage351c.ts` helpers: selecting a new Company now **stages its name only** until the Person/Deal is submitted, checks normalized names/stale IDs, and remembers an assigned Company ID before follow-on classification or related-record creation to make retries nonduplicating. TaskEditor now provides a permission-gated, collapsed **Create and link Person, Company or Deal** section reusing the existing `ActivityRelatedQuickCreate` (no alternate CRM store or nested form). Created CRM records add their durable IDs to the normal Task `selectedLinks` with dedupe and the existing local draft save; the Task link persists when the Task is saved. Because this action creates a **real CRM record immediately**, the Task UI explicitly warns that it remains in CRM even if the Task is canceled; this is not an atomic Task/CRM transaction. Added synchronous Enter+click duplicate-submit protection, context-appropriate Task/Activity labels, phone-safe styles and **11 new regressions** in `activityCompanyStage351c.test.ts` to the existing Cloudflare `test:quick-quote` gate; updated older source contracts. Source assertions passed, but **fresh Cloudflare TypeScript/Vitest/Vite build and authenticated mobile/browser QA remain unverified.** Next **#351d**: improve parent-save transaction/recovery for Task/Activity inline creates and audit stale/duplicate association links. Larger #352 configurable record fields/views, #353 Proposed Records, #354 BYOS/email remain queued; multifamily Gantt deferred. See `docs/platform/69-activity-task-inline-create-link-351c.md`.
>
> **Batch #351b Universal Create & Link — external Quote Deal/Company workflow (November 15, 2026; source on `main`, Cloudflare/device QA pending):** Continued the user's November 12 broad feature roadmap after #351a New Person. Audited the Record External Quote flow and fixed a concrete gap: its new Deal picker offered only a plain Company dropdown and could leave an already-created Deal in a partial state if Company assignment failed, encouraging duplicate retries. The existing `UnifiedRecordPicker` now supports searching an existing Company or staging a new Company (created only once the Deal exists). A reusable `externalQuoteDealCreateLink.ts` service prevalidates Deal/Company name conflicts and stale Company IDs before creating a Deal. When the Deal is saved but Company creation/classification/linking fails, the UI **retains the created Deal ID**, shows a **Retry Company link** action and retries the same Company ID or pending name without creating a second Deal or Company; external bid capture still uses the existing selected Deal. Nine behavior/integration tests added to `test:quick-quote` once (including nested picker Escape dismissal); shared picker state and dismissal now close only the innermost open CRM picker first. Source checks passed. No Supabase Auth/RLS, external submission proof, Quote prices or issued-document changes. **Cloudflare build green and authenticated phone testing remain unverified for this new commit.** Next **#351c**: audit Activity and Task link pickers for safe inline creation with staging/partial-save recovery; address any reported Cloudflare regression first. See `docs/platform/68-external-quote-create-link-351b.md`. Planned follow-ons #352 custom fields/views, #353 Proposed Records, #354 BYOS/email; multifamily Gantt deferred.
>
> **Batch #351a Universal Create & Link — New Person through Quick Create (November 14, 2026; committed to `main`, Cloudflare/device QA pending):** Returning to the user's broad November 12 feature roadmap after the #350 worktable cleanup series. Audited shared `UnifiedRecordPicker`, CRM relationship panels, `QuickCreate`, and the durable Deal–Person store. Found a significant gap: the global/contextual Quick Create offered New Deal and New Account but **no New Person**, despite existing Person record-page pickers. Added New Person to Quick Create, with name-only creation and Person navigation, Company-context creation via the primary Company FK, and Deal-context creation via preflighted, awaited `deal_people` links (inherits the Deal's Company when present). Existing exact-name People can be opened/linked instead of silently duplicated; Company reassignment is labeled explicitly, and legitimate same-name People require a confirmation checkbox. Person–Person direct linking is not invented. Existing partial-save recovery opens the created Person if a Deal link fails, without another creation attempt. Added mobile/theme-safe choices, six new tests to the existing `test:quick-quote` gate and docs `docs/platform/67-universal-create-link-person-351a.md`. Source-contract checks passed; **actual Cloudflare TypeScript/Vitest/Vite and authenticated cloud/mobile QA remain unverified**. Next **#351b**: continue the Create & Link audit across Activities, Tasks, Quotes and CRM records, reusing the canonical picker/link model and addressing any build error first. The subsequent prioritized initiatives remain custom fields/views (#352), Proposed Records (#353), BYOS/email planning (#354). Multifamily Gantt remains deferred.
>
> **Batch #350f shared worktable pager / mobile bulk-page safety (November 14, 2026; source committed to `main`, Cloudflare/device QA pending):** Corrected a concrete Records phone bulk-selection navigation mismatch: after filters reduced page count, the footer displayed clamped `currentPage` but Previous/Next incremented stale stored `page`. Those actions now advance from the displayed page. Records table rows now slice with shared `pageRange.start/end` rather than duplicate arithmetic. The shared `WorktablePagination` now displays a sanitized finite, nonnegative integer total and selects a valid default page size if passed an unsupported value, matching the existing `worktablePageRange` math; accessible page announcements/controls preserved. Phone page-size selectors use 16px text and an existing 44px touch target without another toolbar, popover or scroll region. Added five React markup/range/source tests in `worktablePagination350f.test.tsx`, registered once in the Cloudflare `test:quick-quote` gate; source contract checks passed. No CRM/Catalog data, Supabase/Auth/RLS, Quote pricing or issued-document changes. **Cloudflare build and authenticated mobile QA are unverified for this new push.** Next **#350g**: fix any actual Cloudflare error, then focus on mobile bulk-selection + pagination acceptance and release QC using screenshots. See `docs/platform/66-shared-pagination-mobile-safety-350f.md`; multifamily Gantt remains deferred.
>
> **Batch #350e single-open shared worktable menus (November 14, 2026; source committed to `main`, Cloudflare/device QC pending):** The existing shared Filters/More/Columns native-details menus already dismissed via outside pointer/Escape, but keyboard/programmatic opening of a new menu could leave another panel open and visually overlapping it. Extended the existing `useViewportBoundDetails` toggle path with a reusable `closeOtherOpenWorktableDetails` guard that closes other open Filters, More and Columns within the same `.sales-app` scope before positioning the newly opened menu. Closed, unrelated or nested details are unaffected; no focus theft, filter-state mutation, new overlays/scroll parents, or CSS changes. Added six unit/source regression cases in `worktableMenuExclusivity350e.test.ts`, registered exactly once in the Cloudflare `test:quick-quote` gate. Source-contract checks passed; **Cloudflare TypeScript/Vitest/Vite success and authenticated phone QA remain unverified for this batch.** Next **#350f**: handle any reported build errors, then shared worktable pagination/filter/mobile accessibility QC. Docs: `docs/platform/65-worktable-menu-exclusivity-350e.md`. Multifamily Gantt remains deferred.
>
> **Batch #350d Records Columns actual-order menu + mobile controls (November 14, 2026; source committed to `main`, new Cloudflare/device QC pending):** Fixed a real mismatch: the Records table rendered columns in saved user order while the Columns popover still listed schema order, so moving a column appeared to do nothing in the menu. Added pure `orderedConnectionColumnChoices` to place active columns in actual table order, hidden fields afterward, ignoring stale/duplicate IDs without mutating source lists. The menu now has visible/hidden counts, explicit group labels, and arrows that visibly move entries when reordering. Added a phone-only **Done · View table** control that closes the existing Columns details popover and refocuses the trigger, plus 44px arrow/touch targets and wrapping labels. Existing device-scoped directory preferences, Name visibility requirement, Reset columns, density, pagination, filters and popover bounding remain intact; Catalog Tags automatically benefits from the shared Records table. Six new regression tests registered in `test:quick-quote`; source/contract assertions passed. No cloud/auth/RLS, Catalog prices, Quotes or issued documents changed. **Build and authenticated mobile/device results for #350d remain unverified.** Next #350e: fix any Cloudflare failure and prioritize observed mobile toolbar/popover issues from on-device QC before further visual refactors. See `docs/platform/64-records-columns-order-mobile-350d.md`. Multifamily Gantt remains deferred.
>
> **Batch #350c shared mobile Catalog/Records filter-menu consistency (November 14, 2026; committed on `main`, Cloudflare/device QA pending):** Sinks and OTHER Filters now use the shared semantic `WorktableFilterSection` with clear **Find**, **Visibility**, **Sort** grouping, a compact two-column sort-field/direction control, and a targeted checkbox layout fix. Extended the existing shared `WorktableFilterMenu` with an optional mobile **Done · View results** footer that closes its native details menu and returns focus to the trigger; enabled on Sinks, OTHER and Records. Popovers still use existing viewport bounds/outside-click/Escape logic, without a second scroll parent or new filter state. Applied mobile 16px filter input fonts and 44px action targets; all theme colors inherit existing tokens. Records now reuse the lightweight sideways-scroll hint on phones only when more than three data columns are visible, matching Sinks/OTHER and keeping one horizontally scrollable worktable. Added five regression tests to `test:quick-quote`; source-contract checks of committed code passed. No price, Quotes, records, Supabase/Auth/RLS or issued document changes. **#350b Cloudflare success wasn't confirmed in this session, and this new batch's build/device QC is pending.** Next **#350d**: address any build failure, then authenticated mobile menu/column/surface QA and remaining worktable parity; multifamily Gantt still deferred. See `docs/platform/63-shared-mobile-worktable-filter-350c.md`.
>
> **Batch #350b bidirectional Sinks/OTHER sorting + phone horizontal-table cues (November 14, 2026; source committed to `main`, Cloudflare/device QC pending):** Clicking an active column header now reverses order in Sinks and OTHER across Brand/Name/Category/Cost/Customer price. Added the existing Filters popover's explicit Ascending/Descending control, synchronized arrow and `aria-sort`, ascending reset on new/duplicate/clear, and direction-sensitive page/bulk-selection reset keys. Shared `compareCatalogVariantPrice` now accepts optional sort direction, keeping unavailable/retired/NaN/infinite prices **last in both directions** and preserving ascending as its default; no Catalog price edits or Quote snapshot changes. Shared mobile sort chips visibly represent descending even on a default field, and a lightweight `WorktableHorizontalHint` above the unchanged phone-scrollable spreadsheet explains sideways columns without introducing cards. Added `catalogBidirectionalSort350b.test.tsx` to the Cloudflare gate; updated Batch 333/336/338/349a/350a source contracts for the deliberate interactive sorting changes. Source checks for connected controls passed; no new Cloudflare green or authenticated mobile-browser verification observed yet. Next **#350c**: resolve reported build failures first, then compare remaining Catalog/Records mobile menu density and table surfaces. See `docs/platform/62-catalog-directional-sort-mobile-scroll-350b.md`. Multifamily Gantt deferred.
>
> **Batch #350a shared Catalog worktable clickable sorting (November 14, 2026; source committed to `main`, new build/device QC pending):** Records already had interactive column-header sorts, whereas Catalog worktables only exposed sort choices in Filters menus. Added accessible shared `WorktableSortButton` to `WorktableChrome`, reusing the existing rounded/dark heading design, clear focus states, directional arrow and phone-sized touch targets. Sinks and OTHER now sort by their five existing fields directly from header buttons; Materials supports Brand/Name/Type/Default cost (including ascending/descending cost toggle); Rates supports Item/Category/Cost/Suggested sell (ascending/descending toggle)/Effective (newest first). Each parent `<th>` retains matching `aria-sort`, and existing menus/mobile selectors remain usable. Sorting through any entry point collapses expanded Catalog rows before changing order, avoiding Sinks/OTHER page-follow bounce. Updated the Batch #349a pricing header assertions and added `worktableHeaderSort350a.test.tsx` to the Cloudflare test gate. No Catalog price writes, Supabase/Auth/RLS, Quote snapshots or issued customer documents affected. User confirmed #349c green **before** this new push; a fresh Cloudflare build and authenticated device checks remain **unverified**. Next #350b: bidirectional sorting and additional visual/mobile parity based on QC. See `docs/platform/61-shared-catalog-worktable-sort-350a.md`.
>
> **Batch #349c Materials comparison-board parity (November 14, 2026; source committed to `main`, new build/device QC pending):** Brought the Materials pinned board onto the shared safe Catalog pin-order helper, preserving its before/after pointer-drop placement while blocking stale/deleted pin resurrection. Every pinned Material card now has visible left/right move and unpin controls with clear accessible labels and disabled endpoints, alongside existing pointer drag and keyboard arrows. Standardized comparison action touch targets across Materials/Sinks/OTHER (44px on phones). Materials pinned cards show Active/Archived and active Default status consistently with Sinks and OTHER. The pinned-card Add to Quote action is now suppressed for variants whose supplier purchase programs are all inactive, matching the normal Materials variant browser; legacy materials without programs remain available for manual pricing. Added six test cases to `test:quick-quote`, with no Catalog price, Supabase/Auth/RLS, quoted snapshot or issued-document changes. **The user confirmed #349b green, but #349c still needs its own Cloudflare build and authenticated mobile-browser check.** Next **#350a**: remaining Catalog/Records worktable visual consistency and mobile QC; multifamily Gantt deferred. See `docs/platform/60-materials-comparison-parity-349c.md`.
>
> **Batch #349b Catalog phone filters + pinned-board parity; #349a Cloudflare test repair (November 14, 2026; source on `main`, new build/device QC pending):** The uploaded #349a Cloudflare log reported **511/512 tests passed** after TypeScript; one Batch 338 accessibility test still expected Sinks' pre-price-columns `8:7` colspan. Updated that test to explicitly assert Sinks `10:9` and OTHER `8:7`, without reverting either new pricing column. Added the existing Materials-style, phone-only active-filter chips to Sinks and OTHER for **Catalog header search**, independent **worktable Find**, category, archived visibility and nondefault sort. Each pill clears only itself; combined searches now count as distinct active filters. Chips scroll horizontally and retain the single Filters popover and shared reset. Sinks and OTHER now use shared pure drag/drop and arrow-button reorder helpers that reject unknown/stale pin keys instead of reviving removed pins. Added ten focused regression tests across two suites to `test:quick-quote`; all entries are included once. Existing pin persistence, live Quote insertion, supplier costs and historical Quote prices are unchanged. New Cloudflare green and authenticated/phone UX are **not verified yet**. Next #349c: Materials pinned-board / Sinks-OTHER compare parity and mobile acceptance. See `docs/platform/59-catalog-mobile-filters-and-pin-order-349b.md`.
>
> **Batch #349a Catalog Sinks/OTHER default-price parity (November 14, 2026; source committed to `main`, new build/authenticated QC pending):** Sinks worktable now matches OTHER's default cost and customer selling price visibility, including the corresponding customer-price low-first sort, while preserving its model geometry/specification columns and variant editor. Sinks/OTHER sorting shares a pure active-default variant comparator: retired or unavailable SKUs never supply current sort prices, missing/non-finite prices sort last with stable name ties, and historic Quote prices remain frozen. Pinned comparison cards for both now show active/archived lifecycle status independently of the existing Add to Quote availability gate. Updated Sinks expanded/no-results table column spans, currency styling, prior source-contract assertions and added four regression tests in `test:quick-quote`. User confirmed #348c green **before** #349a, but the new Cloudflare build and mobile/authenticated testing are **not yet confirmed**. No catalog pricing writes, Supabase/Auth/RLS or issued Quote revisions changed. Next #349b: shared Catalog filter/mobile compare-board parity after green. See `docs/platform/58-catalog-sinks-other-pricing-parity-349a.md`. Gantt remains deferred.
>
> **Batch #348c mobile Quote sheet dismissal and focus handoff (November 14, 2026; source committed to `main`, build/device QC pending):** The parent Area dialog's document-capture Escape handler now defers to an open Material/Sink Catalog combobox menu, so the first Escape closes only the picker and a later Escape can close the Area panel. Shared swipe guards protect Area summary, Takeoffs row detail and Area quick editor from accidental closure on horizontal/multi-touch/cancelled gestures and while the keyboard is open; deliberate single-touch downward swipes still dismiss. Tapping outside while an input has focus and the mobile keyboard is open first blurs the field without closing the panel. Added guarded focus restoration to the launching spreadsheet cell for Area/Takeoffs detail sheets. Seven regression cases cover gesture boundaries, picker Escape ownership, backdrop behavior and focus return, added once to the existing Quote build test gate. No Supabase/Auth/RLS/schema, pricing, issued receipt or Gantt changes. Cloudflare build and authenticated device checks are **not verified for this push**. Next after green and mobile QA: **#349 Catalog and shared worktable consistency**, returning to Materials/Sinks/OTHER visual parity and quoting flows. See `docs/platform/57-mobile-quote-sheet-dismissal-focus-348c.md`.
>
> **Batch #348b mobile Quick Quote viewport/popup parity (November 14, 2026; committed to `main`, Cloudflare/device QC pending):** Fixed the three shared Area/Takeoffs detail sheets' focused-field reveal path so it scrolls **only the active inner sheet body**, never the Quote/editor page behind the modal, and clamps movement to the Safari visual viewport and available scroll distance. Added actual keyboard-open bottom padding so the final field is revealable. Material/Sink Catalog suggestion menus now measure remaining visible space inside the sheet and visual viewport; absolutely positioned menus may flip upward when safer, while static-flow menus stay below; both cap height, scroll, and clean up resize/scroll listeners. Added six geometry/source regression tests and updated the mobile source contract; the new suite is in `test:quick-quote` exactly once. No Quote pricing, Supabase schema/Auth/RLS, customer sharing, or signed receipt changes. The prior #348a build status for new commits is not independently confirmed; **this batch's Cloudflare build and real authenticated iPhone QC remain pending**. Next: confirm Cloudflare green, exercise mobile Sheet/Pickers physically, then #348c remaining phone UI polish or #349 Catalog/worktable consistency. Gantt remains deferred. See `docs/platform/56-mobile-quote-sheet-viewport-and-catalog-popovers-348b.md`.
>
> **Batch #348a mobile Quote grid navigation + 347 build-test correction (November 14, 2026; source on `main`, new build/device QC pending):** The user's Cloudflare log ran 493 tests: 491 passed, two failed from outdated fixtures. Corrected the signed receipt test to assert hidden included sink consolidation to a direct public Area charge while preserving the frozen internal rate; updated the CRM submission test to provide the now-required native delivery revision and to explicitly reject legacy unversioned delivery proof. No production predicate or pricing behavior was weakened. Mobile/desktop Quick Quote keyboard handling now supports Shift+Enter previous, preserves multiline and IME editing / browser modifier shortcuts, excludes `visibility:hidden`, readonly and disabled-ancestor fields from navigation, and disables unavailable phone Prev/Next instead of dismissing an in-progress edit. Added unit and source contract assertions to the existing Quote build gate. **Cloudflare green for these new commits is not yet confirmed**, and real phone/authenticated-browser QA remains pending. Next #348b: phone bottom-sheet, popover and field-reveal parity after green; continue to defer Gantt. See `docs/platform/55-quick-quote-mobile-grid-navigation-348a.md`.
>
> **Batch #347b–#347d Quote lifecycle follow-up (November 14, 2026; committed to `main`, new Cloudflare build and real-auth QC pending):** #347b strict signed pricing-schedule customer-item and column allowlists prevent imported workbook extras/supplier costs from being copied into receipts; saved issued schedule pricing remains frozen. #347c deduplicates native Quote Activity IDs **before** checking delivery proof: a newer correction removing confirmation also removes stale sent evidence from the Quote register, Deal submission Tasks, Home Quotes Sent badges and selected-day drilldown. Native proof must carry an explicit revision; equal-version conflicting copies fail closed. #347d prevents legacy frozen revisions with missing optional fields from silently inheriting a newer draft's document type, customer/contact, project, address, change-order or schedule details in signed receipts and historical print/customer preview. Added focused signature, recovery/CRM/calendar and historical view regressions to the Cloudflare Quote test gate. User confirmed preceding #347a Cloudflare green, **not the newer #347b–#347d pushes**; no authenticated cloud write, print/PDF or device test performed. No Supabase/Auth/RLS/schema changes or historical receipt rewrites. Next: verify new build, authenticated quote/signature save/reload, print/PDF parity and Deal/Task delivery reconciliation, then #348 mobile Quote polish. See `docs/platform/54-quote-lifecycle-evidence-347b-347d.md`. Gantt remains deferred.
>
> **Batch #347a Quote lifecycle: signed acceptance receipt privacy + delivery history (November 14, 2026; committed to `main`, build/authenticated QA pending):** Discovered that `buildAcceptedQuoteSnapshot` was copying full internal QuoteLine/QuoteSection objects into signed acceptance snapshots, including supplier buying prices, Catalog snapshots, private unit/total costs and Area takeoff scope. New signed receipts now use strict customer-safe line/section allowlists and reconcile hidden included charges **within each Area** into the signed customer total without exposing hidden descriptions or excluded options. Internal quotes and frozen revisions are unchanged; historical legal receipts have not been rewritten. Confirmed delivery Activity lists now deduplicate repeated cloud/cache copies by immutable ID while preserving distinct genuine confirmations and revision boundaries. Added **10 tests** for pricing, private metadata, hidden work/discounts, serialized issued revision reload and delivery idempotency. Latest user-confirmed green was Batch 346b; **this batch's Cloudflare build and real-auth browser verification remain pending**. See `docs/platform/53-signed-receipt-privacy-and-delivery-lifecycle-347a.md`. Next: authenticated signature/Quote save/reload, print/PDF parity and Deal/Task delivery reconciliation; Gantt remains deferred.
>
> **Batch #346b existing-Quote Catalog source refresh and margin parity (November 14, 2026; committed to `main`, new build pending):** The existing Material, Sink, Rate Book and OTHER Quote source pickers now re-read their live Catalog stores when the salesperson commits a reselection/refresh. Removed or retired product/variant IDs are rejected rather than frozen from an old React-rendered Catalog row. Material refresh also rejects structured variants with no active supplier purchase programs. Existing selling overrides, quantities and manual internal total-cost overrides remain unchanged, while private source snapshots may refresh internal margin calculations. Slab-multiplier customer totals remain locked until explicitly recalculated. Added 11 tests for all four kinds, excluded cost-only rates, manual overrides, cloud OTHER metadata, and stale Catalog rejection; registered in Cloudflare's 80-file test gate. The previous release was green, but **this batch's TypeScript/Vitest/Record/Vite build and authenticated browser QC are not yet verified**. See `docs/platform/52-existing-quote-catalog-reselection-346b.md`. Next: confirm deployment and perform actual customer-price, internal-cost, quote-save/reload and revision QC before widening scope.
>
> **Batch #346a live Catalog → Quote source parity (November 14, 2026; committed to `main`, build/authenticated QC pending):** The Catalog destination chooser now re-resolves all four Catalog types at final insertion, not only Sinks and OTHER. Material variants, active supplier purchase programs and Rate Book prices/cost references are fetched from their live hydrated stores by immutable ID; deleted/inactive selections cannot silently fall back to stale row data. Unspecified Material defaults use the current active Catalog choice, while explicit retired selections are rejected. Material supplier buying costs never seed customer sell rates; cost-only Rates stay private. Fixed a stale destination guard so failed insertion releases its retry lock. Added eight cases to `test:quick-quote`; existing Sink/OTHER, frozen Quote and privacy tests remain intact. No database, auth, RLS or production data changes; Cloudflare build and real-auth cross-tab/reload QC are still unconfirmed. Next #346b: existing Quote source-reselection, manual overrides and margin snapshot round trips; see `docs/platform/51-live-catalog-quote-pricing-346a.md`.
>
> **Batch #345 CRM linked-creation recovery (November 14, 2026; committed to `main`, deployment QC pending):** After user-confirmed #344 Cloudflare green, fixed a real Quick Create issue where creating a Deal from a Person record silently discarded failures from the direct Deal–Person insert. The contextual creation path now validates and loads the proper organization/local link scope before creating, awaits link acknowledgement, and preserves the created Deal ID with an Open created record recovery action on partial failure. Board Deal quick-create now returns a recoverable existing Deal ID and warning when a related Company/Person fails after Deal creation instead of permitting duplicate resubmission. Added normalized name preflight, locked partial-save form state, and a six-case regression suite with a local CRM/link reload. Read-only Supabase inspection confirmed `deal_people` composite organization foreign keys, uniqueness, RLS enabled, and membership/CRM-editor policies; **no live authenticated browser save was performed, and the current batch's Cloudflare build is not yet verified**. Next: confirm green and perform authenticated Company → Person → Deal → Quote / external-bid reload acceptance, then Catalog-to-Quote source parity (#346). See `docs/platform/50-crm-link-creation-recovery-345.md`.
>
> **Worktable and workflow reliability (November 13, 2026; source commits #318–#320):** Quick Create retains failed Deal/Account drafts and prevents duplicate retries after a partial relationship-link failure. External bid capture now guards double-submit, checks actual calendar dates, and closes its dialog on confirmed success. Records worktables restore a validated, device-local sort preference per directory without leaking a prior tab's sort. Reused action labels in grouped menus have unique UI keys. User confirmed batch #317 Cloudflare build green; subsequent #318–#320 builds, real-auth cloud saves, and mobile visual QC remain pending. No schema, Auth, or RLS changes.
>
> **Unattended CRM/mobile reliability continuation (November 13, 2026; batches #321–#323):** Deal–Person and Person–Deal link creation now uses shared normalized names and distinguishes already-linked records from new matches. Board Deal quick-create prevents double-submission, deduplicates staged People against all existing/selected People, and stays open for in-progress saves. The common dialog hook scopes Escape to the active dialog or nested record picker and avoids stealing focus back from a newly opened editor. Added targeted source-level regression assertions. Cloudflare build, authenticated persistence and real-device mobile QC for these commits remain pending. No Supabase/Auth/RLS or issued-quote changes.
>
> **Catalog Quote persistence — Batch #326 (source on `main`, build/authenticated QC pending):** Snapshot comparison now detects a different Catalog Material ID, Sink model/variant ID, Rate Book item ID, and OTHER item/variant ID even when prices and display labels are identical; Material supplier source recording changes are also detected. A normalized-cloud reload regression builds all four source types, verifies their frozen selling rates and private buying costs independently of subsequent Catalog price edits, checks legacy OTHER unit-cost fallback, and keeps frozen revision snapshots. This regression is included in both the regular quick-quote build gate and the dedicated Catalog quote test suite. It is a mocked reload, not an authenticated remote save/reload; no database, access-control, pricing or customer-facing projection changes. Next #327: mobile Quote cell focus/scroll/popovers, followed by Catalog table consistency and a real-auth workflow acceptance pass.
>
> **Mobile Quick Quote editing — Batch #327 (November 13, 2026; source committed, Cloudflare/mobile QC pending):** The user confirmed #326 green. Areas now shares the existing phone keyboard Prev/Next/Done accessory with Takeoffs; the shared toolbar does not trigger the Areas outside-click dismissal, and focused numeric fields are identified consistently. Spreadsheet keyboard navigation skips collapsed, hidden, or disabled controls, preventing the phone accessory from selecting desktop-only cells. Added focused source and navigation regression tests under the existing Quick Quote build gate. Physical iPhone keyboard, modal and viewport testing is not yet confirmed. This change does not alter desktop pricing, Quote persistence, database schema or customer-sharing behavior.
>
> **Mobile Quick Quote sheets — continuation #327c–#327e (November 13, 2026; Cloudflare/device QC pending):** Area and Takeoffs detail dialogs now scope Escape to focus within their own sheet and defer editing-field/picker cancellation to that control. Three sheet editors (Area quick panel, Area details and Takeoffs details) share a keyboard-viewport field-reveal hook using VisualViewport resize/scroll, with bottom scroll clearance and compact layouts while the keyboard is visible. In-sheet Material/Sink Catalog suggestion lists use visual-viewport-height caps instead of extending beneath the keyboard. Added unit and source regression checks to the standard Quick Quote build gate. #326 was confirmed green by the user; #327 commits remain unverified in Cloudflare and on real phones. No Supabase/RLS, issued-quote or customer-pricing changes.
>
> **Catalog worktable parity — Batch #328a–#328e (November 13, 2026; build/browser QC pending):** Sinks and OTHER now correctly match global Catalog search and section-local Find terms independently instead of concatenating them into an unmatchable phrase. Materials, Sinks, Rates and OTHER share the same non-destructive Reset filters & sort control, including the page-level Catalog search; it preserves pinned comparisons and Catalog data. Empty reference tables expose the same reset action when filters are active; mobile Materials/Rates filter chips and clear actions also clear the shared search. Material variants with all retired supplier programs, or all structured variants retired, no longer expose a Quote launcher that source validation rejects; truly unstructured legacy materials retain the quote action. Added unit/source regression checks to the standard Quick Quote build suite and a Catalog-to-Quote source assertion. Await Cloudflare green and actual mobile/desktop QC. No new database schema, auth/RLS, catalog record writes, customer quote pricing or issued contract semantics. Next: Batch #329 end-to-end Deal → Quote/external submission → Task/Activity/Calendar linkage validation.
>
> **Deal → Quote → submission workflow reliability — Batch #329a–#329d (November 13, 2026; source commits on `main`, Cloudflare/authenticated QC pending):** User confirmed #328e Cloudflare green. The Home Calendar's Quotes Sent badge and drilldown now count confirmed SalesShop customer deliveries and recorded external bids, not internally issued but undelivered documents. Both read the same proof predicate used by Deal submission Task guards, while closed-Deal historical backfills remain Calendar events but never auto-complete current Tasks. The unified Quote registry now uses the current revision's confirmed native delivery day (matching Home's local date) instead of `sentAt` / issuance timestamp; native Quote status and issued history are preserved. Home Recents distinguishes “Quote issued” from “Quote delivered” and retains both events. Added native + external cross-workflow regression for protected Deal Tasks, Quotes records, Calendar badges/drilldown and historical backfills; added the badge and workflow tests to the normal Quick Quote build gate. No new Supabase schema, Auth/RLS, customer price or persisted Quote format changes. Next: verify Cloudflare green, then live-auth external/issued delivery race, private Task syncing and iPhone selected-day drilldown.
>
> **Cloud submission reliability — Batch #330a–#330e (November 13, 2026; source commits on `main`, build/device QC pending):** Private Task cloud merges preserve a previously confirmed Deal submission proof when a second device edits the same protected Task with a later timestamp, while retaining the winning record's status, checklist and tombstone; proof is never copied across Deals/workspaces. For nonhistorical external bids, the CRM form now requires both the immutable Quote Sent Activity and linked Deal stage/amount/deadline to be acknowledged by Supabase before success or completion of Submit Quote Tasks. The Deal update has a stage guard; a lost acknowledgement on retry can be verified against exact persisted values using the same Activity ID. After remote acknowledgement, local CRM state is reconciled against the latest in-memory records, preserving unrelated edits and not reversing a more advanced Deal stage. Historical backfill still avoids Deal/Task modification. Added unit and mocked-cloud regression tests for merge, update success/failure, lost reply, retry, concurrent stage changes, and local state preservation; registered all in the Quick Quote build gate and updated existing external Quote source contract. #328e was user-confirmed green; #329 and #330 builds, live Supabase RLS and multi-device checks are still unverified. No database schema or policy changes. Next: confirm build, then authenticated submission across app reload, browser tabs and devices; follow-on QC for external correction and historic dates.
>
> **External submission retry recovery — Batch #331a–#331e (November 13, 2026; code committed, Cloudflare/live QC pending):** An identity-scoped browser storage envelope now preserves the original external bid Activity ID, recorder timestamp, sent date, amount and format across refresh, without a new database table. The external quote form restores pending attempts, locks their original details during retry, prevents another tab from silently replacing its pending ID, and requires an explicit warned discard to start a different submission. The marker is written before remote submission and cleared only after the Activity/Deal acknowledgement path completes. Added unit/source tests for identity isolation, storage failure, another tab replacing the pending record, pre-ack save ordering and form restoration. Added cross-device private Task proof replay regression, authenticated external correction mocks (same Activity, no Deal changes, denial and mismatched acknowledgement), plus simulated browser refresh after an acknowledged Activity but failed Deal write, followed by retry with the same ID. Registered all new tests in `test:quick-quote`. #330 was user-confirmed green; #331 TypeScript/Vitest/Cloudflare and real browser/multi-device validation are not yet confirmed. No Auth/RLS changes, schema migration, customer quote pricing or automatic write replay without user action. Next: confirm green #331, then Batch #332 global UI consistency and mobile QC; keep real Supabase multi-device validation outstanding until authenticated testing is available.
>
> **Shared Worktable system — Batch #332a–#332c (November 13, 2026; code on `main`, Cloudflare/device QC pending):** After user-confirmed #331 green, replaced five hand-coded Catalog `ss-worktable-surface` div wrappers (Materials, Rates, Builder material levels, Sinks and OTHER) with the same keyboard-focusable, labeled `WorktableSurface` component already used by Connections/Tasks/Quotes/Tags and Suppliers. All Catalog data, filtering, row expansion and quoting actions remain in their domain components. Removed Catalog's independent 46px heading/60px row constants in favor of the shared workbook heading and comfortable/compact row-density tokens, keeping expanded variant editors and mobile overrides intact. Consolidated the formerly separate Filter and Actions summary styles under one worktable menu trigger rule and added an inset focus ring for keyboard navigation across clipped/rounded tables. Updated legacy source assertions and added `worktableSurface332.test.tsx` to the normal build gate, including markup/accessibility checks. Source audit 14/14 passed; full TypeScript/Vitest/Vite, visual theme, tablet and phone QC are pending on Cloudflare. No database, permissions, quote pricing, Catalog data or record linkage changes. Next #332d: mobile toolbar/popover/scroll parity; #332e: record inspectors, linked-record controls and edit-field finish; #332f: visual/regression sweep.
>
> **Mobile Worktable usability — Batch #332d1–#332d5 (November 13, 2026; code on `main`, Cloudflare/device QC pending):** Filters, Actions and the Records Columns popover now share a viewport-aware native-details placement hook. It measures the currently visible screen (including VisualViewport zoom and the on-screen keyboard), shifts menus back within left/right screen margins, caps vertical size, and opens above a trigger when space below is insufficient. Existing click-away/Escape dismissal remains intact; re-render reattachment supports toolbars mounted later in portals, and scrolling within the menu avoids extra positioning/layout work. Responsive shared worktable CSS now provides 44px phone/coarse-touch controls, flexible Catalog paging with full-width extras rather than clipped toolbars, and momentum horizontal scrolling for surviving mobile tables (especially Activity/Notebook Pages). Catalog-specific high-specificity filter/reset/Tags button rules now honor the same touch dimensions. Added pure geometry tests for edge collisions, keyboard and zoom; added source regression guards to the standard `test:quick-quote` build gate. Source checks passed; full TypeScript/Vitest/Vite, actual iOS Safari, narrow desktop and mobile theme QC are not yet verified. No new overlay scroll parent, schema/auth changes, Catalog writes, CRM edits, or Quote pricing changes. Next: confirm Cloudflare green, then #332e consistent record inspectors, action menus and linked-record controls; #332f final UI regression and mobile walkthrough.
>
> **Record-page chrome and inspector consistency — Batch #332e1–#332e4 (November 13, 2026; code on `main`, Cloudflare/device QC pending):** Company, Person and Deal inline About-property editors now handle Escape uniformly for both select and input fields, clear stale validation errors as users change selections, guard cancellation during saving, and restore focus to the same property's edit button after Save/Cancel. Phone inline editors, Save/Cancel/pencil and the record-level More action meet 44px minimum touch size. The shared Record More menu now reuses the Worktable viewport-aware positioning helper (including software keyboard/zoom), opens upward when needed, dismisses to its trigger, and keeps the existing guarded record deletion workflow. A new `RecordUnlinkButton` owns confirmation, busy/error feedback, and button styling for CRM links, private Tasks, and direct Deal–Person relationships; each original caller still determines eligibility and the actual mutation, so issued/archived Quote links, internal company membership, protected bid Tasks, role previews and team permissions remain guarded. Record section jump controls now focus labeled Details/Records/Related regions after initiating a smooth scroll, improving keyboard and screen-reader navigation. Source/SSR regression coverage added to the standard Quick Quote gate and existing record tests updated. 27/27 targeted source checks passed, but actual TypeScript/Vitest/Vite/Cloudflare build and real desktop/mobile visual QC remain unverified. The Quote document editor and quote metadata view deliberately remain specialized; no document pricing, quote identity, Supabase schema/policy or business data changes. Next #332f: final visual and regression sweep across worktables and record inspectors, especially mobile iOS and WARM theme.
>
> **Final shared UI consistency pass — Batch #332f1–#332f4 (November 13, 2026; source on `main`, full Cloudflare/visual QC pending):** User confirmed the #332e record-gate hotfix green. The final pass removed a real Record relationship styling collision: generic entity-list buttons were full-width, accidentally expanding newly shared Unlink buttons. Scoped CSS now lays out associated Company/Person/Deal/Task records as a primary navigation control plus a compact, theme-token Unlink action, including contained phone-height behavior. Record More header triggers now match other 42px record actions on desktop; mobile More and section-jump controls are 44px. Details/Records/Related navigation now honors `prefers-reduced-motion` without sacrificing focus restoration. The previously unregistered `RecordPageLayout.test.tsx` is now in the normal build suite, with its stale “Connections” breadcrumb expectation updated to current “Records”. Added `worktableRecordVisual332.test.ts` to check shared rounded table surfaces, overflow/touch rules, role-safe Unlink code and computed header-text contrast for WARM/LIGHT/DARK palettes (all above 7:1 with current tokens). New source-level regression assertions cover Record link rows and control sizing. Source inspection only; Cloudflare TypeScript/Vitest/record-gate/Vite, interactive browser testing, and real-phone visual QC remain pending for #332f. No pricing, data, schema, Auth or RLS changes. After green: start #333 Catalog variant and management workflows; continue to defer Deal timeline/Gantt.
>
> **Catalog variant management — Batch #333a–#333g (November 13, 2026; source on `main`, Cloudflare/device QC pending):** After #332f code-level completion (its final build not yet confirmed), introduced a shared default-variant invariant for Sinks and OTHER: one active variant is the default when any are active, and none if all are inactive. Existing catalog IDs, variants and pricing are preserved; normalization repairs stale/multiple/inactive defaults during hydration and remains enforced after new variants, edits, duplication and deletion. Default checkbox UX now prevents selecting inactive variants or directly clearing the only valid default, instead allowing another active variant to be selected; editors explain this. Sinks cost sort now uses the active default SKU instead of the first variant's cost; OTHER worktable default cost/customer price no longer displays retired first-variant prices. Creating a Sink or OTHER item clears restrictive local/global search and table filters, preserving the chosen new Sink category and existing pin board, so its editor is visible. Pure helper (8 cases), live store-mutation (5 cases) and worktable contract (4 cases) regressions are registered in the normal Quick Quote build gate, covering default transitions, quote snapshot isolation and creation visibility. 22/22 source-level checks passed; actual TypeScript/Vitest/Record gate/Vite, authenticated cloud persistence, and mobile UI still require verification. No quote repricing, Catalog schema/auth/RLS migration, published document changes, or data deletion. Next #333h: item/model-level duplicate and bulk editing safeguards, then cross-Catalog data QC after green.
>
> **Current main-first priority (November 2026):** Cloudflare Worker `salesshop` serves `app.salesshop.work` from `main`; routine GitHub Actions are manual-only. The rest of this file is a long-term product vision and includes historical prototype-stage estimates, not current deployment instructions.
>
> **Current product structure:** HOME, RECORDS (Companies / People / Deals / Quotes / Tasks / More), CATALOG, and NOTEBOOK. RECORDS and CATALOG use the shared compact worktable system: rounded headers, one primary control strip, in-toolbar pagination, Columns, Filters, selection and pins. Quote documents include native SalesShop drafts and externally submitted bids. The Gantt / multifamily timeline remains deferred.
>
> **Near-term execution queue (updated November 12, 2026):** (1) Finish real-device and authenticated regression QC for quote creation, external-bid recording, persistence, selected-day Activity/Calendar, Tasks, and links across Deal/Company/Person; (2) normalize remaining record pickers and quick-create/link flows; (3) mobile worktable, popover, keyboard and layout parity; (4) Catalog material/sink/other variants and quote-pricing accuracy; (5) full quote/privacy/revision acceptance before security-sensitive releases. Keep Classic Quotes available. Never silently deploy staged Supabase RLS or Edge changes. See `AGENTS.md` for the active workflow.
>
> **November worktable quick-win batch (source changes on `main`, browser QC pending):** Global Quick Create now presents SalesShop and External Quote as equal choices using the existing recording dialog (Deal preselection when available); pinned Records can open a linked task or existing bulk-edit flow directly; Tasks no longer adds a duplicate statistics row above its standard worktable toolbar. Preserve count/selection visibility and avoid reintroducing separate filter/paging rows.
>
> **Follow-up quick-win batch (November 12, 2026; browser QC pending):** Log Activity's inline Person/Deal creator now uses the shared searchable Company picker, including creating and selecting a new prospect Company without navigating away. The same picker safely handles Enter for an exact/sole existing match or no-match creation without submitting its parent form. HOME's Calendar badge highlights now persist until the badge is toggled, the date changes, or the user selects Clear; matching On this day sections expand as before. Next: authenticated and mobile QC for nested pickers, record persistence, agenda drilldowns, and catalog/quote data parity.
>
> **Reliability/mobile follow-up (November 12, 2026; source changes on `main`, integration QC pending):** UnifiedRecordPicker now dismisses on outside interaction and Escape without closing a containing editor, serializes pending async creates/links to prevent duplicate requests, exposes saving state and an explicit 12-result search limit, restores focus only when no new editor has taken it, and caps mobile result scrolling. Direct Deal–Person creation explains partial cloud-link failures and lets users retry by selecting the newly created record, rather than creating duplicates. HOME Calendar badge focus no longer forces the agenda to scroll after unrelated history sections change. Next priorities: authenticated/cloud persistence checks, actual mobile visual QC, and Catalog-to-Quote pricing-data parity; no CI or browser check has been run as part of this source batch.
>
> **Catalog-to-Quote parity batch (November 12, 2026; source changes on `main`, build/browser QC pending):** Materials, Sinks, Rates, and OTHER variants now expose permission-aware Add to Quote from their worktables/pinned boards, sharing one themed destination chooser. Explicit inactive or deleted variant/program selections cannot silently fall back. Material costs remain private references; Sink quote snapshots now preserve finish, corner radius, bowl/total dimensions, and colors; OTHER items preserve variant identity, customer selling, private unit cost, and specifications. OTHER snapshots round-trip through the existing normalized quote `rate_reference` JSONB column without a schema change; current quote amounts use the frozen selling price, not catalog buying cost. Creating a new quote from Catalog now stores exactly one selected item atomically, rather than creating a blank starter line first. Next: automated build/cloud read-back and real-device visual checks, then Quote/Catalog pricing re-selection and revision acceptance. 
>
> **Mobile Takeoff Catalog search reliability (November 13, 2026; source changes on `main`, runtime QC pending):** Material and Sink Catalog comboboxes now hold search input locally; typing or abandoning a lookup no longer saves an incomplete custom name, unlinks the current Catalog reference, reprices the associated live SF row, or creates a separate cloud/Undo record on every keystroke. Seller must explicitly choose a variant or commit a custom Material/Sink (including Enter). The picker shows the currently committed choice while searching and caps phone results for keyboard usability. Material picks require the exact active variant and supplier program. Internal Area cost comparisons now resolve exact variant/program IDs from older frozen snapshots; unknown or unavailable ones no longer fall back to a different supplier price, and a visible warning appears after Catalog hydration while preserving old quoted costs. Added targeted regression assertions and included both Takeoff Catalog and selected-cost tests in the **18-file manual `test:catalog-quote`** suite. Automatic CI/build configuration is untouched. Full Vitest/typecheck, Cloudflare deployment, authenticated cloud reload and mobile visual QC remain unverified. Next: run the manual focused suite and typecheck in a full checkout, then review remaining Quote touch/keyboard behaviors without changing quoted selling prices.
>
> **Material source refresh and slab pricing protection (November 13, 2026; source changes on `main`, full build/browser QC pending):** Material quote-line source refresh now updates frozen supplier, variant and buying-cost references **without** silently changing customer SF selling rates, quoted totals, slab counts/multipliers or manual cost overrides. Slab-multiplier lines keep their original formula buying-cost input and selling total until the seller explicitly chooses **Recalculate slab selling total**, which displays the proposed new amount. First-time unpriced slab selection still initializes pricing from the Catalog. Material variant and purchase-program validation now rejects stale or inactive explicit choices instead of falling back, and legacy quoted snapshot IDs can resolve to their exact variant/program where available. Changing a quote line to a custom material also preserves its selling total. Expanded source-change comparisons to Material identity, slab dimensions, supplier and purchase metadata, with eight focused tests and a UI contract check. The manual `npm run test:catalog-quote` suite now includes **16 files**; automatic CI/build scripts remain unchanged. **Execution of full Vitest, TypeScript checks, authenticated cloud reload and phone/browser visual QC is still pending.** Next: focused test/typecheck in a complete checkout, then mobile Quote interaction polish and review of remaining Material/Takeoff price-link behavior.
>
> **Sink & Rate Catalog source preservation (November 13, 2026; source changes on `main`, browser QC pending):** Source refresh and reselection for existing Sink/Rate Book quote lines now update the frozen source details independently of the quoted customer price; applying a new Catalog price is a separate explicit action. Source-only refresh preserves quantity, current selling rate or flat total, visibility, and manual cost overrides. Incompatible Rate Book units or private cost-only/customer billing switches require a fresh charge, rather than silently changing billing behavior. Initial source selection still seeds Catalog pricing; initial Sink selection preserves a quantity entered ahead of time. Legacy snapshot IDs no longer silently resolve to a default Sink variant. Sink supplier/geometry and Rate Book description/code/notes changes trigger source-change detection even without a price difference. Added seven focused regression scenarios plus direct UI contract assertions, and the manual `npm run test:catalog-quote` now covers 15 focused files. **Do not treat source-level checks as an executed build or browser verification.** Next priority is a manual `tsc`/Vitest run in a full checkout plus mobile/Cloudflare verification, then apply the same explicit refresh pattern to Material source selection.
>
> **OTHER Catalog refresh/reselection (November 13, 2026; source changes on `main`, browser QC pending):** Quick Quote line editing and the General pricing sheet now share an OTHER product/variant selector. An explicit source refresh updates frozen specifications, SKU/supplier and private unit cost, but deliberately preserves customer selling rate/amount, quantity, visibility and manual total-cost overrides. Applying the current Catalog selling price is a separate action, available only for quantity-rate lines with a valid sell price. Inactive/stale variants and unit changes are rejected instead of silently changing the quote; cross-product selection is limited to matching billing units. Updated source-change comparison includes colors, supplier, unit and specification metadata. Added focused helper tests and responsive styling; the manual `npm run test:catalog-quote` suite now includes 14 regression files. **No typecheck, full Vitest, browser or authenticated Supabase run is claimed.** Next: verify deployed source refresh visually and confirm saved quoted prices through a real cloud reload before expanding the same explicit refresh pattern to Materials/Sinks/Rates.
>
> **Catalog cloud-read reliability/QC (November 12, 2026; source changes on `main`):** Extracted one shared quote-line JSON metadata codec for normalized cloud write/read of frozen OTHER products and existing Rate Book estimates, with compatibility for older records missing a separate unitCost. Added a pure round-trip regression suite and a source-level public API privacy check to ensure private Catalog cost/supplier fields never enter customer-visible line projections. An **isolated Node/TypeScript smoke run of the codec passed 5 of 5 scenarios**; this is NOT an authenticated Supabase read-back or a full repo typecheck. The new `npm run test:catalog-quote` command runs 13 focused regression files **only when invoked manually**; standard build/CI behavior remains unchanged. Do not auto-deploy or weaken Supabase policies. Next: run the full focused Vitest command and typecheck in a complete checkout, inspect Cloudflare deployment logs, authenticate to a test account, confirm old and new OTHER lines survive a full cloud reload, and check mobile quoting visually.
>
> **Catalog Quote lifecycle edit pass (November 12, 2026; source changes on `main`, test execution/browser QC pending):** Reselecting a Rate Book source preserves the seller's entered quantity when its unit is unchanged, but resets to the appropriate default when switching units or flat pricing. Manual selling edits from line fields, Review quick-fix and General totals now retain frozen Catalog references; sink/rate fields show when the entered customer price differs from the captured Catalog price. OTHER lines show quote-time product/variant and private unit cost in General details; internal estimates can recover missing legacy unitCost fields from the saved OTHER snapshot. Added pure lifecycle tests covering all four Catalog line types, General totals, private cost coverage, source switching, manual overrides and frozen revision reconstruction. Next: full Vitest/typecheck and authenticated cloud read-back, mobile visual QC, and an explicit Catalog snapshot refresh/reselection workflow for OTHER products.

# SalesShop Roadmap

> **December 7 coordination — CAD Lite handoff (P5):** Use the [matched v2 bridge and release gates](docs/product/cad-lite-salesshop-bridge-v1.md) as the current roadmap for CAD JSON import and direct drawing takeoffs. CAD drawing checkpoints remain browser-local; permanent Deal/Quote ↔ drawing links require a separate design review. The two apps are deployed independently from tested exact commits.

> Living product and architecture roadmap for SalesShop.
>
> The goal is not to reproduce every feature of HubSpot or Salesforce. SalesShop should become a focused, low-friction sales operating system for relationship-driven project sales: capture naturally, structure quietly underneath, quote effectively, connect to the systems the team already uses, and hand won work downstream cleanly.

## North Star

SalesShop should behave less like a database that salespeople must maintain and more like a **shared sales memory that builds itself while the team works**.

The intended lifecycle is:

```text
Relationship -> Opportunity / Project -> Quote -> Award -> Handoff
```

The visible experience should remain simple and human:

- Notebook
- Accounts / Companies
- Projects / Opportunities
- Quotes
- Search
- Tasks / Follow-up

The underlying platform can become much more sophisticated without forcing that complexity onto the salesperson.

---

## Product Principles

1. **Partial information is valid information.**
2. **Capture should not require classification first.**
3. **Write -> link -> promote** is preferred over forcing structured forms up front.
4. **The Notebook is a first-class workspace, not a CRM notes field.**
5. **A Project is not a board card.** The card is only one view of the project.
6. **A Quote is not the quote editor.** The quote is domain data with one or more presentations/editors.
7. **External systems should be linked, not duplicated unnecessarily.**
8. **SalesShop should own commercial context; specialist tools should own specialist data.**
9. **One underlying product, progressively disclosed by role and need.**
10. **AI should amplify good structured data, not substitute for it.**

---

# Roadmap Overview

| Phase | Goal | Major capabilities |
| --- | --- | --- |
| 0 - Product Discovery | Make the interaction model excellent | Notebook, paper system, Board, quote experiments, search/capture workflows |
| 1 - Architecture Foundation | Make future growth cheap | Domain models, stable IDs, repositories, migrations, services, events, integration links |
| 2 - Real Backend | Become a real shared application | Database, authentication, users, workspace, storage, API, backups |
| 3 - CRM Core | Become a credible CRM | Companies, contacts, projects, activities, tasks, relationships, timelines, views |
| 4 - Notebook Intelligence | Make SalesShop distinct | Linking, promotion, entity recognition, semantic search, voice, contextual memory |
| 5 - Professional Quoting | Replace fragmented quote workflows | Revisions, sections, alternates, allowances, pricing, PDFs, approvals, delivery |
| 6 - Communication & Files | Capture work automatically | Gmail/Outlook, Calendar, Drive/SharePoint, Slack/Teams |
| 7 - Workflow Automation | Reduce manual follow-up | Rules, triggers, reminders, assignments, notifications, scheduled actions |
| 8 - CAD Lite / Operations Integration | Connect commercial and technical scope | Shared project identity, takeoffs, variance checks, drawings, handoff |
| 9 - Management & Analytics | Support leadership | Pipeline, forecasting, conversion, aging, activity, revenue, account health |
| 10 - Platform Maturity | Make it trustworthy at scale | Permissions, audit logs, monitoring, security, retention, recovery, API/webhooks |
| 11 - Intelligence Layer | Make the system proactive | Summaries, extraction, meeting prep, suggested actions, natural-language retrieval |

These phases are directional rather than strict release boundaries. Some capabilities will overlap, but dependency order matters.

---

# Phase 0 - Product Discovery

**Status: current / ongoing**

SalesShop is still young enough that interaction design should remain fluid.

Current areas of exploration include:

- Physical-paper / binder-style Notebook experience
- Daily and freeform working pages
- Paper styles, annotations, Post-its, pencil marks, spatial objects
- Project and account boards
- Frictionless capture
- Memory / structured records underneath
- Flexible quote creation
- Search and promotion workflows

The objective is to learn how SalesShop should feel before locking the UI into heavy infrastructure.

---

# Phase 1 - Architecture Foundation

## Goal

Create enough architectural separation now that SalesShop can continue developing quickly without later requiring a CAD Lite-style multi-day excavation and migration.

This should be a **small foundation pass, not an enterprise rewrite**.

## Target domain model

Canonical concepts should exist independently of their UI:

```text
Workspace
User
Team

Company
Contact
Project / Opportunity

Quote
QuoteRevision

Notebook
NotebookPage
NotebookObject

Activity
Task
Reminder

File
IntegrationAccount
ExternalLink
```

## Important foundations

### Stable IDs

Adopt permanent IDs for all durable entities. Never rely on names, array indexes, DOM state, or UI-generated identity.

Example:

```text
company_...
contact_...
project_...
quote_...
page_...
object_...
activity_...
```

These IDs become especially important for integrations such as CAD Lite.

### Formal schema versioning and migrations

Replace ad-hoc normalization with explicit schema versions and migration steps.

```text
schemaVersion: 4

1 -> 2
2 -> 3
3 -> 4
```

Old data should remain loadable as the product evolves.

### Storage abstraction

The UI should not know whether data lives in localStorage, Postgres, or a remote API.

```text
UI
 ↓
Application services
 ↓
Repositories
 ↓
LocalStorage adapter today
API / database adapter later
```

Application code should prefer operations such as:

```text
projects.get(id)
projects.save(project)
quotes.create(data)
notebook.savePage(page)
```

rather than direct storage access throughout the app.

### Separate domain state from UI state

Persistent business data:

```text
project.status
quote.amount
company.name
notebookPage.objects
```

Transient interface state:

```text
selectedObjectId
activeTab
zoom
openFlyout
hoveredObject
sidebarCollapsed
```

These should not be mixed.

### Commands / services

Business actions should go through named operations rather than arbitrary state mutations.

Examples:

```text
createProject()
updateCompany()
moveNotebookObject()
linkNotebookObject()
promoteNotebookText()
createQuoteRevision()
changeProjectStage()
```

This creates future hooks for validation, saving, undo, events, synchronization, audit history, and automation.

### Lightweight event system

Establish a simple internal event model now.

Examples:

```text
project.created
project.updated
project.awarded
quote.created
quote.sent
notebook.object.linked
activity.created
```

Initially these events may only drive UI refreshes. Later they can drive integrations, workflow rules, notifications, and audit history.

### Generic integration links

Avoid adding provider-specific IDs to every business object.

Prefer a generic model:

```text
ExternalLink
- provider
- externalType
- externalId
- entityType
- entityId
```

A project could then be linked to:

```text
Gmail thread
Slack channel
Google Drive folder
CAD Lite project
HubSpot deal
```

without contaminating the core Project model.

### Notebook modularization

Keep the Notebook visually flexible, but separate:

```text
Notebook model
Notebook rendering
Notebook interactions
Paper styles
Annotations
Selection
Persistence
```

The current prototype-style accumulation of `final`, `qc`, `hotfix`, and similar layers should not become the permanent architecture.

## Realistic duration at current development pace

**Approximately 1-3 focused development days.**

A likely sequence:

1. Domain model + ownership rules
2. Stable IDs and schema conventions
3. Storage / repository abstraction
4. Formal migrations
5. Domain state vs UI state separation
6. Commands / services
7. Event bus
8. IntegrationAccount / ExternalLink foundations
9. Notebook modularization
10. Architecture regression / QC pass

The goal is to finish this quickly and return to product development.

---

# Phase 2 - Real Backend and Multi-User Foundation

## Goal

Turn SalesShop from a browser/localStorage prototype into a real shared internal application.

Target shape:

```text
Browser
   ↓
SalesShop API
   ↓
Database
```

## Core capabilities

- Durable relational database
- Authentication
- User accounts
- Workspace concept
- Server-side API
- File/object storage
- Environment/secrets management
- Backups
- Database constraints
- Sessions
- Basic roles / permissions
- Record ownership
- Reliable loading/error states
- Migration/import from prototype data

A likely early deployment model is one `World Stone` workspace with multiple users, while retaining a data model that could support additional workspaces later.

## Two definitions of completion

### Backend MVP

SalesShop successfully runs against cloud persistence with shared login-based access.

**Estimate: about 2-4 focused days after Phase 1.**

### Trusted internal deployment

SalesShop is reliable enough for roughly 10-15 real users to depend on in daily work.

Additional hardening should include:

- permission testing
- simultaneous-use testing
- data integrity checks
- deletion / relationship behavior
- backup and restore strategy
- session behavior
- failure handling
- device/browser testing

**Estimate: roughly 5-8 focused development days total for Phase 2 including hardening.**

The distinction matters: getting a backend working is fast; becoming comfortable treating the application as a system of record deserves deliberate testing.

---

# Phase 3 - CRM Core

## Goal

Become a credible operational CRM while keeping the salesperson experience lighter than traditional CRM software.

## Company / Account record

A mature account should be able to expose:

```text
Company
├── Contacts
├── Active projects
├── Past projects
├── Quotes
├── Activities
├── Tasks
├── Files
├── Related organizations
└── Integrations
```

Important capabilities:

- Account ownership
- Sales vs non-customer relationship classification
- Contact roles
- Account stages
- Project / opportunity stages
- Tags
- Custom fields where genuinely useful
- Duplicate detection and merge
- Import / export
- Saved filters / views
- Recent activity
- Relationship history
- Account status / health facts

## Contact record

- Company relationships
- Contact role/title
- Email and phone
- Project involvement
- Communication timeline
- Notes
- Tasks
- Last contacted / next follow-up

## Project / Opportunity record

- Company
- Contacts
- Owner
- Stage
- Due dates
- Value
- Quotes
- Scope / notes
- Files
- Activity timeline
- Tasks
- External integrations
- Award / loss outcome
- Loss reason

## Activity model

One normalized `Activity` concept should eventually represent:

```text
notebook note
email sent
email received
call
meeting
Slack message / event
quote created
quote sent
project stage change
file added
CAD Lite drawing update
award
```

This unified timeline is one of the most important mature-CRM foundations.

## Tasks / reminders

SalesShop must reliably answer:

> What do I need to do next?

Capabilities should include:

- due dates
- owners
- priorities
- project/company/contact relationships
- recurring tasks where appropriate
- completed history
- overdue follow-up views

---

# Phase 4 - Notebook Intelligence

## Goal

Make the Notebook the major differentiator rather than merely another CRM notes field.

The principle:

> Do not make the salesperson feed the CRM. Let CRM structure emerge from the salesperson doing normal work.

Example input:

```text
Called Austin. Blue Jay revision needs alternate pricing by Friday.
```

SalesShop could infer or suggest:

```text
Austin -> Contact
Blue Jay -> Project
alternate pricing -> project context
Friday -> possible task
```

without interrupting writing with mandatory forms.

Important capabilities:

- Link notebook text/objects to existing entities
- Promote content into Contacts, Companies, Projects, Tasks, Activities, etc.
- Entity recognition
- Context suggestions
- Semantic search
- Voice notes and transcription
- Quick capture
- Project/account-aware pages
- Search by remembered concepts instead of exact fields

---

# Phase 5 - Professional Quoting

## Goal

Evolve Quotes from a flexible prototype into a serious sales tool without losing the ability to create a simple rough quote quickly.

Potential quote model:

```text
Quote
├── customer
├── project
├── contact
├── revision history
├── sections
├── line items
├── alternates
├── allowances
├── exclusions
├── taxes
├── scope notes
├── internal costs
└── customer-facing presentation
```

Important capabilities:

- Simple or detailed quotes
- Sections
- Alternates / options
- Allowances
- Taxes
- Internal vs customer-visible information
- Quote templates
- Account / builder pricing profiles
- Revision snapshots
- Revision comparison
- Approval workflow
- Expiration dates
- PDF generation
- Email delivery
- Share links
- Customer acceptance / acknowledgement later

The existing estimator can remain a specialist calculation source while SalesShop increasingly owns the customer/project/quote lifecycle around it.

---

# Phase 6 - Communication and Files

## Integration architecture

Use a common foundation rather than one-off provider hacks.

Important concepts:

```text
IntegrationAccount
ExternalLink
Activity
WebhookEvent
SyncCursor
ProviderAdapter
```

Provider adapters may expose capabilities such as:

```text
connect()
disconnect()
fetchChanges()
handleWebhook()
search()
getRecord()
createAction()
```

## Email - Gmail / Outlook

Potential capabilities:

- Recent emails on Contacts, Companies, and Projects
- Automatic email Activities
- Thread-to-project linking
- Last-contacted tracking
- Send / draft from SalesShop
- Attach quote PDFs
- Suggested reminders from customer requests
- Surface unanswered customer communication

## Calendar

- Meetings become Activities
- Project/company association
- Meeting preparation view
- Upcoming meeting context
- Follow-up suggestions

## Files - Google Drive / OneDrive / SharePoint

SalesShop should usually **index and relate files rather than replace the file system**.

Potential relationships:

```text
Project
├── plans
├── bid package
├── quote
├── contract
├── shop drawings
└── supporting documents
```

## Slack / Teams

Potential capabilities:

- Link project/company to channel
- Post award or status notifications
- Convert meaningful messages into Activities
- Suggest project updates / tasks from conversation

---

# Phase 7 - Workflow Automation

## Goal

Move SalesShop from a passive database toward a system that helps coordinate work.

Examples:

```text
WHEN quote becomes Sent
THEN create salesperson follow-up task in 5 business days
```

```text
WHEN project becomes Closed Won
THEN notify PM team
     create handoff checklist
     create / link CAD Lite project
     create Drive folder
     optionally post award to Slack
```

```text
WHEN active opportunity has no activity for 14 days
THEN surface it in Follow-Up
```

Start with a handful of excellent built-in automations. A user-configurable rules engine can come later.

---

# Phase 8 - CAD Lite and Operations Integration

## Ownership boundary

**SalesShop owns commercial context:**

- Company
- Contacts
- Opportunity / project
- Commercial scope
- Quote
- Pricing
- Award status

**CAD Lite owns technical drawing context:**

- Layouts
- Geometry
- Pieces
- Sinks
- Cutouts
- Edges
- Slab layout
- Technical takeoff

The applications should remain separate products connected through stable IDs and explicit APIs/contracts.

## Shared project identity

A SalesShop project should be able to link to one or more CAD Lite projects via `ExternalLink` / integration records.

Potential workflow:

```text
SalesShop Project
    ↓ Create / Open CAD
CAD Lite Project
    ↓ technical takeoff
SalesShop Quote / Scope validation
```

Potential return data from CAD Lite:

- Layout count
- Piece count
- Countertop square footage
- Splash footage
- Sink count
- Cutout count
- Edge / miter quantities
- Slab estimates
- Drawing status
- Drawing revision
- Generated PDFs

## Scope variance checking

This is a major long-term opportunity.

Example:

```text
Quote Rev 4
8,300 SF quoted

CAD Lite Rev 7
8,421 SF drawn

Warning: 121 SF variance
```

Similar comparisons could detect sink-count, cutout-count, material, and scope differences.

## Longer operational lifecycle

Potential future chain:

```text
SalesShop
   ↓
CAD Lite
   ↓
FabShop / Production
```

The same project identity should follow the job through its lifecycle without merging the applications into one codebase.

---

# Phase 9 - Management and Analytics

Potential management capabilities:

- Pipeline by stage
- Forecast views
- Quote volume
- Win/loss rate
- Average deal size
- Sales-cycle length
- Aging opportunities
- Overdue follow-ups
- Activity by account / salesperson
- Revenue by customer
- Awards by period
- Lost reasons
- Dormant accounts
- Repeat customer behavior
- Account relationship facts
- Margin / pricing analysis where appropriate

Prefer transparent facts over opaque pseudo-scientific scoring.

---

# Phase 10 - Platform Maturity

Needed before SalesShop becomes a mission-critical company system or external product:

- Role-based permissions
- User deactivation
- Admin controls
- Audit history
- Monitoring and error reporting
- Backup / restore procedures
- Data retention
- Data export
- Integration token security
- API versioning
- Webhook reliability / retries
- Rate limiting
- Security logging
- Disaster recovery
- Deployment / rollback discipline

Potential roles:

```text
Salesperson
Manager
Estimator
Project Manager
Admin
Executive
```

Different roles may see progressively different levels of complexity while using the same underlying product.

---

# Phase 11 - Intelligence Layer

AI becomes most valuable after the CRM has good relationships, Activities, files, and integrations.

Potential workflows:

### Account / project recap

> What happened with BAR Construction this month?

SalesShop can summarize:

- emails
- Notebook entries
- quotes
- meetings
- Slack activity
- project updates

### Follow-up assistance

> What do I need to follow up on today?

### Meeting preparation

> Prepare me for my meeting with D.R. Horton.

### Natural-language retrieval

> Find the project where someone asked about a white quartz alternate in Spartanburg last winter.

### Suggested next actions

Use context to suggest tasks, reminders, follow-ups, or missing information without taking control away from the salesperson.

---

# Important Mature-CRM Capabilities We Are Still Missing

As of the current prototype stage, the largest missing pillars are:

1. Real backend and shared users
2. Unified Activity model
3. Reliable tasks / reminders / follow-up system
4. Strong Company / Contact / Project relationships
5. Integration framework
6. Professional quote model
7. Files / document relationships
8. Strong global / semantic search
9. Authentication and permissions
10. Workflow automation
11. Reporting and forecasting
12. Audit / reliability / security infrastructure

These are not all immediate priorities. They are the major capabilities needed to mature from prototype to trusted CRM.

---

# Capabilities We Do Not Need to Chase Soon

SalesShop should resist becoming an everything-suite.

Not near-term priorities:

- Full marketing automation platform
- Mass email campaign suite
- Customer support / ticketing system
- Website CMS
- Social media management
- Call center platform
- HR system
- ERP replacement
- Accounting replacement

SalesShop should integrate with specialist systems where appropriate instead of rebuilding them.

---

# Development Eras

## Era 1 - Make It Delightful

**Current era.**

Focus:

- Notebook
- paper interactions
- capture
- account/project Board
- quote experiments
- interaction design

## Era 2 - Make It Real

Focus:

```text
Architecture foundation
    ↓
Backend
    ↓
Users / permissions
    ↓
CRM core
    ↓
Activity timeline
    ↓
Search
```

This is the most important structural era.

## Era 3 - Make It Connected

Focus:

```text
Email
Calendar
Files
Slack / Teams
CAD Lite
Estimator
Accounting / production connections
```

This is where SalesShop should begin saving substantial administrative effort.

## Era 4 - Make It Intelligent

Focus:

```text
Automations
Dashboards
Forecasting
Semantic search
Meeting preparation
AI summaries
Proactive follow-up
```

---

# Near-Term Sequencing Recommendation

Continue interaction/product exploration only long enough to clarify the core model, then intentionally perform Phase 1 before the prototype grows much further.

Recommended sequence:

```text
Current product exploration
        ↓
Phase 1 architecture foundation
        ↓
Resume feature development where useful
        ↓
Phase 2 backend + multi-user foundation
        ↓
CRM core / Activity / Tasks
        ↓
Integrations and quoting maturity
```

At the current development velocity, Phase 1 should remain a short architectural investment rather than a long migration project.

---

# Long-Term Technical Principle

SalesShop should become the **commercial system of record**, not the owner of every piece of specialist data.

Examples:

| Information | Primary owner |
| --- | --- |
| Company | SalesShop |
| Contact | SalesShop |
| Sales opportunity / project | SalesShop |
| Quote / pricing | SalesShop |
| Award status | SalesShop |
| Activities / relationship history | SalesShop |
| Drawing geometry | CAD Lite |
| Pieces / sinks / cutouts | CAD Lite |
| Slab layout | CAD Lite |
| Technical takeoff | CAD Lite |
| Email source data | Gmail / Outlook |
| Documents | Drive / SharePoint / other file system |
| Accounting ledger | Accounting platform |

SalesShop should link these systems together around a coherent project/account identity.

---

# North-Star Outcome

A mature SalesShop should let a salesperson open a Company or Project and immediately understand:

- who the people are
- what has happened
- what is being quoted
- what the latest scope is
- what files and drawings exist
- what communication has occurred
- what needs to happen next
- whether technical scope still matches commercial scope
- where the opportunity stands

without requiring the salesperson to manually recreate every interaction in a CRM.

**The system should quietly build shared organizational memory while the team works.**
