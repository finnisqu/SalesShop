# December 1, 2026 — task save resilience and search indexing

Base: `f9ed0052bed017c8992be77b07b935f37d2dffe4`.
Routine source hardening. No schema, RLS, auth, Gmail, customer data,
credentials, billing, deployment configuration, or CI workflow changes.

## Personal tasks

- An absent private task document is distinct from an existing document whose
  schema/version or task list cannot be read. Previously an invalid document
  or one with unrecognized entries could be interpreted as empty or partially
  filtered, then overwritten on the next save. Reject unsupported shapes
  before both load/merge and upload; retain local work and preserve the existing
  cloud row. No migration or destructive repair is performed.
- Limit asynchronous callbacks, status updates, timers and retries to the
  currently active workspace and sync lifecycle. A superseded failed write
  must not clear the pending status of a newer queued edit.
- Add a scoped, explicit Retry sync action next to the error status. Recovery
  on reconnect/foreground remains throttled; a manual retry is not. Only the
  matching active scope can retry. Remove listeners on cleanup; dispatch no
  task contents. The pending/error status describes work kept in the
  workspace, without guaranteeing browser storage when it is unavailable.
- New mock-network/store lifecycle coverage includes no-row initialization,
  multi-workspace preservation, unsupported documents before load and upload,
  recovery retries, stale responses, queued writes and teardown. The existing
  timestamp, tombstone and submission-proof merge tests remain in the gate.
- Remaining limitation: the existing read/merge/upsert is not an atomic
  compare-and-swap across simultaneously writing devices. This batch does not
  alter the database contract or claim to solve that inter-device race.

## Global Search

- Do not map CRM, quote and notebook collections or parse notebook HTML until
  the search dialog is open with a nonblank query. Reuse the index as the query
  changes, rebuild it when source collections change, and discard it when idle.
- Strip each notebook page's HTML once instead of twice per index rebuild.
  Existing search ranking, navigation, quote hydration and role gates remain
  unchanged. A render test asserts zero collection traversals while closed.

## Acceptance

- Clean frozen Bun 1.4.4 install; lockfile unchanged. Production build passed
  (186 hardening tests, 1,043 Quick Quote tests, record gate and Gmail gates).
- Full suite: baseline 2,274 passed / 29 failed (2,303 total); candidate 2,289
  passed / 29 failed (2,318 total). All 29 failure names exactly match baseline.
- The new task and search tests run in the existing hardening build command.
- Local browser checks use only synthetic records, not production auth/data.
- Four new local Chromium tests passed at phone-390 and desktop-1280: create
  a deal, reload, search with no match/match/clear/reopen and open the found
  deal; create a due task and verify it persists after browser reload.
- The older broader HOME journey still waits for a Notes tab removed from
  Recents. Task creation completes before that timeout. This also fails in
  the unchanged base on both phone and desktop; leave the legacy journey for a
  separate review rather than deleting or weakening its assertions.
- Live authenticated cloud sync and Cloudflare deployment acceptance remain
  unverified. Do not label this release accepted until those are checked.
