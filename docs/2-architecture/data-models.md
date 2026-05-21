# Data Models

Document all entities and their relationships.

---

## Entity: DocumentSummary

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| path | string | yes | Vault-relative document path |
| source | string | yes | Top-level source folder, or `.` for root files |
| name | string | yes | File name |
| extension | string | yes | Supported document extension |
| renderer | string | yes | `markdown`, `obsidian`, `text`, `pdf`, `docx`, or `spreadsheet` |
| line_count | number | yes | Raw file line count for text-capable files; `0` for view-only files |
| has_obsidian | boolean | yes | Whether Obsidian syntax was detected |
| headings | Heading[] | yes | Parsed Markdown headings |
| pagination | DocumentPagination/null | no | Docusaurus-style pagination directives from frontmatter |

## Entity: DocumentPagination

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| label | string/null | no | Label for reader previous/next buttons |
| next | string/null | no | Docusaurus-style next target from frontmatter |
| previous | string/null | no | Docusaurus-style previous target from frontmatter |
| next_disabled | boolean | yes | True when frontmatter sets `pagination_next: null` |
| previous_disabled | boolean | yes | True when frontmatter sets `pagination_prev: null` |

## Entity: ReadResult

`ReadResult` includes all `DocumentSummary` fields plus:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| content | string | yes | Body content after Markdown frontmatter is separated; empty for view-only files |
| frontmatter | string | yes | Raw frontmatter body without delimiters; empty for view-only files |

## Entity: SearchResultPage

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| items | SearchMatch[] | yes | Current page of ranked search matches |
| total | number | yes | Total matches for the query, scope, and filters before paging |
| limit | number | yes | Page size used by the backend |
| offset | number | yes | Zero-based offset of `items` within the full ranked result set |

## Entity: SearchMatch

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| path | string | yes | Vault-relative document path |
| source | string | yes | Top-level source folder, or `.` for root files |
| line | number | yes | 1-based line number for the matched title target, heading, or body line |
| heading | string/null | no | Nearest heading title for the match |
| heading_slug | string/null | no | Nearest heading slug for reader jumps |
| heading_line | number/null | no | 1-based line number of the nearest heading |
| text | string | yes | Raw matched title, heading line, or body line text |
| snippet | string | yes | Trimmed display snippet around the first match |
| highlights | SearchHighlight[] | yes | Zero-based ranges relative to `snippet` |
| match_kind | string | yes | `title`, `heading`, or `body` |
| score | number | yes | Ranking score; title matches outrank heading matches, heading matches outrank body matches |

## Entity: SearchHighlight

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| start | number | yes | Zero-based inclusive offset in `SearchMatch.snippet` |
| end | number | yes | Zero-based exclusive offset in `SearchMatch.snippet` |

## Entity: AnnotationListResult

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| annotation_schema | string | yes | Annotation sidecar schema version, currently `airead.annotations.v1` |
| doc | string | yes | Vault-relative source document path |
| doc_sha | string | yes | SHA-256 of the source document when the sidecar is written |
| annotations | Annotation[] | yes | Saved annotations for the source document |

## Entity: Annotation

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | yes | Path-scoped annotation id |
| path | string | yes | Vault-relative source document path |
| comment | string | yes | User comment |
| selected_text | string | yes | Selected rendered reader text |
| start_offset | number | yes | Start offset in rendered reader text |
| end_offset | number | yes | End offset in rendered reader text |
| prefix | string | yes | Context before the selection for drift recovery |
| suffix | string | yes | Context after the selection for drift recovery |
| heading_slug | string/null | no | Markdown heading slug near the selection |
| heading_title | string/null | no | Markdown heading title near the selection |
| created_at | string | yes | UTC creation timestamp |
| updated_at | string | yes | UTC update timestamp |
| resolved | boolean | yes | Whether the annotation has been resolved |

## Entity: BookmarkListResult

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| bookmark_schema | string | yes | Bookmark sidecar schema version, currently `airead.bookmarks.v1` |
| doc | string | yes | Vault-relative source document path |
| doc_sha | string | yes | SHA-256 of the source document when the sidecar is written |
| bookmarks | Bookmark[] | yes | Saved colored bookmarks for the source document |

## Entity: Bookmark

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | yes | Path-scoped bookmark id |
| path | string | yes | Vault-relative source document path |
| message | string | yes | User-facing bookmark message |
| color | string | yes | One of `yellow`, `green`, `blue`, `pink`, or `purple` |
| selected_text | string | yes | Selected rendered reader text |
| start_offset | number | yes | Start offset in rendered reader text |
| end_offset | number | yes | End offset in rendered reader text |
| prefix | string | yes | Context before the selection for drift recovery |
| suffix | string | yes | Context after the selection for drift recovery |
| heading_slug | string/null | no | Markdown heading slug near the selection |
| heading_title | string/null | no | Markdown heading title near the selection |
| created_at | string | yes | UTC creation timestamp |
| updated_at | string | yes | UTC update timestamp |

