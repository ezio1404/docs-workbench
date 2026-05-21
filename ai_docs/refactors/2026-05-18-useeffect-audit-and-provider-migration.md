# UseEffect Audit And Provider Migration

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

This is the Quality-3 source-of-truth audit for the implementation-quality
roadmap in `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`.

Quality-3 covers:

- every `useEffect` under `apps/web/src/components/`,
- the line-count gate for component files,
- state-sync effects that should live in feature providers or feature hooks.

`apps/web/src/app/AppShell.tsx` is included below as an explicit boundary. It
still has orchestration effects, but it is outside the component line/effect
gate accepted by this phase and should be handled by a future AppShell workflow
split before the gate is broadened.

## Code Changes

- `apps/web/src/components/AIChatProvider.tsx` is now a stable re-export.
- `apps/web/src/features/ai/AIChatProvider.tsx` owns AI session, memory,
  prompt, drawer, and streaming effects.
- `apps/web/src/features/ai/useThinkingClock.ts` owns the thinking-message
  timer that used to live in `ChatMessageList`.
- `apps/web/src/components/compare/CompareLimitInput.tsx` no longer syncs
  local input state with a component effect. It uses an uncontrolled input ref
  and commits only on blur or Enter.

## Component Effect Inventory

Command:

```bash
rg -n "useEffect\\(" apps/web/src/components apps/web/src/features apps/web/src/app
```

Accepted component effects after migration:

| File | Effect purpose | Classification |
|---|---|---|
| `apps/web/src/components/reader/ReaderDocumentSurface.tsx` | Reset highlight/selection UI on document change; clear timers on unmount; listen for selection, pointer, and Escape interactions. | Browser DOM bridge. |
| `apps/web/src/components/view-only/PdfViewer.tsx` | Load PDF.js documents and render canvas pages. | Viewer-library bridge. |
| `apps/web/src/components/view-only/DocxViewer.tsx` | Load and render DOCX through `docx-preview`. | Viewer-library bridge. |
| `apps/web/src/components/view-only/SpreadsheetViewer.tsx` | Load XLSX data for the view-only spreadsheet renderer. | Viewer-library bridge. |
| `apps/web/src/components/view-only/HtmlViewer.tsx` | Load HTML and build sandboxed preview `srcDoc`. | Viewer-library bridge. |
| `apps/web/src/components/view-only/ViewerShell.tsx` | Track browser fullscreen events for view-only documents. | Browser DOM bridge. |

Component effects removed from the audit:

| Previous file | Resolution |
|---|---|
| `apps/web/src/components/AIChatProvider.tsx` | Moved to `apps/web/src/features/ai/AIChatProvider.tsx`; component path remains a re-export. |
| `apps/web/src/components/ChatMessageList.tsx` | Thinking timer moved to `apps/web/src/features/ai/useThinkingClock.ts`. |
| `apps/web/src/components/compare/CompareLimitInput.tsx` | Component `useEffect` removed. |

## Feature-Owned Effects

These effects are accepted because they live in feature providers/hooks instead
of component surfaces:

| File | Ownership |
|---|---|
| `apps/web/src/features/ai/AIChatProvider.tsx` | AI agents, sessions, memory cache referrers, prompt prefill, and session loading. |
| `apps/web/src/features/ai/useThinkingClock.ts` | Assistant thinking timer. |
| `apps/web/src/features/marks/MarksProvider.tsx` | Mark hydration and persistence behavior. |
| `apps/web/src/features/persistence/useWorkspacePersistence.ts` | Workspace persistence scheduling. |
| `apps/web/src/features/url-state/useUrlSync.ts` | Compact URL state synchronization. |
| `apps/web/src/features/vault/useAutoRestoreVault.ts` | Saved vault restore. |
| `apps/web/src/features/vault/useVaultFingerprintWatch.ts` | Vault fingerprint refresh watching. |
| `apps/web/src/features/command-palette/CommandPaletteProvider.tsx` | Command palette keyboard listener. |
| `apps/web/src/features/theme/ThemeProvider.tsx` | Theme class synchronization. |

## AppShell Boundary

`apps/web/src/app/AppShell.tsx` still has orchestration effects for:

- reader cache referrer scopes,
- cache invalidation and prefetch scheduling,
- ask context reset and current-subject heading sync,
- compare selection refresh,
- URL-restored heading/annotation/bookmark focus,
- mark/card focus,
- reader tab scrolling,
- image lightbox keyboard handling.

Those effects are not accepted as a permanent architecture pattern. They remain
the next frontend decomposition target if the project chooses to extend the
line/effect gate beyond `apps/web/src/components/`.

## Line Gate

The component line gate is enforced by:

- `tools/check-web-file-lines.cjs`
- `apps/web/package.json` via `pnpm --dir apps/web run lint`

Current accepted limit: 500 lines for `apps/web/src/components/**/*.ts(x)`.

## Verification

- `pnpm --dir apps/web run lint` - passed; includes the 500-line component
  gate and `tsc --noEmit`.
- `pnpm --dir apps/web run build` - passed; existing Vite large-chunk warning
  remains.
- `rg -n "useEffect\\(" apps/web/src/components apps/web/src/features apps/web/src/app`
  - confirms component effects are limited to browser/viewer bridges, feature
  state effects live under `features/`, and `AppShell.tsx` is the explicit
  remaining orchestration boundary.
- `git diff --check` - passed.

## Remaining Risk

- Browser smoke was not run in this pass.
- `AppShell.tsx` remains large and effect-heavy. This audit records it as a
  future decomposition target, not a hidden Quality-3 completion claim.
