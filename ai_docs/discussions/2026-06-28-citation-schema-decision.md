# Citation Schema — Decision (2026-06-28)

The B-6 retrieval contract (`POST /api/retrieve → Citation[]`). NEXT.md had the
fields named in two slightly different lists; this locks one shape. It's also the
future MCP/AI grounding contract (D13), so a breaking change later is expensive —
pick the shape that survives PDFs, OCR, and versions **without** a v2.

**Chosen: Option B (forward-compatible union).** Implemented now; revisit only if a
field proves wrong before other callers lock onto it.

---

## The two source lists in NEXT.md

- Page-value spine: `path / heading / line / page / snippet / source / score / version`
- B-6 checklist:    `path / heading / line / page / snippet / engine / confidence / rank`

They overlap on `path/heading/line/page/snippet` and disagree on the tail
(`source/score/version` vs `engine/confidence/rank`). All of them are real needs at
different times — so the question is *when* to add them, not *whether*.

## Options

| # | Shape | Pros | Cons |
|--:|---|---|---|
| A | **Minimal markdown-only** — `path/heading/line/snippet/score/rank` | smallest diff today | adding `page/engine/confidence/version` when A-1 (PDF) / OCR / versions land is a **breaking** change to a contract the Ask panel + MCP already consume |
| **B** ✅ | **Forward-compatible union** — all fields, FTS fills what it knows, the rest nullable | one stable contract; A-1/OCR/versions are **additive** (populate a nullable field, no schema bump); markdown ships today unblocked | a few always-null fields until their producers land |
| C | **Nested provenance** — `{anchor:{…}, provenance:{engine,confidence,page}, score:{…}}` | "clean" grouping | over-engineered for one producer; every consumer pays the nesting now for structure nothing reads yet (ponytail: skip) |

## Chosen shape (B)

```
Citation {
  path:          str          # vault-relative document path
  heading:       str | None    # nearest heading title
  heading_slug:  str | None    # Reader anchor — click-to-jump target
  heading_line:  int | None    # line of that heading
  line:          int           # 1-based line of the passage
  page:          int | None    # PDF page — None for markdown (Docling/A-1 fills)
  snippet:       str           # the ranked passage text (NOT the whole file)
  source:        str           # document source type (markdown, …)
  engine:        str = "fts"   # retrieval/extraction engine ("docling"/"ocr" later)
  confidence:    float | None  # OCR confidence — None for FTS (A-2 fills)
  score:         int           # relevance score (reused from FTS bm25 ranking)
  rank:          int           # 1-based ordinal in the returned set
  version:       str | None    # document version id — None until versions wire in
}
```

**Why these defaults hold the line:** the markdown slice populates
`path/heading*/line/snippet/source/engine/score/rank`. `page` waits on A-1,
`confidence` on A-2, `version` on the versions lane — each is a nullable field a
producer fills later, never a new column the consumers have to migrate to.

## Open follow-ups (not blocking B-6)

- **Scope model**: `/api/retrieve` reuses `/api/search`'s scope params
  (`vault|folder|document|saved-set`). B-8 will promote this to a shared
  `SourceSet` model both endpoints consume — not built yet (YAGNI until the
  second caller exists).
- **Passage packing**: v1 returns one citation per `(doc, heading-section)`,
  over-fetching from FTS then collapsing. Good enough to ground Ask; revisit if
  sections prove too coarse.
