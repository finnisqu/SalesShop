# SalesShop repository maintenance

## Keep the active paths easy to find

- `src/` and the root Vite entry are the maintained React application. The root prototype styles and `js/` are historical. Do not remove or move historical files, release notes, or live references just to reorganize the tree.
- Read [AGENTS.md](../../AGENTS.md) before changing release behavior. Start with the [product roadmap](../../ROADMAP.md) and follow linked feature-level tests and release notes. Keep earlier release notes intact rather than maintaining two copies of the current plan.
- Local Playwright reports and evidence live under `artifacts/playwright-report/` and `artifacts/playwright-results/`. Keep screenshots and traces out of Git, particularly when they show account data. Store durable test cases in `e2e/`, not generated bundles or logs.

## Measure startup first

After a frozen Bun install, this command builds in memory and reports deduplicated static startup JS and CSS, both raw and gzip. It still checks that the rich-text editor stays outside the entry's static imports.

```sh
npm run audit:startup
```

December 8, 2026 manifest cross-check, same lockfile and local build settings:

| Candidate | Initial JS (gzip bytes) | Initial CSS (gzip bytes) | Combined (gzip bytes) |
|---|---:|---:|---:|
| Main `1ec3fc0` | 722,745 | 302,087 | 1,024,832 |
| Estimating review `b51791b` | 740,789 | 302,236 | 1,043,025 |

These are compressed build-sample sizes, not measured load times or Cloudflare transfer bytes. Vite's static entry graph includes the above assets; deferred editors and other route chunks are excluded. The biggest build artifact is not necessarily part of initial load. The next optimization should use the entry graph and check normal quote navigation and public PDFs before changing when any CSS or editor loads.
