# Changelog

All notable changes to this project are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Added
- Devices page (Settings → Devices, `/devices`): open the built app on a phone
  or tablet on the same network by scanning a QR code. A device reads only the
  folders ticked on the page; asking the AI and editing are separate switches,
  off by default. Shows each connected device with its counts, and removes one
  on request. See `docs/3-dev/phone-access.md`.
- `./docs-workbench.sh`: run the built app in the background on one port
  (http://localhost:8788), on your machine (`lite`) or in Docker (`full`), with
  `stop`, `restart`, `status` and `logs`.
- Board: autosave with SQLite history, pages, vector PDF export, citation cards
  to and from Reader/Search/Ask/Compare, and tree drag-drop. It is now a
  workspace tab.
- Notebooks, grounded Ask with citations, the Compare desk with annotatable
  panes, and version-aware Compare.
- PDF, Office and scanned (OCR) documents in search and retrieval, through an
  extraction cache and job queue.
- In-place Markdown editing (Editor / Split / Preview), theme families, syntax
  highlighting, and an Electron desktop shell.
- Reader performance track phases 1-9: document-first reader paint, optional
  marks hydration, shared reader resource cache behavior, bounded intent
  prefetch, changed-path invalidation, reader performance events,
  Server-Timing headers, ETag/SWR behavior, browser-local p95 summaries, CDP
  measurement tooling, broad-prefetch removal, prefetch reason attribution,
  and a broad-prefetch smoke guard.
- View-only browser readers for PDF, DOCX, XLSX, CSV, HTML, and HTM files.
- UX flow MVP around the Reader / Compare / Search / Ask tab model, including
  shared subject context, lineage notices, reader handoff actions, and the Ask
  context tray.
- AI chat sessions, memory sidecars, prompt pack preview, and local CLI agent
  streaming support.
- Search-hit reader highlight URL state for keeping clicked search results
  highlighted after opening them in Reader.
- SQLite FTS5 search index foundation keyed by vault fingerprint and warmed
  during scan.
- Stable Search result payload and UI rendering for snippet highlights, heading
  context, line context, match kind, and score.
- Search scope chips for vault, current-folder, current-document, and active
  compare selection set filtering.
- Component line-count lint gate for `apps/web/src/components/**/*.ts(x)`.
- Generated-type-aware OpenAPI client helper for JSON API requests.

### Changed
- Switching files is faster (2026-12-24). The editor keeps one CodeMirror view
  and swaps documents in it, Preview mode no longer builds a hidden editor, the
  previous document stays on screen while the next one loads, and the next and
  previous files are preloaded together with their editor text. Numbers are in
  `ai_docs/performance/2026-12-24-file-switch-fixes.md`.
- Editor tabs are no longer restored at startup. Unsaved text was never stored,
  so the restore only re-fetched every file opened before.
- The desktop launchers show the built page, which switches files faster. `--dev`
  brings back the Vite dev server.
- API: `GET /api/read` no longer adds the document to Recents. A client reports
  an open with the new `POST /api/recents`.
- Compare selection state now routes through reducer-owned intent actions.
- Ask workspace presentation now uses a compact context summary and
  composer-owned controls.
- Oversized Reader, view-only reader, Compare, AI chat, and reader-cache
  surfaces were split into smaller component, feature, and service modules.
- AI chat provider effects now live under `features/ai`, and component effects
  are audited as browser/viewer bridges.
- `/api/read-bundle` remains deferred until reason-attributed cold-open p95
  exceeds the documented 250 ms gate.
- Search now delegates to a fingerprint-keyed FTS5 index while preserving the
  existing result contract and view-only / `.airead` exclusions.
- Reader-to-Search handoff now defaults to current-document scope.

### Fixed
- Phone and tablet screens show the document. Sources and the side panel start as
  slim bars and open over it; before, they left it no room.
- A file you edit keeps its tab, even when you click another file right away.
- Ctrl+S right after typing no longer leaves the saved file marked unsaved.
- Clicking quickly through files no longer leaves the page behind the clicks: only
  the latest file opens, and Preview no longer builds a hidden editor.
- Unsaved edits are kept when you switch to another file and back.
- Recents no longer lists documents that were only preloaded (hovered, or next
  to the open one) and never opened.
- Compare folder/file selection now preserves intentional empty selections and
  avoids stale base-source or selected-file combinations.
- Search-result handoff now preserves the active hit highlight in Reader.
- Search-to-Reader handoff now records workspace lineage and scrolls to the
  matched heading or match line.
- Reader switching keeps the mounted reading area stable during loading.

---

<!-- Categories to use: Added | Changed | Deprecated | Removed | Fixed | Security -->
