# AI Docs Discussion Routing Cleanup Closeout

Date: 2026-05-19 (Asia/Manila)
Status: Complete

## Scope

- Moved root-level discussion and architecture-upgrade topic docs under
  `ai_docs/discussions/`.
- Updated routing language for reviews, subagent validation packs, promotion
  queue naming, area classification, and `ai_` topic prefixes.
- Fixed local Markdown links after the moves.

## Changed Files

- `ai_docs/discussions/` - new home for the moved topic docs and `UPGRADE/`
  architecture-upgrade discussion track.
- `ai_docs/.airead/memory/discussions/` - moved matching reader memory
  sidecars for moved discussion docs.
- `ai_docs/README.md` - documented the discussion promotion path, area
  metadata, `_promotion-queue/`, and `ai_` prefix rule.
- `ai_docs/discussions/README.md` - documented discussion subtracks,
  `_promotion-queue/`, and the `ai_` prefix rule.
- `docs/3-dev/ai-documentation-policy.md` - clarified review versus subagent
  validation routing.
- `.agent/skills/ai-documentation-policy/SKILL.md` and `.agent/specs/SPEC.md`
  - aligned shared agent references with the updated routing.
- Existing closeouts, validation notes, ledger rows, and current context files
  - updated links to the new discussion paths.

## Verification

- Local Markdown link checker - passed; no missing local Markdown links after
  stripping fenced code examples.
- `rg` old root-level discussion paths - passed; no old
  `ai_docs/<moved-topic>.md` references remain.
- `find ai_docs/__test -maxdepth 2 -type f` - passed; fixture files are present
  after restoring the unrelated tracked fixture folder.

## Source Of Truth

- `ai_docs/README.md`
- `ai_docs/discussions/README.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Git shows the moved docs as delete/add pairs because they were not staged.
  Review with `git status --short ai_docs` before committing.
