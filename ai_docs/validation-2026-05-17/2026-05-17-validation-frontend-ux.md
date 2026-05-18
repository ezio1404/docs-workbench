# Validation — Frontend / UX Cluster

Date: 2026-05-17
Validates: UX, Reader, Compare, web-side Implementation
Companion to: `2026-05-17-project-rating-and-suggested-topics.md`,
`2026-05-17-path-to-4-and-5-per-dimension.md`

This is a repo-grounded fact-check of the two rating documents, scoped to
the frontend / UX cluster (UX, Reader feature depth, Compare, and the
web side of Implementation quality). Line counts re-verified with
`wc -l`; file claims verified by `Read` and `grep`.

---

## Fact-check

| Claim | Verified? | Evidence |
|---|---|---|
| `ReaderWorkspace.tsx` is 1,766 lines | YES | `wc -l apps/web/src/components/ReaderWorkspace.tsx` → 1766 |
| `ViewOnlyReaders.tsx` is 855 lines | YES | 855 exact |
| `ReaderResourceCacheProvider.tsx` is 901 lines | YES (but **wrong path** in rating doc) | Actual location is `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`, NOT `apps/web/src/components/`. Rating doc §Implementation lists it without a path, then path-to-4-and-5 §7.3 correctly cites `features/reader-cache/*`. The Implementation Reach-4 #3 destination "decompose into cache store, prefetch engine, reason attribution" is sound. |
| `AIChatProvider.tsx` is 773 lines | YES | 773 exact |
| `CompareWorkspace.tsx` line count | Not claimed; actual **622 lines** | Worth noting — also exceeds the 500-line lint gate proposed in Implementation Reach-4 #6 |
| `main.py` is "~700 lines" | YES | 698 lines |
| `vault.py` is 771 lines | YES | 771 exact |
| `models.py` is "~400 lines" | YES | 395 lines |
| Provider stack order `Theme → CommandPalette → Vault → Workspace → Reader → Compare → Search → ReaderResourceCache → Marks → AppShell` at `App.tsx:18-41` | YES | `apps/web/src/App.tsx:18-41` matches verbatim (with `ReaderMarksBridge` shimming the last two providers, which the doc abstracts over). |
| URL state factored into `lib/urlState.ts` and `features/url-state/` | YES | `lib/urlState.ts` (215 lines) and `features/url-state/useUrlSync.ts` (22 lines) both exist |
| `/api/compare` at `main.py:478` | YES | `main.py:478` is exactly `@app.get("/api/compare", ...)` |
| `ImageLightbox.tsx`, `LineageNotice.tsx`, `SubjectContextBar.tsx`, `FirstRunState.tsx`, `CommandPalette.tsx`, `AskWorkspace.tsx`, `SearchWorkspace.tsx`, `CompareWorkspace.tsx`, `ReaderTabs.tsx`, `DocumentTree.tsx` all exist as named | YES | All confirmed |
| `WorkspaceProvider.tsx` and `handoffs.ts` under `features/workspace/` | YES | 148 + 48 lines |
| `workspaceStorage.ts` under `features/persistence/` | YES | 147 lines |
| Lineage covers "Reader → Compare/Search/Ask, but not yet the full cross-tab graph" | YES | All three `activatePageFromHandoff` call sites in `AppShell.tsx` (lines 1373, 1542, 1570) use `fromPage: "reader"`. No Compare→X, Search→X, or Ask→X handoffs exist. |
| "Provider stack on the web side is well ordered" / cross-tab nav at App.tsx:18-41 | PARTIALLY | The provider stack is well-ordered, but the *actual* Reader/Compare/Search/Ask tab strip is inlined in `AppShell.tsx:2041-2067`, NOT in `ReaderTabs.tsx`. See §"Pressure-test" below. |
| `ReaderTabs.tsx` "owns cross-tab state" (path-to-4 §1 Defense) | **WRONG** | `ReaderTabs.tsx` (133 lines) is the *open-document* tab strip ("Open 5" with X to close) keyed off `tabs: DocumentSummary[]` — it has nothing to do with the four top-level pages. The Reader/Compare/Search/Ask switcher lives directly in `AppShell.tsx:2041-2067` and its state is owned by `WorkspaceProvider.activePage`. |
| "Search is naive grep-style" + Search Reach-4 #2 "snippet highlights" + Reach-4 #3 "scope chips" | API IS GREP; UI ALREADY HAS THE PROPOSED FEATURES | `SearchWorkspace.tsx:25-46` already renders `<mark>` snippet highlights with `line {match.line}` and `in {match.heading}` (line 181-184). Scope chip already rendered at `SearchWorkspace.tsx:115-134` reading `scopeSubject`. Source / extension / kind filters at lines 137-162. The backend remains naive substring matching, but the UI deliverables Reach-4 lists as TODO are partially shipped. |
| AI Reach-4 #1 "context-pack preview before send" | **ALREADY SHIPPED** | `previewPrompt` is implemented at `AIChatProvider.tsx:588`, exposed as a button at `AskWorkspace.tsx:158`. The `pack_request` / `AIPackResult` round-trip is wired through `/api/ai/pack` (`lib/api.ts:285`). |
| Implementation Reach-5 #7 "Typed API client generated from FastAPI OpenAPI — no hand-written fetch wrappers" | **HALF-DONE** | `apps/web/src/lib/generated/api-types.ts` exists and is consumed by `lib/api.ts` for types. But `lib/api.ts` (392 lines) still hand-writes `fetch()` wrappers. Migration target is "swap callers to the typed client," not "generate types." |

