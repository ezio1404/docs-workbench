# BlockSuite: should docs-workbench use it?

Date: 2026-11-09
Status: **Handed to mydraw** (2026-11-09, owner). BlockSuite / EdgelessEditor is ongoing R&D in the mydraw project under the edgeless topic. docs-workbench will not adopt it for the Reader/Editor. See [`GOALS.md`](../../GOALS.md).
Source: <https://blocksuite.io/>, repo `toeverything/blocksuite` (checked via `gh api` on 2026-11-09)

## What it is

BlockSuite is a toolkit for building block editors and collaborative apps. It
was pulled out of AFFiNE and is maintained by Toeverything.

| Fact | Value |
|---|---|
| Licence | MPL-2.0 (copyleft per file, so it can sit inside a closed app) |
| UI tech | Native web components, so it works with any framework; AFFiNE uses it from React |
| Data model | A block tree stored in a CRDT, with document streaming and real-time collaboration |
| Editors | `PageEditor` (block document) and `EdgelessEditor` (canvas/whiteboard). Both share the same rich-text blocks |
| Markdown | Import and export through snapshot/transformer adapters. The block tree is the source of truth, not the `.md` file |
| Maturity | README says "early stage". Last tagged release is `v0.22.4` (2025-07-01), though `main` was still getting pushes on 2026-11-06. About 6.1k stars |

## How it fits docs-workbench

| Our surface | What we use today | Fit with BlockSuite |
|---|---|---|
| Reader / Editor | Markdown files on disk, CM6 source editing, markdown-it preview (ADR-010) | **Poor.** Files on disk are our source of truth. BlockSuite would turn each `.md` file into a block tree and write it back through a lossy transformer. That breaks the plain-files promise and the FTS/citation offsets |
| Board | tldraw 5.5.2 (Board v2, Phases 0–5) | **Worth a look.** `EdgelessEditor` covers the same canvas job, and its MPL-2.0 licence avoids the tldraw licence gate ("canvas hidden on https production without a licence", ROADMAP §4) |
| Collaboration (Board "Later") | None | The CRDT is built in. But we are a single-user local app, so it only matters if collaboration gets picked |
| Notebook / Compare notes | Our own sidecar files | No reason to switch |

## Risks

- No release in over 16 months while `main` keeps moving. We would have to pin to canary or fork.
- A second canvas engine next to tldraw doubles the Board surface. Citation cards, `docCard`, autosave and history would all need to be ported.
- Web components plus Lit inside React 19: theming has to go through the shadow DOM, so our `--tl-color-*` style token work does not carry over.
- Bundle size: our Board route is already 1.8 MB.

## Recommendation

Do not adopt it for the Reader or Editor. Keep it as **option (d)** for the
open Board decision ("Excalidraw: read-only view, second Board engine, or MCP?")
and for the tldraw licence decision. Revisit only if one of these happens:

1. We distribute the app over https and do not want to buy a tldraw licence, or
2. Real-time collaboration becomes a committed Board feature.

Cheapest next step if we revisit: a 1-day spike that mounts `EdgelessEditor`
in a scratch route, measures bundle size and pan fps at 4k shapes (to compare
with tldraw's 60 fps), and round-trips one board to JSON.

**Note (2026-11-09):** the owner is building a tldraw replacement, mydraw, in
`~/personal/projects/test_projects/mydraw-board`. That repo already lists
EdgelessEditor as a candidate in `docs/DISCUSSION-2026-11-09.md`, where its
scope is still undecided. That doc says BlockSuite's core is **MIT**. The
GitHub API says **MPL-2.0** today, so whichever doc gets updated next should
take that correction.

Related: [`2026-10-20-board-evaluation.md`](2026-10-20-board-evaluation.md),
[`../_ONGOING/board-v2/README.md`](../_ONGOING/board-v2/README.md), `ROADMAP.md` §4 "Open owner decisions".
