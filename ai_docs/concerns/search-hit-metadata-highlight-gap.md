# Concern: Search Hit Metadata Highlight Gap

Date: 2026-05-18
Status: Open

## Concern

Search result snippets can highlight a term before the user opens the result,
but a clicked result may not visibly retain that highlight in the reader when
the matched term comes only from Markdown or Obsidian metadata.

The current reader search-hit highlight paints inside the reader body content.
Markdown frontmatter is rendered separately in the metadata panel, so metadata
matches need their own target handling instead of being treated as normal body
text.

## Current Behavior

- Body, heading, and rendered Markdown/Obsidian body hits can be reopened with a
  high-contrast orange/yellow active reader highlight.
- The URL can carry the active search deep link with `d`, `q`, and `sh`.
- Frontmatter-derived title hits can be returned by search, but a body-only
  reader mark may not appear if the searched word exists only in metadata.

Example:

```md
---
title: Worker Manual
tags: [worker, docs]
---

# Intro
```

If `worker` appears only in metadata, the search result can be useful, but the
opened reader view needs metadata-aware highlighting to preserve the visible
orange/yellow hit.

## Evidence

- `apps/api/docs_workbench_api/vault.py` uses `search_title_for()` to search
  title-like metadata, including frontmatter `title` and pagination labels.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` renders
  `MetadataPanel` separately from the main `article` body that owns
  `data-reader-content="true"`.
- `apps/web/src/components/reader/readerMarks.ts` paints active marks through
  the reader highlight layer tied to reader content text ranges.

## Expected Product Direction

Search hits should carry enough target information to distinguish:

- metadata/frontmatter title hits,
- metadata key/value hits if broader metadata search is added,
- heading hits,
- rendered body hits,
- plain text line hits.

Metadata hits should either:

- highlight inside `MetadataPanel`, or
- open the reader with the metadata panel clearly focused and the matching
  metadata field marked.

## Non-Goals

- Do not duplicate all frontmatter into the reader body just to make body
  highlighting work.
- Do not expand URL state with bulky selected text or serialized metadata. Keep
  the existing compact URL budget.

## Decision Needed

Choose the search-hit target contract before implementing the metadata highlight
fix. The likely shape is a small `target` or `match_scope` value on search
results, plus a compact URL encoding that preserves the current `sh` pointer.

## Review Trigger

Revisit when search result highlighting is expanded beyond rendered body text,
or when metadata/frontmatter search becomes an explicit product requirement.
