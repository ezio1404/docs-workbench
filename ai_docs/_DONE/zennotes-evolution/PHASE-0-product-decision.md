# Phase 0 — Product Decision on Paper

Status: Not started
Size: S (docs only, no code)
Depends on: nothing
Blocks: all other phases

## CPO decision

Editing graduates from Won't-Have to a scoped Must-Have:

- **What:** a separate Editor workspace for Markdown/text files inside the
  vault. Single user, local only, no sync.
- **What stays out:** office formats (PDF/DOCX/XLSX/CSV/HTML) are never
  editable in-app. The Reader remains read-only as a stated invariant, not
  just an omission.
- **Why:** the primary user (solo dev, `docs/1-product/prd.md` §3) currently
  bounces to the host editor for small note fixes; the host-editor handoff
  stays for everything else.

## Steps

1. `docs/1-product/prd.md`
   - Remove "Editing source documents inside the app" from Won't-Have.
   - Add Must-Have: "Edit Markdown/text vault files in a separate Editor
     workspace; Reader remains read-only."
   - Add Won't-Have: "Editing view-only formats (PDF/DOCX/XLSX/CSV/HTML)."
2. `docs/1-product/acceptance-criteria.md` — add:
   - Opening a `.md` from tree/palette defaults to the Reader.
   - The Editor is reachable only via explicit "Edit in Workbench" actions
     (reader tab menu, tree context menu, command palette).
   - Saving in the Editor is reflected in an open Reader tab and in Search
     results without restart.
   - Saving over an externally-modified file prompts a conflict dialog; no
     silent overwrite.
   - Office-format tabs never show an edit affordance.
3. ADR A (via `/adr`): **"Markdown-only in-app editing with CodeMirror 6,
   in a separate Editor workspace."** Records:
   - Why CM6 (MIT, proven by ZenNotes, framework-agnostic, Vim/folding/slash
     extensions available later).
   - Why a separate workspace instead of an edit mode on Reader tabs
     (protects annotation anchors, scroll restore, and search highlights;
     Editor state lives in its own provider, easing the known `App.tsx`
     decomposition debt).
   - Why saves go through the API (vault scoping, incremental index updates,
     `.airead` sidecars stay authoritative on disk).
4. ADR B (via `/adr`): **"Desktop shell: Electron wrapping the existing
   web + API pair."** Records:
   - Electron main process owns the Python API as a child process on a
     random free localhost port.
   - Why not Tauri (no product gain here; Rust toolchain cost; ZenNotes
     proves the Electron path for this exact app shape).
   - Browser mode (`pnpm dev` + uvicorn) remains first-class and unchanged.
5. Update living state: `ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md`, `BACKLOG.md`, `NOW.md`,
   and a `DECISIONS.md` line pointing at both ADRs.

## Verification

- Docs-only phase: re-read the cpo-cto rule checklist; confirm PRD,
  acceptance criteria, and ADR index (`docs/2-architecture/adr/README.md`)
  are consistent with each other.

## Exit criteria

Both ADRs accepted, PRD + acceptance criteria merged, roadmap/backlog
updated. Only then does any code phase start.
