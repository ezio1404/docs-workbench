# Frontend Rating — `apps/web/src/**`

**Stack:** React 19 (StrictMode), TanStack Router 1.170 (code-split,
typed search), TanStack Query 5.100, Vite 6, TypeScript 5.7, Tailwind 3 +
CVA + `tailwind-merge`, `markdown-it` + `dompurify`, Radix Popover,
`lucide-react`, lazy-loaded `pdfjs-dist`, `docx-preview`, `xlsx`,
codegen via `openapi-typescript`.
**Size:** ~19.6k TS/TSX LOC total (incl. ~2.3k generated `api-types.ts`);
20+ feature folders under `src/features/*`, 30+ components under
`src/components/*`.
**Lens:** local-first, single-user SPA in front of a `127.0.0.1:8787` API.

## Score

| Dimension | Score | One-line verdict |
|---|---:|---|
| Standards | **3.5 / 5** | Modern React 19 + Router + Query, typed OpenAPI client; **no runtime tests**, no ESLint, only `tsc` + a custom line-count script. |
| Performance | **4 / 5** | Code-split routes, intent preload, conditional ETag flow, prefetch queue with priority + cancel, lazy heavy renderers. |
| Scaling (local) | **3 / 5** | Per-vault reader caches and persisted snapshots scale; provider stack is 8-deep and a 894-line cache store openly duplicates TanStack Query. |
| Usability | **3.5 / 5** | Strong reader/compare/search/ask split with URL state, persisted workspace, command palette; no keyboard shortcuts beyond the lightbox. |
| Tech utilization | **4 / 5** | Uses the chosen stack near its sweet spot: typed routes, lazy components, Query as a cache, SSE via `fetch` ReadableStream. |
| Trade-offs | **3.5 / 5** | Many trade-offs are documented in comments; the cache-store overlap with Query is a known un-paid debt. |

**Weighted: 3.6 / 5 (B).**

---

## 1. Standards — 3.5 / 5

**Evidence of strength.**
- **React 19 with `StrictMode`** at the root
  (`apps/web/src/main.tsx:11-14`). No legacy class components.
- **TanStack Router with typed search.** Routes declare
  `validateSearch: validateCompactRouteSearch` and route components are
  `lazyRouteComponent(() => import(...))`
  (`apps/web/src/routes/router.tsx:48-83`). `defaultPreload: "intent"`
  is set on the router (line 91).
- **OpenAPI-driven type safety.** `openapi-typescript` runs against
  `/openapi.json` (`apps/web/package.json:12`) producing
  `src/lib/generated/api-types.ts` (2,281 lines). The hand-written
  `openApiUrl<P,M>` / `openApiJson<P,M>` wrappers
  (`src/lib/openapiClient.ts:42-96`) extract `parameters.query`,
  `parameters.path`, `requestBody`, and `responses[200]` from the path map
  generically — a refactor on the BE breaks compilation, not at runtime.
- **Discriminated union for conditional fetches.**
  `OpenApiConditionalResult<T> = {status:"fresh"|"not_modified"}`
  (`openapiClient.ts:32-35, 98-121`) — the right shape for forcing the
  caller to handle 304 explicitly.
- **DOMPurify in the markdown pipeline** alongside `markdown-it`
  (`apps/web/src/lib/markdown/index.ts:1-2`). Defense-in-depth against
  user-controlled markdown content even though the source is local.

**What pulls it down to 3.5.**
- **No runtime tests.** `apps/web/package.json:11`:
  `"lint": "pnpm run lint:lines && tsc --noEmit"`,
  `"test": "tsc --noEmit"`. Type-checking is not a test. Compared to the
  BE's ~2.3k LOC of pytest, the FE has zero behavioral coverage.
- **No ESLint config.** Only `tsc` + a custom Node script enforces code
  quality (`tools/check-web-file-lines.cjs`). No `react-hooks/exhaustive-deps`
  rule, no `@typescript-eslint`.
- **`apps/web/src/bones/` is an empty directory.** Either ship it
  populated or remove it — sitting empty signals an abandoned step.
