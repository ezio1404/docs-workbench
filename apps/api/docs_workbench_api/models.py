from __future__ import annotations

from pydantic import BaseModel, Field


class ScanRequest(BaseModel):
    path: str = Field(..., min_length=1)
    prefer_ai_docs: bool = True


class PathEntry(BaseModel):
    path: str
    normalized_path: str
    vault_root: str
    prefer_ai_docs: bool = True
    last_scanned_at: str
    scan_count: int


class PathRegistryResult(BaseModel):
    paths: list[PathEntry]


class FolderOpenRequest(BaseModel):
    path: str = Field(..., min_length=1)


class FolderOpenResult(BaseModel):
    path: str
    opener: str


class FolderPickRequest(BaseModel):
    start_path: str | None = None


class FolderPickResult(BaseModel):
    path: str
    picker: str


class FileOpenRequest(BaseModel):
    path: str = Field(..., min_length=1)


class FileOpenResult(BaseModel):
    path: str
    opener: str


class Heading(BaseModel):
    level: int
    title: str
    line: int
    slug: str


class MetadataField(BaseModel):
    """One metadata key from the open property bag (ADR-009).

    Layer 1 of the metadata model: schema-free. ``type`` is *inferred* from the
    value shape, never declared; ``source`` records provenance so the same key
    from different origins can later reconcile while staying honest about where
    it came from.
    """

    key: str
    values: list[str] = Field(default_factory=list)
    type: str = "text"  # text | list | date | url | number | bool
    source: str = "frontmatter"  # frontmatter | sidecar | path
    raw: str = ""


class DocumentPagination(BaseModel):
    label: str | None = None
    next: str | None = None
    previous: str | None = None
    next_disabled: bool = False
    previous_disabled: bool = False


class DocumentSummary(BaseModel):
    path: str
    source: str
    name: str
    display_title: str
    title_source: str
    extension: str
    renderer: str
    line_count: int
    has_obsidian: bool
    mtime_ns: int = 0
    headings: list[Heading]
    pagination: DocumentPagination | None = None


class AssetSummary(BaseModel):
    path: str
    source: str
    name: str
    extension: str


class ScanResult(BaseModel):
    root: str
    vault_id: str | None = None
    sources: list[str]
    documents: list[DocumentSummary]
    assets: list[AssetSummary]
    # Directories with no documents anywhere beneath them, so the explorer can
    # show folders that exist on disk but hold no docs (e.g. freshly created).
    empty_directories: list[str] = []


class FileFingerprint(BaseModel):
    path: str
    mtime_ns: int
    size: int


class VaultFingerprintResult(BaseModel):
    fingerprint: str
    files: list[FileFingerprint]


class ReadResult(BaseModel):
    path: str
    source: str
    name: str
    display_title: str
    title_source: str
    extension: str
    renderer: str
    content: str
    frontmatter: str = ""
    has_obsidian: bool
    headings: list[Heading]
    line_count: int
    pagination: DocumentPagination | None = None
    version_token: str = ""
    mtime_ns: int = 0
    metadata: list[MetadataField] = Field(default_factory=list)


class DocumentDetail(BaseModel):
    """Route read model for ``/documents/$id`` (BE/DB Phase 1.1).

    Stable ``id`` + identity + version token over the existing scan/read data.
    No optimistic mutation guard yet — ``version_token`` is informational here.
    """

    id: str
    vault_id: str
    version_token: str = ""
    size: int = 0
    summary: DocumentSummary


class DocumentVersion(BaseModel):
    """One file in a logical document's version history (BE H-30)."""

    id: str
    path: str
    name: str
    version_label: str = ""
    is_current: bool = False


class DocumentVersionsResult(BaseModel):
    """Version history for a document. ``enabled`` is False (and ``versions`` holds
    only the document itself) unless the vault opts in via ``.airead/config.yaml``."""

    document_id: str
    slug: str
    enabled: bool = False
    versions: list[DocumentVersion] = Field(default_factory=list)


class IndexingStatus(BaseModel):
    """Read model for the ``/indexing`` status page (BE/DB Phase 1.2).

    A read-only snapshot of the durable Search-4 index vs the current scan: no
    extraction jobs, no rebuild. ``stale`` means the scan-tracked content no
    longer matches what's indexed (a build would change it).
    """

    durable: bool
    indexed_count: int = 0
    document_count: int = 0
    stale: bool = False
    last_built_at: str | None = None
    fingerprint: str = ""
    schema_version: int = 0


class MetadataResult(BaseModel):
    path: str
    fields: list[MetadataField] = Field(default_factory=list)


