# Product Test — Switch Latency vs ZenNotes, and Category Comparison (Orca, Obsidian, Docusaurus, …)

Date: 2026-10-17
Status: Research / discussion (no product code changed; one temporary A/B edit was reverted).
**Independently verified** by two subagents; corrections are applied inline
(marked "Verified:") and summarised in §10.
Method: Ran both apps from source on the **same markdown corpus** in headless
Chromium (chrome-devtools MCP), measured file and tab switch latency with an
in-page harness, took CPU traces, counted React commits, benchmarked the API
on ext4 vs the real `/mnt/c` vault, then did a web pass on the category.
Screenshots: `playwright/2026-10-17-product-test/`.

## 1. Verdict

The product's feature surface is already wider than ZenNotes (Compare, Ask,
Board, annotations, Notebook, FTS). **The problem is the "feel":** every click
in docs-workbench does far more work than a click in ZenNotes, and four costs
stack up:

1. **You run the dev build.** Both daily launchers (`docs-workbench-run`,
   `docs-workbench-desktop`) serve Vite dev + React 19 dev + `StrictMode`. On
   this machine a file switch is **~750 ms in dev vs ~45 ms in the production
   build**. That alone explains most of what "not seamless" feels like.
2. **The click re-renders the whole app.** One click causes ~11 React commits
   (ZenNotes: 5), re-renders the entire 270-row tree with its icons, runs the
   898-line `useAppShellController`, and changes the router URL.
3. **The editor is rebuilt for every file.** A new CodeMirror `EditorView`
   (with `basicSetup` and the markdown and language bundle) is created and
   destroyed on each switch. ZenNotes keeps **one** view per pane and swaps
   the text with a single `dispatch`.
4. **Each first open goes to the server ~11 times, partly in series.**
   A first open makes ~11 `/api` calls (0 once cached), and `files/content`
   waits for `read` to return. ZenNotes makes one 3–5 ms `notes/read` call,
   started +1 ms after the click, or none when the note was prefetched. On the
   real `/mnt/c` vault, the annotations and bookmarks sidecars cost ~22–70 ms
   each, and backlinks spike to ~425–660 ms when the fingerprint cache
   expires.

ZenNotes is not faster because it does less. It is faster because its
architecture is **"content is local; a click is a state swap"**, while
docs-workbench's is **"a click is a navigation plus a fetch plus a remount"**.

## 2. Setup

| | docs-workbench | ZenNotes |
|---|---|---|
| Build | production (`vite build` + `vite preview` :4173), and dev (:5173) for one run | production web build served by its Go server (:7878) |
| Backend | FastAPI :8787 (uvicorn, no reload) | Go `zennotes-server` |
| Corpus | repo `ai_docs/` on ext4 (270 docs) | copy of `docs/` + `ai_docs/` + root `.md` on ext4 (344 docs, same `ai_docs` files) |
| Mode measured | Editor (CM6) and Preview | Editor (CM6 live preview) |
| Test files | 8 docs, 0.3 KB to 62 KB (`implementation-ledger.md`, `HANDOFF.md`, `FE-PLAN.md`, …) | same 8 |

How "ready" is measured: from the click until the document body visibly
contains that file's H1 text, checked every animation frame. "Settled" means
no DOM mutation for 300 ms. Long tasks were captured with a
`PerformanceObserver`.

## 3. Measured results

### 3.1 Tree click to content visible (ms)

| Scenario | docs-workbench | ZenNotes | Gap |
|---|---|---|---|
| First open, prod build, Editor | 79 – 112 | 10 – 32 (one outlier 75) | ~4× |
| Re-open (cached), prod, Editor | 37 – 49 | 9 – 22 | ~2.5× |
| Re-open (cached), prod, Preview | 33 – 56 | — | |
| Re-open (cached), **dev build**, Editor | **746 – 771** (one 740 ms long task each) | — | ~40× vs ZN |
| First open, **dev build**, Editor | **711 – 877** | — | |

### 3.2 Switching between already-open tabs (ms)

| | docs-workbench (prod) | ZenNotes |
|---|---|---|
| 10 tab switches | 45 – 56 (median ~48) | 10 – 32 (median ~17) |

