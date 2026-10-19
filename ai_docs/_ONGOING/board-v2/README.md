# Board v2: a drawing-board canvas with history, pages, and docs integration

Status: Plan (owner-approved direction, 2026-10-20). Nothing built yet.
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

**Open owner decisions**
1. **PDF:** print-to-PDF (vector, zero dependencies, shows the print dialog) vs a
   one-click download (jsPDF + svg2pdf.js). The recommendation is print first.
2. **Colors:** a curated named palette (themeable, works with all tools) vs truly
   arbitrary colors (needs a custom pen shape and doesn't adapt to dark mode).
   The recommendation is a curated palette of ~24 plus recents.
3. **tldraw licence:** the watermark stays in production builds without a licence.
