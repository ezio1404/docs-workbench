# Closeout — P-g Notebook: saved sets promoted to a first-class spine

- **Date / status:** 2026-07-06 · landed, verified in-browser
- **Scope:** P-g / D12 — promote the ephemeral "saved set" (a live mirror of the
  Compare basket) into a named, persisted **Notebook** that Search, Compare, and
  Ask all consume as scope. Data-model decision made with recommended defaults
  (owner said "use recommended"): v1 = named bundle of source paths at
  `<vault>/.airead/notebooks.json` (`airead.notebooks.v1`); notes/chats/saved
  searches stay future additive fields. "Notebook" is FE-only on the wire —
  both `/api/search` and `/api/retrieve` consume it via the existing
  `scope=saved-set&paths=[]` lane, so no BE scope-contract change.

## Changed files

- BE: `apps/api/docs_workbench_api/notebooks.py` (new, recents.py idiom),
  `models.py` (Notebook + request/list models), `main.py`
  (`GET/POST /api/notebooks`, `PATCH/DELETE /api/notebooks/{id}`),
  `apps/api/tests/test_notebooks.py` (new, 3 tests incl. the
  paths→search/retrieve consumption contract).
- FE: `apps/web/src/features/notebooks/useNotebooks.ts` (new shared query),
  `lib/api.ts` (CRUD wrappers), `lib/queryKeys.ts`,
  `features/search/SearchProvider.tsx` (+`notebook` scope mode +
  `searchNotebook` state), `searchHelpers.ts`, `useSearchInteractions.ts`
  (`handleNotebookScopeChange` — passes the picked notebook into the run to
  avoid the same-tick stale-closure), `components/SearchWorkspace.tsx`
  (notebook scope select, self-contained list fetch),
  `components/AskSourcesPanel.tsx` (Notebook scope + picker),
  `components/compare/CompareNotebookControls.tsx` (new: load + save-as),
  `components/compare/ComparePage.tsx`, `useAppShellController.ts` (+3 lines,
  898/900 cap), `useScanRestore.ts` (notebook degrades to vault on restore),
  `lib/generated/api-types.ts` (regenerated via temp uvicorn :8799).

## Verification

- `pytest apps/api/tests` — **504 passed** (was 501).
- `pnpm --dir apps/web lint` — line caps + `tsc` green.
- In-browser (headless Chromium CDP, ai_docs vault): basket → "Save as
  notebook" → `notebooks.json` sidecar written; remove chip → "Load notebook"
  restores both paths; Search "Notebook" scope → 3 matches, all inside the
  notebook (vault-wide would be hundreds); Ask Sources "Notebook" scope →
  citations only from notebook members. Screenshots:
  `apps/web/playwright/pg-notebook-{save-from-basket,search-scope,ask-scope}.png`.

## Source of truth

- Decision row: `DECISIONS.md` 2026-07-06. Task card: `NEXT.md` P-g.
- Product framing: `ai_docs/discussions/2026-06-28-page-value-discussion.md` (D12 spine).

## Remaining risk / deferred

- Rename/delete notebook UI (PATCH/DELETE endpoints exist, unexposed).
- Notebook scope lives in provider state only — a reload degrades Search scope
  to vault (explicit branch in `useScanRestore.ts`).
- Loading a notebook larger than Compare's Max silently caps at the limit
  (provider `boundComparePaths` behavior).
- Compare "Add files" picker rendered empty on the tiny e2e-vault before this
  session's changes were exercised (worked on ai_docs; MCP click-toggle race
  suspected, not a regression from this change — re-check if it resurfaces).
