# Board v2: a drawing-board canvas with history, pages, and docs integration

Status: In progress. Phase 0 done (`9b05a34`, tldraw 5.5.2 `5a9505f`). **Phase 1 done 2026-10-20** (autosave, conflict-checked atomic saves, git-like SQLite history, self-hosted assets, committed CDP regression checks; closeout `ai_docs/closeouts/2026-10-20-board-phase-1-autosave-history.md`). Not done from Phase 1: IndexedDB crash journal; PDF spike moved to Phase 3. Ink spike done (`ink-spike-2026-10-20.md`). **Phase 2 done 2026-10-20** (paper, snap, 24-color palette + custom ink picker, rulers/coordinates/crosshair; 60 fps pan at 4k shapes; closeout `ai_docs/closeouts/2026-10-20-board-phase-2-drawing-board-feel.md`). **Phase 3 done 2026-10-20** (page/device presets as frames, page list, export dialog, server-side vector PDF via Chromium `--print-to-pdf` with a print fallback, tiling with page numbers; closeout `ai_docs/closeouts/2026-10-20-board-phase-3-pages-pdf-export.md`). **Phase 4 done 2026-10-21** (citation cards in `meta.citation`; Reader/Search/Ask/Compare → Board and Board → Reader/Search/Ask/Compare + Notebook, via route-arrival hand-offs; closeout `ai_docs/closeouts/2026-10-21-board-phase-4-citation-cards-integrations.md`). **2026-10-21 owner decision: tldraw's own UI.** The Phase 2 paper backgrounds and the custom colour/pen picker are removed; the board uses tldraw's grid (Preferences → Show grid, Ctrl+') and style panel. Kept: the 24-name palette (boards store colours by name) and legacy `meta.ink` rendering (a colour/size change in tldraw's panel releases it), grid size + rulers/coordinates/crosshair in View, and a main-menu "More" submenu for tldraw's keyboard-only page/select-none actions. **Phase 5 done 2026-10-21** (Board is a workspace tab inside AppShell, kept alive by hiding rather than `<Activity>`, which would dispose tldraw's editor; tree → canvas drag-drop; no AppShell remount Reader→Board→Reader; closeout `ai_docs/closeouts/2026-10-21-board-phase-5-board-inside-appshell.md`). Next: the "Later" row (templates, collaboration, Excalidraw), or the open notes in the Phase 4/5 closeouts.
Inputs:
- `ai_docs/discussions/2026-10-20-board-evaluation.md` (3-agent UX, stress and
  architecture evaluation);
- the owner's feature list (2026-10-20);
- an API check against the installed **tldraw 5.2.2**
  (`@tldraw/editor` / `@tldraw/tlschema` `.d.ts`).

Deferred: templates, real-time collaboration (WebSocket / tldraw sync), and
Excalidraw (see `BACKLOG.md` → Later).

## 1. Engineering review of the current code

**Good foundations (keep them)**
- **Opaque snapshot storage.** The backend never parses tldraw data
  (`apps/api/docs_workbench_api/boards.py` docstring), so tldraw upgrades don't
  touch the API.
- **Custom `docCard` shape on `BaseBoxShapeUtil`**, with the source path held only
  in `shape.meta.path`. The rail and "Open in Reader" both read it, so there is
  one source of truth.
- **The Assistant reuses `/api/retrieve`.** No LLM-JSON layer, and its proposals
  are undoable.
- **Names are validated** and path traversal is blocked (stress-tested).

**Problems, worst first**