Open tabs in docs-workbench are not kept alive; going back to a tab costs the
same as opening a cached file.

### 3.3 Work per click

| | docs-workbench | ZenNotes |
|---|---|---|
| React commits per click | **10.75** (Verified: 8 cached / 13–16 first open until content shows; 12 / 17–20 total) | 5 (Verified: 3–5 until shown) |
| Tree rows re-rendered per click (prod) | **268 of 268** (Verified, by props identity) | **2 of 268** |
| Function-component renders per click (approx.) | ~3,900 | ~2,900 |
| HTTP requests per click | **12** (Verified: 11 on first open, 0 cached). `read` → then `files/content` (a waterfall), `backlinks`, two neighbour reads, annotations + bookmarks ×3 | **1** `comments/read`. Verified: on first opens, 17 of 19 also fetched `notes/read`, but it starts at +1 ms and ends by +3–5 ms |
| Layout shift during switch | CLS 0.14 – 0.16 (Verified: up to **0.42** in one prod trace) | not observed |

### 3.4 API cost per click on the real vault (`/mnt/c/.../Architecture and Infra Study`, 53 `.md` in the scan)

| Endpoint | `/mnt/c` p50, first run | `/mnt/c` p50, verifier (2 runs) | `/mnt/c` max | ext4 p50 |
|---|---|---|---|---|
| `/api/read` | 21.8 | 10.1 / 14.2 | 26.4 | 1.4 |
| `/api/files/content` | 13.3 | 6.6 / 9.6 | 16.2 | 1.1 |
| `/api/annotations` | 70.5 | **26.7 / 32.1** | 94.9 | 1.5 |
| `/api/bookmarks` | 66.5 | **22.3 / 28.9** | 83.3 | 1.4 |
| `/api/backlinks` | 1.0 | 1.0 | **425 – 663** (TTL miss → `scan_fingerprint`, 1.0 s TTL) | 0.9 |
| `/api/scan` | 1,347 | 496 – 1,171 cold, 10 warm | | 26 |

The first-run p50s were about 2× higher than the verifier's repeated runs. 9p
latency varies; treat **~25–70 ms** as the honest range for sidecars.

One `/api/annotations` call is **82–91 filesystem syscalls**, depending on
path depth (strace: 82 `lstat` + 15 `stat` for a nested doc; cProfile: 76 + 15).
`/api/bookmarks` is identical. Most come from `Path.resolve()`, which lstats
every component from `/mnt` down, in `vault.safe_path` (`vault.py:800`) and
`annotations_path_for` / `bookmarks_path_for` (`annotations.py:34,40`,
`bookmarks.py:36,43`).

Also verified, and missed in the first pass:
- A doc **without** a sidecar is read in full and SHA-256 hashed on every
  request (`empty_annotation_data` → `doc_sha`, `annotations.py:21,55`).
- Every request re-reads `~/.local/share/docs-workbench/vault-token-secret`
  in `vault_from_id`.
- `GET /api/read` **writes** `.airead/recents.json` into the vault on every
  call (`recents.py:58`): a write on the read path, on 9p.

## 4. Root causes, ranked by user-felt impact

