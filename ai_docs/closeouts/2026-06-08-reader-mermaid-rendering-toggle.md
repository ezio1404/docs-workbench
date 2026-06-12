# Reader Mermaid Rendering Toggle Closeout

Date: 2026-06-08 (Asia/Manila)
Status: Complete

## Scope

- Added opt-in Mermaid rendering for Markdown fences in the Reader.
- Kept Mermaid source as the default view through an inline Code/Diagram
  segmented control on each Mermaid block.
- Made each Mermaid block independently switchable, so one block can render as a
  diagram while another stays as source.
- Kept Compare and AI chat Markdown rendering unchanged; Mermaid remains source
  code there for now.

## Changed Files

- `apps/web/package.json` - added `mermaid`.
- `pnpm-lock.yaml` - updated dependency lock entries from `pnpm --dir apps/web add mermaid`.
- `apps/web/src/lib/markdown/index.ts` - added opt-in Mermaid placeholders and
  cache-key awareness for Mermaid rendering mode.
- `apps/web/src/lib/markdown/shared.ts` - added Mermaid fence detection for the
  Reader control.
- `apps/web/src/features/reader/useReaderMarkdownRender.ts` - passed Markdown
  render options into the existing measured render path.
- `apps/web/src/features/reader/useMermaidRendering.ts` - added lazy Mermaid
  rendering after Reader DOM commit.
- `apps/web/src/components/reader/ReaderPage.tsx` - kept Reader page actions
  separate from inline Mermaid block controls.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` - wired Reader
  Mermaid rendering into the Markdown surface.
- `apps/web/src/index.css` - styled Mermaid container, loading, error, source,
  and rendered-image states.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm --dir apps/web run smoke` - passed.
- `curl -I http://127.0.0.1:5173/` - web server reachable.
- `curl -s http://127.0.0.1:8787/api/health` - API returned `{"status":"ok"}`.
- Headless Chromium CDP smoke on the running local app:
  `_visualizations/mermaid.md` showed 3 Mermaid blocks with 3 inline Diagram
  controls, no header-level Mermaid toggle, one click rendered only the first
  block, Code switched it back to source, and no Mermaid errors were present.

## Source Of Truth

- `apps/web/src/lib/markdown/index.ts`
- `apps/web/src/features/reader/useMermaidRendering.ts`
- `apps/web/src/components/reader/ReaderPage.tsx`

## Remaining Risk

- Mermaid is a large lazy dependency. The production build keeps it out of the
  initial Reader render path, but enabling Diagram mode loads Mermaid chunks.
- Mermaid rendering currently applies only to the Reader toggle; Compare and AI
  chat can be wired separately if needed.