| # | Problem | Where | Consequence |
|---|---|---|---|
| 1 | **No persistence model, only a manual opaque PUT.** No autosave, dirty state, revision, conflict check or atomic write; the list parses every board; PUT echoes the snapshot; no size limit. | `BoardRoute.tsx:162-186`, `boards.py:36-67` | Silent data loss; last writer wins; torn reads (12/19 GETs failed during a 20 MB save) |
| 2 | **Whole-route re-render on every edit.** The `sources` `useValue` returns a new array, so the header, all rail rows and `<Tldraw>` (inline `onMount`) re-render. | `BoardRoute.tsx:113-129`, `439-444` | Editing lags from ~500 shapes (dev) / ~1–2.5k (prod) |
| 3 | **A 450-line "god component"**: fetching, persistence, canvas config, rail, search-add, assistant and header in one function, with 10 `useState`s. | `apps/web/src/routes/BoardRoute.tsx` | Hard to extend (every feature below lands here); no seam for tests |
| 4 | **No shape migrations on `DocCardShapeUtil`.** tldraw requires `static migrations` when a custom shape's props change. | `BoardRoute.tsx:37-93` | The planned citation fields would make saved boards fail to load, unless versioned migrations land first |
| 5 | **Undefined theme tokens.** The card uses `--color-panel`, `--color-muted-1` and `--color-text-3`; tldraw 5 defines only `--tl-color-*`. | `BoardRoute.tsx:67-78` | Cards have no border or background |
| 6 | **Outside the app's state model.** The vault is frozen from localStorage (`:98`, not `useVault()`); the canvas theme is OS-driven (`colorScheme: "system"`); there is a sessionStorage hand-off to the Reader; it is a standalone route. | `BoardRoute.tsx:98, 442`; `AppProviders.tsx:36` | Theme mismatch; Reader cold remount; no headings on the hand-off |
| 7 | **Small correctness and UX gaps:** `cardCount % 5` overlap; `flash` uses a `setTimeout` with no cleanup; errors are raw (`schemaVersion`, "Not Found"); 400 instead of 404; `_NAME_RE.match` with `$` accepts a trailing `\n`; trailing space or dot is allowed. | various | Overlapping cards; confusing errors; awkward names on `/mnt/c` |
| 8 | **No tests** (only screenshots); no frontend or API coverage of board flows. | none | Every fix above is unguarded |

**Target structure**: `apps/web/src/features/board/`:

| File | Role |
|---|---|
| `BoardRoute.tsx` | Thin route |
| `BoardCanvas.tsx` | Memoized `<Tldraw>`: `onMount`, components and shape utils hoisted to module scope |
| `shapes/docCard.tsx` | Shape + migrations + `BoardCitation` meta type |
| `useBoardPersistence.ts` | Autosave, revision, 409, flush on `pagehide` |
| `boardUiStore.ts` | Zustand: grid, rulers, crosshair, paper, palette recents, pen size; persisted per user |
| `BoardSourcesRail.tsx` | Memoized; subscribes with a stable path key |
| `BoardAssistant.tsx` | Assistant panel |
| `export/` | PDF export |
| `history/` | History panel |

Backend: split out a `boards_history.py`.

## 2. Technology choices (features first, performance second)

