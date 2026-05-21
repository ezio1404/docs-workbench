# Ask Context Summary Chat Closeout

Date: 2026-05-19 (Asia/Manila)
Status: Complete

## Scope

- Put the Ask context summary into both the main Ask page and the slide-out AI Chat surface.
- Kept the existing selected file plus folder boundary model intact.
- Did not change backend AI context packing, session storage, or CLI agent behavior.

## Changed Files

- `apps/web/src/components/AIChatContextSummary.tsx` - added a shared context summary component for file, folder, section, selection, memory, mode, behavior, and session details.
- `apps/web/src/components/AskWorkspace.tsx` - replaced the local Ask-only context summary with the shared component.
- `apps/web/src/components/AIChatDrawer.tsx` - added the shared context summary to the drawer and removed the thinner duplicate path list.
- `apps/web/src/features/ai/aiChatTypes.ts` - added the optional current subject to the AI workspace contract.
- `apps/web/src/features/ai/AIChatProvider.tsx` - passed the full workspace into the drawer.
- `apps/web/src/app/AppShell.tsx` - passed the current subject into the AI workspace when it belongs to the active AI context.

## Verification

- `pnpm --dir apps/web test` - passed.
- `pnpm --dir apps/web run lint:lines` - passed.
- `curl -I http://127.0.0.1:5173` - returned `200 OK`.
- `curl -I http://127.0.0.1:8787/openapi.json` - returned `200 OK`.

## Source Of Truth

- `docs/3-dev/ai-documentation-policy.md`
- `apps/web/src/components/AIChatContextSummary.tsx`

## Remaining Risk

- No browser screenshot pass was run in this session; only TypeScript, line-budget, and HTTP availability checks were completed.
