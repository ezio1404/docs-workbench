# Headless AI CLI And Memory Plan

**Project:** docs-workbench  
**Status:** First slice implemented  
**Date:** 2026-05-13

## Current State

docs-workbench is a local reader for a detected `ai_docs/` vault. The current
backend exposes scan, tree, read, search, and sibling compare APIs. The frontend
has separate Reader and Compare workspace pages:

- Reader opens one selected text-capable or view-only supported document.
- Compare opens exact same-filename sibling documents through `/api/compare`.
- AI CLI context uses text-capable Reader or Compare files only; view-only
  files are excluded from prompt packing.

The existing product PRD already names an "Ask Local Agent" workflow, but the
current code does not define agent commands, context scoping, memory files, or
execution safety.

## CPO Decision

The user needs a local AI assistant surface inside docs-workbench that can ask
local headless AI CLIs about the current reading or comparison context without
silently sending unrelated vault files.

The default product behavior is strict context awareness:

- In Reader mode, the AI context is the opened file only.
- In Compare mode, the AI context is the compared files only.
- Stored chat memory is human-readable Markdown under `.airead/`, not beside
  source documents.
- `.airead/` files are hidden from normal reader, search, and compare lists
  unless the user explicitly opens an AI memory view later.
- The source document is not modified by default. A separate "stamp insight into
  source doc" action can write selected insights back into the source file.

## CTO Decision

Use local headless CLI commands only. The backend owns prompt packing, context
selection, process execution, timeouts, and persistence. The frontend sends
structured intent and displays command output, stderr, status, and saved memory.

Supported agent aliases for the first pass:

| Alias | Meaning | Execution |
|---|---|---|
| `cc` | Claude Code local command, default executable `claude` | Configured command, no direct provider API |
| `codex` | Codex CLI local command | Configured command, no direct provider API |
| `gemini` | Gemini CLI local command | Configured command, no direct provider API |

The exact executable names and flags should live in backend configuration, not
in frontend code. The backend should reject unknown aliases.

## Sidecar Memory Layout

Memory, annotations, and extraction cache live under `.airead/` at the vault
root:

```text
ai_docs/
|-- reads/paddleocr-lab-review.md
`-- .airead/
    |-- memory/
    |   `-- reads/paddleocr-lab-review.md.chat.md
    |-- annotations/
    |   `-- reads/paddleocr-lab-review.md.annotations.json
    `-- cache/
        `-- reads/paddleocr-lab-review.md.extracted.md
```

The sidecar path mirrors the document path beneath its category. This keeps the
visible document tree clean and works for Markdown, PDF, office documents,
images, and future extracted-text formats.

Markdown chat memory is the source of truth:

```markdown
---
doc: reads/paddleocr-lab-review.md
doc_sha: "..."
created: 2026-05-13T10:14:22Z
memory_schema: airead.v1
---

## 2026-05-13 10:14 - codex - current-section: Executive Summary

**User:** What does this section claim?

