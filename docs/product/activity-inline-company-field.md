# Single Company field in inline Deal and Person creation

Company now opens search directly from the field. After a selection, the same
field displays the company name and keeps a pencil visible to reopen search.
Escape, blur or leaving search without choosing restores the last selection;
**Leave unassigned** clears it intentionally. The shared results popover still
supports staging a new company until the parent Person or Deal is created.

On desktop, Company sits beside Deal name or Full name. On narrow screens the
fields stack. The step only affects the shared inline editor, not the initial
Related records picker or Company pickers on other CRM screens. No database,
authentication, permissions, or deployment changes are needed for the UI.