class SearchHighlight(BaseModel):
    start: int = Field(..., ge=0)
    end: int = Field(..., ge=0)


class SearchMatch(BaseModel):
    path: str
    source: str
    line: int
    heading: str | None
    heading_slug: str | None = None
    heading_line: int | None = None
    text: str
    snippet: str
    highlights: list[SearchHighlight] = Field(default_factory=list)
    match_kind: str
    score: int
    # A-1/A-2: filled only for hits from extracted view-only docs (PDF page
    # anchor, the extractor that produced the text, and the doc-level OCR
    # score when OCR ran); None for markdown chunks.
    page: int | None = None
    engine: str | None = None
    confidence: float | None = None


class SearchResultPage(BaseModel):
    items: list[SearchMatch] = Field(default_factory=list)
    total: int = Field(..., ge=0)
    limit: int = Field(..., ge=1)
    offset: int = Field(..., ge=0)


class Citation(BaseModel):
    """Stable retrieval contract (B-6) — one addressable passage.

    FTS/markdown fills path/heading*/line/snippet/source/engine/score/rank today;
    page (PDF/A-1), confidence (OCR/A-2), and version stay nullable until their
    producers land, so extending the set is additive, never breaking. Also the
    future MCP/AI grounding contract (D13). See ai_docs/discussions/2026-06-28-citation-schema-decision.md.
    """

    path: str
    heading: str | None = None
    heading_slug: str | None = None
    heading_line: int | None = None
    line: int
    page: int | None = None
    snippet: str
    source: str
    engine: str = "fts"
    confidence: float | None = None
    score: int = 0
    rank: int = 0
    version: str | None = None


class RetrieveRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(8, ge=1, le=50)
    scope: str = Field("vault", pattern="^(vault|folder|document|saved-set)$")
    scope_path: str | None = Field(default=None, min_length=1)
    scope_folder: str | None = Field(default=None, min_length=1)
    paths: list[str] | None = None
    source: str | None = Field(default=None, min_length=1)
    extension: str | None = Field(default=None, min_length=1)


class RetrieveResult(BaseModel):
    query: str
    citations: list[Citation] = Field(default_factory=list)


class Notebook(BaseModel):
    """P-g / D12 — named bundle of source paths shared by Search/Compare/Ask.

    v1 holds sources only; notes/chats/saved-searches are future additive
    fields (same forward-compat philosophy as Citation).
    """

    id: str
    name: str
    paths: list[str]
    created_at: str
    updated_at: str


class NotebookCreateRequest(BaseModel):
    name: str = Field(..., min_length=1)
    paths: list[str] = Field(..., min_length=1)


class NotebookUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    paths: list[str] | None = Field(default=None, min_length=1)


class NotebookListResult(BaseModel):
    notebooks: list[Notebook] = Field(default_factory=list)


class BoardMeta(BaseModel):
    """P7 Visual Source Board — listing entry for a persisted canvas."""

    name: str
    updated_at: str


class BoardDoc(BaseModel):
    """One board sidecar: name + opaque tldraw store snapshot."""

    name: str
    updated_at: str
    snapshot: dict
    # sha256 of the stored file bytes; send it back as base_revision on save.
    revision: str = ""


class BoardSaveRequest(BaseModel):
    snapshot: dict
    # None = unchecked; "" = create (must not exist); else the last revision seen.
    base_revision: str | None = None


class BoardSaveResult(BaseModel):
    name: str
    updated_at: str
    revision: str


class BoardVersion(BaseModel):
    """One entry in a board's history (kind: auto | named | restore)."""

    id: int
    ts: str
    kind: str
    message: str = ""
    shapes: int
    bytes: int


class BoardVersionList(BaseModel):
    versions: list[BoardVersion] = Field(default_factory=list)


class BoardVersionCreate(BaseModel):
    message: str = Field("", max_length=200)


class BoardRestoreRequest(BaseModel):
    base_revision: str | None = None


class BoardPdfRequest(BaseModel):
    """A board export document; see board_pdf.py."""

    html: str


class BoardListResult(BaseModel):
    boards: list[BoardMeta] = Field(default_factory=list)


class Annotation(BaseModel):
    id: str
    path: str
    comment: str
    selected_text: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., ge=0)
    prefix: str = ""
    suffix: str = ""
    heading_slug: str | None = None
    heading_title: str | None = None
    created_at: str
    updated_at: str
    resolved: bool = False
    document_version: str = ""
    stale: bool = False


