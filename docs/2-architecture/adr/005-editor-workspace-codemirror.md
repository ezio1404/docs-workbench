# ADR-005: Markdown-Only Editing in a Separate Editor Workspace (CodeMirror 6)

**Date:** 2026-06-11
**Status:** Superseded by ADR-010 (2026-06-15)

> **Superseded by [ADR-010](./010-unified-reader-editor-workspace.md).** The
> separate-Editor-workspace decision below — and its "Reader stays read-only
> forever" invariant — was reversed on 2026-06-15 in favour of a unified
> Reader/Editor surface with in-place CodeMirror editing. The CM6 component,
> preview renderer, and API save loop described here are retained and reused;
> only the Reader/Editor separation is withdrawn. The body is kept as history.

---

## Context

Docs Workbench is a local read-only documentation reader. The PRD listed
"Editing source documents inside the app" as a Won't-Have; small note fixes
require a round-trip to the host editor via the file-open handoff.

A comparison against ZenNotes
(`ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`)
showed that the admired part of its experience is the CodeMirror 6 editor —
a component, not a stack. Both products run React + TypeScript + Vite, so
"migrating to the ZenNotes stack" would converge on the stack already in use
while discarding the differentiators (office-format viewers, FTS5 search,
Ask, annotations).

Forces:

- The Reader's value depends on stable read-state: annotation anchors,
  scroll restore, search-highlight handoff, workspace restore.
- `App.tsx` decomposition is an open Should-Have; adding editing state to
  existing providers would deepen that debt.
- Office formats (PDF/DOCX/XLSX/CSV/HTML) are view-only by design and are
  the product's differentiator, not a gap.
- The vault must stay plain files on disk; sidecars (`.airead/`) remain the
  durable truth.

---

## Decision

1. Editing graduates from Won't-Have to a scoped Must-Have: **Markdown/text
   files only**, single local user, no sync.
2. Editing lives in a **separate Editor workspace**
   (`apps/web/src/features/editor/`), a sibling of Reader/Search/Compare/Ask
   with its own route, provider (`EditorProvider`), tab strip, and
   persistence slice. The Reader remains read-only as a stated invariant —
   no edit mode, no dirty state, no CodeMirror import under
   `features/reader/`.
3. The editor component is **CodeMirror 6** (`codemirror`,
   `@codemirror/lang-markdown`, `@codemirror/language-data`), hosted
   imperatively: one `EditorView` per tab created in an effect and held in a
   `useRef`, pane wrapped in `React.memo`, extensions via `useMemo`, changes
   out via a debounced `updateListener` and in via `view.dispatch` only.
4. Split view inside the Editor reuses the existing markdown render pipeline
   (`useReaderMarkdownRender`) as a read-only preview — one renderer, two
   consumers.
5. **All saves go through the API** (`POST /api/files/write`) with an
   expected-mtime check; the frontend never writes files directly.

---

## Reasons

- CM6 is MIT-licensed, framework-agnostic, proven for exactly this app
  shape by ZenNotes, and its extension ecosystem (Vim mode, folding, slash
  commands) gives a later upgrade path for free.
- A separate workspace protects the Reader invariants: anchors can only be
  invalidated at one well-defined point (a save event), not by live editing
  in the same surface.
- Editor state in its own provider avoids growing `App.tsx`/`ReaderProvider`
  and lets the feature ship behind a flag with the Reader provably
  unaffected.
- API-mediated saves keep vault scoping, incremental search-index updates,
  and vault logging in one place.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Migrate to the ZenNotes stack (Electron monorepo + Go server + CM6) | Converges on the stack already in use; discards office viewers, FTS5 search, and the Python API; zero benefit for large cost |
| Edit/Split/Preview toggle on Reader tabs (ZenNotes-style in-place editing) | Threads view-mode and dirty state through `ReaderProvider`; live edits continuously invalidate annotation anchors; deepens `App.tsx` debt |
| Textarea / contenteditable editor | No syntax highlighting, folding, or extension path; would be rebuilt as CM6 later anyway |
| Monaco editor | Heavier bundle, IDE-oriented, weaker Markdown editing ergonomics than CM6 |
| Editing office formats too | A different (and brutal) product; nobody does this well locally; view-only office support is the moat |
| Direct frontend file writes (File System Access API) | Bypasses vault scoping, index updates, and vault log; splits the write path in two |

---

## Consequences

**Positive:**
- Reader stability is structurally guaranteed, not just tested for.
- The Editor ships dark behind a feature flag.
- CM6 extensions (Vim, folding, slash menu) become incremental follow-ups.

**Negative / Trade-offs:**
- No in-place live-preview editing; there is always an explicit
  Reader → Editor hop. Accepted: reading is the primary loop of this
  product.
- Two workspaces can show the same file; freshness is handled by
  invalidating the reader cache on save.

**Risks:**
- Annotation anchors orphaned by edits. v1 stance: re-validate on save and
  flag stale anchors; never silently delete. Smarter re-anchoring is
  deferred until real usage data exists.
- Keyboard dispatch must not leak shortcuts into the CM6 editor (and vice
  versa); the shared keyboard registry needs a focus guard from day one.
