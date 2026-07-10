"""B-6 retrieval lane — FTS-backed `Citation[]` over the existing search index.

The markdown slice (2026-06-28 first move): no embeddings, no extraction fork.
Reuse `vault.search_page` (already ranked by bm25 + match-kind), pack the top
ranked passages — not whole files — and reshape each into the stable `Citation`
contract. PDFs/scans enter the same path once A-1/A-2 populate page/confidence.

P-f (2026-07-02): the user's own marginalia is retrievable too. Annotations live
in `.airead` sidecars (not the FTS index), so we scan them directly for the scope
and merge matching notes as `engine="note"` citations. Notes = anchored
annotations (Decision 2A); this is what feeds grounded Ask on the user's notes.
"""
from __future__ import annotations

from .annotations import read_vault_annotations
from .models import Citation, RetrieveRequest, RetrieveResult
from .vault import Vault, source_for

# ponytail: over-fetch a small multiple, then collapse to one passage per
# (doc, heading-section) so top_k citations are distinct sections, not N lines
# of one paragraph. Coarse on purpose; revisit if sections prove too broad.
_CANDIDATE_MULTIPLE = 4

# Notes surface in the heading band: below title matches, above body lines. A
# note the user wrote about the query term is high-signal, so it ranks near the
# top without a per-note relevance score. ponytail: fixed score, add token-hit
# weighting only if notes prove mis-ranked against real FTS hits.
_NOTE_SCORE = 250


def _parent_folder(doc: str) -> str:
    return doc.rsplit("/", 1)[0] if "/" in doc else "."


def _note_citations(vault: Vault, request: RetrieveRequest, query: str) -> list[Citation]:
    """Matching annotations in scope, as citations. Token-AND substring match over
    comment + selected_text + heading (no FTS index for sidecars)."""
    tokens = [token for token in query.lower().split() if token]
    if not tokens:
        return []

    if request.scope == "document" and request.scope_path:
        paths: list[str] | None = [request.scope_path]
    elif request.scope == "saved-set":
        paths = request.paths
    else:  # vault / folder → read all, filter below
        paths = None

    citations: list[Citation] = []
    for item in read_vault_annotations(vault, paths=paths).items:
        doc, annotation = item.doc, item.annotation
        note_source = source_for(doc)
        # folder scope is exact-parent, matching FTS `scope_folder` semantics.
        if request.scope == "folder" and _parent_folder(doc) != request.scope_folder:
            continue
        if request.source and note_source != request.source:
            continue
        if request.extension and not doc.lower().endswith(request.extension.lower()):
            continue
        haystack = f"{annotation.comment}\n{annotation.selected_text}\n{annotation.heading_title or ''}".lower()
        if not all(token in haystack for token in tokens):
            continue
        citations.append(
            Citation(
                path=doc,
                heading=annotation.heading_title,
                heading_slug=annotation.heading_slug,
                heading_line=None,
                # annotations are offset-anchored, not line-anchored; jump uses
                # heading_slug, so line=1 is a harmless placeholder.
                line=1,
                snippet=annotation.comment,
                source=note_source,
                engine="note",
                score=_NOTE_SCORE,
            )
        )
    return citations


def retrieve(vault: Vault, request: RetrieveRequest) -> RetrieveResult:
    query = request.query.strip()
    scope_path = request.scope_path if request.scope == "document" else None
    scope_folder = request.scope_folder if request.scope == "folder" else None
    paths = request.paths if request.scope == "saved-set" else None

    page = vault.search_page(
        query,
        limit=request.top_k * _CANDIDATE_MULTIPLE,
        offset=0,
        scope_path=scope_path,
        scope_folder=scope_folder,
        paths=paths,
        source=request.source,
        extension=request.extension,
    )

    fts: list[Citation] = []
    seen: set[tuple[str, int]] = set()
    for match in page.items:
        # one passage per (doc, heading-section); fall back to the matched line
        # when the doc has no headings so distinct lines still surface.
        section = match.heading_line if match.heading_line is not None else match.line
        key = (match.path, section)
        if key in seen:
            continue
        seen.add(key)
        fts.append(
            Citation(
                path=match.path,
                heading=match.heading,
                heading_slug=match.heading_slug,
                heading_line=match.heading_line,
                line=match.line,
                page=match.page,
                snippet=match.snippet or match.text,
                source=match.source,
                # extracted docs (A-1) carry their producer, markdown stays "fts"
                engine=match.engine or "fts",
                confidence=match.confidence,
                score=match.score,
            )
        )
        if len(fts) >= request.top_k:
            break

    # Merge user notes (P-f). No matching notes → byte-identical FTS behavior.
    notes = _note_citations(vault, request, query)
    merged = sorted(fts + notes, key=lambda citation: citation.score, reverse=True)[: request.top_k] if notes else fts

    for rank, citation in enumerate(merged, start=1):
        citation.rank = rank

    return RetrieveResult(query=query, citations=merged)