## Browser-Local Model: WorkspaceState

Workspace state is frontend-only local storage keyed by `vault_id`. It is not
written into `.airead` and does not change source documents.

### CurrentSubject

`CurrentSubject` is the browser-local handoff model shared by Reader, Compare,
Search, and Ask. It records the active document and optional reader selection so
the top context bar and tab handoffs can stay aligned without adding backend
fields.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| path | string | yes | Vault-relative document path |
| name | string | yes | Display title or file name shown in the context bar |
| source | string | yes | Top-level source folder, or `.` for root files |
| folder | string | yes | Vault-relative parent folder, or `.` for root files |
| headingTitle | string | no | Current or selected heading title |
| headingLine | number | no | 1-based heading line when known |
| selectedText | string | no | Reader selection used for Search or Ask handoff display |
| originPage | string | yes | Workspace tab that last set the subject |

### WorkspaceState

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| activePage | string | yes | Current workspace tab: `reader`, `compare`, `search`, or `ask` |
| activePath | string/null | no | Active reader document path |
| currentSubject | CurrentSubject/null | no | Shared current document/selection subject for tab handoffs and the context bar |
| openTabs | string[] | yes | Vault-relative reader tab paths |
| compareLimit | number | yes | Compare pane limit, clamped between 2 and 12 |
| compareMode | string | yes | Compare mode: `side-by-side`, `headings`, `diff`, or `tables` |
| compareTargetName | string | no | Current same-filename compare target |
| baseCompareSource | string | no | Source folder selected as compare base |
| selectedCompareSources | string[] | yes | Selected sibling source folders |
| selectedCompareFiles | object | yes | Map of source folder to selected vault-relative document path |
| syncScroll | boolean | yes | Compare synchronized scroll setting |
| readerScrollByPath | object | yes | Map of vault-relative document path to reader scroll offset |
| recentFiles | string[] | yes | Most recently opened vault-relative document paths |
| pinnedDocs | string[] | yes | User-pinned vault-relative document paths |
| dark | boolean | yes | Per-vault theme preference |

The selected AI session id is also browser-local and keyed by `vault_id`
(`docs-workbench.ai-session.v1:<vault_id>`), while session contents remain in
the existing `.airead/sessions/**` backend sidecars.

The last opened workspace pointer is browser-local under
`docs-workbench.last-workspace.v1` and stores the last scan path, `preferAiDocs`
setting, `vaultId`, and save timestamp. It only points back to a saved path; the
source files and sidecars remain the durable data.

## API Model: VaultFingerprintResult

Returned by `GET /api/fingerprint?vault_id=...` for the opt-in refresh
indicator. The fingerprint includes supported reader documents plus `.airead`
annotation, bookmark, and file-memory sidecars so cache invalidation can target
changed reader resources without listing sidecars as normal documents.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| fingerprint | string | yes | SHA-256 digest over supported file path, mtime, and size entries |
| files | FileFingerprint[] | yes | Fingerprinted supported documents and reader sidecars |

| FileFingerprint Field | Type | Required | Description |
|-----------------------|------|----------|-------------|
| path | string | yes | Vault-relative supported file path |
| mtime_ns | number | yes | File modification time in nanoseconds |
| size | number | yes | File size in bytes |

---

## Relationships

```
ScanResult (1) ---- (many) DocumentSummary
ReadResult (1) ---- (many) Heading
SearchMatch (many) ---- (one) DocumentSummary
ReadResult (1) ---- (one) AnnotationListResult ---- (many) Annotation
ReadResult (1) ---- (one) BookmarkListResult ---- (many) Bookmark
```

---

## Notes
- There is no database for MVP; these models are API response shapes derived
  from the local `ai_docs` filesystem.
- Pagination target values are resolved by the frontend against the scanned
  document map, matching local Markdown link behavior.
- Annotation sidecars are stored under `.airead/annotations/**`; source
  documents are not rewritten for comments.
- Bookmark sidecars are stored under `.airead/bookmarks/**`; colors are
  persisted in the sidecar and reapplied in the reader highlight layer.
- View-only documents are readable in the reader but excluded from annotations,
  bookmarks, search, compare, and AI context.
- Workspace restore, recent files, pinned docs, reader scroll, compare
  selections, active tab, and theme are browser-local per `vault_id` for v1.
- The selected AI session id is browser-local per `vault_id`; AI session
  content and memory continue to use the existing `.airead` sidecars.
