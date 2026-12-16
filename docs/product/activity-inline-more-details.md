# More details for inline CRM creation

Only essential fields are visible by default in the shared Log Activity,
Activity edit and Task create-and-link forms. **More details** reveals optional
fields without navigating away or saving the parent. The disclosure sits on
the same row as Cancel and Create & link; the fields open above that row.

- Deal: bid due date, pipeline and next action. Save the original bid deadline
  on the Deal at creation so the existing calendar and submission reminder
  behavior applies. Never send a quote or advance its stage.
- Person: title, email and phone. Company selection remains accessible without
  expanding details.
- Company: relationship and alternate name (alias). Preserve Prospect as
  the default, guard against duplicate identities and reserve internal aliases.
- Collapse and reopen without dropping values; switching type or canceling
  clears the unsaved inline fields. A saved linked record is independent
  of saving the Activity or Task, as in the existing flow.
- Use existing fields and persistence. No schema, authorization, quote,
  or notification rollout. Validate using disposable local records and
  phone/desktop browser tests through the actual entry points.
