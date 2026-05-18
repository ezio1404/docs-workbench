# Discussions Folder Routing Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Added `ai_docs/discussions/` as the home for reusable conversation-derived
  guidance.
- Moved the epic/phase documentation cadence note into the new folder.
- Updated the AI documentation policy, skill routing table, spec index, and
  current context so future notes have a clear destination.
- Left older root-level `ai_docs/*.md` discussion notes in place to preserve
  historical paths.

## Changed Files

- `ai_docs/discussions/README.md` - folder purpose and one-topic-per-file rule.
- `ai_docs/discussions/epic-phase-documentation-cadence.md` - moved reusable
  discussion guidance into the new folder.
- `docs/3-dev/ai-documentation-policy.md` - added discussion guidance routing.
- `.agent/skills/ai-documentation-policy/SKILL.md` - added skill routing row.
- `.agent/specs/SPEC.md` - added discussions folder to the AI docs index.
- `docs/context/current.md` - recorded the new current routing rule.
- `ai_docs/closeouts/2026-05-18-epic-phase-documentation-cadence.md` - updated
  moved note path references.

## Verification

- `test -f ai_docs/discussions/README.md` - passed.
- `test -f ai_docs/discussions/epic-phase-documentation-cadence.md` - passed.
- `test ! -e ai_docs/epic-phase-documentation-cadence.md` - passed.
- `rg -n "ai_docs/discussions|Durable discussion guidance|epic-phase-documentation-cadence" docs/3-dev/ai-documentation-policy.md .agent/skills/ai-documentation-policy/SKILL.md .agent/specs/SPEC.md docs/context/current.md ai_docs/closeouts/2026-05-18-epic-phase-documentation-cadence.md ai_docs/closeouts/2026-05-18-discussions-folder-routing.md`
  - passed.
- `find ai_docs -maxdepth 1 -type d | sort` - passed; `discussions` is
  present.

## Source Of Truth

- `ai_docs/discussions/README.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Older discussion-derived notes still live at the root of `ai_docs/`.
  Preserve them unless a separate cleanup pass explicitly moves historical
  files and updates links.