- **Manual `Omit/WithRequired` re-shaping** of generated types is heavy
  in `apps/web/src/lib/api.ts` (e.g. lines 22-78). It works, but every
  re-shape is a place where the BE’s contract is implicitly tightened by
  the FE; lint-style discipline would catch divergence faster.

---

## 2. Performance — 4 / 5

**Evidence of strength.**
- **Code-split routes via `lazyRouteComponent`** for reader, search,
  compare, ask (`src/routes/router.tsx:48-83`). Initial bundle does not
  carry feature code.
- **Heavy renderers are lazy.** `PdfViewer.lazy.tsx`,
  `SpreadsheetViewer.lazy.tsx`, plus `AskWorkspace.lazy.tsx`,
  `CompareWorkspace.lazy.tsx`, `ReaderWorkspace.lazy.tsx`,
  `SearchWorkspace.lazy.tsx` (`src/components/*.lazy.tsx`,
  `src/components/view-only/*.lazy.tsx`). `pdfjs-dist`, `docx-preview`,
  `xlsx` are not pulled into the initial chunk.
- **Conditional fetch flow is wired end-to-end.**
  `readDocumentConditional`, `getAnnotationsConditional`,
  `getBookmarksConditional`, `getAiMemoryConditional`
  (`src/lib/api.ts:139-149, 192-201, 230-239, 376-385`) send
  `If-None-Match` and let 304s bypass JSON parsing.
- **Prefetch queue with priority + cancel.** The reader resource cache
  defines `DocumentPrefetchPriority = "intent"|"visible"|"background"`,
  `MAX_CONCURRENT_DOCUMENT_PREFETCHES = 2`,
  `MAX_DOCUMENT_PREFETCH_QUEUE = 40`, and
  `cancelLowPriorityDocumentPrefetches`
  (`src/features/reader-cache/readerResourceCacheStore.ts:16-100`).
- **Performance instrumentation exists.**
  `installReaderPerfCollector()` runs at boot
  (`src/main.tsx:5-8`), and the reader cache calls `emitReaderPerf` (line
  14 of the store). The FE actually measures itself.
- **`refetchOnWindowFocus: false`** at the QueryClient root
  (`src/lib/queryClient.ts:3-10`) — appropriate for a local desktop-style
  app where the user's focus is constant.

**What pulls it down to 4, not 5.**
- **`StrictMode` in development double-invokes effects** — combined with
  the 8-deep provider stack and the bridge component, the reader-cache
  store has to be defensive about referrer accounting
  (`readerResourceCacheStore.ts:34-99`). Not a defect, but it explains why
  the file is large.
- **No bundle-budget gate.** The line-count script enforces file size, not
  bundle size. With `pdfjs-dist` 5.x + `xlsx` + `docx-preview` in the
  dependency graph, a regression that eagerly imports one of them would
  not be caught by CI.
- **No Service Worker / route data preload** beyond intent-based router
  preload. For a local-first app that could keep working offline, this is
  a missed lever.

---

## 3. Scaling (local lens) — 3 / 5

**Where it scales.**
- **State is sharded.** Vault, reader, compare, search, marks, theme,
  command palette, and AI chat each have their own provider + reducer
  (`src/app/AppProviders.tsx:30-61`,
  `src/features/reader/ReaderProvider.tsx:107-183`,
  `src/features/vault/VaultProvider.tsx:103-152`). State changes do not
  cascade across the whole tree.
- **Per-vault persistence.**
  `workspaceStorageKey(vaultId) = "docs-workbench.workspace.v1:" + vaultId`
  (`src/features/persistence/workspaceStorage.ts:32-34`) — vault switches
  do not collide.
- **Vault fingerprint watch.** `useVaultFingerprintWatch` only
  re-fetches when the BE fingerprint hash changes
  (`src/features/vault/VaultProvider.tsx:159-164`); this is the
  cooperating end of the BE's `/api/fingerprint`.

