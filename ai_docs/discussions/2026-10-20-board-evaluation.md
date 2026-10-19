# Board Evaluation — how it feels, limits, and connecting it to Reader / Compare / Search / Ask

Date: 2026-10-20 (testing ran 2026-10-19)
Status: Evaluation. No product code changed. Excalidraw is parked in `BACKLOG.md` → Later.
Method: three subagents ran in parallel, each with its own headless Chromium and
its own `agent-*` test boards. The main agent then spot-checked the key claims.

| Agent | Role |
|---|---|
| **UX** | Hands-on use through real CDP input, with a comparison against FigJam-style canvases and Excalidraw |
| **Stress** | A scale ladder from 100 to 5,000 shapes, dev vs prod, plus persistence and backend edge cases |
| **Architecture** | Code review and the integration design |

Evidence lives in the scratchpad `board-eval/{ux,stress}/` (screenshots, JSONL results).
Main-agent verification:
- the doc card uses undefined CSS variables (tldraw 5.2.2 defines only `--tl-color-*`);
- `_NAME_RE.match` with `$`;
- `cardCount % 5` placement;
- `research-desk.json` is unchanged (sha256 `4f1f1f6b…`);
- no leftover boards or browsers.

## 1. Verdict

**The drawing is solid; the Board layer around it is not ready for significant
work yet.**
- The canvas is stock tldraw 5.2.2. Shapes, sticky notes, text, attached arrows,
  grouping, undo and SVG/PNG export all work and feel good.
- The unique value is **vault-linked doc cards**: a Sources rail and "Open in
  Reader". Neither Figma nor Excalidraw has that.
- Three blockers stand in the way:
  - **work is lost silently** (no autosave, no warning);
  - **cards are nearly empty** (path only, and invisible borders);
  - **the Board is a one-way island**: nothing in Reader, Search, Ask or Compare
    can send anything to it.

| Use | Fit today |
|---|---|
| Research mapping (sources → links) | Weak, but the most promising: linked cards are a real differentiator |
| Architecture diagram | Fine, if you press Save often |
| Meeting / brainstorm | Fine solo; no collaboration |
| Comparing documents | Poor: cards carry no content |

## 2. Comparison (canvas features only)

| | Docs Workbench Board | FigJam-style (Figma) | Excalidraw |
|---|---|---|---|
| Drawing tools | Full tldraw set | Rich | Rich |
| Connectors | Arrows bound to shapes | Plus labels and styles | Yes |
| Templates / libraries | None | Many | Libraries |
| Export | PNG/SVG (file named "Untitled") | PNG/SVG/PDF | PNG/SVG/clipboard |
| Collaboration | None | Live, comments | Live rooms |
| Persistence | **Manual Save only; loses work** | Autosave + history | Autosave (local) |
| Doc linking | **Vault cards + Open in Reader (unique)** | Links/embeds | Links only |
| Scale | Smooth to ~1k shapes (prod); hard cap of 4,000 | Large | Large |
| Offline / local files | Yes, in the vault | No | Yes |

## 3. Bugs and friction (UX)

| # | Issue | Evidence |
|---|---|---|
| 1 | **Doc cards render with no border or background.** They style with `var(--color-panel)`, `--color-muted-1` and `--color-text-3`, which tldraw 5.2.2 does not define (`--tl-color-*` only). Cards show as loose text. | `apps/web/src/routes/BoardRoute.tsx:67-78`; verified against `tldraw.css` |
| 2 | **Cards stack on top of each other.** Placement steps 240 px diagonally and repeats every 5 cards (card 6 lands on card 1), often under the toolbar. | `BoardRoute.tsx:191` |
| 3 | **Unsaved work is lost with no prompt** on reload, on Load of another board, and on the Open in Reader round trip. Returning always shows a blank "untitled" board. | UX + Stress, reproduced |
| 4 | **Save overwrites a same-named board** without confirming. | code |
| 5 | A bad name like `a/b?` shows "Not Found". The Assistant returns 0 sources for natural-language questions, though its placeholder invites them. | UX |
| 6 | **The canvas theme follows the OS, not the app**: a dark app can show a light canvas. Ctrl+/ flips only the canvas. | screenshot 26 |
| 7 | The Load dropdown grows to the longest board name and wraps the header. Export is named "Untitled". The tldraw watermark is always shown (unlicensed). | UX |

## 4. Stress results (tldraw 5.2.2; 40% geo / 20% text / 20% docCard / 20% bound arrows)

