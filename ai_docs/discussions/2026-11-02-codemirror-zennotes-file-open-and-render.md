# How CodeMirror and ZenNotes open and render files (and what docs-workbench should take)

Date: 2026-11-02
Status: Research (read-only; no app code changed)
Sources, pulled to latest today:

| Repo | Path | Revision |
|---|---|---|
| ZenNotes | `/home/ejanton/personal/repos/zennotes` | `235f4f8d` (2026-11-01, v2.81.0); was `ba98a6d` (2026-06-12) |
| CodeMirror dev (meta repo) | `code-mirror-project/upstream/codemirror-dev` | `fcab058` (2026-10-07) |
| `@codemirror/view` | `codemirror-dev/view` (cloned today) | `9869833`, v6.43.15 |
| `@codemirror/state` | `codemirror-dev/state` (cloned today) | `651084c`, v6.7.6 |
| `@codemirror/language` | `codemirror-dev/language` (cloned today) | `21a3806`, v6.13.1 |
| `@codemirror/lang-markdown` | `codemirror-dev/lang-markdown` (cloned today) | `f90daf6`, v6.5.2 |

Only these four package repos were cloned, not the full `node bin/cm.js install`
(~40 repos plus a build). The cloned directories are already in the meta repo's
`.gitignore`, so `cm.js install` can take over later.

Related reports: `2026-10-17-product-test-latency-and-category-comparison.md`
(switch latency: dw prod about 45 ms, ZenNotes about 15 ms),
`2026-10-18-routes-screens-and-read-fast-path.md`, and the plan
`ai_docs/_ONGOING/zustand-unified-renderer/README.md`.

## TL;DR

1. **CodeMirror only ever renders the viewport.** It renders the visible area
   plus 1000 px above and below (`VP.Margin`). A height map estimates
   everything else. Very long lines are hidden behind "line gap" widgets.
   Syntax parsing is time-sliced: 20 ms synchronously per change, then idle
   callbacks, at most 3 s of parsing per 30 s. Opening a 1 MB file costs about
   the same as opening a 1 KB file, provided the extensions don't scan the
   whole document.
2. **ZenNotes never creates an editor per file.** Each pane has **one**
   `EditorView` for its lifetime. A tab switch is a **single `view.dispatch`**
   that replaces the whole document (`addToHistory: false`). Undo history is
   kept aside per note and swapped back in through a compartment. Docs of
   120k chars or more get no markdown highlighting for the first 3 s.
3. **ZenNotes opening a file means reading a Zustand cache.** `noteContents` is
   a store map. Notes visible in the sidebar are **prefetched** (batches of 12,
   up to 48 kept, LRU). Concurrent reads of the same path are **deduplicated**
   through an in-flight promise map. A cached open is a single synchronous
   `set()`; the code labels it `note.open.cached`. The backend reads one file
   and one stat; sidecars such as comments are fetched later, by their own
   panels.
4. **The ZenNotes preview is an HTML string.** It is built synchronously with
   unified (remark → rehype → stringify → DOMPurify) and kept in a 24-entry LRU
   keyed on the source text. It is then **built in a detached `<article>`**,
   enhanced there (links, folds, copy buttons, mermaid), and committed with a
   single `root.replaceChildren(...)`. Event handlers are delegated once, on
   the root. React never diffs the document body.
5. **docs-workbench still differs on the two most expensive points:**
   - `EditorPane.tsx:199` creates a **new `EditorView` per path** and destroys
     it on every switch.
   - `EditableDocumentBody.tsx:71` calls **`openEditorTab(path)` even in
     Preview mode**, so every switch in Preview also builds a CSS-hidden CM6
     view.

   ZenNotes also hides its editor in Preview (`EditorPane.tsx:4928`,
   `display:none`), but because the view is reused, a switch costs only a
   transaction there.

## 1. CodeMirror 6: how it renders a document

### 1.1 Only the viewport is rendered (`view/src/viewstate.ts`)

- `VP.Margin = 1000`: the rendered viewport is the visible pixel range
  ±1000 px, computed from the **height map** (`heightmap.ts`). The height map
  estimates line heights for unrendered text and refines them as lines are
  measured.
- `viewportIsAppropriate()` keeps the current viewport while it still covers
  the visible area. The margin it requires is between 10 px and 250 px
  (`MinCoverMargin` to `MaxCoverMargin`). It recomputes the viewport only once
  scrolling leaves that band, so ordinary scrolling usually causes **no DOM
  rebuild**.
- `MaxDOMHeight = 7e6`: above this height, a scaler maps document heights to
  DOM heights, because browsers lose precision at large dimensions.
