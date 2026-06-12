# Reader Diagram Scroll And Size Fix Closeout

Date: 2026-06-08 (Asia/Manila)
Status: Complete

## Scope

- Fixed rendered diagrams falling back to source after scroll-driven Reader
  re-renders or Markdown DOM resets.
- Constrained rendered diagram output to a bounded viewport with internal
  scrolling so large Mermaid/Graphviz SVGs do not make the Reader page
  excessively tall.
- Left the React DevTools `disconnected port object` console message out of
  scope because it comes from the browser extension backend, not app code.

## Changed Files

- `apps/web/src/features/reader/useDiagramRendering.ts` - added per-source
  rendered-diagram caching and render-mode restoration after Reader commits.
- `apps/web/src/index.css` - capped diagram output height, contained overscroll,
  and limited rendered image width.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm --dir apps/web run smoke` - passed with the existing large lazy chunk
  warning.
- `curl -I http://127.0.0.1:5173/` - web server reachable.
- `curl -s http://127.0.0.1:8787/api/health` - API returned `{"status":"ok"}`.
- `node /tmp/docs-workbench-diagram-cdp-check.mjs` - passed via cached
  Chromium/CDP: Mermaid and Graphviz blocks rendered, stayed rendered after a
  scroll-triggered React update, restored after a deliberate article HTML reset,
  and the tall Mermaid output was capped with `overflow: auto`.
- `pgrep -af "remote-debugging-port=9222|docs-workbench-chrome-diagram"` -
  no temporary Chromium process remained after cleanup.

## Source Of Truth

- `apps/web/src/features/reader/useDiagramRendering.ts`
- `apps/web/src/index.css`

## Remaining Risk

- Very large diagrams now use an internal scroll area. This avoids Reader page
  blowout, but a future pan/zoom control would be better for deep inspection.
