# Reader Graphviz DOT Rendering Closeout

Date: 2026-06-08 (Asia/Manila)
Status: Complete

## Scope

- Added local Graphviz/DOT rendering as the recommended next OSS diagram
  renderer after Mermaid.
- Generalized the Reader's Mermaid-only inline Code/Diagram controls into
  shared diagram controls for Mermaid and Graphviz.
- Supported `dot`, `graphviz`, and `gv` Markdown fences in the Reader while
  keeping source code as the default view.
- Kept Compare and AI chat Markdown rendering unchanged; diagram rendering
  remains a Reader-only opt-in interaction for now.

## Changed Files

- `apps/web/package.json` - added `@viz-js/viz`.
- `pnpm-lock.yaml` - added `@viz-js/viz` lock entries.
- `apps/web/src/lib/markdown/index.ts` - added generic diagram block markup,
  Graphviz fence recognition, sanitizer attributes, and cache-key awareness.
- `apps/web/src/lib/markdown/shared.ts` - added renderable diagram fence
  detection for Mermaid and Graphviz fences.
- `apps/web/src/features/reader/useDiagramRendering.ts` - replaced the
  Mermaid-specific hook with lazy Mermaid and Graphviz SVG rendering.
- `apps/web/src/features/reader/useMermaidRendering.ts` - removed after the
  generic diagram hook superseded it.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` - wired the Reader
  to generic diagram controls and click handling.
- `apps/web/src/index.css` - renamed Mermaid-only diagram styles to shared
  diagram styles.

## Verification

- `pnpm view @viz-js/viz version license` - confirmed `3.28.0`, MIT.
- `pnpm --dir apps/web run lint` - passed.
- `pnpm --dir apps/web run smoke` - passed; build emitted a lazy
  `viz-*.js` chunk and the existing large-chunk warning remains.
- `node -e "import('@viz-js/viz')..."` from `apps/web` - rendered
  `digraph { A -> B }` successfully.
- `curl -I http://127.0.0.1:5173/` - web server reachable.
- `curl -s http://127.0.0.1:8787/api/health` - API returned `{"status":"ok"}`.
- Playwright MCP was unavailable because `chrome-for-testing` is not installed.
- `node /tmp/docs-workbench-diagram-cdp-check.mjs` - passed via cached
  Chromium/CDP: one Mermaid block and one Graphviz block started as source,
  both rendered through inline Diagram buttons, no errors were present, and
  switching the Mermaid block back to Code left the Graphviz block rendered.
- `pgrep -af "remote-debugging-port=9222|docs-workbench-chrome-diagram"` -
  no temporary Chromium process remained after cleanup.

## Source Of Truth

- `apps/web/src/lib/markdown/index.ts`
- `apps/web/src/features/reader/useDiagramRendering.ts`
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx`

## Remaining Risk

- Graphviz rendering uses `@viz-js/viz`, which adds a large lazy chunk
  (`viz-*.js` was about 1.35 MB minified in this build). It stays out of the
  initial Reader path but loads when a DOT block is rendered.
- Graphviz currently uses the `dot` layout engine only; other Viz.js engines
  are not exposed in the UI yet.
- Diagram rendering still applies only to Reader inline controls, not Compare
  or AI chat surfaces.