- Line gaps (`LG.Margin = 2000`, `MarginWrap = 10000`): long lines are cut into
  placeholder widgets outside the visible columns, so a single 5 MB line stays
  responsive.

### 1.2 Incremental DOM: a tile tree (`view/src/tile.ts`, `docview.ts`, `buildtile.ts`)

- The visible content is a tree of **tiles**. Each tile is linked to its DOM
  node through a `cmTile` expando. `DocView.updateInner(changedRanges)`
  rebuilds only the changed ranges and **reuses tiles** elsewhere
  (`builder.cache.reused`). `tile.sync()` then patches the DOM.
- Measuring runs once per frame (`editorview.ts:415-590`). `requestMeasure()`
  schedules a single `requestAnimationFrame`. The measure phase reads layout
  (the scroll anchor and line heights), then writes, and loops until the
  viewport is stable. Reads and writes are batched across plugins, which
  avoids layout thrash.

### 1.3 Swapping documents: `setState` vs. `dispatch` vs. a new view (`editorview.ts:354-378`)

| Way to show another file | What CodeMirror does | Cost |
|---|---|---|
| `new EditorView(...)` + `destroy()` (**what dw does**) | Builds the DOM skeleton, the `DOMObserver`, input handlers, style mounting, all plugins and a new `DocView` | Highest; also loses the scroll container, focus and the measured heights |
| `view.setState(EditorState.create(...))` | Keeps the DOM host, observer and input handlers; **destroys and rebuilds all plugins and the `DocView`**; resets the bidi cache; `requestMeasure()` | Medium; you also need a cached `EditorState` per tab, which keeps each tab's undo history, selection and folds for free |
| One whole-doc `view.dispatch({changes})` (**ZenNotes**) | A normal transaction; plugins are kept and update incrementally; the viewport is mapped; the tiles in range are rebuilt | Lowest; but undo history, folds and selection need manual handling (ZN uses a history compartment swap) |

The "a cached `EditorState` per tab" in the `setState` row is our inference. It
is the pattern the CM docs recommend for tabs.

### 1.4 The parser never blocks a switch (`language/src/language.ts:288-315`)

- `Work.Apply = 20` ms of synchronous parsing per document change;
  `InitViewport = 3000` chars are assumed visible at creation.
- Background parsing runs in a `requestIdleCallback` pseudo-thread: slices of
  `MinSlice = 25` ms (100 ms without idle callbacks) that yield on
  `navigator.scheduling.isInputPending()`. Its budget is
  `ChunkBudget = 3000` ms per `ChunkTime = 30000` ms. It never parses more than
  `MaxParseAhead = 1e5` chars beyond the viewport.
- The result: highlighting and decorations are correct where you are looking
  and catch up elsewhere. **Extensions that walk the whole syntax tree or the
  whole document on every update undo this.** That is why ZenNotes turns off
  its markdown extensions for large docs.

## 2. ZenNotes: opening a note

Code: `packages/app-core/src/store.ts` (a single 502 KB Zustand store) and
`components/EditorPane.tsx`.

### 2.1 Flow (`selectNoteImpl`, `store.ts:5872`)

```
click → selectNote(path)
  ├─ virtual tab (Tasks/Tags/…)  → set(layout) only               [note.open.virtual]
  ├─ already active + cached      → set(layout) only               [note.open.cached]
  ├─ cached in noteContents       → set(layout + history + active) [note.open.cached]
  └─ not cached:
       flush the dirty save of the outgoing note (await persistNote)
       set({loadingNote:true})
       readNoteContent(path)  → window.zen.readNote → fs.readFile + readMeta
       guard: captureNavigationContext() and noteReadCacheKey still current
       set(noteContents[path], layout, active fields)
```

- **One source of truth:** `noteContents: Record<path, NoteContent>` plus
  `noteDirty`. `activeFieldsFrom()` (`store.ts:4993`) derives `selectedPath`,
  `activeNote` and `activeDirty` from the pane layout in the same `set()`, so
  there is no second render to "sync" the active note.
- **Request dedupe:** `noteReadPromises` (`store.ts:5473`) is keyed by
  workspace generation, mode, vault root, remote profile, path and folder
  version. A prefetch and a click for the same path share one read.
- **Stale-result guard:** `captureNavigationContext()` and a cache-key
  comparison after the `await` drop results that arrive after you have moved
  on.