| Shapes | JSON KB | UI Load ms, dev / prod | Heap MB, dev / prod | Editing fps, dev / prod |
|---|---|---|---|---|
| 100 | 58 | 293 / 151 | 29 / 17 | 43 / 60 |
| 500 | 288 | 1,308 / 353 | 42 / 28 | 27 / 59 |
| 1,000 | 575 | 2,286 / 633 | 60 / 42 | 21 / 60 |
| 2,500 | 1,434 | 6,153 / 1,586 | 103 / 83 | 12 / 29 |
| 4,000 | 2,291 | 9,284 / 3,101 | 145 / 124 | 10 / 40 |

- **Panning at 100% stays at 60 fps at every size**, because tldraw culls
  off-screen shapes.
- **Main breaking point: edit lag.** Every shape change re-renders the whole
  `BoardRoute` (header, every rail row, and `<Tldraw>` with an inline `onMount`).
  The cause is that the sources `useValue` returns a new array each time. It is
  usable to ~500 shapes in dev and ~1–2.5k in prod. This is the same "re-render
  the world" pattern fixed in the Reader on 2026-10-19.
- **The 4,000-shape page cap is silent.** A batch that would cross it is dropped
  entirely (one `max-shapes` event, no toast); the first 5k test saved an empty
  board. Load bypasses the cap.
- **The tab is frozen during Load**: ~1.6 s at 2.5k and ~3 s at 4k (prod), with
  no loading state.
- **Persistence:**
  - two tabs on the same board means last writer wins, and A's edit is lost;
  - `write_text` is not atomic, so 12 of 19 concurrent GETs got `400 Board
    unreadable` while a 20 MB board was being saved;
  - a corrupt board file silently disappears from the list.
- **Backend:**
  - no body-size limit (a 200 MB PUT was accepted);
  - PUT echoes the whole snapshot back;
  - `list_boards` fully parses every board (54 ms normally, up to 2.3 s while a
    200 MB save runs), and the list is re-fetched after every save;
  - "not found" returns 400.
- **Security:** path traversal is blocked. Two small gaps:
  - `_NAME_RE.match(...$)` accepts a trailing newline (`boards.py:19,31`; a file
    named `…\n` was created inside the boards dir);
  - trailing space or dot is accepted, which is bad on the `/mnt/c` vault.

  Fix: use `re.fullmatch` and reject a trailing space or dot.
- **Correction to an earlier note:** "No active vault" on a directly opened
  `/board` was caused by the test init script dropping `vaultId`. Opened
  normally, `/board` loads fine.

## 5. Current architecture (code)

- **Standalone route.**
  - `/board` is in `STANDALONE_PREFIXES` (`apps/web/src/app/AppProviders.tsx:36`).
    The providers stay mounted, but `WorkspaceChrome` swaps AppShell for a bare
    `<Outlet/>`.
  - Leaving the Board unmounts tldraw, and returning to the Reader remounts
    AppShell from cold.
  - `WorkspacePage` has no `"board"` (`apps/web/src/lib/workbench.ts:18`), so the
    handoff and lineage system can't target the Board.
- **Persistence.**
  - Manual `getSnapshot`/`loadSnapshot` (`BoardRoute.tsx:162-186`).
  - The backend writes an opaque snapshot (`boards.py:61-67`) with no revision.
  - `BoardDoc` holds only name, updated_at and snapshot.
- **What a doc card holds.** Only `meta.path` plus w/h. The Assistant receives
  `Citation[]` from `/api/retrieve`, then **discards** everything except the path
  (`BoardRoute.tsx:224-243`).
- **Board→Reader.**
  - It uses a sessionStorage `requestPendingOpen(path)`, and `ReaderRoute` calls
    `onOpenTab`, not `onOpenTabAtHeading` (`ReaderRoute.tsx:13-19`).
  - The UX agent did see it land at a heading. Inferred: that is the scroll
    restore, not a heading hand-off.
- **Other gaps.**
  - The vault is read once from localStorage (`BoardRoute.tsx:98`), not from
    `useVault()`.
  - There is no client for the existing DELETE endpoint.
  - There are no frontend tests.

## 6. Connecting the Board to Reader, Compare, Search and Ask

**One card model.** Store a `BoardCitation` in `shape.meta`, keeping `meta.path`
so old boards still load. It reuses the existing `Citation`
(`apps/api/docs_workbench_api/models.py:233-254`), `SearchMatch` and the reader
selection anchors:

```ts
{ kind: "doc" | "passage" | "note", path, heading?, heading_slug?, line?, page?,
  quote?, engine?, origin: "reader" | "search" | "ask" | "compare" | "assistant", added_at }
```

The Sources rail keys on `path#heading_slug`. The card shows title, heading,
quote and page, and double-click opens it at the heading.

**Transport.**
- **Pages → Board:** a module-level Zustand `boardInboxStore` survives navigation;
  the Board drains it on mount into the active board.