**Where it does not.**
- **`readerResourceCacheStore.ts` is 894 lines** and explicitly tagged as
  duplicating TanStack Query
  (`tools/check-web-file-lines.cjs:8-15`:
  *"FE-PLAN Phase 5 will rewrite by wrapping around TanStack Query
  rather than splitting in place"*). It re-implements in-flight tracking
  (`InFlightEntry<T>` with `controller`, `referrers`, `promise`,
  `id`), referrer scoping, multi-resource invalidation, prefetch
  priority — concepts that Query already models.
- **8-deep provider nesting** in `AppProviders.tsx:30-61`. Adding a
  cross-cutting concern means another provider. Once you add the
  `ReaderMarksBridge` bridge component (lines 63-74), the dependency
  shape becomes "marks needs vault and active reader doc," which is
  exactly the coupling Query/Atomics solve. The current code routes
  through React context with refs and reducers.
- **`useAppShellController.ts` is 655 lines** orchestrating ~25 hooks
  (`src/features/workspace/useAppShellController.ts:1-100` shows the
  imports). It is the gravitational center of the FE: a single hook
  binding every feature together. Adds friction to "open a new page" or
  "split a feature out."
- **`apps/web/src/lib/markdown/index.ts` is 746 lines** of inline
  rendering rules (`markdown-it` plugins with stack tracking, task lists,
  copy buttons, frontmatter, etc.). Justifiable for the product, but it
  is the single largest hand-written FE file.

These are scaling concerns *within the local lens* — the app works fine
today; they are friction multipliers on the next big feature.

---

## 4. Usability — 3.5 / 5

**Evidence of strength.**
- **Four distinct workspace pages** (reader/search/compare/ask) with
  consistent URL-state encoding
  (`src/lib/urlState.ts`, `src/routes/searchValidators.ts`).
- **Command palette** as a top-level provider, distinct from the right
  drawer, and integrated with workspace actions
  (`src/components/CommandPalette.tsx`,
  `src/features/command-palette/CommandPaletteProvider.tsx`).
- **Persisted "last workspace"** across sessions via
  `docs-workbench.last-workspace.v1` + per-vault
  `docs-workbench.workspace.v1:<vaultId>`
  (`src/features/persistence/workspaceStorage.ts:1-110`). Open tabs,
  recent files, pinned docs, compare selections, sync-scroll preference,
  reader scroll positions per path — all survive reload.
- **AI drawer treats agent identity visually.** `--agent-accent` CSS
  variable bound per selected agent
  (`src/components/AIChatDrawer.tsx:75-95`); the same accent is reused
  across the agent badge, drawer border, and message styling.
- **Test hooks exist for headless control.** `window.__APP_TEST_HOOKS__`
  is declared
  (`src/features/workspace/useAppShellController.ts:36-48`) so an
  external harness can drive the UI — but there is no harness in this
  repo.

**What pulls it down to 3.5.**
- **No real keyboard navigation surface.** The image lightbox handles
  Esc/+/- but the workspace itself doesn't ship the usual command set
  (next/prev tab, focus search, toggle right aside) — the command
  palette is the only escape hatch.
- **No editing.** The product is read-only; usability for
  "I noticed a typo while reading" is "open in editor" via the local
  file opener (`POST /api/files/open`,
  `apps/api/docs_workbench_api/file_opener.py`).
- **First-run state and empty states exist** (`FirstRunState.tsx`,
  `LineageNotice.tsx`) but onboarding still relies on the user pasting a
  path.

---

## 5. Tech utilization — 4 / 5

**Where the stack is near its sweet spot.**
- **TanStack Router** is used for typed search, lazy components, and
  intent-based preload — three of its strongest features
  (`router.tsx:48-94`).
- **TanStack Query** powers vault scan and the
  `ReaderResourceCacheProvider` is built on top of `useQueryClient`
  (`VaultProvider.tsx:154-184`,
  `ReaderResourceCacheProvider.tsx:18-22`). The bridge to a custom store
  is what loses the half-point, but Query *is* the cache root.
- **Vite + React 19** with `@vitejs/plugin-react`, `pnpm-workspace`, and
  a Turbo task graph
  (`turbo.json`: build/dev/lint/test/smoke with `dependsOn: ["^build"]`)
  matches the modern monorepo norm.
- **Tailwind 3 + CVA + `tailwind-merge`** for variants and conditional
  classes (`src/components/ui/button.tsx`,
  `src/components/AIChatDrawer.tsx:86-93`) is the standard shadcn-style
  setup. `components.json` confirms shadcn lineage.
- **SSE via `fetch().body.getReader()`** rather than EventSource
  (`src/lib/api.ts:299-352`) is the right call because EventSource
  cannot POST a JSON body.

**What pulls it down to 4.**
- **The custom reader-cache store re-implements Query primitives**
  (`readerResourceCacheStore.ts`) — using less of Query than the stack
  invites.
- **Radix is barely used.** Only `@radix-ui/react-popover`
  (`package.json:16`). The rest of the primitives (popovers, dropdowns,
  dialogs, tooltips) are hand-rolled. That is a choice, not a bug, but
  shadcn’s value proposition is breadth.
- **No Suspense data boundaries** beyond `Suspense fallback={null}` for
  the dev tools (`AppProviders.tsx:46-51`). Could lean on Query +
  Suspense for the reader load path.

---

## 6. Trade-offs — 3.5 / 5

| Compromise | Where | Why it is reasonable / where it bites |
|---|---|---|
| Custom reader-cache store wraps Query | `readerResourceCacheStore.ts` (894 lines) | Authors knowingly chose centralized referrer accounting + priority queues; comment in `tools/check-web-file-lines.cjs:8-15` admits it should be refactored onto Query |
| Eight-deep provider stack | `app/AppProviders.tsx:30-61` | Each provider owns one concern; trade-off is the bridge component (`ReaderMarksBridge`) |
| One mega-hook `useAppShellController` (655 LOC) | `features/workspace/useAppShellController.ts` | Centralizes orchestration so child components stay thin; trade-off is one hot file to refactor |
| `tsc --noEmit` as the only test | `apps/web/package.json:11` | Fastest "is it broken" signal; trade-off is zero behavior coverage on the FE |
| Hand-rolled UI primitives over Radix | `src/components/ui/*` (button, input, popover, table) | Smaller dependency surface; trade-off is more bespoke a11y to verify |
| `localStorage` for workspace state | `features/persistence/workspaceStorage.ts:66-93` | Trivial, synchronous, single-user; trade-off is the silent catch around quota errors (lines 69-71) |
| URL is the source of truth for navigation, not deep state | `lib/urlState.ts`, `routes/searchValidators.ts` | Deep-link friendly; trade-off is a custom compact encoder |
| `markdown-it` + DOMPurify instead of MDX/remark | `lib/markdown/index.ts` (746 lines) | Renders user files without compilation step; trade-off is large hand-written plugin code |

What keeps this from a 4: the **custom-cache-vs-Query duplication is
admitted in the repo itself** and has not yet been paid down, and the
**zero-test FE** means trade-offs are validated by the user, not by the
build.

---

## What the FE does unusually well

- **Real performance instrumentation.** `installReaderPerfCollector()` +
  `emitReaderPerf` in the cache store mean regressions are observable in
  the running app, not only in synthetic benchmarks.
- **End-to-end typed contract.** OpenAPI → TS → typed wrappers →
  conditional fetches with a discriminated union. From a standards lens
  this is excellent.
- **Persisted workspace per vault.** Reopening the app drops the user
  back into the exact tabs, scroll positions, pinned docs, and compare
  selections for their last vault. This is the kind of detail that
  separates "internal tool" from "product."

## What the FE does unusually poorly

- **No tests of any kind.** Not Vitest, not Playwright. For ~17k LOC of
  hand-written TS this is the most striking gap in the whole repo.
- **No lint other than file-length.** No ESLint, no hooks-rule check.
- **A 894-line cache store that openly says it should be refactored** is
  technical debt with a sticky note attached.