| Need | Choice | Why / performance note | Rejected |
|---|---|---|---|
| Canvas engine | **Keep tldraw 5.2.2** | Frames, arrow bindings, viewport culling (60 fps panning at 4k shapes), SVG/PNG export, custom shapes, a grid/snap engine, pen pressure (`isPen`) | Excalidraw (MIT, but weaker custom-shape and binding APIs); Konva or Fabric (rebuild everything). **Licence:** the watermark stays unless a tldraw production licence is bought; decide before any distribution. |
| Autosave | `editor.store.listen(fn, { source: "user", scope: "document" })` + 1 s debounce + TanStack `useMutation` | Only document changes trigger it, not camera or selection; one PUT per pause | tldraw `persistenceKey` (IndexedDB = a second source of truth) |
| Conflicts | Revision = file `mtime_ns` **as a string** (JS precision; same as `/api/files/write`), 409 on mismatch, atomic tmp + `os.replace` | Matches the existing file-write contract | Locks |
| History ("like git") | Content-addressed snapshots: `sha256` → gzip (stdlib) in `.airead/boards/<name>/objects/`, plus an append-only `log.jsonl` of commits `{id, parent, ts, message, kind: auto\|named\|restore, hash, shapes, bytes}` | Identical states dedupe for free. A 2.3 MB board gzips to ~10–20% (inferred; measure). No new dependency. Works on vaults that aren't git repos (`/mnt/c`). | Real git: the vault may not be a repo, and commits would pollute the user's repo. A SQLite blob store is possible later. |
| History retention | Keep every named version; thin autosaves (all from the last hour, hourly for a day, daily for 30 days); user-triggered GC | Bounded disk use | Unbounded |
| Grid and snap | tldraw's built-in `isGridMode` + document `gridSize` | Native snapping; no extra work | Custom snapping |
| Paper background (dots, ruled, graph, blank; n8n / React-Flow-style dots) | Override the `Grid` component with a **CSS `radial-gradient` / `linear-gradient` background**, with size and position driven by the camera | One element, GPU-composited, no per-dot DOM: the cheapest possible pattern | SVG `<pattern>` (fine but heavier); per-dot DOM (slow) |
| Colors and canvas theme | `registerColorsFromThemes` with a curated palette (light and dark pairs per named color, aligned with the VS Code-like softer foreground); canvas `colorScheme` follows the app theme | Named colors stay themeable in dark mode | Raw hex on default shapes (not supported by tldraw default shapes) |
| iPhone-Notes-style color and pen picker | Custom `StylePanel`/`Toolbar` overrides: 6 favorite swatches + a "more" grid + recents (Zustand); a **pen-size slider** mapping to `size` (s/m/l/xl) × draw-shape **`scale`** for continuous width; a live preview dot; pressure via `isPen` | Uses native props, so exports and undo just work | A custom pen shape (only if truly arbitrary colors are required; see Phase 2 note) |
| Rulers, coordinates, crosshair | One `<canvas>` overlay in `InFrontOfTheCanvas`, redrawn on camera change in rAF; cursor readout in px / mm / in; crosshair as two 1 px lines; all toggles in `boardUiStore` | Hundreds of ticks without DOM nodes | DOM tick marks |
| Page and device sizes (A4, A3, Letter, Legal, phone, tablet, desktop, 1080p) | **Frames with preset sizes** at 96 px/in (A4 794×1123, Letter 816×1056, Legal 816×1344, A3 1123×1587; iPhone 393×852, iPad 820×1180, Desktop 1440×900, FHD 1920×1080), portrait/landscape | Frames are already tldraw's "artboards" and the natural export unit | A separate page model |
| PDF export | **One PDF page per frame (vector)**: `editor.getSvgString(frameIds)` per page → an export dialog with page thumbnails, paper size, margins and fit/tile → **browser print-to-PDF** of an HTML document with `@page { size: … }` and one SVG per page. No frames: **auto-tile** the content into paper-sized pages, with overlap and page numbers. **Limits:** warn above 50 pages, and refuse to scale below a readable minimum (e.g. text < 6 pt): suggest tiling instead. | Vector output (sharp, small, selectable text); zero dependencies; the browser's PDF engine handles fonts | One giant raster PNG (the current problem); jsPDF + svg2pdf.js (one-click download, but font-embedding issues; keep as the option if a direct download without the print dialog is required) |
| Large boards | Surface tldraw's `max-shapes` event as a toast; a loading state for Load; warn above 2,500 shapes; atomic and size-limited saves (~20 MB) | Prevents the silent drops and freezes the stress test found | None |

## 3. Phases

