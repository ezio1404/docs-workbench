# API Contracts

Document every endpoint here before or as you build it.

---

## Format

```
METHOD /path

Description: What this endpoint does.

Auth: Required | None | Optional

Request:
  Headers:
    Authorization: Bearer <token>
  Body:
    {
      "field": "type — description"
    }

Response 200:
  {
    "field": "type — description"
  }

Response 4xx/5xx:
  {
    "error": "string",
    "message": "string"
  }
```

---

## Endpoints

### GET /api/health
Description: Health check.
Auth: None

Response 200:
```json
{ "status": "ok" }
```

### POST /api/scan

Description: Detect and scan a docs vault from a project folder containing
`ai_docs`, an `ai_docs` folder path, or an explicitly selected folder containing
supported documents. When a selected folder contains `ai_docs`, the backend
scans `ai_docs` rather than the broader folder by default. The request can set
`prefer_ai_docs` to `false` when the selected folder itself should be the
primary docs root for that path. The backend accepts Linux paths and common
Windows WSL UNC paths such as
`\\wsl.localhost\Ubuntu\home\user\project`; on WSL/Linux those normalize to
`/home/...`, while on Windows they remain UNC paths. It also accepts Windows
drive paths and file URLs such as `C:/Users/Ezio/project` and
`file:///C:/Users/Ezio/project`; on WSL/Linux those normalize to `/mnt/c/...`,
while on Windows they remain `C:/...`. Successful scan paths are normalized and
saved to the docs-workbench user data directory for autocomplete. Set
`DOCS_WORKBENCH_REGISTRY_PATH` to override that storage file.
Scanner traversal skips developer and generated folders such as `node_modules`,
`.venv`, `venv`, `.git`, cache folders, and build outputs.

Auth: None

Request:

```json
{ "path": "/home/user/project", "prefer_ai_docs": true }
```

Response 200:

```json
{
  "root": "/home/user/project/ai_docs",
  "sources": ["reads", "codex_reads"],
  "documents": [],
  "assets": []
}
```

### GET /api/paths

Description: Return locally saved valid scan paths for header autocomplete.

Auth: None

Response 200:

```json
{
  "paths": [
    {
      "path": "/home/user/project",
      "normalized_path": "/home/user/project",
      "vault_root": "/home/user/project/ai_docs",
      "last_scanned_at": "2026-05-13T10:00:00+00:00",
      "scan_count": 1
    }
  ]
}
```

### POST /api/folders/open

Description: Open an existing local folder in the host file browser. On
Windows/WSL this uses Windows Explorer; on macOS or Linux it falls back to the
platform opener when Explorer is not available. If the supplied path is a file,
the backend opens its parent folder.

Auth: None

Request:

```json
{ "path": "/home/user/project/ai_docs" }
```

Response 200:

```json
{
  "path": "/home/user/project/ai_docs",
  "opener": "explorer.exe"
}
```

Response 400:

```json
{
  "detail": "Path does not exist: /home/user/missing"
}
```

### GET /api/tree

Description: Return the current scanned vault tree data.

Auth: None

Response 200: same shape as `POST /api/scan`.

### Reader Resource Cache Headers

The reader resource GET endpoints support conditional revalidation:

- `GET /api/read`
- `GET /api/annotations`
- `GET /api/bookmarks`
- `GET /api/ai/memory`

Response 200 headers:

```text
ETag: "reader-..."
Cache-Control: private, max-age=0, must-revalidate
Server-Timing: <resource>;dur=<milliseconds>
```

Request header:

```text
If-None-Match: "reader-..."
```

Response 304:

```text
304 Not Modified
ETag: "reader-..."
Cache-Control: private, max-age=0, must-revalidate
Server-Timing: <resource>;dur=<milliseconds>
```

Response 304 has no JSON body.

### GET /api/read?path=reads/example.md

Description: Read one supported file from the active `ai_docs` vault. Markdown
and text files return content. View-only files (`.pdf`, `.docx`, `.xlsx`,
`.csv`, `.html`, `.htm`) return metadata only: empty `content`, no
`frontmatter`, no headings, and `line_count: 0`.

Auth: None

Response 200:

