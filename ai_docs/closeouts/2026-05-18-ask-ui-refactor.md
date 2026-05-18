# Ask UI Refactor Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Refactored the Ask workspace presentation per
  `docs/1-product/refactor-ask-ui-flow.md`.
- Replaced repeated context messaging with one compact `ContextSummary` row and
  an explicit Details expansion.
- Moved provider, session, Ask mode, memory, behavior, Preview, and Send
  controls into the composer area.
- Updated the shared chat renderer so user, assistant, and system turns have
  clear labels while keeping assistant copy controls at the bottom of responses.
- Kept the change frontend-only with no backend, routing, data model, file
  scanning, or dependency changes.

## Changed Files

- `apps/web/src/components/AskWorkspace.tsx` - compact context summary,
  simplified composer, Ask mode select, memory copy update, and reduced
  duplicate context text.
- `apps/web/src/components/ChatMessageList.tsx` - labeled user, assistant, and
  system turns.
- `docs/1-product/refactor-ask-ui-flow.md` - marked implemented and recorded
  verification.
- `NOW.md`, `TODO.md`, `docs/context/current.md` - updated current state.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke` - passed; existing Vite large-chunk warning remains.
- `curl -sS http://127.0.0.1:5173/` - passed.
- `curl -sS http://127.0.0.1:8787/docs` - passed.
- Cached Chromium CDP check - passed. Verified the Ask tab, compact `Using:`
  context row, expanded Details content, composer controls, empty message state,
  and absence of stale duplicate context copy. Screenshot:
  `/tmp/docs-workbench-ask-ui-cdp.png`.

## Source Of Truth

- `docs/1-product/refactor-ask-ui-flow.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Playwright MCP still cannot launch without `chrome-for-testing` installed, but
  the app itself was browser-verified through the cached Chromium CDP runtime.