| Phase | Scope | Size | Done when |
|---|---|---|---|
| **0. Refactor + quick fixes** | Split into `features/board/` per §1; hoist `onMount`/components; stable sources key + memoized rail; card `--tl-color-*`; grid placement inside the viewport; canvas theme follows the app; `docCard` **migrations** scaffold; backend `re.fullmatch` + no trailing space/dot, 404 for missing | M | Editing 1k shapes runs at 60 fps prod (stress harness); cards are visible and never overlap; pytest rejects `name\n` |
| **1. Never lose work + history** | Autosave (`store.listen` + debounce), dirty indicator, `beforeunload`, confirm before Load/overwrite, reopen the last board per vault; atomic write + revision + 409; size limit; PUT returns metadata; listing without parsing. **History:** auto checkpoints on save, named versions ("Save version…"), a history panel (time, message, shape count, thumbnail), restore = a new commit, "fork to new board", retention + GC | M+M | Edit → Reader → back restores the board without Save; a stale revision returns 409 (pytest); restoring an hour-old version works and is itself undoable via history |
| **2. Drawing-board feel** | Paper backgrounds (dots, ruled, graph, blank) with a paper tint; grid toggle + snap + grid size; curated palette (light/dark) with softer default ink; iPhone-style color picker + pen-size slider + stylus pressure; rulers + cursor coordinates + crosshair toggles (px/mm/in) | M | Toggling each option is instant (< 1 frame); panning with the dot paper stays at 60 fps at 4k shapes |
| **3. Pages + PDF export** | "Add page" presets (paper/device, portrait/landscape) as frames; page navigator; export dialog (pages, size, margins, fit/tile, preview); vector PDF via print; PNG/SVG per page named after board/page | M | A 3-frame A4 board exports as a 3-page vector PDF; a frameless 3×3 m board auto-tiles into readable pages with page numbers; > 50 pages warns |
| **4. Citation cards + integrations** | `BoardCitation` meta (with migration), richer cards; Reader "Send to Board" / open at heading; Search, Ask and Compare producers and consumers; "Save as Notebook" (see the evaluation, §6) | M | The five end-to-end flows pass with screenshots |
| **5. Board inside AppShell** | WorkspacePage `"board"`, `<Activity>` keep-alive, drag-drop citations | L | No AppShell remount Reader→Board→Reader |
| Later | Templates; collaboration (tldraw sync or Yjs over WebSocket); Excalidraw import/view; arbitrary-hex colors via a custom pen shape | — | — |

## 4. Independent review corrections (2026-10-20, verified)

A fourth subagent reviewed this plan against the installed tldraw sources and
ran spikes. The main agent re-checked the four key claims in `node_modules`:
- the licence gate is in `@tldraw/editor/dist-esm/lib/license/LicenseManager.mjs:59-69` and `LicenseProvider.mjs:10-22`;
- `Grid` renders only while `isGridMode` is on (`DefaultCanvas.mjs:107-124`);
- `getCustomDisplayValues` exists in `tldraw/dist-esm/lib/shapes/shared/getDisplayValues.mjs`;
- rich text exports as `<foreignObject>`.

Rows in sections 2–3 that conflict with this section are superseded.

| Topic | Was | Now |
|---|---|---|
| **PDF** | Browser print first; jsPDF + svg2pdf as the download option | **One-click "Download PDF" done on the server**: FastAPI drives the local Playwright Chromium over CDP `Page.printToPDF` (`preferCSSPageSize`), using the `websockets` package already installed. **Fallback:** `window.print()` of the same HTML. A spike produced one 4-page PDF with mixed sizes (A4 portrait and landscape, Letter, phone) at 14.6 KB, with text rendered. **jsPDF + svg2pdf is rejected**: tldraw exports rich text and custom shapes as `<foreignObject>`, which svg2pdf cannot draw. |
| **Colors** | Curated named palette only; arbitrary colors need a custom pen shape | **24 curated named colors** plus **custom ink**: `meta.ink = {light, dark, alpha, width}`, applied through `ShapeUtil.configure({ getCustomDisplayValues })`. Stamp it on new shapes with `sideEffects.registerBeforeCreateHandler`, and derive the dark variant with an OKLCH lightness flip. Exports and dark mode follow it. **Traps:** pass palette changes through a memoized `themes` prop (`registerColorsFromThemes` runs on every render and drops colors not in the prop), and never remove a palette name (boards that reference it would fail to load). |
| **Pen size** | `size` × draw-shape `scale` | **`meta.ink.width` through `getCustomDisplayValues`.** `scale` is the dynamic-resize factor: it also scales hit-testing, and `toSvg` (but not `component`) undoes it, so exports would come out mis-sized. |
| **Paper background** | Override `Grid` | **Draw it in `Background`**, with CSS position driven by the camera via `useQuickReactor` (no React re-render) and coarser steps at low zoom. `Grid` only renders in grid mode, and grid mode isn't persisted. Add an SVG `<pattern>` to the PDF HTML, because `Background` isn't exported. |
| **Licence** | "Watermark unless licensed" | **Local `http://127.0.0.1` dev = development**: watermark only, works. A **production build on https on a non-loopback host** without a key = `unlicensed-production`: **the canvas is hidden after 5 s** and a tracking call goes out. Any hosted or desktop (e.g. Tauri `https://tauri.localhost`, inferred) distribution needs a key or a move to Excalidraw. Record this in an ADR. |
| **Autosave** | `store.listen` + debounce | Same, but wrap `loadSnapshot` and restore in `store.mergeRemoteChanges`, so a load doesn't immediately autosave. Make restore an undoable diff, not a store reset. |
| **History storage** | One gzip object file per snapshot | **One SQLite file per vault**, storing records by content address with a manifest per commit, so unchanged shapes are shared between versions. Hash only `snapshot.document` with sorted keys. Checkpoint on idle or a timer, not every 1 s autosave. Measured gzip: diagrams 12%, pen sketches 59% (base64 point data compresses poorly). Per-file stat is slow on the `/mnt/c` vault. |
| **Revision** | `mtime_ns` string | The **sha256 of the file bytes** (OneDrive can touch mtimes); retry `os.replace` on Windows lock errors (inferred). |
| **Offline** | Not covered | **Self-host the tldraw fonts and icons via `assetUrls`.** They currently load from cdn.tldraw.com, which breaks offline use and export. |

