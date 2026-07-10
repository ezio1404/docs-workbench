# Closeout — Board rung 2: card → Open in Reader + header nav entry

- **Date / status:** 2026-07-06 · shipped (follow-on to
  `2026-07-06-p7-board-first-rung.md`)
- **Scope:** The two cheap Board rungs: (1) **Open in Reader** — select a card
  on `/board`, the header button (enabled via tldraw `useValue` on the selected
  shape's `meta.path`) opens that doc as a reader tab; (2) **nav entry** — a
  "Board" link (Presentation icon) in the workspace header next to the page
  tabs, so `/board` is discoverable.
- **Key finding — standalone-route → reader open:** navigating
  `/reader?d=<path>` from `/board` is **clobbered** (workspace providers stay
  mounted under standalone routes, so reader URL ownership rewrites `d` back to
  the active doc — the known gap, now confirmed for standalone routes too).
  The fix is a **one-shot sessionStorage handoff**:
  `requestPendingOpen(path)` before `navigate({to: "/reader"})`, consumed by
  `ReaderRoute` via `takePendingOpen()` → `ctx.reader.onOpenTab(path)`. The
  consuming effect must be **gated on `ctx.urlSyncReady`** — firing on mount
  raced workspace re-hydration and the open was reverted (observed: URL flashed
  the target then snapped back to README.md). Reuse this seam for any future
  standalone page that needs to open a doc.
- **Changed files:** `apps/web/src/routes/{BoardRoute.tsx,ReaderRoute.tsx}`,
  `apps/web/src/features/persistence/workspaceStorage.ts`
  (`requestPendingOpen`/`takePendingOpen`),
  `apps/web/src/components/AppShellHeader.tsx` (Board link).
- **Verification:** `tsc` + line-lint green; in-browser e2e: load
  "research-desk" → select the cgp_7 card → Open in Reader → `cgp_7.md` opens
  as a new active reader tab (URL `d=discussions/UPGRADE/cgp_7.md` + heading,
  stable); header Board link navigates back to `/board`. Screenshot:
  `apps/web/playwright/p7-board-nav-and-open-in-reader.png`.
- **Source of truth:** NEXT.md Board section; DECISIONS.md 2026-07-06
  (pending-open handoff line).
- **Remaining risk / next rungs:** custom card shapes (title + snippet), left
  sources rail, Assistant Console (previewed ops), board delete/rename UI.
  The handoff opens the doc but does not scroll to a heading (board cards are
  doc-level; add a heading field to the handoff when cards carry citations).
