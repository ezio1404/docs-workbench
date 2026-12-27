# tools

Checks and measurement scripts for the app. Three kinds:

- **Static checks** read source files and need nothing running.
- **Browser checks** drive a running app in Chrome over the DevTools protocol
  (CDP). They are run by hand; nothing calls them.
- **Measurement and fixtures** produce numbers or test data.

## Static checks (wired in)

| Script | Run by | Checks |
|---|---|---|
| `check-web-file-lines.cjs` | `pnpm --filter @docs-workbench/web lint` | Line caps: 500 under `components/`, 900 under `features/` |
| `reader-prefetch-policy-check.cjs` | `pnpm run smoke:prefetch` | Prefetch fires on intent only; no broad prefetch |
| `reader-sidecar-deferred-policy-check.cjs` | `pnpm run smoke:prefetch` | Annotations and bookmarks load after the document body |
| `reader-prefetch-hit-rate-policy-check.cjs` | `pnpm run smoke:prefetch` | Prefetch hit-rate counters are still in place |
| `router-context-seam-policy-check.cjs` | `pnpm run smoke:prefetch` | Route loaders go through the router context seam |
| `reader-marks-prefetch-concurrency-policy-check.cjs` | `pnpm run smoke:prefetch` | Marks prefetch keeps its concurrency limit |
| `reader-cache-query-bridge-check.cjs` | `pnpm run smoke:prefetch` | The reader cache still bridges to TanStack Query |

These match source text, so they read every file with line endings normalized
to LF. They pass on a CRLF checkout.

## Browser checks (manual)

Start the app and a Chrome with a debugging port first, for example
`chrome --remote-debugging-port=9222 --user-data-dir=<empty dir>`.

The scripts do not agree on defaults. Check the top of the file, or pass the
flags:

| Group | Default app URL | Default CDP port | Override |
|---|---|---|---|
| `reader-*-cdp-check.cjs`, `router-url-compat-cdp-check.cjs`, `*-cdp-measure.cjs` | `http://127.0.0.1:5173` | 9333 | `--url`, `--cdp`, `--fixture`, or `APP_URL`, `CDP_URL`, `FIXTURE_PATH` |
| `reader-stress-click-cdp.cjs` | `http://127.0.0.1:4173` | 9222 | `--url`, `--cdp`, `--vault`, `--clicks` |
| `reader-rapid-switch-cdp-measure.cjs` | `http://localhost:8788` (the built app) | 9222 | `--url`, `--cdp`, `--vault` (required) |
| `reader-render-scope-cdp.cjs`, `board-*-cdp-check.cjs` | `http://127.0.0.1:5173` | 9222 | None. Fixed in the file |

### Reader and router

| Script | Checks |
|---|---|
| `reader-cache-query-cdp-check.cjs` | One fresh read per document; a cached click does not revalidate |
| `reader-prefetch-hit-rate-cdp-check.cjs` | Prefetch hit rate on the fixture vault |
| `reader-prefetch-viewonly-cdp-check.cjs` | Hovering a view-only file fetches no body; hovering Markdown does |
| `reader-sidecar-deferred-cdp-check.cjs` | Content is visible before annotations and bookmarks arrive |
| `reader-rapid-click-cdp-check.cjs` | Fast clicks end on the last file, with no hook-order errors |
| `reader-stress-click-cdp.cjs` | Click storms: hangs, settle time, stale overwrites, pending requests |
| `reader-rapid-switch-cdp-measure.cjs` | Whether the page keeps up with 10 clicks a second; `--throttle 4` slows the CPU, `--app zn` drives ZenNotes, `--rapid-only` is the short run |
| `reader-render-scope-cdp.cjs` | Which React components re-render on a warm click |
| `router-url-compat-cdp-check.cjs` | Old URLs still open the right page and tab |

### Board

Each takes a screenshot folder as its only argument, creates throwaway boards,
and deletes them afterwards.

| Script | Checks |
|---|---|
| `board-canvas-cdp-check.cjs` | Card layout, and no re-render of the board shell while dragging |
| `board-drawing-cdp-check.cjs` | Grid, colors, rulers and the "More" menu through tldraw's UI |
| `board-persistence-cdp-check.cjs` | Autosave, naming, reopen, cross-tab conflict, versions |
| `board-export-cdp-check.cjs` | Pages and PDF export (needs `pypdfium2` from the API environment) |
| `board-integrations-cdp-check.cjs` | Reader, Search, Ask and Compare to Board, and back |
| `board-shell-cdp-check.cjs` | The Board tab stays alive inside the app shell |

## Measurement and fixtures

| Script | Use |
|---|---|
| `reader-perf-cdp-measure.cjs` | Time file-open clicks over a sample of the tree |
| `runtime-metrics-cdp-measure.cjs` | Runtime metrics against the fixture vault |
| `create-runtime-metrics-fixture.py` | Build the synthetic mixed-format vault the checks above use. Default target `/tmp/docs-workbench-runtime-vault` |
| `preview-api-smoke.py` | Scan, read, search and indexing against a running preview. `just preview-smoke`; set `BASE_URL`, `VAULT_PATH` |

## Adding a script

- Name it `<area>-<what>-<kind>.cjs`, where kind is `policy-check`, `cdp-check`
  or `cdp-measure`.
- Put a comment at the top: what it checks, what must be running, how to run it.
- Add a row here. If it needs nothing running, add it to `smoke:prefetch` in
  the root `package.json`.
