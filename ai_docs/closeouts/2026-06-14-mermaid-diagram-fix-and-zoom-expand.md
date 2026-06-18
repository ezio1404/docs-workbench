---
title: Mermaid Diagram Fix + Zoom/Expand
date: 2026-06-14
status: implemented
tags:
  - docs-workbench
  - closeout
  - reader
  - mermaid
---

# Mermaid Diagram Fix + Zoom/Expand

## Scope

Fixed two reader Mermaid bugs and added diagram interaction:

- **Black diagram** — the SVG sanitizer deleted Mermaid's whole `<style>` block
  because it contained internal `url(#gradient)` refs, so nodes fell back to
  black. Now only `@import` and external `url(...)` are neutralized; internal
  fragment refs are kept.
- **Reverts to code on scroll** — scroll-spy updates the `h` URL param, which
  re-commits `dangerouslySetInnerHTML` (observed 3× per scroll) and destroys the
  imperatively injected SVG. Recovery now runs from a MutationObserver that
  re-restores diagrams from cache, instead of an unreliable `renderKey` effect.
- **New feature** — inline zoom (`− 100% +`), drag-to-pan, and an Expand modal
  with zoom/wheel-zoom/pan/reset/close. Zoom/pan state is kept in a module Map
  keyed by source hash, so it survives re-commits.

## Changed Files

- `apps/web/src/features/reader/useDiagramRendering.ts` (sanitizer fix,
  MutationObserver restore, zoom/pan, expand modal)
- `apps/web/src/lib/markdown/index.ts` (toolbar markup + DOMPurify allowlist)
- `apps/web/src/index.css` (toolbar, pan viewport, modal styles)
- `ai_docs/case-studies/2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study.md`
- `playwright/phase-6-mermaid/` (verification screenshots)

## Verification

- `tsc --noEmit` passed; `tools/check-web-file-lines.cjs` passed.
- Chrome/CDP against dev server: black fill fixed (light + dark), diagram
  survives scroll churn, inline zoom/pan persist across scroll, modal
  zoom/drag/wheel/reset/Escape confirmed.

## Source Of Truth

`apps/web/src/features/reader/useDiagramRendering.ts` and the case study
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]].

## Remaining Risk

The underlying re-commit churn (3 full markdown rebuilds per scroll) is
unchanged; it is now tolerated by the MutationObserver but is still a worthwhile
reader performance follow-up.
