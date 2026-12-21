# SalesShop form consistency pass

Source inventory based on main `e0c96eb`. This distinguishes form families from screens: a screen can contain several forms, and some editors do not use a native form element.

## Standard

- Keep required inputs first; don't put required fields behind a disclosure. Put optional creation fields under **More details**, closed initially, with the toggle alongside Back/Cancel and the primary action. It opens upward; collapsing preserves entered values. Cancel or Back discards an unsaved creation only where that is already the workflow.
- Use a single directly searchable relationship field with an anchored results popover, a pencil for an existing selection, and staged creation only when the containing record is saved. Don't replace a multi-select or specialized picker with a single-selection control.
- Use consistent label, helper, error, focus, disabled/saving, and action styles. Preserve permission checks, validation, existing defaults, persistence and links. A server-confirmed partial save must never look like nothing happened or allow a duplicate retry.
- Sheets scroll in their body within the measured mobile viewport. Keep their actions reachable with the keyboard up; use an explicit form action for changes that have consequences. Keep filters, spreadsheet cells, quote issue/send, imports, sign-in, and customer approvals distinct where their interaction semantics differ.

## Inventory and rollout order

| Family | Entry points and existing patterns | Pass / guardrail |
| --- | --- | --- |
| Record creation | Global/contextual Quick Create, Log Activity and Task inline Create New, Deals and Companies Board, Records toolbar and full Record forms, email's Person creation, guided Quote creation | First pass: shared More details control across Quick Create, Log Activity, and Board Deal; direct Company picker on Board Deal; do not change full record forms or email creation semantics in this pass. Review sidebar and toolbar duplicates next. |
| Activities, tasks, and calendar | Log Activity and edit-linked Deal, Task modal and bulk edit, activity previews, record follow-ups, home and notebook date/note dialogs | Activity and Task already share a record-editor shell, but secondary editors and bulk paths differ. Align save/cancel, error placement, accessibility and mobile focus; preserve drafts and completion/submission rules. |
| Deal operations and email tools | Project Actions templates and one-off milestones, Bid Due follow-up/task, email link and activity, Email to Project Actions, External Quote, Deal contacts/timeline/reminders | Compare due-date labels, link picker and action placement and keep suggested dates distinguishable from confirmed ones. Do not change duplicate prevention, deal ownership or send/quote gates. |
| Quotes and takeoffs | Quick Quote setup, customer fields, areas/pieces/sinks/materials, review/pricing, pricing schedule/manual sheet, CAD import/direct transfer, external quotes, preview/sending/signature | Keep spreadsheet navigation, price math, snapshots and issued forms unchanged. Standardize surrounding dialogs separately from cells. Do not change customer or private quote exposure. |
| Catalog, files, and notebook | Catalog material/sink/rate/tag/supplier forms, supplier imports, Files/link upload, Notebook note/promotion and calendar | Align actions/labels and picker appearance; preserve bulk and import review steps, private files, and permissions. |
| Account, configuration, and public | Company/team/access settings, organization directory, CRM field setup/import/automation, sign-in, public quote acceptance | Audit first; visual fixes can be isolated, but don't change authentication, role/permission, or approval behavior. |

Inventory method: searched production TSX for native forms, editable input/select/textarea controls, and dialogs (search alone does not prove runtime coverage). At the starting commit, 41 components contain a native form tag and 168 contain native input/select/textarea markup, including filters and cells. Follow the route and user action, not the component filename, when marking acceptance.

## First-batch acceptance and rollback

Browser coverage: Board create and cancel, name-only save/reload, optional fields collapsed by default, populated due date saved even after collapse, picker Escape only closing the popover, and shared Log Activity/Quick Create regressions. Use disposable local records. Run `npm test` and `npm run build`; verify exact Cloudflare production version and signed-in form without saving records. No database or permission changes. Roll back to `e0c96eb` (Cloudflare `0bfbf44c`) if the release breaks creation. Next batch: full Records and the email/Task/milestone side forms.

## Records directory batch

The People and Companies directory forms now share the mobile sheet body and action row, with Cancel and Create & open. People use the direct, floating Company search and still accept an email-only contact. Cancel and dismissal clear unsaved values. Companies still default to Prospect and existing records are not relabeled automatically. The Board action row keeps equal-height buttons at narrow widths. Next: align Project Actions and the email-to-milestone form without changing approval, linking, date confirmation, or save behavior.

## Project Actions and email milestone batch

Deal milestone and starter-checklist forms share the same Cancel/primary action row as the email milestone form. Due date and required grouping stay visible. Notes sit above the action row under More details, with existing notes open when editing; collapsing does not discard entered notes. The email form adds Cancel without altering explicit date review, suggested dates, duplicate prevention, browser-only source sharing, or the save call. No schema, authentication, or permission changes. Rollback baseline: `255950d` (Cloudflare `6b125652`).

Tablet and landscape checks also exposed stacked record panels overlapping as the workspace shrank the record grid below the height of its contents. The narrow workspace now keeps the grid at its natural height so scrolling, rather than overlap, makes form controls reachable. The wide record layout is unchanged.

## Task editor batch

Quick Create, Tasks and contextual Task entry points share the same editor. Title, related records and current deadline stay visible. More details beside Close and Save task reveals optional task, schedule, reminder, checklist and note fields above the actions. Closing keeps the recoverable draft on this device; the distinct Discard draft action clears it. Existing task defaults, link creation and save semantics, bid protection and completion rules are unchanged. Bulk changes keep their separate explicit review and apply flow. Rollback baseline: `099eaa0` (Cloudflare `3d225847`).
