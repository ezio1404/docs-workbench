# Implementation Quality Effect Audit Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted Quality-3 from the dimension roadmap.
- Completed the `useEffect` audit for `apps/web/src/components/` and documented
  the remaining `AppShell.tsx` orchestration boundary.
- Moved AI chat provider effects into `features/ai`.
- Removed the compare limit input sync effect.
- Moved the chat thinking timer into an AI feature hook.

## Changed Files

- `apps/web/src/components/AIChatProvider.tsx` - stable re-export for existing
  imports.
- `apps/web/src/features/ai/AIChatProvider.tsx` - AI chat provider
  implementation moved under feature ownership.
- `apps/web/src/features/ai/useThinkingClock.ts` - feature-owned thinking timer
  hook.
- `apps/web/src/components/ChatMessageList.tsx` - uses the feature timer hook.
- `apps/web/src/components/compare/CompareLimitInput.tsx` - removed component
  `useEffect` by using an uncontrolled input ref.
- `apps/web/src/app/AppShell.tsx` - wired existing search-highlight state into
  the reader split.
- `ai_docs/refactors/2026-05-18-useeffect-audit-and-provider-migration.md` -
  durable effect inventory and boundary record.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - Quality-3 marked
  complete with policy evidence.
- `TODO.md` - Priority 1 implementation-quality starter scope marked complete.
- `docs/context/current.md` - current verification and source-of-truth pointers
  updated.

## Verification

- `pnpm --dir apps/web run lint` - passed; includes component line gate and
  `tsc --noEmit`.
- `pnpm --dir apps/web run build` - passed; existing Vite large-chunk warning
  remains.
- `rg -n "useEffect\\(" apps/web/src/components apps/web/src/features apps/web/src/app`
  - component effects are now limited to browser/viewer bridges; feature state
  effects live under `features/`; `AppShell.tsx` remains the explicit future
  orchestration split boundary.
- `git diff --check` - passed.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the roadmap.
- `ai_docs/refactors/2026-05-18-useeffect-audit-and-provider-migration.md`
  records the Quality-3 audit detail.
- `docs/3-dev/coding-standards.md` records the provider/API rules.

## Remaining Risk

- Browser smoke was not run in this pass.
- `AppShell.tsx` remains large and effect-heavy outside the Quality-3
  component gate. Treat it as a future frontend decomposition target before
  broadening the line/effect gate beyond `apps/web/src/components/`.
