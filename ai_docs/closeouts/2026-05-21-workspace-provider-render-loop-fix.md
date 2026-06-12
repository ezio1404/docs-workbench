# Workspace Provider Render Loop Fix Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Fixed the runtime "Maximum update depth exceeded" loop reported from
  `WorkspaceProvider.tsx` and `useAiWorkspaceBinding.ts`.
- Added a dev-only root render counter so rerenders are visible in the browser
  console during local debugging.
- Out of scope: broader workspace provider refactors or production telemetry.

## Changed Files

- `apps/web/src/App.tsx` - added a dev-only `console.count` for root render
  visibility.
- `apps/web/src/features/workspace/WorkspaceProvider.tsx` - stabilized context
  action callbacks and added reducer no-op guards for unchanged values.

## Verification

- `pnpm --filter @docs-workbench/web lint` - passed.
- `curl -I http://127.0.0.1:5173/` - passed with `200 OK`.
- `node tools/router-url-compat-cdp-check.cjs` - passed all 8 route cases.
- `node /tmp/docs-workbench-console-check.cjs` - passed; no matching
  "Maximum update depth exceeded" console events.

## Source Of Truth

- `apps/web/src/features/workspace/WorkspaceProvider.tsx`
- `apps/web/src/features/ai/useAiWorkspaceBinding.ts`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- None known for the reported render-depth loop. The browser MCP launcher was
  unavailable, so runtime verification used the repo's existing CDP path with a
  temporary console probe.
