# SalesShop — active development workflow

**Current arrangement (November 2026): the user elected to make routine fixes directly on `main`.** Do not silently create or require a DEV hosting project.


## Engineering operating standard — Superpowers-inspired (2026-12-15)

These rules apply to every agent (including delegated agents), even without the optional [Superpowers plugin](https://github.com/obra/superpowers). Use relevant installed skills when available. Project-specific branch, security, cost and release gates below still govern; this standard does not grant deployment approval.

### 1. Orient, scope and design before implementation
- Read this guide, applicable nested instructions, the active roadmap, continuation notes, existing code/tests and live branch/PR state. Record the starting SHA and working-tree status; protect existing user/agent edits. Never assume an earlier chat's HEAD is current.
- Establish the intended user outcome, acceptance criteria, non-goals, affected workflows and data invariants. Trace the existing implementation before adding another abstraction. Compare plausible designs and choose the simplest maintainable one; avoid speculative expansion and duplicate ownership.
- For substantial or cross-system features, record a short design and implementation plan in the appropriate roadmap or engineering notes: affected paths, tasks, test commands, edge cases, migration/release risk and rollback. Obtain approval for material product decisions or gated releases, not for every routine implementation step. An already approved roadmap is sufficient for work inside its agreed scope. For a small unambiguous fix, a brief plan and acceptance checklist suffice.

### 2. Isolate and execute
- Use the repository's branch policy; use an isolated branch/worktree for substantial, risky or parallel work. Verify the base ref and test baseline where possible. Do not reset, force-push or overwrite concurrent work. Keep each change narrowly scoped, reversible and reviewable.
- Work in dependency order. Delegate independent tasks only when agent tooling is actually available and file ownership is disjoint; give each agent the spec, boundaries, tests and expected deliverables. Integrator owns final verification. Do not claim delegation or independent review if none occurred.
- Continue through approved batches without repeatedly seeking permission for routine steps. Update the plan when evidence changes; stop at a real safety/authorization blocker or material scope decision. Do not add unrelated features as part of a fix.

### 3. Test-driven development (red / green / refactor)
- For behavioral changes, first reproduce the defect or write an acceptance/regression test that fails for the intended reason. Observe the failure against the baseline. Implement the smallest correct fix, observe the test passing, then refactor while keeping tests green. Test behavior and invariants, not incidental implementation details.
- Cover normal use, meaningful boundaries, invalid input and failure/recovery. Add integration/browser tests for cross-layer or UI behavior; unit tests or source-string assertions alone do not establish user-visible correctness. Preserve existing test coverage; never skip, weaken, delete, mock away the defect, or widen tolerances simply to obtain green checks.
- Docs-only/nonbehavioral edits need a scope and diff review rather than fabricated failing tests. If execution is unavailable, record the intended test, exact command and limitation; mark code as unverified and respect release gates. No claim of red/green without actual execution.

### 4. Systematic debugging
- Reproduce and collect evidence (steps, inputs, exact environment, errors/logs, recent changes). Trace data/state/events to the first incorrect behavior and compare a working path. State one testable hypothesis, isolate it, and prove the cause before changing production behavior.
- Fix the root cause in the authoritative layer and add a regression. Avoid speculative CSS overrides, retry loops, duplicate listeners, broad catches, timing hacks and unrelated refactors. If repeated attempts fail, revisit the architecture or ask for missing evidence rather than stacking patches.

### 5. Review and verification before completion
- Review the actual diff against the approved spec first, then for correctness, security, maintainability, accessibility, performance, compatibility and regression risk. Use a separate reviewer for substantial changes when available; otherwise do a distinct self-review and label it accurately. Resolve critical/high findings before release.
- For UI changes, test real browser workflows at representative desktop, narrow mobile and tablet widths where relevant, including keyboard focus, scrolling, touch, modal/popup dismissal, empty/error states and reload. A screenshot or static CSS check alone is insufficient. Label simulated touch/keyboard separately from physical device verification.
- Run focused tests, relevant regression suites and repository-required build/type/lint/browser checks. Re-run checks after the last behavioral edit. Verify the tested commit matches the candidate. Report exact commands/results, failures and checks not run; distinguish local tests, CI, staged runtime and production acceptance.
- Before merging/publishing, re-check live refs, required approvals, diff, rollback and environment. After deployment verify the actual served build SHA and relevant authenticated workflow where possible. Never infer deployment or live acceptance from a GitHub push or green CI. No fabricated test counts, commits, reviews or deployments.

### 6. Continuity and definition of done
- Record the plan/checkpoint, completed criteria, test evidence, known limitations, branch/commit/PR, release status, and next concrete task in the active project documentation. Keep historical snapshots clearly labeled; do not let them override current decisions. If work stops midway, leave an actionable handoff and identify unfinished items.
- Use explicit statuses: planned; implemented/unverified; locally verified; review/CI passed; merged; deployed; runtime accepted. Only claim the status supported by evidence. The completion report should describe what changed, what was actually verified, remaining risks/blockers and the next step. A partial batch must not be represented as a finished phase.

### SalesShop application checks
- Follow the active main-branch policy below for contained routine fixes; use short-lived review branches for substantial/risky changes. A local worktree is not a new DEV hosting project. Group related changes into one source-reviewed commit; keep manual CI and Cloudflare quota policy intact.
- For quote work, consult `docs/QUICK_QUOTE_ACCEPTANCE.md` and `ROADMAP.md`. Reconcile area/project/material totals, units, repeated quantities, pricing/margin/rounding, snapshots/revisions, saved/reopened quotes and customer-visible output; verify against representative synthetic spreadsheet fixtures where relevant. Preserve current issued quotes and separate internal costs from customer-facing data.
- For forms, verify shared modal/sheet controls with mobile Chrome/Safari viewport and virtual keyboard behavior: focus, input visibility, scroll containment, save/cancel, rotation/resize and reopening. Check affected sibling forms, not just the reported page. Record any unavailable physical-device test.
- For CRM, Gmail, files and tasks, test link integrity, permissions, save/reload, retries and deduplication. Use synthetic fixtures; never test with real customer records without authorization. Sensitive auth/RLS/storage changes require the existing security gates.
- Local baseline: Bun 1.4.4, `bun install --frozen-lockfile`, `npm test`, `npm run build`; use focused Vitest and `npm run test:visual`/relevant Playwright flows when warranted. Do not enable automatic Actions or dispatch costly/redundant runs contrary to owner policy. Record release evidence separately from source verification.

## Existing deployment and safety policy

- Production: Cloudflare Worker `salesshop` at `https://app.salesshop.work`. The owner confirmed sign-in after the hosting cutover. Production data remains in the existing Supabase project.
- Source: `finnisqu/SalesShop`, active branch `main`. Inspect its current SHA before writing. Never wholesale-merge `architecture/react-foundation`: that branch has unreviewed extra DEV hosting files, password gateways and local-preview sandbox behavior.
- Process: contained, source-reviewed changes, preferably grouped into one atomic commit to avoid repeated Cloudflare builds. GitHub Actions checks are currently manual-only; see the rules below. Runtime/browser/security acceptance remains required for high-risk work.
- GitHub Actions: **currently manual-only** as of December 1, 2026 (checked-in workflow configuration). `SalesShop CI` provides TypeScript/Vite build and all Vitest unit tests via `workflow_dispatch`. Navigation smoke, workbook/browser QC, visual QC, and disposable PostgreSQL RLS checks likewise require manual dispatch. Do not re-enable automatic triggers without confirming the owner’s desired policy and quota.
- The `.github/workflows/react-foundation.yml` filename is historical; its workflow now does **checks only**, not GitHub Pages deployment. Cloudflare Workers Git integration still independently deploys `main`. Passing Actions does **not** gate Cloudflare publication; do not call a pushed commit release-accepted until deployment and real-auth acceptance are verified.
- `Supabase Staging Privacy Role Matrix` stays **manual-only**, tied to `sales-shop-privacy-staging` and disposable accounts/secrets. Never auto-run staging against production or provision a billable staging branch without approval.
- Hosting: Cloudflare Workers Git integration performs the Vite build and deployment on `main`. Never add back `public/_redirects` (it caused a Cloudflare redirect loop).
- UI: the build badge reports the **loaded bundle's** branch and short Git SHA, not the latest moving GitHub HEAD.
- Safety: normal fixes can flow directly to production, but changes to Supabase schema/RLS/Auth, private quotes, customer sharing, credentials, or major irreversible workflows require explicit review and an appropriate release gate. Never expose service-role keys in client code.
- Rollback: record the last known good Git SHA and Cloudflare deployment before a risky change. Confirm the new Cloudflare deployment and smoke-test login/Quotes/HOME manually; do not claim runtime QC without evidence.
- Next task: continue addressing specific SalesShop workflow issues on `main`. The October DEV HOME scrolling correction and build badge were selectively brought into main; no DEV sandbox/password settings were copied.
