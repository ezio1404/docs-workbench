# ADR-009: Open, Provenance-Tagged Metadata Model with Typed Lenses

**Date:** 2026-06-14
**Status:** Accepted (ratified 2026-06-14 as Phase 0 of the metadata-model track, which shipped 6 / 6; status line corrected 2026-12-23)

---

## Context

Metadata in the vault arrives in several uncoordinated forms, and the app
currently flattens each one into a hardcoded, single-purpose path:

- **Inline frontmatter** — `tags:` and scalar keys at the top of a `.md`. Parsed
  by `frontmatter_scalars` (`vault.py:305`), which already grabs *every*
  top-level scalar dynamically — but every downstream caller then re-asks for a
  fixed key (`"tags"` in `tag_index`/`vault.py:895`, one named scalar in
  `frontmatter_field_values`/`vault.py:902`). The open parse is immediately
  narrowed away.
- **Sidecar metadata documents** — e.g. a snapshot folder
  `_sources/snapshots/2026-06-08-pg-cron-postgresql-job-scheduler/metadata.md`
  whose entire job is to describe a *sibling* captured artifact (source URL,
  capture date, tags). Its tags describe the **folder/entity**, not the
  `metadata.md` file, yet the app treats `metadata.md` as just another peer
  document to read.
- **Path-encoded** — the `2026-06-08-` date prefix and slug in the folder name.

The result: tags from frontmatter and tags from a sidecar live in **separate tag
spaces that never reconcile** (`TagListResult` only sees the `tags:` key), and
any frontmatter key the app does not specifically know about is invisible. The
title field is the one place provenance is already tracked
(`display_title`/`title_source`); nothing else is.

A decision is needed on how to model metadata so that (a) unknown/unstructured
keys are first-class rather than dropped, (b) the same logical tag reconciles
across sources while keeping provenance, and (c) metadata can attach to a
**folder-entity**, not only a file. The Reader stays read-only — this is about
*reading* metadata, never writing it back into the author's files.

---

## Decision

Adopt a **two-layer metadata model**: an open, provenance-tagged property bag,
projected through a small registry of typed lenses.

**Layer 1 — Raw property bag (no declared schema).** Parse *all* key/value pairs
from *all* sources into one generic list, merged by normalized key. Each entry
records where it came from and an *inferred* type:

```python
class MetadataField(BaseModel):
    key: str            # normalized: "tags", "source_url", "status"
    values: list[str]   # always a list; scalars are 1-element
    type: str           # INFERRED: text | list | date | url | number | bool
    source: str         # frontmatter | sidecar | path
    raw: str            # original text, for round-trip honesty
```

Type is **inferred from value shape**, never declared: list/`[...]`/block-seq →
`list`; ISO-ish `YYYY-MM-DD` → `date`; `http(s)://…` → `url`; `true`/`false` →
`bool`; numeric → `number`; else `text`.

**Layer 2 — Lens registry (typed projection).** A small set of recognizers claim
known keys and assign them a UI role; everything unclaimed falls through to a
generic, type-rendered "Properties" view:

- `title`/`name` → header
- `tags`/`keywords`/`aliases` → chips **and** graph edges (a tag is both an
  attribute of the node and a hyperedge to other docs sharing it)
- `date`/`created`/`modified` → timeline
- url-valued keys → links
- everything else → generic property (rendered by its inferred `type`)

The UI renders **by inferred `type`, not by key name**, so a never-seen key
still displays, filters, and searches correctly. A lens is added only to give a
key *special* treatment, never merely to display it.

**Entity model.** Metadata attaches to an **entity**, which may be a *file* or a
*folder*. A document whose role is `metadata` (detected by name `metadata.md`,
or a `kind: metadata` key) folds into its folder-entity's property bag instead
of appearing as a separate readable document.

**Storage layer for Layer 1** switches to a real YAML parse (`yaml.safe_load`)
with nested keys flattened (`author.name`), so arbitrary structure is
represented honestly; the existing regex helpers may remain as a fast path on
the hot scan loop.

This is the open-schema, typed-by-convention model used by Obsidian Properties
and Notion.

---

## Reasons

- The open parse already exists (`frontmatter_scalars`); the change is to stop
  discarding it, not to build new parsing from scratch.
- One normalized key space with per-entry `source` reconciles frontmatter and
  sidecar tags into the same hyperedge while preserving where each came from —
  directly fixing the "different tags" split.
- Rendering by inferred type means new/unknown vault conventions appear with
  zero per-field code, and `frontmatter_field_values` generalizes into
  **automatic faceted filtering** over any key (the concrete payoff of going
  dynamic).
- Folder-entities express the snapshot case correctly: the folder is the node,
  `metadata.md` and the captured content are its facets.
- Provenance everywhere matches the honesty already established by
  `title_source`, which matters for a read-only product that must never imply it
  authored metadata the file did not contain.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Fixed/declared metadata schema (typed columns for title, tags, date, …) | Cannot represent unstructured or vault-specific keys; every new convention needs code; throws away the snapshot/sidecar shapes |
| Keep current per-key narrowing | Leaves unknown keys invisible and the tag spaces unreconciled — the problem being solved |
| Group tags *into* connections only | A tag is also an attribute of the node; collapsing it into edges loses the "About this doc" reading |
| Keep regex-only parsing for Layer 1 | Cannot honestly represent nested/mixed sidecar structures; the open bag would silently drop shapes |
| Write metadata back into frontmatter to unify it | Violates the read-only Reader invariant; mutates the author's files |

---

## Consequences

**Positive:**
- Unknown/unstructured metadata is a first-class citizen, rendered and
  filterable without code per field.
- Frontmatter, sidecar, and path tags reconcile into one provenance-tagged
  namespace; the snapshot case is modeled correctly via folder-entities.
- Faceted filtering over arbitrary keys comes nearly for free by generalizing
  the existing field-values index.

**Negative / Trade-offs:**
- A YAML dependency and a parse change for Layer 1, plus a normalization/flatten
  step for nested keys.
- The lens registry and entity-vs-file distinction add concepts to the model
  and the UI ("About this doc" vs "Connections", folder-entities).

**Risks:**
- Scan-time cost if every document is fully YAML-parsed; mitigate by caching
  (`parse_document_cached`) and/or keeping the regex fast path on the hot loop.
- Over-eager type inference (e.g. a non-date string matching the date shape);
  keep inference conservative and always retain `raw` for fallback rendering.
- Folder-entity detection heuristics (`metadata.md` / `kind: metadata`) could
  mis-fold a legitimately readable doc; make the rule explicit and overridable.