**Codex:** It claims...
```

SQLite can be added later for indexing, search, and faster UI queries, but it
must not become the only source of memory truth.

## Context Packing Rules

The core contract is explicit context packaging before any CLI invocation.

### Reader Mode

Input context:

- Active opened document path.
- Active document content or extracted text.
- Optional current heading/section when the UI can identify it.
- Existing sidecar memory for that document when the user enables
  `include_memory`.

Excluded context:

- Other files in the same source folder.
- Search results.
- Compare panes.
- `.airead/` internals unless explicitly requested through memory inclusion.

### Compare Mode

Input context:

- The current `CompareResult.panes` only.
- Pane paths, source names, renderer names, frontmatter, headings, and content.
- Optional sidecar memory for each compared file when enabled.

Excluded context:

- The previously opened reader document if it is not one of the compare panes.
- Other same-named eligible files beyond the active compare result.
- The whole scanned vault.

### Prompt Pack Command

Add a backend-owned packer that can also be exposed as a CLI:

```bash
ai-docs pack reads/paddleocr-lab-review.md --include-memory
```

The packer should produce a deterministic Markdown prompt payload with:

- Vault root metadata.
- Mode: `reader` or `compare`.
- Included file list.
- User prompt.
- Document content sections.
- Memory sections when enabled.
- Explicit omissions so the user can see what was not included.

## API Plan

Draft endpoints for implementation:

| Endpoint | Purpose |
|---|---|
| `GET /api/ai/agents` | Return configured local CLI aliases and availability checks |
| `POST /api/ai/pack` | Build a prompt/context pack without running an agent |
| `POST /api/ai/run` | Run one configured local CLI with an explicit context pack |
| `GET /api/ai/memory?path=...` | Read Markdown sidecar memory for one document |
| `POST /api/ai/memory` | Append one chat turn to Markdown sidecar memory |
| `POST /api/ai/stamp` | Optional explicit write-back of selected insight into source doc |

The first implementation makes `/api/ai/pack` work before `/api/ai/run`.
Prompt preview is the safety gate.

## Backend Plan

Add a new backend module group under `apps/api/docs_workbench_api/`:

| Module | Responsibility |
|---|---|
| `ai_agents.py` | Agent alias config, availability checks, and command allowlist |
| `ai_context.py` | Reader/compare context selection and prompt pack creation |
| `ai_memory.py` | `.airead/` path mapping, Markdown memory read/append, doc hash |
| `ai_runner.py` | Process execution, timeout, stdout/stderr/status capture |

Implementation rules:

- Never use a shell string built from user input.
- Execute allowlisted commands with argument arrays.
- Run from a controlled working directory.
- Apply a timeout and output size limit.
- Persist memory only after the user accepts or after a successful configured
  auto-save behavior.
- Exclude `.airead/**` from normal scan/search/compare.

## Frontend Plan

Add an AI dock or right-panel section that respects the active workspace page:

- Agent selector: `cc`, `codex`, `gemini`.
- Context selector: current file in Reader, compared files in Compare.
- `Include memory` toggle.
- Prompt editor.
- Preview pack action.
- Run action, disabled until a pack can be built.
- Output area with stdout, stderr, exit code, timeout, and saved-memory state.
- Explicit message showing the included paths.

The UI should not imply that the whole vault is available. The primary label
should say either `Context: opened file` or `Context: compared files`.

## Phased Implementation

1. [x] Exclude `.airead/**` from scan/search/compare.
2. [x] Add `.airead/` path helpers and Markdown memory read/append tests.
3. [x] Add prompt pack models and `/api/ai/pack`.
4. [x] Add frontend prompt preview using Reader and Compare context.
5. [x] Add configured agent aliases and `/api/ai/agents`.
6. [x] Add `/api/ai/run` with timeout and output capture.
7. [x] Add memory save behavior for Reader mode.
8. [ ] Add optional "stamp insight into source doc" flow.
9. [ ] Add SQLite indexing only after Markdown sidecars are stable.

## Verification Plan

- Backend tests:
  - `.airead/**` files do not appear in scan/search/compare results.
  - Reader pack includes only the opened file.
  - Compare pack includes only current compare panes.
  - Sidecar memory path mirrors nested document paths safely.
  - Path traversal into or out of `.airead/` is rejected.
  - Unknown agent aliases are rejected.

- Frontend checks:
  - Reader AI panel says `opened file` and lists one path.
  - Compare AI panel says `compared files` and lists only result panes.
  - Run is blocked or clearly unavailable before scan/context exists.
  - Prompt preview is visible before CLI execution.

## Open Questions

- Confirm the exact local command and non-interactive flags for `cc`.
- Confirm whether `codex` and `gemini` should stream output in MVP or return
  only completed stdout/stderr.
- Decide whether memory auto-save is default-on after successful runs or always
  requires a Save button.
- Decide the first UI placement: right-side panel, bottom dock, or separate tab.
- Define the source-doc stamp format before allowing write-back.
