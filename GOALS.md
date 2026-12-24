# Goals and guard rails

Adopted 2026-11-09. This file tracks two projects. It uses the same layout as
mydraw's `docs/GOALS.md` (separate local repo) so both
can be read the same way.

| Project | Repo | Role | Detail |
|---|---|---|---|
| **docs-workbench** | this repo | The product: a local knowledge workbench | [`ROADMAP.md`](ROADMAP.md) (tracks, status), [`NEXT.md`](NEXT.md) (ordered queue), [`NOW.md`](NOW.md) (focus) |
| **mydraw** | `~/personal/projects/test_projects/mydraw-board` | Our own whiteboard engine, replacing tldraw in the Board (in development) | its `docs/GOALS.md`, `docs/v7.1/FEATURES.md`, `docs/DISCUSSION-*.md` |

The detail lives in each project's own files. This page holds only the goal,
the guard rails, the shared decisions, and the link between the two projects.

## Goal

**docs-workbench:** a fast, local, single-user workbench for reading and working
with project docs. You point it at a folder (Markdown, PDF, Office files, scans)
and get Reader/Editor, Search, Compare, Notebook, grounded Ask with citations,
and a visual Board. The Markdown files on disk are the source of truth.

**mydraw:** a fast, reliable diagramming board that we own end to end, with no
licence gate on distribution. Its goal and guard rails are in its own
`docs/GOALS.md`.

## Guard rails (docs-workbench)

These are **proposed 2026-11-09 and need the owner's ratification.** Numbers
marked "measured" come from the linked reports. The rest are targets still to
be measured. Budgets are regression guards, not targets to chase.

| # | Guard rail | Budget | Today |
|---|---|---|---|
| 1 | **No data loss** | Saves are conflict-checked (mtime as a string, 409 on conflict); Board autosave within ~1 s; nothing lost on crash | Holds (saves, Board v2 autosave + history) |
| 2 | **Files stay files** | No lossy transform ever rewrites a `.md`; sidecars live next to the files, not instead of them | Holds |
| 3 | **File switch** (tree click → content) | ≤ 100 ms in the build you use every day; aim for ZenNotes class (~15 ms) | Measured 2026-10 on WSL2: prod ~45 ms, **dev ~750 ms**. Measured 2026-12-23 on native Windows (p50, warm / cold): prod 24 / 89 ms, dev 62 / 148 ms ([audit](ai_docs/performance/2026-12-23-windows-native-switch-latency-audit.md)). The daily launchers run dev, see `NEXT.md` N2 |
| 4 | **Scroll and motion** | 60 fps, no jank while reading | Holds (scroll-jank fix 2026-07-10) |
| 5 | **Actions** (open tab, search, toggle mode) | < 100 ms (feels instant) | To measure |
| 6 | **Board** | Pan at 60 fps with 4k shapes; mydraw must match or beat this before the swap | Measured: tldraw 60 fps at 4k |
| 7 | **Local first** | Works offline; only Ask's model provider uses the network | Holds |
| 8 | **Clean** | API tests pass; web `lint` + `build` pass; no console errors | 513 API tests pass (2026-11-09) |

Before any product-level performance claim, rerun
`tools/runtime-metrics-cdp-measure.cjs` on the real vault (open since 2026-05-20).

## Roadmap (summary; the full ordered queue is NEXT.md)

| When | docs-workbench | mydraw (owned by its sessions) |
|---|---|---|
| **Now** | N2: daily launchers use the prod build · N3: reading skips the editor, no body unmount on switch | v7.4 done; use-case catalog → add-on order; v7.1 feature line |
| **Next** | Unified renderer (B0 parity harness first) · `/indexing` job dashboard · Studio Briefing · visual evidence for Ask | Add-ons per use cases; EdgelessEditor / BlockSuite R&D (edgeless topic) |
| **Then** | **Board swap: tldraw → mydraw** (gate below) | Embeddable build for docs-workbench |
| **Gated** | Embeddings (D7), Postgres/pgvector, Celery, MCP, installers | Collaboration (`DISCUSSION-COLLABORATION.md`) |

## The link: Board swap gate

The docs-workbench Board moves from tldraw to mydraw when mydraw covers what
the Board uses today. Until then the Board stays on tldraw 5.5.2 and gets fixes
only, with no new tldraw features.

| Needed from mydraw | Board today (tldraw) |
|---|---|
| Embeds in React 19, behind a lazy route chunk | `BoardRoute` chunk, Board tab kept alive with CSS hiding |
| Custom shapes: doc card and citation card (both directions with Reader/Search/Ask/Compare) | `docCard` + citation cards (Board v2 Phase 4) |
| Autosave + history + a conflict-checked save through our API | Board v2 Phase 1 (SQLite history) |
| Pages/frames + vector PDF export | Board v2 Phase 3 |
| Read-only load ("Opening…") that doesn't drop programmatic edits | Phase 1 fix (tldraw silently drops `createShape` when read-only) |
| Tree drag-drop onto the canvas | Board v2 Phase 5 |
| Migration of existing `ai_docs/.airead/boards/*.json` | — |
| Guard rail 6 (60 fps at 4k) and a permissive licence | — |

## Decisions (2026-11-09)

| # | Question | Decision |
|---|---|---|
| 1 | tldraw licence blocks distribution | **Replace tldraw with our own mydraw** (in development) |
| 2 | Excalidraw: read-only, second engine, or MCP? | Handled in mydraw, not docs-workbench |
| 3 | BlockSuite / EdgelessEditor | Ongoing R&D in mydraw (edgeless topic). Not for the docs-workbench Reader/Editor ([discussion](ai_docs/discussions/2026-11-09-blocksuite-evaluation.md)) |
| 4 | mydraw use cases | Will be planned, for a better roadmap and stability (mydraw sessions own this) |
| 5 | Moodboard product reference | [AFFiNE](https://affine.pro/), listed in [Board v2 §5](ai_docs/_ONGOING/board-v2/README.md#5-product-references-moodboard) |

## Open (owner decisions still in docs-workbench)

- D7: commit to a local embedding model?
- Default mode: Reading instead of Editor?
- Push history on file switch (so Back works)?
- Ratify the guard rails above.