```json
{
  "path": "reads/example.md",
  "source": "reads",
  "name": "example.md",
  "extension": ".md",
  "renderer": "markdown",
  "content": "# Example",
  "frontmatter": "",
  "has_obsidian": false,
  "headings": [],
  "line_count": 1,
  "pagination": null
}
```

Markdown frontmatter may set Docusaurus-style reader navigation fields:

- `pagination_next: docs/next-page` overrides the next reader button.
- `pagination_prev: docs/previous-page` overrides the previous reader button.
- `pagination_next: null` or `pagination_prev: null` disables that button.
- `pagination_label: Short label` customizes this document's button label when
  another page links to it.

### GET /api/assets?path=images/example.png

Description: Serve one supported local image or CSS asset from the active
`ai_docs` vault. The backend resolves the path through the same vault boundary
checks used by document reads, and rejects documents, unsupported extensions,
missing files, and path traversal. CSS is an asset for HTML preview support; it
is not a standalone reader document.

Auth: None

Response 200: image file bytes.

Response 400:

```json
{
  "detail": "Unsupported file type: .md"
}
```

### GET /api/files?path=reads/brief.pdf

Description: Serve one supported view-only document from the active `ai_docs`
vault with `Content-Disposition: inline`. The backend uses the same vault
boundary checks as document reads. Only `.pdf`, `.docx`, `.xlsx`, `.csv`,
`.html`, and `.htm` are accepted here. HTML responses include a restrictive
Content Security Policy that disables scripts, forms, frames, and remote fetches
outside the local response origin.

Auth: None

Response 200: file bytes.

Response 400:

```json
{
  "detail": "Unsupported file type: .md"
}
```

### POST /api/files/open?vault_id=...

Description: Open one supported vault-relative document in the host editor or
OS file handler. The backend resolves the file through the active vault before
launching anything. `DOCS_WORKBENCH_FILE_EDITOR` can override the default
opener; include `{path}` in the value to control argument placement.

Auth: None

Request:

```json
{ "path": "reads/example.md" }
```

Response 200:

```json
{
  "path": "/home/user/project/ai_docs/reads/example.md",
  "opener": "code"
}
```

### GET /api/fingerprint?vault_id=...

Description: Return a lightweight fingerprint of supported documents, assets,
and reader sidecars. The frontend uses this only when the user enables the
opt-in refresh watcher. Reader sidecars under `.airead/annotations`,
`.airead/bookmarks`, and `.airead/memory` are fingerprinted for cache
invalidation, but they remain hidden from normal scan, search, compare, and
reader document lists.

Auth: None

Response 200:

```json
{
  "fingerprint": "sha256",
  "files": [
    { "path": "reads/example.md", "mtime_ns": 1710000000000000000, "size": 1234 }
  ]
}
```

### GET /api/search?q=worker&limit=50&offset=0

Description: Search loaded text-capable files (`.md`, Obsidian Markdown, and
`.txt`). View-only files are listed in the tree but omitted from search. Results
are ranked with document title/frontmatter title matches above heading matches,
and heading matches above body-line matches. Results are returned as a paged
response so broad queries such as common words do not force the browser to
receive and render every match.

Optional query parameters:

| Parameter | Description |
|---|---|
| `limit` | Page size, from 1 to 200. Defaults to 50. |
| `offset` | Zero-based result offset. Defaults to 0. |
| `scope` | `vault`, `folder`, `document`, or `saved-set`. Defaults to `vault`. |
| `scope_path` | Vault-relative document path when `scope=document`. |
| `scope_folder` | Vault-relative folder path when `scope=folder`. |
| `paths` | Repeated vault-relative paths when `scope=saved-set`. |
| `source` | Optional source folder filter. |
| `extension` | Optional extension filter, such as `.md` or `.txt`. |
| `match_kind` | Optional `title`, `heading`, or `body` filter. |

Auth: None

Response 200:

```json
{
  "items": [
    {
      "path": "reads/example.md",
      "source": "reads",
      "line": 12,
      "heading": "Notes",
      "heading_slug": "notes",
      "heading_line": 10,
      "text": "worker process",
      "snippet": "...worker process...",
      "highlights": [
        { "start": 3, "end": 9 }
      ],
      "match_kind": "body",
      "score": 111
    }
  ],
  "total": 231,
  "limit": 50,
  "offset": 0
}
```

