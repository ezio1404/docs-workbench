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


class SearchResultPage(BaseModel):
    items: list[SearchMatch] = Field(default_factory=list)
    total: int = Field(..., ge=0)
    limit: int = Field(..., ge=1)
    offset: int = Field(..., ge=0)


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


class FrontmatterFieldValuesResult(BaseModel):
    field: str
    values: list[FrontmatterValueCount]


class BacklinkResult(BaseModel):
    path: str
    backlinks: list[str]


class LinkResolveResult(BaseModel):
    link: str
    resolved: str | None


class RecentEntry(BaseModel):
    path: str
    ts: float


class RecentsResult(BaseModel):
    entries: list[RecentEntry]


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


class BundleRequest(BaseModel):
    paths: list[str] = Field(..., min_length=1)
    title: str = "Bundle"
    format: str = Field("html", pattern="^(html|zip)$")


class VaultLogResult(BaseModel):
    entries: list[dict]
    total: int
