# December 2, 2026 — isolate Notebook rich-text startup

Base and rollback reference: `a5069e96131e64c392b41a9625e791df7c0a0e95`.
Revert this atomic commit or redeploy the prior known-good Cloudflare
deployment if authenticated acceptance fails.

## Changes

- Load the Tiptap/ProseMirror runtime only when an editable Notebook page or
  developer Headquarters Notebook is opened. The primary and companion pages
  share one stable lazy component. Deferred editor error boundaries preserve
  the surrounding workspace, report a failed load and never auto-reload.
- Do not change rich-text content handling, editor-ready callbacks, editor
  identity on ordinary edits, persistence, formatting, access checks, or
  application routing. The Headquarters tab retains its existing store
  availability check.
- Production hardening gate includes four new source-level checks. Optional
  `npm run audit:startup` inspects production static chunks and fails if any
  Tiptap/ProseMirror runtime is eagerly loaded. It builds in memory, not deploys.
- Added browser coverage for delayed and failed downloads, persisted text,
  companion-page editing, and navigation back to Home.

## Measured production build

Identical frozen Bun 1.4.4 install with unchanged lockfile SHA-256
`af0f184e1189d624303293ab2c5b4333bc503b2f1a3ae20d37eed4f4b78edd9f`.
Ran Vite production builds with `--manifest`; traversed static imports from
`index.html`, deduplicated CSS, and counted emitted bytes. Gzip estimates use
Python gzip with level 9 and mtime 0 on each emitted file, not HTTP
measurements. Dynamic chunks excluded; first Notebook use still downloads
the editor.

| Startup assets | Base bytes | Candidate bytes |
| --- | ---: | ---: |
| JS raw | 3,036,119 | 2,625,081 |
| JS gzip | 816,503 | 688,085 |
| CSS raw | 2,176,653 | 2,176,653 |
| CSS gzip | 296,414 | 296,449 |
| JS + CSS gzip | 1,112,917 | 984,534 |

Initial JS decreased 13.54% raw, 15.73% gzip; combined compressed JS/CSS
decreased 11.54%. CSS raw size did not change. The build manifest places
both Notebook editors and their shared rich-text chunk outside the
entry's static closure. The optional audit independently found 31
Tiptap/ProseMirror modules in the emitted chunks and zero in startup.
Its JS size estimates use Node gzip on in-memory chunk code and can differ
slightly from the emitted-file measurements above.

## Validation

- Frozen Bun lockfile installation: 434 packages; no dependency changes.
- `npm test`: 412/412 files, 2,322/2,322 tests passed; none skipped.
- `npm run build`: TypeScript, hardening (190 tests), Quick Quote (1,043
  tests), record source gate, all Gmail gates, and Vite passed.
- `npm run audit:startup`: passed actual production runtime-graph assertion.
- Four new local Playwright Chromium tests passed (phone-390 and desktop-1280),
  including failure containment, split Notebook text editing, reload
  persistence, and existing text preservation. Initial test authoring used
  the desktop nav on phone; corrected to use the mobile navigation drawer.
- Existing HOME Quick Create task, Notebook, Deal and Company journey passed
  again on both viewports. Browser tests used local demo data; new tests
  explicitly blocked non-local network requests.
- Large-chunk and ineffective PricingDocumentEditor split warnings remain.
  CSS still takes 2.18 MB uncompressed, and is a future optimization target.
- No Supabase schema, authentication/authorization, credentials, billing,
  Gmail, private Quote/customer sharing, data mutation or CI trigger changes.
  Cloudflare deployment and authenticated production (including developer
  Headquarters Notebook) acceptance remain unverified.

Next: investigate the startup CSS cascade and remaining large entry graph.
Prefer scoped lazy styles with verified cascade ordering and phone/desktop
visual regression checks; avoid changing protected Quote workflows without
review.