- **Prefetch:**
  - Sidebar: `useSidebarVisibleNotePrefetch` (`Sidebar.tsx:4370`) runs in a
    `useLayoutEffect` on the visible tree entries. `NoteList.tsx:594` runs with
    an 80 ms delay.
  - At startup it prefetches the first visible rows of each folder: 8
    immediately, the rest after 1.6 s (`lib/note-prefetch.ts`).
  - Batches of `NOTE_PREFETCH_BATCH_SIZE = 12`, capped at
    `MAX_PREFETCHED_NOTE_CONTENTS = 48`. LRU pruning never evicts a note that
    is open, pinned, dirty or shown in the link popover
    (`prunePrefetchedContents`, `store.ts:5581`).
- **The backend read is minimal:** `readNote` (`apps/desktop/src/mcp/vault-ops.ts:1029`)
  does a path resolve, `fs.readFile` and `readMeta`, and nothing else. Comments
  are fetched on demand through `loadNoteComments`.

### 2.2 The editor on a switch (`EditorPane.tsx:2282-2900`)

- **The view is created once, through a stable callback ref** on the host div
  (`setContainerRef`). The initial state comes from
  `useStore.getState()`, not from props. It is only destroyed when the pane
  stops showing a note at all.
- About 14 **compartments** (vim, keymap, markdown, syntax, live preview,
  history, line numbers, wrap, …). Settings changes reconfigure the view in
  place.