`match_kind` is `title`, `heading`, or `body`. Highlight offsets are
zero-based and relative to `snippet`, not to the full source line.

### GET /api/annotations?path=reads/example.md

Description: Read persisted annotations for one Markdown, Obsidian Markdown, or
plain text file. Annotation sidecars live under
`.airead/annotations/<source-path>.annotations.json`; `.airead/**` remains
hidden from scan, search, compare, and normal document reads. Source documents
are never modified.

Auth: None

Response 200:

```json
{
  "annotation_schema": "airead.annotations.v1",
  "doc": "reads/example.md",
  "doc_sha": "sha256",
  "annotations": []
}
```

### POST /api/annotations

Description: Create an annotation for one Markdown, Obsidian Markdown, or plain
text file. View-only files are rejected for v1 annotations. `start_offset` and
`end_offset` are offsets into the rendered reader text. `selected_text`,
`prefix`, and `suffix` are saved as drift-recovery context when the source file
changes after the annotation is created.

Auth: None

Request:

```json
{
  "path": "reads/example.md",
  "comment": "Check this claim.",
  "selected_text": "worker process",
  "start_offset": 42,
  "end_offset": 56,
  "prefix": "The ",
  "suffix": " runs locally.",
  "heading_slug": "notes",
  "heading_title": "Notes"
}
```

Response 200: same shape as `GET /api/annotations`.

Response 400:

```json
{
  "detail": "Annotations are available for Markdown and text files only"
}
```

### PATCH /api/annotations/{annotation_id}?path=reads/example.md

Description: Update an annotation comment and/or resolved state for the
path-scoped sidecar.

Auth: None

Request:

```json
{ "comment": "Resolved after review.", "resolved": true }
```

Response 200: same shape as `GET /api/annotations`.

### DELETE /api/annotations/{annotation_id}?path=reads/example.md

Description: Delete one annotation from the path-scoped sidecar.

Auth: None

Response 200: same shape as `GET /api/annotations`.

### GET /api/bookmarks?path=reads/example.md

Description: Read persisted colored bookmarks for one Markdown, Obsidian
Markdown, or plain text file. Bookmark sidecars live under
`.airead/bookmarks/<source-path>.bookmarks.json`; `.airead/**` remains hidden
from scan, search, compare, and normal document reads. Source documents are
never modified.

Auth: None

Response 200:

```json
{
  "bookmark_schema": "airead.bookmarks.v1",
  "doc": "reads/example.md",
  "doc_sha": "sha256",
  "bookmarks": []
}
```

### POST /api/bookmarks

Description: Create a colored bookmark for one Markdown, Obsidian Markdown, or
plain text file. View-only files are rejected for v1 bookmarks. `start_offset`
and `end_offset` are offsets into the rendered reader text. `selected_text`,
`prefix`, and `suffix` are saved as drift-recovery context. Supported colors
are `yellow`, `green`, `blue`, `pink`, and `purple`.

Auth: None

Request:

```json
{
  "path": "reads/example.md",
  "message": "Return to this claim.",
  "color": "green",
  "selected_text": "worker process",
  "start_offset": 42,
  "end_offset": 56,
  "prefix": "The ",
  "suffix": " runs locally.",
  "heading_slug": "notes",
  "heading_title": "Notes"
}
```

Response 200: same shape as `GET /api/bookmarks`.

### PATCH /api/bookmarks/{bookmark_id}?path=reads/example.md

Description: Update a bookmark message and, optionally, its stored color.

Auth: None

Request:

```json
{ "message": "Updated bookmark note.", "color": "blue" }
```

Response 200: same shape as `GET /api/bookmarks`.

### DELETE /api/bookmarks/{bookmark_id}?path=reads/example.md

Description: Delete one bookmark from the path-scoped sidecar.

Auth: None

Response 200: same shape as `GET /api/bookmarks`.

### GET /api/compare?path=reads/example.md&sync_scroll=true&max_panes=3

Description: Compare exact same-filename files only when they live in sibling
folders. The selected file is included first, and `max_panes` controls how many
eligible sibling folders are returned. Valid `max_panes` values are `2` through
`12`.

