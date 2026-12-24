# Promoted Discussion Folder Alignment Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Added `ai_docs/discussions/_promoted/` for discussion notes that have already
  landed in a source-of-truth artifact.
- Moved the frontend regression happy-path promotion note into `_promoted/`.
- Updated the QA catalog back-link, implementation ledger, discussion README,
  and `ai_docs` routing guidance to point at the promoted folder.

## Changed Files

- `ai_docs/discussions/_promoted/README.md` - documents the promoted discussion
  folder.
- `ai_docs/discussions/_promoted/frontend-regression-happy-path-promotion.md` -
  promoted discussion note.
- `docs/4-qa/frontend-regression-happy-paths.md` - updated promoted-from link.
- `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` - updated discussion link.
- `ai_docs/discussions/README.md` - added `_promoted/` routing guidance.
- `ai_docs/README.md` - aligned promotion routing guidance.
- `ai_docs/closeouts/2026-05-21-frontend-regression-discussion-promotion.md` -
  updated source references.

## Verification

- `rg -n "frontend-regression-happy-path-promotion|_promoted|Status: Promoted|Promoted from" ...` - passed.
- `git diff --check -- ...` - passed.

## Remaining Risk

- No executable regression tests were added in this folder-alignment change.
  The Playwright automation backlog remains unchanged.