- **A switch is one `useLayoutEffect` → one `view.dispatch`:**
  - `changes: {from:0, to:doc.length, insert: nextBody}`, or a
    `minimalTextChange` for an in-place external edit, which preserves the
    caret and undo history;
  - annotations `programmatic`, `noteEditingSync` and
    `Transaction.addToHistory.of(false)`, so Cmd+Z cannot revert into the
    other note (#247);
  - `selection: {anchor:0}` on a switch;
  - the outgoing note's history is set aside
    (`setAsideNoteUndoHistory`, plus `saveNoteUndoFile` to disk), and the
    history compartment is swapped to the incoming note's history (#793);
  - the scroll position per tab is kept with `rememberTabScroll`/`recallTabScroll`.
- **The large-doc guard:** `LARGE_DOC_LIVE_PREVIEW_DEFER_CHARS = 120_000`.
  When live preview is off, the markdown, syntax and live-preview compartments
  are set to `[]` on the switch and restored after
  `LARGE_DOC_LIVE_PREVIEW_DEFER_MS = 3000`.
- **Instrumented:** `recordRendererPerf('editor.mount.state' | 'editor.mount.view' | 'note.open.*' | 'markdown.render*')`.

## 3. ZenNotes: rendering the preview

Code: `components/Preview.tsx`, `lib/markdown.ts`.

1. `html = useMemo(() => renderMarkdown(substituteLiveTokens(markdown)))`
   (`Preview.tsx:347`). This is a **synchronous** unified pipeline:
   - `remark-parse`, `remark-gfm`, `remark-math`, `remark-frontmatter`;
   - `remark-rehype`, `rehype-raw`, `rehype-katex` or Typst,
     `rehype-highlight`, `rehype-stringify`;
   - `DOMPurify`.
2. **An LRU of rendered HTML:** `MARKDOWN_RENDER_CACHE_LIMIT = 24`
   (`markdown.ts:1138`). The key is the custom-grammar revision, the settings
   revision and the source. Switching back to a note costs a `Map.get`
   (`markdown.render.cache-hit`).
3. **Detached-stage commit** (`Preview.tsx:785-915`):
   - `stage = document.createElement('article'); stage.innerHTML = html`;
   - the DOM is enhanced off-document: wikilink resolution, local assets,
     heading and list folds, code-copy buttons, task wrapping, mermaid;
   - `root.replaceChildren(...stage.childNodes)`, a single commit, followed by
     `root.dataset.notePath`;
   - then the work that needs layout: diagrams (JSXGraph needs a live element)
     and Typst math.
   - `cancelled` flags drop stale renders.
4. **Delegated events:** one set of
   `click`/`dblclick`/`mouseover`/`contextmenu`/`change` listeners on the root
   (`Preview.tsx:~700-780`), attached once with `[]` deps. Nothing is bound per
   link.
5. `LazyPreview.tsx`: the preview module is `React.lazy`, so the unified
   pipeline is not part of the startup bundle.
6. No `content-visibility` or virtualization. ZenNotes relies on the HTML
   cache plus a one-shot commit.

## 4. docs-workbench today (main, 2026-11-02)

| Concern | ZenNotes | dw | Evidence |
|---|---|---|---|
| Editor per switch | One view per pane, `dispatch` swap | **New `EditorView` per path**, destroyed on switch | `features/editor/EditorPane.tsx:196-213` (`useEffect([extensions, path])`) |
| Editor in Preview mode | Hidden, reused | **Hidden but created per document**: `openEditorTab(path)` runs in every mode | `features/editor/EditableDocumentBody.tsx:69-71`, `:205` |
| Content store | Zustand `noteContents`, in-flight dedupe, visible-row prefetch | Reader resource cache plus TanStack `qk.reader.document`; hover/focus preload fetches **route chunks only, not bodies** (Phase 6.1) | NOW.md 2026-05-22 |
| Open-path requests | 1 (`readNote`) | ~12 per click on 2026-10-17 (sidecars on the open path; `GET /api/read` writes `recents.json`) | 2026-10-17 report |
| Preview renderer | unified, sync, LRU 24, detached stage + `replaceChildren`, delegated events | markdown-it (~940 lines), LRU 30 (`lib/markdown/index.ts:827`), React-owned body | Track B of `zustand-unified-renderer` is not started (B0–B4 "Planned") |
| Selection re-render | Store selector, 2/268 tree rows | Fixed by Track A1–A4 (merged to main) | closeouts 2026-10-19 |
| Large docs | Rich markdown extensions deferred ≥ 120k chars | No guard | none |

## 5. Recommended changes, ranked by value for effort

1. **No CM6 view in Preview mode.** Only call `openEditorTab(path)` and mount
   `EditorPane` when `mode !== "preview"`. Keep the mounted view on the first
   switch to Edit, so unsaved edits survive. This is the "MVP step 2" from the
   2026-10-18 fast-path report, and it is still open. Size S.
2. **One `EditorView` per pane, swapped through `setState(cachedState)`.**
   - Keep `Map<path, EditorState>` in the editor session store. On switch:
     `view.setState(states.get(path) ?? EditorState.create(...))`. Save the
     outgoing `view.state` first.
   - Per-tab undo, selection and folds come for free, which is simpler than
     ZenNotes' history-compartment swap.
   - Keep `extensions` path-independent: read `path` through a ref or facet so
     the view isn't rebuilt.
   - Size M. Measure against the 2026-10-17 baselines on the prod build.
3. **Prefetch bodies, not only route chunks.**
   - Prefetch visible tree rows plus hover: about 12 per batch, capped at
     about 48, keyed by vault and path.
   - Dedupe in flight. TanStack `prefetchQuery` already does this, so this is
     mostly wiring.
   - Make `GET /api/read` side-effect-free (move the `recents.json` write) so
     prefetching is safe. Size S–M.
4. **A detached-stage commit for the preview HTML.**
   - Build and enhance in a detached element, then `replaceChildren` once,
     with delegated listeners.
   - Fits Track B1 (unified). Annotations need the rendered DOM (ADR-010), so
     re-apply them after the commit, as today.
   - Size M; do it as part of B1, not before.
5. **A large-doc guard.** Above about 120k chars, defer the markdown language
   and decoration extensions with a compartment `reconfigure([])` and restore
   them on a timer or on first edit. Size S.
6. Keep viewport-only work in our own CM extensions. Any `ViewPlugin` that
   decorates should iterate `view.visibleRanges`, not the whole doc.
   `cm-heading-fold`-style code should use `syntaxTree` with ranges. Audit when
   source marks (CM6 Phase 2) land.

Not recommended:
- Copying ZenNotes' whole-doc-dispatch swap. `setState` with cached states is
  less code for the same win, and it avoids the history and fold
  bookkeeping that ZN needed (#247, #793, #852).
- Porting the 502 KB single store.

## 6. Verification for any of the above

- Use the 2026-10-17 harness: the prod preview on `:4173`, the same 8 docs,
  cold plus two warm passes.
- Baselines: dw 37–49 ms cached and 79–112 ms first; ZN 9–22 ms and
  10–32 ms.
- Add counters in the style of `recordRendererPerf`: `editor.mount`,
  `editor.swap`, `preview.commit`.

## Telemetry

- Subagents: none (all research done inline by the main agent).
- Main agent: Claude Opus 5.5 (`claude-opus-5-5`), default effort; about 36
  tool calls (Bash, Read, Write).
- Session usage, summed from the transcript
  `~/.claude/projects/-home-ejanton-personal-projects-docs-workbench/4cef5429-d1de-4a76-98b4-40691804b95e.jsonl`
  at the time of writing:

| Metric | Value |
|---|---|
| API calls | 35 |
| Input tokens (uncached) | 72 |
| Output tokens | 11,708 |
| Cache-write tokens | 94,749 |
| Cache-read tokens | 3,065,173 |
| Wall clock | 10:07:30Z → 10:13:46Z (about 6 min, research portion) |

The `/cost` command in the CLI is authoritative; the dollar figure depends on
your plan.