---

## Missing credit

Features shipped but **not acknowledged** in the rating docs (or
misclassified as "Reach 4" when they're already there):

1. **`AppShell.tsx` is 2,484 lines** — bigger than every "oversized
   component" the rating doc lists. The Implementation rating mentions
   four 700–1800-line components but ignores the file that orchestrates
   them. It also holds the most `useEffect` calls (counted >20 in
   `apps/web/src/app/AppShell.tsx:276…1496`). This is the single
   biggest miss in the cluster.
2. **`CompareWorkspace.tsx` is 622 lines** — over the 500-line lint
   gate the path-to-4 doc proposes. Implementation Reach-4 #1–4
   decompose four components but skip this one.
3. **`AIChatProvider.tsx` already exposes `previewPrompt`** — the AI
   Reach-4 #1 deliverable. Listed as TODO; in fact shipped.
4. **Search UI already has snippet highlights, scope chips, and three
   filters (source/extension/kind)** — Search Reach-4 #2 and #3 list
   these as missing.
5. **Generated OpenAPI types already exist** at
   `apps/web/src/lib/generated/api-types.ts` (Implementation Reach-5 #7
   treats this as net-new — the *consumption* of those types in the
   client is still hand-written `fetch`, but the generation pipeline
   isn't).
6. **`SearchProvider`, `CompareProvider`, `ReaderProvider`,
   `MarksProvider`, `VaultProvider`, `WorkspaceProvider`,
   `CommandPaletteProvider`, `ThemeProvider`, `ReaderResourceCacheProvider`
   are all `useReducer`-based with discriminated-union actions**
   (verified `WorkspaceProvider.tsx:21-104`). The path-to-4-and-5
   §"Reach 5 #8 Provider-pattern enforced" treats this as future work;
   most of `features/**` already follows it. The cleanup target is
   `AppShell.tsx`'s top-level `useEffect` sprawl, not the provider tier.
7. **Compare already supports 4 render modes** (`side-by-side`,
   `headings`, `diff`, `tables` — `CompareWorkspace.tsx:373-377` and
   `urlState.ts:58-63`). The rating doc summarizes Compare as
   "sibling, same-name" — that's the *counterpart* axis. The render
   axis is shipped and unmentioned.
8. **Image lightbox is fully wired** (`AppShell.tsx:309, 1753, 2465-2467`)
   with state lifecycle. The rating doc credits it but does not note
   it's already keyboard-dismissable (`AppShell.tsx:363` resets on
   Escape).

---

## Pressure-test of Reach 4 / Reach 5

### UX (§1)

| # | Deliverable | Verdict |
|---|---|---|
| 1 | New `SettingsWorkspace.tsx` routed through `WorkspaceProvider` | **Right-sized** for one session. Hidden prerequisite: `WorkspaceProvider`'s `WorkspacePage` union is currently `"reader" \| "compare" \| "search" \| "ask"` (see `workbench.ts` and `urlState.ts:44-49`). Adding "settings" means a typed-enum change that ripples through `urlState.ts`, `AppShell.tsx` page-switch logic, and `WorkspaceProvider.workspaceReducer.modeForPage`. Worth calling out. |
| 2 | Workspace tab via `features/workspace/WorkspaceProvider.tsx` (skeleton exists) | The skeleton **does not exist** — `WorkspaceProvider.tsx` (148 lines) is the cross-tab subject/lineage store, not a synthesis-tab skeleton. The doc conflates two unrelated meanings of "workspace." Same enum-ripple prerequisite applies. |
| 3 | Lineage covers every tab pair, extend `handoffs.ts` and `LineageNotice.tsx` | Right-sized. `handoffs.ts` has only `subjectFromDocument`, `subjectFromSelection`, `askSelectionPrompt` — no `subjectFromCompare`, `subjectFromSearch`, `subjectFromAsk`. Verified all three `activatePageFromHandoff` sites have `fromPage: "reader"`. This deliverable is well-scoped and accurate. Preserves the strength. |
| 4 | `FirstRunState.tsx` becomes per-tab | Right-sized but file is **39 lines** today (folder-pick + scan only). "Per-tab" likely means three new sibling components or one parameterized one. Either is one session. |
| 5 | Full keyboard parity via `CommandPalette.tsx` / `CommandPaletteProvider.tsx` | Right-sized; pre-req: there is no central key-registry today. `CommandPaletteProvider.tsx` (56 lines) only owns open/closed/query. Bindings are scattered. A registry is itself ~half a session. |
| 6 | Selection persistence across reload via `useUrlSync.ts` + `workspaceStorage.ts` | Right-sized. Both files exist. `useUrlSync.ts` is 22 lines — already does the URL writeback; the gap is `workspaceStorage.ts` not currently persisting selection ranges. |

**Defense directive (§1 Reach-4) cites the wrong file.** "Keep
`ReaderTabs.tsx` / `SubjectContextBar.tsx` / `LineageNotice.tsx` as the
*only* surfaces that own cross-tab state." `ReaderTabs.tsx` owns
open-document tabs, not cross-tab state. The actual owners are
`WorkspaceProvider.tsx` (state) + `AppShell.tsx:2041-2067` (the tab
strip render). Rewrite the directive accordingly.

### Reader (§2)

| # | Deliverable | Verdict |
|---|---|---|
| 1 | `.mdx` safe rendering, new `file_parsers/mdx.py` + render in `ReaderWorkspace.tsx` | Right-sized but ambitious for one session given `ReaderWorkspace.tsx` already at 1,766 lines. Strongly recommend pairing with §7.1 decomposition first. |
| 2 | Extraction sidecars at `.airead/cache/<path>.extracted.md` | Right-sized; backend-heavy, out of cluster but blocks Search §4. |
| 3 | Heading-stable anchors (hash heading path, not line) | Touches `annotations.py`, `bookmarks.py`, `models.py`, plus the frontend `Heading` / `Annotation` / `Bookmark` types in `lib/api.ts`. Has a **migration prerequisite** (existing sidecars under `.airead/` use line numbers) the doc doesn't flag. |
| 4 | Outline scrolls with reader; drag-to-reorder for personal notes | Right-sized. Worth noting `ReaderWorkspace.tsx` exports `Outline` (used in `AppShell.tsx:35` import). Splitting that out of the 1,766-line file makes this cheaper. |
| 5 | OCR badge + sidecar | Out-of-cluster (backend OCR pipeline). Frontend touch is `ImageLightbox.tsx` (56 lines) only — small. |
| 6 | Reading position memory per doc per vault | Right-sized; pre-req: `workspaceStorage.ts` schema bump. |

Strength preserved: the parser-registry-as-extension-point claim
(§2 Defense) is accurate — `apps/api/docs_workbench_api/file_parsers/`
holds `markdown.py`, `obsidian.py`, `text.py`, `view_only.py`, `base.py`.

### Compare (§3)

| # | Deliverable | Verdict |
|---|---|---|
| 1 | 5 counterpart modes in `vault.py` + `main.py:478` + `CompareWorkspace.tsx` | Right-sized but backend-heavy. Frontend touch is real: `CompareWorkspace.tsx` currently hard-codes side/headings/diff/tables in 4 `<option>` tags (lines 373-377, 563-567); a 5-counterpart-mode UI selector is separate from those. The doc doesn't separate "render mode" (4 today) from "counterpart-resolution mode" (2 today) — they share the word "mode." Worth disambiguating before coding. |
| 2 | Sync-scroll locking on heading boundaries | Right-sized. Existing pixel-ratio impl at `CompareWorkspace.tsx:155-171` is ~17 lines and easy to replace. |
| 3 | Selection-aware diff hints | Right-sized; renderer already passes `headings` per pane (`CompareWorkspace.tsx:182`). |
| 4 | Saved compare sets at `.airead/compare/<slug>.md` | Right-sized; backend-led. Frontend touch in `CompareProvider.tsx` (193 lines) is small. |
| 5 (R5) | N-way compare | Already partially supported — `compareLimit` already accepts 2-12 (`urlState.ts:127`, `CompareWorkspace.tsx:361-362`). The deliverable is mostly about **fitting >3 panes on screen** and a "scroll leader" UI, not data-model changes. The doc undersells how close this is. |
| 6 (R5) | Semantic diff | Out of cluster (backend). |
| 7 (R5) | Compare-to-Ask handoff via `handoffs.ts` + `AskWorkspace.tsx` | Right-sized; pre-req: `handoffs.ts` needs `subjectFromCompare(...)`. Currently has none. |

### Web-side Implementation (§7)

| # | Deliverable | Verdict |
|---|---|---|
| 1 | Decompose `ReaderWorkspace.tsx` (1,766) | Right-sized; preserves the tab/sidecar/parser-registry strengths. |
| 2 | Decompose `ViewOnlyReaders.tsx` (855) per format | Right-sized; the file already has top-level named exports (`DocxViewer`, `HtmlViewer`, `PdfViewer`, `SpreadsheetViewer`, `UnsupportedViewOnlyViewer`) — splitting is mostly mechanical. |
| 3 | Decompose `ReaderResourceCacheProvider.tsx` (901) | Right-sized; cache/prefetch/perf split is faithful to the file's existing internal structure. |
| 4 | Decompose `AIChatProvider.tsx` (773) | Right-sized; reducer already groups session / streaming / memory / pack actions (`AIChatProvider.tsx:84-89`). Good fit. |
| 5 | `useEffect` audit | Underscoped. The doc says "all component files" — but the actual heaviest concentration is in `AppShell.tsx` (counted 19+ `useEffect`s in lines 276…1496). Decomposing AppShell is the precondition. |
| 6 | Lint gate for max file lines | Right-sized one-liner. **Will fail** on `AppShell.tsx`, `ReaderWorkspace.tsx`, `ReaderResourceCacheProvider.tsx`, `ViewOnlyReaders.tsx`, `AIChatProvider.tsx`, `CompareWorkspace.tsx` (and possibly `lib/api.ts` at 392 if you tune the threshold low). Land this after the decomposition lands. |
| 7 (R5) | Typed API client generated from FastAPI OpenAPI | **Half-done**. Types exist at `lib/generated/api-types.ts`. Real deliverable is migrating `lib/api.ts:81, 99, 312, 317` from hand-rolled `fetch(...)` to a typed client. |
| 8 (R5) | Provider pattern enforced — no top-level `useEffect` in components | The providers under `features/**` mostly comply already. The violator is `AppShell.tsx`. Reframe this as "decompose AppShell." |
| 9 (R5) | Backend controller → service → repository | Out of cluster. |
| 10 (R5) | Split `vault.py` | Out of cluster. |

**Biggest missing pressure**: the entire §7 decomposition plan ignores
the largest file in the cluster (`AppShell.tsx` 2,484 lines). Without
breaking it apart, items 5, 8 (and arguably 1–4) are blocked.

---

## Gaps the rating docs missed

### UX
- **No error boundaries anywhere.** `grep -rn "ErrorBoundary\|getDerivedStateFromError"` over `apps/web/src/` returns zero. Markdown is rendered via `dangerouslySetInnerHTML` in `ReaderWorkspace.tsx`, `CompareWorkspace.tsx:217, 281`, and asset-link click handlers — a single bad input can crash the whole tree.
- **No `React.lazy` / `<Suspense>` / code-splitting.** Same grep, zero hits. The PDF/DOCX/XLSX viewers all live in the initial bundle (`ViewOnlyReaders.tsx` is 855 lines plus heavy deps).
- **No internationalization.** No `i18n`, `useTranslation`, or message-id pattern. All copy is English literals. RULES.md doesn't demand i18n, but if the project ever ships beyond the author, this is a wall.
- **Modest a11y coverage.** 67 `aria-*` / `role` attributes across `components/*.tsx` + `app/AppShell.tsx`. No axe, no focus-trap on the modal lightbox, no documented keyboard map. RULES.md FE rules don't list a11y explicitly, which is itself a gap.
- **RULES.md FE rule "States must have proper UI — loading, empty, and waiting"** is not audited in either doc. Search has an empty state (`SearchWorkspace.tsx:202-205`) and the Compare panel has a placeholder. Reader has no skeleton for a slow read. Ask has no streaming-error state.

### Reader
- **No `Outline` scrollspy today.** The outline pane is static; scroll-tracking the active heading is not implemented (verified by grepping `IntersectionObserver` — zero hits in `ReaderWorkspace.tsx`).
- **Bookmarks are line-anchored** (`Annotation` / `Bookmark` use `start_offset`/`end_offset` against the rendered content) — confirms the §2.3 heading-anchor migration prerequisite.

### Compare
- **`renderMarkdown` runs every Compare re-render** without memoization (`CompareWorkspace.tsx:217, 281`). On 12-pane mode this is expensive. Worth noting in §3 sync-scroll + counterpart-mode work.
- **Compare lineage exit doesn't exist.** Once you arrive at Compare, there is no `lastHandoff` reset and no "back to Reader" affordance — only the top tab strip.

### Web-side Implementation
- **`AppShell.tsx:2484` is the elephant** (re-emphasized).
- **No bundle-size budget.** No `bundlesize`, no `rollup-plugin-visualizer` config, no CI bundle check. With `react-pdf`, `xlsx`, `mammoth`, etc. that is risky.
- **`urlState.ts` is 215 lines of bespoke parse/serialize** — works, but is its own correctness risk with no unit tests in `tests/unit/` (verified empty for the web side).
- **No `Reader.tsx`-level error UI** when `read` fails. The error is set on `AppShell` and rendered as `<div className="mt-1 text-red-600">{error}</div>` (`AppShell.tsx:2098`). Single global error.

---

## Suggested follow-up topics

Each is grounded in something observed in the repo above.

### UX

1. **`2026-05-17-appshell-decomposition-plan.md`** — Decompose
   `apps/web/src/app/AppShell.tsx` (2,484 lines) into header,
   tree pane, content router (Reader/Compare/Search/Ask), and AI
   chat host. Move scattered `useEffect`s into the right providers.
   Prerequisite for §7 of the path-to-4-and-5 doc.
2. **`2026-05-17-cross-tab-lineage-and-handoff-expansion.md`** — Add
   `subjectFromCompare`, `subjectFromSearch`, `subjectFromAsk` to
   `apps/web/src/features/workspace/handoffs.ts`. Wire Compare→Ask,
   Search→Reader, Ask→Compare in `AppShell.tsx`. Concrete fix for the
   "lineage covers only Reader→X" finding.
3. **`2026-05-17-rules-md-states-audit-loading-empty-waiting.md`** —
   Per RULES.md FE rule "States must have proper UI." Inventory
   Reader / Compare / Search / Ask for loading, empty, error, waiting
   states; close gaps. Cite `SearchWorkspace.tsx:202-205` as the only
   compliant surface today.
4. **`2026-05-17-keyboard-parity-and-shortcut-registry.md`** — Build
   a central key-registry alongside `CommandPaletteProvider.tsx` so
   every mouse-only action gets a shortcut and the command palette
   becomes the canonical map. Pre-req for UX Reach-5 #5.

### Reader

5. **`2026-05-17-heading-anchor-migration-design.md`** — Move
   annotation/bookmark anchoring from `start_offset`/`end_offset` to a
   heading-path hash + intra-heading offset. Cover the
   `.airead/`-sidecar migration. Cites `lib/api.ts:Annotation /
   Bookmark`, `models.py`.
6. **`2026-05-17-outline-scrollspy-and-active-heading.md`** —
   Implement IntersectionObserver-driven active-heading tracking
   in the outline pane. Pre-req for Reader Reach-5 #4 "outline that
   scrolls with the reader."
7. **`2026-05-17-reader-error-boundary-and-suspense-pass.md`** —
   Add an ErrorBoundary around the markdown render
   (`dangerouslySetInnerHTML` at `ReaderWorkspace.tsx`,
   `CompareWorkspace.tsx:217, 281`). Wrap heavy view-only viewers in
   `React.lazy` + `<Suspense>`. Cite the grep evidence (zero
   ErrorBoundary, zero Suspense today).

### Compare

8. **`2026-05-17-compare-mode-disambiguation.md`** — Split "compare
   mode" (render: side-by-side / headings / diff / tables) from
   "counterpart mode" (resolution: sibling / same-name / versioned /
   cross-folder / manual). Required before §3 Reach-4 #1 can be
   coded coherently. Cite the existing 4 options at
   `CompareWorkspace.tsx:373-377, 563-567` and `urlState.ts:58-63`.
9. **`2026-05-17-compare-render-memoization-and-12-pane.md`** —
   Memoize `renderMarkdown` per pane in `CompareWorkspace.tsx`;
   profile 6/9/12-pane configurations. Concrete frontend prep for
   §3 Reach-5 #5 N-way compare.
10. **`2026-05-17-compare-handoff-exit-affordances.md`** — Add a
   "back to Reader" lineage affordance to Compare; consume new
   `subjectFromCompare` from topic 2 above.

### Web-side Implementation

11. **`2026-05-17-fetch-to-typed-client-migration.md`** — Migrate
    `apps/web/src/lib/api.ts` (392 lines, hand-written `fetch` at
    lines 81, 99, 312, 317) to consume
    `apps/web/src/lib/generated/api-types.ts` via openapi-fetch (or
    equivalent). Closes Implementation Reach-5 #7 honestly.
12. **`2026-05-17-bundle-budget-and-lazy-imports.md`** — Add a CI
    bundle-size budget; lazy-import the view-only viewers in
    `ViewOnlyReaders.tsx`. Concrete deliverable not in either rating
    doc.
13. **`2026-05-17-urlstate-property-tests.md`** — Property tests for
    `lib/urlState.ts` round-trip parse/serialize. Currently 215 lines
    with no unit tests under `tests/unit/`. Closes Test §10.5 in the
    path doc with a concrete first target.
14. **`2026-05-17-component-lint-gate-and-line-budget.md`** —
    Implementation Reach-4 #6 as its own ticket, *with* the
    decomposition pre-reqs called out (AppShell, ReaderWorkspace,
    ViewOnlyReaders, ReaderResourceCacheProvider, AIChatProvider,
    CompareWorkspace, lib/api.ts).

---

## Net verdict on cluster scores

| Dimension | Today's score | Holds? | Notes |
|---|---:|---|---|
| UX (flow + chrome) | 4 / 5 | **Mostly holds** | Tab model, lineage breadcrumbs, subject bar, command palette, lightbox, first-run all confirmed. Score is fair. Reach-5 plan needs surgery: §1 Defense file misattributed (`ReaderTabs.tsx` doesn't own cross-tab state). |
| Reader feature depth | 4 / 5 | **Holds** | Parser registry, `.airead/` sidecars, view-only readers, lightbox, annotations, bookmarks all real. Reach-4/5 plan is intact; sequence Reader §2.1 after §7.1 decomposition. |
| Compare | 3 / 5 | **Holds** | 4 render modes + 2 counterpart heuristics shipped. Reach-4 plan needs the "mode" disambiguation noted above, and the doc should credit that N-way is partially in place (`compareLimit` 2-12). Score 3 still fair. |
| Web-side Implementation | 3.5 / 5 | **Drop to 3 / 5** unless `AppShell.tsx` is added to the decomposition plan | Four large components called out, but the largest (`AppShell.tsx` 2,484) is invisible. Several Reach-5 items partially shipped (generated types, providers). Multiple structural gaps (no ErrorBoundary, no Suspense, no lazy, modest a11y, no bundle budget, no urlState tests). The plan as written cannot reach 4. With `AppShell.tsx` decomposition + ErrorBoundary + lazy viewers + lint gate, 3.5 becomes defensible and the path to 4 becomes credible. |

The **path to 4/5** holds in shape but needs three concrete fixes:
1. Add `AppShell.tsx` to the decomposition list (Implementation §7).
2. Re-attribute "cross-tab state" from `ReaderTabs.tsx` to
   `WorkspaceProvider` + the inlined tab strip in `AppShell.tsx`
   (UX §1 Defense).
3. Reclassify three Reach-4 items already shipped (Search
   highlights + scope chips; AI context-pack preview) from "build"
   to "confirm + polish."

With those three corrections, the rest of the roadmap is sound and
the cluster's "4.5 within a quarter" target is realistic.
