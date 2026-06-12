# Reader Mermaid-Only Rendering Closeout

Date: 2026-06-08 (Asia/Manila)
Status: Complete

## Scope

- Removed the Graphviz/Viz path after the Mermaid/Graphviz split produced an
  unusable Reader diagram experience.
- Kept the inline Code/Diagram controls for Mermaid code fences only.
- Switched rendered Mermaid output from an external SVG image to sanitized inline
  SVG so Mermaid labels render.
- Kept the scroll/reset cache from the prior fix so rendered diagrams do not
  collapse back to source on Reader commits.
- Tightened large-diagram sizing so tall Mermaid flowcharts fit inside the
  diagram viewport instead of taking over the Reader page.

## Changed Files

- `apps/web/package.json` - removed `@viz-js/viz`.
- `pnpm-lock.yaml` - removed the Viz package lock entries.
- `apps/web/src/lib/markdown/index.ts` - restricted renderable diagram fences to
  `mermaid` and kept Code/Diagram controls.
- `apps/web/src/lib/markdown/shared.ts` - restricted diagram detection to
  Mermaid fences.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` - enabled diagram
  controls only when a document has Mermaid fences.
- `apps/web/src/features/reader/useDiagramRendering.ts` - implemented the
  Mermaid-only inline SVG renderer, restore cache, and SVG sanitizer.
- `apps/web/src/index.css` - capped and fit Mermaid diagram output.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm --dir apps/web run smoke` - passed; Vite still reports existing large
  Mermaid/PDF/spreadsheet chunk warnings.
- `curl -I http://127.0.0.1:5173/` - returned HTTP 200.
- `curl -s http://127.0.0.1:8787/api/health` - returned `{"status":"ok"}`.
- `node /tmp/docs-workbench-mermaid-only-cdp-check.mjs` - passed browser
  regression:
  - one Mermaid diagram block,
  - one DOT code block and no DOT diagram rendering,
  - Code/Diagram buttons retained,
  - rendered output uses inline SVG instead of `<img>`,
  - Mermaid labels are present,
  - rendered state restores after an article HTML reset and scroll-triggered
    React commit,
  - output is height-capped with internal overflow.

## Source Of Truth

- `.agent/skills/ai-documentation-policy/SKILL.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Mermaid flowchart labels are emitted as SVG `foreignObject` HTML labels in the
  current browser path. The renderer now preserves them so labels show, while
  stripping scripts, event handlers, unsafe embedded elements, and external
  hrefs from the generated SVG.
- Very large diagrams may still need explicit zoom/pan controls later if fitting
  the whole diagram makes labels too small.