- **Board → pages:** call the providers directly. They are mounted above the
  Board.

| Page | → Board | Board → |
|---|---|---|
| **Reader** | "Send to Board" in the selection menu (next to Ask/Search) makes a passage card with heading and quote; "Send document" makes a doc card. | "Open at heading": widen the pendingOpen payload to `{path, headingSlug}` → `onOpenTabAtHeading`. |
| **Search** | An "Add to board" button per result. `SearchMatch` already has heading_slug, line and snippet. | "Search within this card's doc" (document scope). |
| **Ask** | "Add to board" / "Add all N" from the sources panel. This adds a **question note card with arrows** to each citation card (tldraw bindings). | "Ask about selected cards": `setGrounding(cards as Citation[])`, then go to /ask. |
| **Compare** | "Send panes to board" makes a frame with N cards plus a notes card. | Select 2+ cards → "Compare selected" (`setComparePaths`). Verify that Compare's URL state doesn't clobber it. |
| **All** | | "Save sources as Notebook". That gives one scope for Search, Compare and Ask: the cheapest high-value link. |

**Drag-and-drop later.** `editor.registerExternalContentHandler('text', …)` exists
in 5.2.2. It would parse a `dw-citation:` payload, with the default handler as
fallback.

**Future evidence cards.** The same card model extends to:
- PDF/image **crops** (page + bbox), from the visual-evidence work in
  `2026-10-18-visual-evidence-feasibility-study.md`;
- audio/video **time ranges** (an owner idea from 2026-10-19).

## 7. Recommendation and phased plan

**Architecture.**
- Do autosave first.
- Then move the Board **inside AppShell** as WorkspacePage `"board"`. This is
  2026-10-18 discussion step 9: no cold remount, direct `onOpenTabAtHeading`, and
  no sessionStorage hop.
- Do not use tldraw `persistenceKey` (IndexedDB). It would create a second source
  of truth next to the vault file.

| Phase | Scope | Size | Done when |
|---|---|---|---|
| 0. Quick fixes | Card styles → `--tl-color-*`; grid placement inside the viewport; canvas follows the app theme; `re.fullmatch` + no trailing space/dot in names; stable sources `useValue` + memoized rail + hoisted `onMount` | S | Cards are visible and never overlap; editing 1k shapes runs at 60 fps in prod; a trailing-newline name is rejected (pytest) |
| 1. Never lose work | Autosave via `editor.store.listen` (user/document) + 1 s debounce; dirty indicator + `beforeunload`; confirm before Load/overwrite; reopen the last board per vault; atomic write (tmp + `os.replace`); revision (mtime_ns **string**) with a **409** on conflict; size limit; PUT returns metadata only; listing without parsing | M | Edit, go to Reader and back, and the board is restored without pressing Save; a stale-revision PUT returns 409 (pytest) |
| 2. Citation cards + Reader round trip | `BoardCitation` meta; richer card render; Assistant keeps its citations; `boardInboxStore`; Reader "Send to Board"; open at heading | M | A Reader selection becomes a card with heading and quote, and "Open in Reader" lands on that heading (screenshot) |
| 3. Search / Ask / Compare links | Producers and consumers per the table in §6; "Save as Notebook" | M | All five flows pass an end-to-end check with screenshots |
| 4. Board inside AppShell | WorkspacePage `"board"`, page tabs, drop from `STANDALONE_PREFIXES`, `<Activity>` keep-alive, drag-drop handler | L | A trace shows no AppShell remount on Reader→Board→Reader, and the camera and selection are preserved |
| 5. Hygiene | Stale-card detection, rename/delete UI, export named after the board, a shape-cap toast, a loading state, a watermark/licence decision, Vitest for meta helpers | S | A deleted file's card shows "missing"; the tests pass |

## Telemetry

Model: `claude-opus-5-5[1m]` (main and subagents). Summed from session transcripts.
The dollar cost depends on the plan, and the CLI `/cost` is authoritative.

| Agent | API calls | Tool calls | Output tokens | Cache write | Cache read | Wall clock |
|---|---|---|---|---|---|---|
| UX (hands-on) | 45 | 48 | 878* | 108,204 | 3,301,056 | 7.0 min |
| Stress | 55 | 55 | 555* | 205,190 | 4,846,716 | 23.4 min |
| Architecture | 24 | 28 | 252* | 94,013 | 1,673,989 | 3.9 min |
| Main session (whole 2026-10-19 session, all topics) | 274 | 274 | 219,986 | 695,776 | 67,774,427 | ~5.5 h |

\*Subagent output counts from the transcript look truncated; the harness
reported totals of ~101k (architecture), ~111k (UX) and ~130k (stress) tokens
per subagent.