**Phase changes**
- **Phase 0** adds the tldraw **5.2.2 → 5.5.2 upgrade** (verified small breaks:
  `setCamera` throws on non-finite values, `filterHistory` semantics,
  `usePassThroughMouseOverEvents` removed, a geo flip migration). It brings fixes
  for last-frame listener loss, undo-stack corruption, migration robustness,
  export fonts and pen pressure. Phase 0 also adds a board fixture corpus and the
  stress harness.
- **Phase 1** adds self-hosted assets and the server-side PDF spike.
- **Before Phase 2:** a 1-hour spike of `getCustomDisplayValues` ink.

**Additions (ranked by value for effort)**
1. IndexedDB crash-recovery journal of unsent changes, cleared on a successful
   PUT; the vault stays the source of truth.
2. Self-hosted assets.
3. Expose free tldraw built-ins: lock, hide, minimap, shape snapping, export of
   the selection only.
4. A structured history diff (shapes added, removed, changed) plus a thumbnail.
5. Gzip and hashing in a Web Worker, only if client drafts exceed ~2 MB.
6. A virtualized layer panel, later.

**Phase 0 results (2026-10-20, dev build, headless Chromium)**
- **Cards:** 6 cards added through the UI, 0 overlaps, all clear of the overlays;
  1 px border on a solid panel background.
- **Theme:** the canvas follows the app in both directions.
- **Re-renders while dragging:** 0 for BoardRoute, the rail and the canvas.
- **Speed:** **57 fps dev** dragging on a 1,000-shape board (the stress test
  measured 21 fps before).
- **Compatibility:** `research-desk` still loads with the migrations scaffold.
- **Backend:** pytest rejects `name\n`, a trailing space or dot, and a leading
  `-`; a missing board returns 404.

**Owner decisions (updated)**
1. **PDF:** server-side one-click download with a print fallback (replaces the
   earlier print-vs-jsPDF choice).
2. **Colors:** curated palette plus custom ink via meta. You get arbitrary
   colors without a custom pen shape.
3. **Licence:** fine for local use. Before any hosted or desktop release, buy a
   key or plan an Excalidraw path.

## 5. Product references: moodboard

The Board's product goal is a source moodboard / visual research board, not a
Figma clone (north star Phase 7). Use these as references for that workflow.
The canvas engine moves to mydraw (see [`GOALS.md`](../../../GOALS.md)), so
anything here that is engine work is built in mydraw.

| Reference | Added | What to learn from it | Notes |
|---|---|---|---|
| [AFFiNE](https://affine.pro/) | 2026-11-09 (owner) | Docs and an "Edgeless" whiteboard in one workspace, switching modes on the same content; templates (Vision Board, Story Board, One Pager, Digital Planner); frames used as slides; AI that makes mind maps and slides on the canvas; local-first | Its editor is BlockSuite. The BlockSuite / EdgelessEditor R&D happens in mydraw ([discussion](../../discussions/2026-11-09-blocksuite-evaluation.md)). Self-hosting is free up to 10 seats; teams pay |