class AnnotationListResult(BaseModel):
    annotation_schema: str
    doc: str
    doc_sha: str
    version_token: str = ""
    annotations: list[Annotation] = Field(default_factory=list)


class AnnotationCreateRequest(BaseModel):
    path: str = Field(..., min_length=1)
    comment: str = Field(..., min_length=1)
    selected_text: str = Field(..., min_length=1)
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., ge=0)
    prefix: str = ""
    suffix: str = ""
    heading_slug: str | None = None
    heading_title: str | None = None
    document_version: str | None = None


class AnnotationUpdateRequest(BaseModel):
    comment: str | None = None
    resolved: bool | None = None
    document_version: str | None = None


class Bookmark(BaseModel):
    id: str
    path: str
    message: str
    color: str = "yellow"
    selected_text: str
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., ge=0)
    prefix: str = ""
    suffix: str = ""
    heading_slug: str | None = None
    heading_title: str | None = None
    created_at: str
    updated_at: str
    document_version: str = ""


class BookmarkListResult(BaseModel):
    bookmark_schema: str
    doc: str
    doc_sha: str
    version_token: str = ""
    bookmarks: list[Bookmark] = Field(default_factory=list)


class BookmarkCreateRequest(BaseModel):
    path: str = Field(..., min_length=1)
    message: str = Field(..., min_length=1)
    color: str = "yellow"
    selected_text: str = Field(..., min_length=1)
    start_offset: int = Field(..., ge=0)
    end_offset: int = Field(..., ge=0)
    prefix: str = ""
    suffix: str = ""
    heading_slug: str | None = None
    heading_title: str | None = None
    document_version: str | None = None


class BookmarkUpdateRequest(BaseModel):
    message: str = Field(..., min_length=1)
    color: str | None = None
    document_version: str | None = None


class ComparePane(BaseModel):
    path: str
    source: str
    name: str
    renderer: str
    content: str
    frontmatter: str = ""
    headings: list[Heading]


class MissingSibling(BaseModel):
    source: str
    expected_name: str


class CompareResult(BaseModel):
    base_path: str
    name: str
    mode: str = "side-by-side"
    panes: list[ComparePane]
    missing: list[MissingSibling]
    sync_scroll: bool = True
    max_panes: int = 3
    eligible_count: int = 0
    content: str = ""
    truncated: bool = False


class AgentInfo(BaseModel):
    alias: str
    label: str
    available: bool
    command: list[str]


class AIChatSettings(BaseModel):
    tone: str = "mentor"
    detail_level: str = "balanced"
    warmth: str = "warm"
    enthusiasm: str = "encouraging"
    structure: str = "headers_lists"
    learning_mode: str = "guided"


class AIPackRequest(BaseModel):
    mode: str = "reader"
    prompt: str = ""
    path: str | None = None
    paths: list[str] = Field(default_factory=list)
    include_memory: bool = False
    include_session: bool = True
    session_id: str | None = None
    current_section: str | None = None
    # Retrieved passages (P-a Sources panel) the user chose to ground the answer in.
    # None/absent = ungrounded run; existing reader/compare packing is untouched.
    grounding: list[Citation] | None = None
    settings: AIChatSettings = Field(default_factory=AIChatSettings)


class AIMemoryAttachment(BaseModel):
    path: str
    memory_path: str
    exists: bool
    content: str = ""


class AIChatSessionMessage(BaseModel):
    id: str
    role: str
    text: str
    created_at: str
    agent: str | None = None
    current_section: str | None = None
    detail: str | None = None
    included_paths: list[str] = Field(default_factory=list)
    exit_code: int | None = None
    duration_ms: int | None = None


class AISessionSummary(BaseModel):
    id: str
    title: str
    scope: str
    paths: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str
    message_count: int
    session_path: str


class AISessionReadResult(AISessionSummary):
    messages: list[AIChatSessionMessage] = Field(default_factory=list)


class AISessionListResult(BaseModel):
    sessions: list[AISessionSummary]


class AISessionCreateRequest(BaseModel):
    title: str | None = None
    scope: str = "reader"
    paths: list[str] = Field(default_factory=list)


class AISessionAttachment(BaseModel):
    id: str
    title: str
    scope: str
    paths: list[str] = Field(default_factory=list)
    messages: list[AIChatSessionMessage] = Field(default_factory=list)


class AIPackResult(BaseModel):
    mode: str
    prompt: str
    settings: AIChatSettings
    included_paths: list[str]
    omitted: list[str]
    memory: list[AIMemoryAttachment]
    session: AISessionAttachment | None = None
    context_markdown: str