| # | Cause | Evidence | Where |
|---|---|---|---|
| 1 | **Daily launchers run the dev build.** React 19 dev builds an owner-stack task (`console.createTask`) for every JSX element, and `StrictMode` is on. | Dev trace: `createTask` 5.6 s self time over 3 clicks; `renderWithHooksAgain` 3.0 s; `lucide-react` `createElement` 1.7 s | `docs-workbench-run`, `docs-workbench-desktop` (both start `vite dev`), `apps/web/src/main.tsx` (`StrictMode`) |
| 2 | **Selection change re-renders the whole tree, in prod too.** Every row and its icons re-render when the active path changes. The `memo(TreeItems)` fix from 2026-07-10 covers scroll, but not clicks, because the selected path flows through props. | Dev trace: `TreeItems` 620–840 ms, `DocumentIcon` 290–368 ms. Verified in prod: 268 of 268 rows re-render (ZenNotes: 2 of 268). In dev, `ReaderPage` (1.6 s, mostly `createTask`) and lucide icons (1.4 s) are even larger. | `apps/web/src/components/DocumentTree.tsx`, `ReaderPage.tsx` |
| 3 | **God controller plus a sync flush in the click handler.** The click calls `flushSync(() => setReaderIntentPath(path))`, then `openReaderTab`, then a later rAF clear, so the 898-line controller (44 hooks) renders at least 3 times. | Prod trace: `onClick` → `flushSync` 82 of 90 ms. **A/B:** removing only the `flushSync` cut first opens 10–30% and cached switches only ~5%, so the real cost is the shell re-render, not the flush itself. | `apps/web/src/features/workspace/useAppShellController.ts:256` |
| 4 | **`EditorView` recreated on every file, and on a first open the whole body unmounts.** | `useEffect(..., [extensions, path])` runs `new EditorView` / `view.destroy()`; `extensions` is memoised on `[path]`. Verified, and worse: `ReaderPage` swaps in `ReaderSwitchPendingSurface` while `openingNextDocument`, which unmounts the whole `EditableDocumentBody`. "One view per pane" also requires removing that branch. | `apps/web/src/features/editor/EditorPane.tsx:156-212`, `ReaderPage.tsx:133,290` |
| 5 | **Forced layout on mount.** The outline follower calls `posAtCoords` synchronously while the editor attaches, then `setActiveHeadingKey` triggers one more shell render. | Prod trace: `posAtCoords` → `readMeasured` 40 ms | `apps/web/src/features/editor/EditableDocumentBody.tsx:160` |
| 6 | **Double fetch (a waterfall) plus sidecar fan-out before first paint.** The parsed `/api/read` returns, and only then does the raw `/api/files/content` start. This is deliberate: `ReadResult.mtime_ns` is rounded and unsafe as a save token (`EditableDocumentBody.tsx:67-72`), but a seed path already exists (`EditorProvider.tsx:233-242`, `parseJsonPreservingMtime`). Neighbour prefetch (`"intent"` priority) also loads marks, and that ~10 ms runs in the same task that paints the content. Hover prefetch warms only `/api/read`, never the raw content Editor mode needs. | Network log in §3.3; verifier traces | `useReaderPrefetch.ts:180-218`, `EditableDocumentBody.tsx:67-72` |
| 7 | **Sidecar endpoints resolve paths repeatedly, hash sidecar-less docs, and re-read the token secret.** | 82–91 syscalls per call; ~25–70 ms on `/mnt/c` | `apps/api/docs_workbench_api/vault.py:800` (`safe_path`), `annotations.py:21-55`, `bookmarks.py:36,43`, `vault_from_id` |
| 7b | **Router navigation runs twice per click** (inside the `flushSync` path, then again in a later task). | Verifier prod trace | TanStack `navigate` / `commitLocation` |
| 7c | **Read path writes to the vault.** `GET /api/read` rewrites `.airead/recents.json` on every call. | `recents.py:58` | backend |
| 8 | **Backlinks pay the cold fingerprint scan.** | 662 ms max on `/mnt/c` | `scan_fingerprint` (known; see `vault-on-slow-mnt-c-mount` memory) |

### What ZenNotes does that we don't (latency architecture)

- **Content store.** Zustand `noteContents` map. `prefetchNotes()` fires when
  sidebar rows become visible (`Sidebar.tsx` `useSidebarVisibleNotePrefetch`,
  a `useLayoutEffect`), and an initial critical batch is loaded at boot, with
  idle-time background batches (`store.ts:2238-2275`). A click never waits on
  the network.
- **One editor per pane.** The view is created once (`EditorPane.tsx:1433`) and
  the text is swapped with `view.dispatch({changes: {from: 0, to: len, insert}})`
  (`:1550`). Rich-markdown extensions are deferred for large docs
  (`LARGE_DOC_LIVE_PREVIEW_DEFER_CHARS`).
- **Selector subscriptions.** Components read narrow Zustand slices, so a
  selection change re-renders only what reads the selection.
- **Push file watching.** A WebSocket vault watcher pushes changes. Ours is a
  15 s fingerprint poll (`useVaultFingerprintWatch.ts`), off by default
  ("Watch" checkbox).