The UI can also send explicit selections with repeated `files` query
parameters. In that mode, the API validates that each selected file has the
same filename and lives in a sibling folder:

```text
GET /api/compare?mode=diff&files=reads/example.md&files=codex_reads/example.md
```

Auth: None

Response 200:

```json
{
  "base_path": "reads/example.md",
  "name": "example.md",
  "mode": "side-by-side",
  "panes": [
    {
      "path": "reads/example.md",
      "source": "reads",
      "name": "example.md",
      "renderer": "markdown",
      "content": "# Example",
      "frontmatter": "",
      "headings": []
    }
  ],
  "missing": [],
  "sync_scroll": true,
  "max_panes": 3,
  "eligible_count": 2,
  "content": "",
  "truncated": false
}
```

### GET /api/ai/agents

Description: Return configured local headless AI CLI agents. These are local
commands only; the backend does not call provider APIs directly. The first
aliases are `cc` for Claude Code, `codex`, and `gemini`.

Auth: None

Response 200:

```json
[
  {
    "alias": "cc",
    "label": "Claude Code",
    "available": true,
    "command": ["claude"]
  }
]
```

### POST /api/ai/pack

Description: Build the Markdown prompt/context pack without running an AI CLI.
In Reader mode, the pack includes only the opened file. In Compare mode, the
pack includes only the compared file set sent in `paths`, and the backend
validates that the files are valid sibling-compare selections.

Auth: None

Request:

```json
{
  "mode": "reader",
  "path": "reads/example.md",
  "prompt": "Summarize this file",
  "settings": {
    "tone": "direct",
    "detail_level": "balanced"
  },
  "include_memory": true,
  "current_section": "Executive Summary"
}
```

Response 200:

```json
{
  "mode": "reader",
  "prompt": "Summarize this file",
  "settings": {
    "tone": "direct",
    "detail_level": "balanced"
  },
  "included_paths": ["reads/example.md"],
  "omitted": ["Compare panes were omitted."],
  "memory": [
    {
      "path": "reads/example.md",
      "memory_path": ".airead/memory/reads/example.md.chat.md",
      "exists": false,
      "content": ""
    }
  ],
  "context_markdown": "# Docs Workbench AI Context\n..."
}
```

### POST /api/ai/run

Description: Run one configured local AI CLI with an explicit context pack. For
Reader mode, a successful run can append the chat turn to the opened file's
Markdown sidecar memory under `.airead/memory/**`.

Auth: None

Request:

```json
{
  "agent": "codex",
  "mode": "reader",
  "path": "reads/example.md",
  "prompt": "What does this claim?",
  "settings": {
    "tone": "review",
    "detail_level": "deep"
  },
  "include_memory": true,
  "save_memory": true
}
```

Response 200:

```json
{
  "agent": "codex",
  "mode": "reader",
  "included_paths": ["reads/example.md"],
  "stdout": "It claims...",
  "stderr": "",
  "exit_code": 0,
  "timed_out": false,
  "duration_ms": 1200,
  "memory_saved": true,
  "memory_path": ".airead/memory/reads/example.md.chat.md",
  "context_markdown": "# Docs Workbench AI Context\n..."
}
```

### GET /api/ai/memory?path=reads/example.md

Description: Read the Markdown sidecar memory for one source document. The
sidecar is hidden from normal reader/search/compare scans.

Auth: None

Response 200:

```json
{
  "path": "reads/example.md",
  "memory_path": ".airead/memory/reads/example.md.chat.md",
  "exists": true,
  "content": "---\ndoc: reads/example.md\n..."
}
```

### POST /api/ai/memory

Description: Append one chat turn to a source document's Markdown sidecar
memory. This is the durable memory source of truth for the file.

Auth: None

Request:

```json
{
  "path": "reads/example.md",
  "agent": "codex",
  "user_prompt": "What does this claim?",
  "assistant_response": "It claims...",
  "current_section": "Executive Summary"
}
```

Response 200:

```json
{
  "path": "reads/example.md",
  "memory_path": ".airead/memory/reads/example.md.chat.md",
  "saved": true
}
```