class AIRunRequest(AIPackRequest):
    agent: str
    save_memory: bool = True
    save_session: bool = True


class AITokenUsage(BaseModel):
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    source: str = "agent-output"


class AIRunResult(BaseModel):
    agent: str
    mode: str
    included_paths: list[str]
    stdout: str
    stderr: str
    exit_code: int | None
    timed_out: bool
    duration_ms: int
    memory_saved: bool = False
    memory_path: str | None = None
    session_saved: bool = False
    session_id: str | None = None
    session_path: str | None = None
    context_markdown: str
    token_usage: AITokenUsage | None = None


class AIMemoryReadResult(BaseModel):
    path: str
    memory_path: str
    exists: bool
    content: str = ""


class AIMemoryAppendRequest(BaseModel):
    path: str
    agent: str
    user_prompt: str
    assistant_response: str
    current_section: str | None = None


class AIMemoryAppendResult(BaseModel):
    path: str
    memory_path: str
    saved: bool


class AIMemoryPromoteResult(BaseModel):
    path: str
    memory_path: str
    saved: bool
    indexed: bool


class ErrorResult(BaseModel):
    error: str


class TagCount(BaseModel):
    tag: str
    count: int


class TagListResult(BaseModel):
    tags: list[TagCount]


class TagDocumentsResult(BaseModel):
    tag: str
    paths: list[str]


class FrontmatterValueCount(BaseModel):
    value: str
    count: int
    sources: list[str] = Field(default_factory=list)  # provenance (ADR-009 Phase 6)
    paths: list[str] = Field(default_factory=list)  # documents carrying this value


class FrontmatterFieldValuesResult(BaseModel):
    field: str
    values: list[FrontmatterValueCount]


class FacetKey(BaseModel):
    """A metadata key offered as a facet, with the number of documents carrying it."""

    key: str
    count: int


class FacetListResult(BaseModel):
    facets: list[FacetKey]


class BacklinkResult(BaseModel):
    path: str
    backlinks: list[str]


class LinkResolveResult(BaseModel):
    link: str
    resolved: str | None


class OutgoingLink(BaseModel):
    link: str
    resolved: str | None


class DocumentLinksResult(BaseModel):
    path: str
    links: list[OutgoingLink]


class HtmlStylesheetAsset(BaseModel):
    href: str
    local_path: str


class HtmlStylesheetMapResult(BaseModel):
    path: str
    stylesheets: list[HtmlStylesheetAsset]


class RecentEntry(BaseModel):
    path: str
    ts: float


class RecentsResult(BaseModel):
    entries: list[RecentEntry]


class RecentRequest(BaseModel):
    path: str = Field(..., min_length=1)


class PinRequest(BaseModel):
    path: str = Field(..., min_length=1)


class PinsResult(BaseModel):
    pins: list[str]


class VaultAnnotation(BaseModel):
    doc: str
    annotation: Annotation


class VaultAnnotationListResult(BaseModel):
    total: int
    items: list[VaultAnnotation]


class GitCommit(BaseModel):
    hash: str
    author_name: str
    author_email: str
    date: str
    subject: str


class GitHistoryResult(BaseModel):
    path: str
    commits: list[GitCommit]


class GitBlameLine(BaseModel):
    line_number: int
    commit_hash: str
    author: str
    date: str
    content: str


class GitBlameResult(BaseModel):
    path: str
    lines: list[GitBlameLine]


class FileMoveRequest(BaseModel):
    path: str = Field(..., min_length=1)
    new_path: str = Field(..., min_length=1)


class FileMoveResult(BaseModel):
    old_path: str
    new_path: str
    version_bump_required: bool


class FileDeleteRequest(BaseModel):
    path: str = Field(..., min_length=1)


class FileDeleteResult(BaseModel):
    path: str
    deleted: bool


class FolderCreateRequest(BaseModel):
    path: str = Field(..., min_length=1)


class FolderCreateResult(BaseModel):
    path: str
    created: bool


class FileWriteRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str
    expected_mtime_ns: int | None = None


class FileWriteResult(BaseModel):
    path: str
    mtime_ns: int
    size: int
    version_token: str
    created: bool
    indexed: bool


class FileContentResult(BaseModel):
    path: str
    content: str
    mtime_ns: int
    size: int


class BundleRequest(BaseModel):
    paths: list[str] = Field(..., min_length=1)
    title: str = "Bundle"
    format: str = Field("html", pattern="^(html|zip)$")


class VaultLogResult(BaseModel):
    entries: list[dict]
    total: int