- **Perf tooling.** `perf:bench`, `perf:web-runtime`, `perf:desktop-runtime`,
  `perf:runtime-repeat` scripts plus 35 `recordRendererPerf(...)` spans.
  *Verified correction:* ZenNotes' CI only runs `npm ci` + `build:prod`, and its
  budgets are opt-in (`ZEN_PERF_ENFORCE=1`), so it does **not** gate
  regressions in CI. docs-workbench has comparable tooling
  (`tools/reader-perf-cdp-measure.cjs`, `runtime-metrics-cdp-measure.cjs`,
  `reader-rapid-click-cdp-check.cjs`, `pnpm smoke:prefetch`, `readerPerf.ts`
  spans) but **no CI at all**. What both lack is enforced budgets.

## 5. Product test findings (beyond latency)

| Area | Finding | Severity |
|---|---|---|
| Positioning vs default | The product goal is "read docs like Docusaurus/Obsidian", but documents open in raw monospace **Editor** mode by default. This is a deliberate owner decision (`editorPersistence.ts` comment); flagged as a tension, not a bug. A first-time reader sees markdown source, not a document. | High (perception) |
| Reading surface density | Preview: header row, tab row, document toolbar, and a frontmatter card push body text to y≈600 of 900 px. ZenNotes starts at y≈170 with panels hidden by default. Three columns are always visible. Suggest: collapse the frontmatter card by default, fold the doc toolbar into the tab row, and default the right panel closed in Preview. | Medium |
| Title consistency | The tree shows frontmatter or H1 titles (good, and better than ZenNotes' filenames), but the document header shows the filename (`docusaurus-style.md`). | Low |
| First run | A fresh browser profile opens straight into the last server-side vault, with no onboarding and no "open folder" moment. ZenNotes has a 6-step first-run wizard (Vim, theme, vault, layout). | Medium (for "global" ambitions) |
| Layout stability | CLS 0.14–0.16 measured during switches. | Low–Medium |
| Console | No errors or warnings during the session. | OK |
| Breadth | Compare, Search, Ask, Board, Notebook, annotations, bookmarks, git history, FTS5, Docling PDF extraction: ahead of ZenNotes on reading and research. | Strength |

## 6. Category landscape (where docs-workbench sits)

**About "Orca".** No notes or docs reader called Orca turned up. The
prominent product is **stablyai/orca**, an MIT-licensed Electron "agent
development environment" that runs Claude Code, Codex, and OpenCode in
parallel git worktrees, with quick-open and "rich repo previews" of markdown,
images, and PDFs. I am assuming this is the Orca meant. It is relevant as the
place where AI-generated `ai_docs/` are produced, not as a direct competitor.
If you meant a different Orca, send the link.

| Category | Products | What they nail | What it teaches us |
|---|---|---|---|
| Local markdown vault apps | **ZenNotes**, Obsidian, Logseq, Zettlr, SilverBullet, MarkText/Typora | Instant switching, plain files, plugins (Obsidian), keyboard-first (ZenNotes) | Latency is table stakes; Obsidian keeps panes alive and reads from an in-memory metadata cache |
| Docs-site generators | Docusaurus, MkDocs Material, Starlight (Astro), VitePress, Mintlify, Docsify | Navigation from config (`sidebars.js`, `_category_.json`, `mkdocs.yml` nav), admonitions, versioning, i18n, prev/next, a reading-first layout | "Read a docs repo like its site" means honouring **their** nav and syntax |
| Offline API-doc browsers | DevDocs, Zeal, Dash | Sub-frame search across many doc sets; docsets prebuilt and indexed | "Globally supported docs" could include importing docsets, not only folders |
| AI research readers | NotebookLM, Reor, Khoj | Grounded Q&A with citations over sources | Already covered by Ask, Notebook, and citations; this is our differentiator |
| Agent workbenches | **Orca**, Cursor, Claude Code | Generate docs, plans, and handoffs at volume | The `ai_docs` reader niche: agents write, docs-workbench reads, compares, and annotates |

### 6.1 Addendum (2026-11-11): Obsidian vs Joplin vs Trilium Notes

Added from an owner-pasted comparison. The facts below (prices, licences,
sync targets) come from that paste and were **not re-verified**.

| Aspect | Obsidian | Joplin | Trilium Notes |
|---|---|---|---|
| Storage | Plain Markdown files in a vault | Markdown in a database | SQLite database |
| Organization | Links, graph view, folders | Notebooks and tags | Deep tree; one note can be cloned into several places |
| Open source | No (proprietary) | Yes (MIT) | Yes (AGPL) |
| Sync | Paid Obsidian Sync (about $4–5 a month) or DIY (Git, Syncthing) | Many free targets (WebDAV, Nextcloud, S3, Dropbox, OneDrive, local, Joplin Cloud) | Self-hosted server (Docker) or local only |
| Encryption | Only with paid Sync | Built-in end-to-end (turned on by hand) | Optional, at rest |
| Mobile | Strong official apps | Strong official apps | Mostly web |
| Editor | Markdown-first | Markdown and rich text | WYSIWYG and Markdown, plus code, canvas and Mermaid notes |
| Extensibility | Very large plugin ecosystem | Decent plugins | Built-in JavaScript scripting, attributes and relations |
| Best for | Linked thinking, a "second brain" | Privacy and easy multi-device sync | Structured knowledge bases, self-hosting |

Notes from the paste:

- **Obsidian.** Notes are plain `.md` files you keep forever. The graph view
  and plugins are the draw. The core app is free, including for work. Sync
  is the paid part. People complain about sync cost and plugin upkeep.
- **Joplin.** Open source and privacy-first. Optional end-to-end encryption,
  so the sync host cannot read notes. Syncs to storage you already have. Has
  a web clipper. Linking and graph features are weaker than the other two.
- **Trilium.** Notes nest inside notes, and cloning lets one note live in
  several places. Built in: attributes and relations, versioning, maps,
  Mermaid, canvases, templates and scripting. A self-hosted server gives web
  access and sync. Because it is database-backed, notes are not plain files
  (Markdown export exists). It is harder to learn, and mobile is its weakest
  area.

What it teaches docs-workbench:

- Only Obsidian shares our contract: **files on disk are the source of
  truth**. Joplin and Trilium store notes in a database, so they are not
  readers for an existing docs folder or for agent-written `ai_docs/`. That
  is the same reason BlockSuite was ruled out for the Reader
  (`2026-11-09-blocksuite-evaluation.md`).
- Trilium's attributes, relations and cloning show what structure can sit on
  top of files. For us that layer belongs in sidecars (Notebook, annotations,
  bookmarks), not in a database that replaces the files.
- Sync, end-to-end encryption and mobile are what these three compete on.
  docs-workbench is a single-user local app, so none of these is a gap today.

## 7. Gaps you may not know about (verified by grep, 2026-10-17)

| Gap | Status today | Why it matters for "global docs reading" |
|---|---|---|
| Docusaurus/MkDocs **admonitions** (`:::note`, `!!! note`) | None: no `markdown-it-*` plugins installed | Very common in real docs repos; currently shows as raw text |
| **MDX** components | Worse than "not rendered": `.mdx` (and `.markdown`) are **not in `PARSERS`**, so they don't appear in the tree at all (`file_parsers/__init__.py:11-19`) | Docusaurus/Starlight content is often `.mdx` |
| **Obsidian callouts** (`> [!note]`) | Detected only as a flag (`has_obsidian`, `markdown.py:15`). `.obsidian-callout` CSS exists (`index.css:1965`) but nothing emits it, so it is dead CSS | Very common in Obsidian vaults |
| **Math** (KaTeX/MathJax) | None | Technical docs, Obsidian vaults |
| **Site nav import** (`sidebars.js`, `_category_.json`, `mkdocs.yml` nav, Starlight sidebar) | Partial: frontmatter `sidebar_label` titles and `pagination_next`/`pagination_prev` are honoured (`vault.py:220,400-419`, `ReaderEdgeNav`). Config-file nav is absent | Folder order ≠ the author's intended reading order |
| **Push file watch** | 15 s poll, off by default | Agents write files continuously; ZenNotes and Obsidian show changes instantly |
| **Tree virtualization** | None (`react-window`/`virtua` absent in web) | 270 rows already cost 840 ms in dev; vaults with 5k+ files will hurt |
| **OpenAPI spec rendering** | None (OpenAPI only used for our own client) | "Docs and API" is in the README's one-line purpose |
| **Docset import** (DevDocs/Dash/Zeal) | None | Optional; a big step toward "global" |
| **Versioned docs / i18n folders** (`versioned_docs/`, `i18n/<lang>/`) | Not recognised | Docusaurus layout conventions |
| **Perf regression guard** | CDP measure scripts exist, but there is no CI and no enforced budget (ZenNotes also has no CI gate; see §4) | Without a budget, latency regressions ship silently |

## 8. Recommended order (cheapest meaningful first)

1. **Run the production build day to day.** Point `docs-workbench-desktop`
   (Electron) at a built `dist/` instead of Vite dev, keep dev for
   development only, and say so in the README. Expected: ~750 → ~45 ms on
   this machine. No product code change.
2. **Make selection O(1) re-renders.** Move the active path into a tiny
   external store (Zustand is already the ZenNotes pattern, or
   `useSyncExternalStore`) and have each tree row subscribe to
   `isSelected(path)`. Drop the `flushSync`. Target: ≤3 commits per click.
3. **Keep one `EditorView` per pane** and swap text with `dispatch` (port
   ZenNotes `EditorPane.tsx:1520-1560`). Cache `EditorState` per path so
   undo history and scroll survive tab switches. This first requires removing
   the `ReaderSwitchPendingSurface` swap in `ReaderPage.tsx`, which
   unmounts the body.
4. **Client content store.** Prefetch the **raw** text for visible tree rows,
   so hover and visible-row prefetch warm what Editor mode actually reads.
   Render Preview from raw text in the client (markdown-it is already
   installed). Remove the `read` → `files/content` waterfall by seeding the
   editor from the first response through the existing seed path, carrying
   `mtime_ns` as a string (`parseJsonPreservingMtime`). Load sidecars
   (annotations, bookmarks, backlinks) lazily after paint, and never for
   prefetched neighbours.
5. **Backend syscall diet on sidecars, without weakening containment.**
   ⚠ Verified security caveat: replacing `Path.resolve()` with
   `normpath` + `commonpath` is **unsafe**. It does not follow symlinks, so a
   symlink inside the vault (or a symlinked `.airead/annotations`) would let
   sidecar **writes** escape the root. Safe options:
   - (a) Resolve the root once, then lstat only the components **below** the
     root, rejecting or resolving symlinks. This removes ~6 of ~9 lstats per
     resolve.
   - (b) Cache realpaths per directory with a short TTL. This has a TOCTOU
     window.
   - (c) Use `openat2(RESOLVE_BENEATH)` / `O_NOFOLLOW`.

   Also skip the full read + hash for docs without a sidecar, cache the vault
   token secret in memory, and move the `recents.json` write off the read
   path (debounce or batch it). Target: annotations on `/mnt/c` at ≤10 ms.
   Pair any syscall-count regression test with a **symlink-escape test**.
6. **Push watch.** Use `watchfiles` (Rust, inotify on ext4; falls back to
   polling on 9p) over SSE or WebSocket, replacing the 15 s poll.
7. **Then format breadth:** admonitions via `markdown-it-container`, KaTeX,
   and nav import from `sidebars.js`/`mkdocs.yml`, in that order.
8. **Lock it in:** a `perf:switch` Playwright script that replays §3.1 and
   fails above budget (e.g. p50 > 50 ms prod).

Moving the real vault off `/mnt/c` onto ext4 is still the single largest
backend lever (~15–50× per request, see §3.4). That is an environment change,
not a code change.

## 9. Caveats

- Headless Chromium on WSL2, single run per scenario (8 to 10 samples each).
  Absolute numbers will differ on Windows Electron; the ratios are the point.
- ZenNotes was measured in Editor (CM6 live preview). docs-workbench was
  measured in both Editor and Preview; cached Preview behaves the same as
  cached Editor.
- The "renders per click" counter is a heuristic (function fibers whose
  props or state changed in the commit). It is comparable across the two apps
  but not exact.
- The dev-trace totals include tracing overhead. The untraced dev numbers in
  §3.1 are the ones to quote.
- The A/B edit (`flushSync` removed) was rebuilt, measured, and reverted. The
  working tree keeps the owner's pre-existing uncommitted diff in
  `useAppShellController.ts`.

## 10. Independent verification (2 subagents, 2026-10-17)

**Agent A (runtime).** Re-measured from scratch with its own harness: 19 docs,
a shared corpus, prod and dev builds, 12 tab switches per app.

| Claim | Verdict | A's numbers (ms) |
|---|---|---|
| Tree click, prod | Confirmed | dw first open med ~85, cached med ~50; ZN first open med 23–36, cached 17–24 |
| Tab switch | Confirmed | dw med 62 vs ZN med 22 (~2.8×) |
| Dev build is the daily build and ~15× slower | Confirmed, slightly worse | dw dev cached 803–862, first open 805–1053 (~17×); `apps/desktop/main.cjs:25,261` only `loadURL(DEV_SERVER_URL)`, with no dist fallback |
| Commits per click | Partly | Direction holds (~2–3× ZN); "10.75" does not match exactly |
| HTTP per click | Partly | 11 on first open / 0 cached; ZN does fetch, but in 3–5 ms |
| `flushSync` not the real cost | Confirmed | Handler ~14 ms; content waits on the next 35–50 ms React task |
| Dev trace causes | Partly | `createTask` dominant; `ReaderPage` and lucide icons are bigger than `TreeItems` |

**Agent B (code and backend).** Ran strace and timings on its own API
instance (:8797) and read both codebases.

| Claim | Verdict |
|---|---|
| `/mnt/c` endpoint costs | Partly: the direction holds, sidecar p50 ~2× lower than first reported |
| Syscalls per sidecar call | Confirmed (82–91, depth-dependent; bookmarks identical) |
| EditorView recreated per path vs ZN single view | Confirmed, and worse (body unmount on first open) |
| ZN content store and WebSocket watcher; dw 15 s poll, off by default | Confirmed |
| Double fetch | Confirmed; the cause (`mtime_ns` precision) and the existing seed path were missed |
| Editor default by owner decision | Confirmed |
| Feature gaps | Mostly confirmed; corrections for `.mdx`, frontmatter nav and Obsidian callouts applied in §7 |
| ZN perf culture | Confirmed tooling; the CI-gating claim is retracted |

Net effect: **every headline conclusion survives**. The dev build is the main
felt cost, followed by whole-tree re-renders, the editor remount, and the
request waterfall. Corrections tightened the numbers and added five missed
causes: prod-side whole-tree re-render, body unmount on first open, router
work twice per click, the read-path vault write, and sidecar hash/secret
re-reads. They also caught a **security flaw in the first-draft backend
fix**.

## Sources

- ZenNotes source: `/home/ejanton/personal/repos/zennotes` (v2.3.0, HEAD `ba98a6d`)
- Orca: [stablyai/orca](https://github.com/stablyai/orca)
- Category roundups (vendor/affiliate sites; rankings unverified):
  [macmdviewer: best markdown viewer](https://macmdviewer.com/blog/best-markdown-viewer),
  [herothemes: Docusaurus alternatives](https://herothemes.com/blog/docusaurus-alternatives/),
  [herothemes: MkDocs alternatives](https://herothemes.com/blog/mkdocs-alternatives/),
  [saashub: Obsidian vs MkDocs](https://www.saashub.com/compare-obsidian-md-vs-mkdocs),
  [alternativeto: local-first](https://www.alternativeto.net/feature/local-first/)
- Prior internal comparisons: `ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`,
  `ai_docs/discussions/zennotes-feature-gap.md`,
  `ai_docs/reviews/2026-06-16-gate-review/feature-comparison/zennotes-and-competitors.md`

## Telemetry

- Main agent: Claude Opus 5.5 (1M context), effort default. The figures below
  cover the original investigation only.
- Verification subagents (general-purpose, run in parallel):
  - Agent A, runtime re-measurement: 158,733 tokens, 120 tool uses, 1,100 s.
  - Agent B, code/backend/gap verification: 113,581 tokens, 50 tool uses, 443 s.
- Session (main transcript, summed `message.usage`): 93 API calls, 123 tool
  uses; input 184 · output 44,068 · cache-write 344,957 · cache-read
  12,410,840 tokens. Wall clock 10:05 → 12:45 UTC (includes an idle pause
  waiting on the user).
- Dollar cost depends on the plan; the CLI `/cost` figure is authoritative.
