---
doc: markdown-components-table-image-lightbox-strategy.md
doc_sha: "1e92967b753a9bb612dc5a49f096ee5d21061bc54cefc5d4db7504b1a427bd29"
created: 2026-05-13T17:54:25Z
memory_schema: airead.v1
---

## 2026-05-13 17:54 - gemini - current-section: Lightbox Direction

**User:** Quick summary, give me.

**Gemini:** The document outlines a strategy for enhancing Markdown **tables** and **images** in the Docs Workbench reader by treating them as interactive components rather than static HTML.

### Key Objectives
*   **Tables:** Improve readability for long reports and comparisons. Priority is on horizontal scrolling, sticky headers, cell-wrapping toggles (defaulting to wrapped), and "Copy as Markdown/CSV" actions.
*   **Images:** Render as figures with metadata (filename/path). Images act as entry points to an enhanced lightbox.
*   **Lightbox:** Upgrade the current modal into a functional image viewer. Planned features include pan/drag when zoomed, mouse-wheel zoom, "fit to screen" modes, and document-level navigation (previous/next image).

### Implementation Phases
1.  **Phase 1 (Tables):** Update default cell wrapping, add a "no-wrap" toggle, and implement a toolbar for copy actions.
2.  **Phase 2 (Lightbox):** Add advanced zoom controls (fit width, 100%), panning, and document-wide image navigation.
3.  **Phase 3 (Fullscreen):** Add a dedicated fullscreen view for tables if wide-table usage increases.

### Technical Context
*   **Rendering:** Uses `markdown-it` and `DOMPurify`.
*   **Location:** Logic is centered in `apps/web/src/lib/markdown/index.ts` (rendering), `ImageLightbox.tsx` (UI), and `index.css` (styling).

## 2026-05-13 17:55 - cc - current-section: Lightbox Direction

**User:** what is the previous summary?

**Claude Code:** The previous summary (from gemini, 2026-05-13 17:54) covered the **Markdown Table And Image Lightbox Strategy** doc. Here it is verbatim:

---

The document outlines a strategy for enhancing Markdown **tables** and **images** in the Docs Workbench reader by treating them as interactive components rather than static HTML.

### Key Objectives
- **Tables:** Improve readability for long reports and comparisons. Priority is on horizontal scrolling, sticky headers, cell-wrapping toggles (defaulting to wrapped), and "Copy as Markdown/CSV" actions.
- **Images:** Render as figures with metadata (filename/path). Images act as entry points to an enhanced lightbox.
- **Lightbox:** Upgrade the current modal into a functional image viewer. Planned features include pan/drag when zoomed, mouse-wheel zoom, "fit to screen" modes, and document-level navigation (previous/next image).

### Implementation Phases
1. **Phase 1 (Tables):** Update default cell wrapping, add a "no-wrap" toggle, and implement a toolbar for copy actions.
2. **Phase 2 (Lightbox):** Add advanced zoom controls (fit width, 100%), panning, and document-wide image navigation.
3. **Phase 3 (Fullscreen):** Add a dedicated fullscreen view for tables if wide-table usage increases.

### Technical Context
- **Rendering:** Uses `markdown-it` and `DOMPurify`.
- **Location:** Logic is centered in `apps/web/src/lib/markdown/index.ts` (rendering), `ImageLightbox.tsx` (UI), and `index.css` (styling).

---

Source: sidecar memory at `.airead/memory/markdown-components-table-image-lightbox-strategy.md.chat.md`, session `20260513T175425Z-1dce04ef`.
