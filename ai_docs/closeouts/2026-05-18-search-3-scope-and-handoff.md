# Search 3 Scope And Handoff Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted Search-3 from the dimension roadmap.
- Added provider-owned Search scope mode for `vault`, `folder`, `document`,
  and `saved-set`.
- Added Search scope chips that filter the current result list by vault,
  current folder, current document, or the active compare selection set.
- Updated Reader-to-Search handoff to land in current-document scope.
- Updated Search-to-Reader handoff to use workspace lineage and then scroll to
  the matched heading or match line through the existing search-hit highlight
  path.

## Changed Files

- `apps/web/src/features/search/SearchProvider.tsx` - Search scope mode,
  setter, reset, and clear behavior.
- `apps/web/src/components/SearchWorkspace.tsx` - scope chips and scoped result
  filtering for vault, folder, document, and saved-set modes.
- `apps/web/src/app/AppShell.tsx` - Reader-to-Search scope default,
  Search-to-Reader lineage, matched-heading scroll, and saved-set path wiring.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - Search-3 marked
  complete with closeout evidence.
- `NOW.md`, `CHANGELOG.md`, `docs/context/current.md` - current state and
  release notes updated.

## Verification

- `pnpm --dir apps/web run lint` - passed; includes component line gate and
  `tsc --noEmit`.
- `pnpm --dir apps/web run build` - passed; existing Vite large chunk warning
  unchanged.
- `rg -n "Search-3 Scope and handoff|2026-05-18-search-3-scope-and-handoff|Search-4 Sidecar|searchScopeMode|Saved set|fromPage: \"search\"" ...` - passed;
  confirmed roadmap, living-state docs, scope-mode code, saved-set chip, and
  Search-to-Reader lineage wiring.
- `git diff --check` - passed.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the dimension
  roadmap.
- `apps/web/src/features/search/SearchProvider.tsx` owns Search scope state.
- `apps/web/src/components/SearchWorkspace.tsx` owns Search result scope UI.
- `apps/web/src/app/AppShell.tsx` owns the Reader/Search handoff bridge.

## Remaining Risk

- Browser smoke was not run for this pass.
- `saved-set` currently means the active Compare result panes, or selected
  Compare documents when no Compare result exists. Persisted saved review sets
  remain future Compare-3 work.
- Metadata/frontmatter title hits can still lack a body-range paint target in
  Reader; that separate concern remains tracked in
  `ai_docs/concerns/search-hit-metadata-highlight-gap.md`.
