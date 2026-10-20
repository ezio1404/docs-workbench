# Closeout — Board v2 Phase 4: citation cards + integrations

Date: 2026-10-21
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/board-v2/README.md`; flows from
`ai_docs/discussions/2026-10-20-board-evaluation.md` §6.

## What changed (frontend only)

**Card model** (`features/board/citation.ts`)
- `BoardCitation {kind: doc|passage, path, heading, heading_slug, line, page,
  quote, engine, origin, added_at}` lives in `shape.meta.citation`, next to
  `meta.path`.
- meta is free-form JSON, so no props migration was needed (the docCard
  migration scaffold stays empty). Old `meta.path`-only boards read as
  `{kind: "doc", origin: "board"}`.
- The card shows heading, path, quote (4 lines) and origin · line/page.
  Double-click opens the card in the Reader at its heading.
- The rail lists one entry per `path#heading_slug`.

**Pages → Board.** `useSendToBoard()` queues a drop in a sessionStorage inbox
and navigates to `/board`. The Board drains the inbox once its board has
loaded, then `placeDrop` puts the cards in a free slot:
- Reader: "Board" in the selection menu (passage + heading + quote); "Send to
  Board" in the explorer file menu (doc card).
- Search: "Add to board" per result (heading, line, snippet, page, engine).
- Ask: per-passage "Add to board", and "Add all N to board". The latter adds
  the question as a sticky note with arrows bound to each card, cards stacked
  in a column so the arrows don't cross them.
- Compare: "Send to board" makes a frame "Compare: A vs B" holding the cards
  plus a notes card.

**Board → pages** (`BoardCardActions`, acting on the selected cards)
- Open: Reader at the heading. The pending-open hand-off now carries
  `headingSlug`; the old bare-path format still reads.
- Search: the card's document becomes the Search scope.
- Ask (n): grounding = the cards as `Citation[]`, plus a prompt.
- Compare (n ≥ 2 documents): the documents become the basket.
- Rail "Notebook": saves the board's documents as a notebook.

**Why hand-offs, not direct provider calls.** Search, Compare and Ask can't
be set directly from the Board: arriving from it mounts the workspace shell,
whose restore overwrote them. Scan restore reset the Compare basket and the
Search scope, and Ask's `context_reset` cleared the grounding. So each route
applies a sessionStorage hand-off once it reports `urlSyncReady`
(`useArrivalHandoff`), the same point the Reader takes its pending open.
Ask applies it one microtask later: its provider is a parent, so the
provider's reset effect runs after Ask's effects in the same commit.

## Bugs found and fixed

1. **A late board load wiped edits** (the intermittent persistence-check
   failure): `75a3362`, read-only "Opening…" while loading. Reproduced
   deterministically by holding the GET 2.5 s. The old code accepted the
   stroke, then lost it.
2. **That fix dropped incoming cards**: `b646343`. Read-only was cleared in
   `.finally()`, after `apply()`'s synchronous render had already run the
   inbox drain on a read-only canvas, which tldraw silently drops.
3. All board checks now create their screenshot folder, and a failed run
   deletes the throwaway boards it made. Before, a crash left boards behind.

## Verification

- `pnpm run lint` (line gate + tsc) and `vite build` pass.
- `node tools/board-integrations-cdp-check.cjs playwright/board-phase-4`
  (dev, headless Chromium), exit 0, 0 page errors, all five flows both ways:
  - Reader selection → passage card (heading "1. Engineering review…", quote);
    double-click → `/reader?d=…&h=engineering-review-of-the-current-code`,
    heading 17 px from the top;
  - Search result → passage card (heading, line 8); "Search" → "Current doc:
    ink-spike-2026-10-20.md" active;
  - Ask "Add all 3" → 3 cards, 1 note "board history", 3 arrows, 6 bindings
    (3 to the note, 3 to the cards); "Ask (3)" → prompt filled and "The
    answer will cite 3 retrieved passages.";
  - "Compare (2)" → basket 2 of 2; "Send to board" → frame with 2 cards +
    note;
  - rail Notebook → saved with the board's 4 documents. Notebook and
    throwaway boards deleted afterwards.
- Re-ran the Phase 0–3 checks (canvas, drawing, persistence incl. slow
  reopen, export): all exit 0. Render scope is still 0 while dragging/panning,
  now including `BoardCardActions`.
- Screenshots: `playwright/board-phase-4/`.

## Not done / notes

- Drag-and-drop of citations (`registerExternalContentHandler`) is still
  "later", per the evaluation.
- Crop and time-range evidence cards are not started.
- The Board header now wraps "Add source" onto a second row at 1600 px.
  Cosmetic; a floating selection toolbar would fix it.
- A `mydraw-reference-test` board appeared in the vault during this session
  (not created by these checks). It was left alone.
- Next: Phase 5, the Board inside AppShell (keep-alive, no remount).
