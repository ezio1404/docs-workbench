# Closeout — Board v2 Phase 5: Board inside AppShell

Date: 2026-10-21
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/board-v2/README.md` §3, Phase 5.

## Owner decision

The Board became a fifth workspace tab (Reader / Compare / Search / Ask /
Board). It renders inside AppShell's main column, next to the explorer tree.
The other option was to keep the full-page layout and hide AppShell behind it.

## What changed (frontend only)

**Board is a workspace page**
- `WorkspacePage` gains `"board"`; `/board` maps both ways in `urlState.ts` and
  `searchValidators.ts`; route preload; `WORKSPACE_PAGES`.
- `/board` is no longer a standalone prefix (`AppProviders.tsx`).
- The header's separate Board link is now a tab in `WorkspacePageTabs`.
- The right aside is hidden on Board; the board has its own rail.

**Keep-alive.** `AppShellWorkspaceMain` mounts `BoardRoute` outside the
`<Outlet />` on the first visit, then only hides it (`hidden`). The `/board`
route renders `null`; its loader only warms the chunk.
- **Not `<Activity>`.** Hiding through `<Activity>` runs effect cleanups, and
  tldraw creates and disposes its `Editor` in a layout effect. That would lose
  the undo history and re-fire `onMount` on every tab switch.
- **When hidden**, `BoardPage` calls `editor.blur()`, because tldraw's shortcuts
  and clipboard handlers are gated on `isFocused`. It also flushes any pending
  autosave. When shown, it calls `editor.focus()`.
- **Inbox drain** now also waits for `active`. The board stays mounted, so
  cards sent from Reader/Search/Ask/Compare are drained each time it is shown.
- **Vault** comes from `useVault()` (was frozen from localStorage). `BoardPage`
  is keyed by `vaultId`, so a vault switch flushes the old board and reopens
  that vault's last board.
- **`BoardRoute` is memoized.** The shell re-renders on every Reader file
  switch, and the hidden board must not re-render with it.

**Drag and drop.** File rows in the explorer tree are `draggable`, with
`BOARD_DRAG_TYPE` (`application/x-docs-workbench-path`). The board's canvas
wrapper catches the drop in the capture phase, before tldraw's own file/text
drop, and `addDocCard(editor, path, at)` centres a card on the drop point.

## Bug found and fixed

**Board → "Open in Reader" lost the heading.** With the shell kept alive,
`activePage` became `"reader"` before ReaderRoute set the pending heading
for the already-open document. The consumer effect in
`useMarkNavigation` only re-runs on `activeDocument` / `activePage`, so the
heading was never consumed. Fix: `onOpenTabAtHeading` scrolls directly when
the path is already the active document
(`useAppShellController.ts`). The check went from 912 px to 17 px from the top.

## Verification

- `pnpm run lint` (line gate + tsc) and `vite build` pass;
  `router-context-seam-policy-check` passes.
- New `tools/board-shell-cdp-check.cjs` (exit 0) covers Reader → Board →
  Reader → Board:
  - the shell's tab-bar node is the same (no AppShell remount);
  - the editor instance is the same; shapes and undo are kept; there is no
    second board GET;
  - Delete/Backspace in the Reader leaves the selected board shape alone
    (`isFocused: false`);
  - a tree drop makes a doc card centred on the drop point, with no text
    shape.
- Board checks canvas, drawing, persistence, export and integrations: all
  exit 0, 0 page errors.
- They now click the Board tab and scope to `[data-board-toolbar]` /
  `[data-board-rail]`. The app header's Compare/Search/Ask tabs share labels
  with the board toolbar buttons.
- `router-url-compat-cdp-check --cdp :9222`: all cases ok.
- `reader-render-scope-cdp preview`: passes. After visiting the Board, 3
  Reader file switches render **0** board components (33 commits).
- Hard load of `/board`: the Board tab is active and the canvas fills the
  column (853 px).
- Screenshots: `playwright/board-phase-5/`.

## Not done / notes

- The board toolbar wraps onto two rows at 1600 px, now that the tree takes
  width. This is the cosmetic issue noted in Phase 4; a floating selection
  toolbar would fix it.
- The Search/Compare/Ask arrival hand-offs are kept. They were introduced for
  the shell remount and are probably no longer required; they still work.
- Drag and drop covers files from the tree. Dragging a Reader selection or a
  Search result onto the canvas is not covered; those still use their "Board"
  buttons.
