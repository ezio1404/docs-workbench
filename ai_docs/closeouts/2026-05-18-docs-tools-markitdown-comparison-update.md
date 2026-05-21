# Docs Tools MarkItDown Comparison Update Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Updated the docs tools and MDX comparison note so it also answers where
  Microsoft MarkItDown fits relative to docs-workbench.
- Kept the conclusion scoped to discussion and planning: MarkItDown is an
  optional extraction sidecar candidate, not a renderer swap or product
  replacement.
- Did not change code, dependencies, ADRs, or implementation ledger status.

## Changed Files

- `ai_docs/discussions/docs-tools-and-mdx-comparison.md` - added MarkItDown
  comparison, adoption boundary, recommendation, open questions, and upstream
  references.
- `ai_docs/closeouts/2026-05-18-docs-tools-markitdown-comparison-update.md` -
  recorded this meaningful AI-assisted documentation change.

## Verification

- `sed -n '1,280p' ai_docs/discussions/docs-tools-and-mdx-comparison.md` -
  passed; confirmed the edited Markdown is readable and placed in the expected
  document.
- `rg -n "MarkItDown|MarkitDown|markitdown|\\.airead/cache|renderer swap|extraction sidecar" ai_docs/discussions/docs-tools-and-mdx-comparison.md ai_docs/closeouts/2026-05-18-docs-tools-markitdown-comparison-update.md` -
  passed; confirmed the new comparison, sidecar boundary, and closeout entries.
- Markdown lint - skipped; no project Markdown linter is configured.

## Source Of Truth

- `ai_docs/discussions/docs-tools-and-mdx-comparison.md`
- `ai_docs/discussions/markitdown-comparison-and-integration.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- MarkItDown extraction quality has not been tested against local
  docs-workbench sample files. The note intentionally keeps adoption behind a
  future spike.
