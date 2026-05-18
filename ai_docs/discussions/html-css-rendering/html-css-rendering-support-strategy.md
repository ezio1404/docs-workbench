# HTML And CSS Rendering Support Strategy

## Status

Implemented first slice on 2026-05-16.

This note captures the recommendation used for supporting HTML and CSS files in
docs-workbench. The initial implementation keeps HTML in the view-only lane and
uses CSS only as a vault-local preview asset.

## Current Recommendation

HTML and CSS rendering is a good fit for docs-workbench only if it enters
through the view-only renderer lane.

The recommended first version is:

- Add `.html` and `.htm` as view-only document types.
- Render HTML inside a sandboxed preview surface.
- Keep JavaScript disabled.
- Treat linked CSS as a local-vault asset for the HTML preview.
- Treat standalone `.css` as a future code/text-view candidate, not as a normal
  reader document by default.
- Keep HTML/CSS out of search, compare, annotations, bookmarks, and AI context
  until extracted-text or code-mode support is intentionally added.

## Product Reason

docs-workbench is a local documentation reader, not a general browser or site
runner. HTML support is useful for exported docs, static reports, generated API
references, and saved documentation pages, but it can easily expand into a
runtime problem if the app starts executing scripts or behaving like a full web
browser.

The useful outcome is inspection:

- open a static HTML artifact from the docs tree
- see the page close to its intended layout
- preserve the source file as-is
- avoid unsafe execution
- avoid polluting the Markdown reader with arbitrary raw HTML

## Current Repo State

The current parser registry supports:

| Type | Renderer | Behavior |
|---|---|---|
| `.md` | `markdown` or `obsidian` | Text-capable reader document |
| `.txt` | `text` | Text-capable reader document |
| `.pdf` | `pdf` | View-only document |
| `.docx` | `docx` | View-only document |
| `.xlsx` | `spreadsheet` | View-only document |
| `.csv` | `spreadsheet` | View-only document |
| `.html`, `.htm` | `html` | View-only sandboxed preview |

The relevant backend boundary is
`apps/api/docs_workbench_api/file_parsers/__init__.py`.

The current `/api/files` endpoint serves supported view-only files inline using
the media map in `apps/api/docs_workbench_api/main.py`.

The current Markdown renderer intentionally does not allow raw HTML execution:

- `MarkdownIt` is configured with `html: false`.
- DOMPurify forbids `iframe`, `script`, and `style`.

That behavior should stay in place.

## Proposed Support Model

### HTML Files

Add `.html` and `.htm` as view-only documents with a new renderer value:

```text
renderer: "html"
```

The frontend should render this through a dedicated `HtmlViewer`, similar to
the existing PDF, DOCX, and spreadsheet viewers.

The first implementation should use a sandboxed iframe or equivalent isolated
preview. The preview should disable JavaScript and avoid inheriting control of
the parent app.

### CSS Files

CSS should not become a first-class reader document in the initial version.

For the HTML preview, CSS can be allowed when referenced by an opened HTML file
and resolved safely inside the active vault. Direct `.css` opening can wait for
a code-view mode.

This keeps the file tree focused on documents while still allowing HTML pages to
look correct.

### Assets

Local image and stylesheet links should resolve only when the target file is
inside the active vault. Existing asset safety rules should remain the model:
safe-path resolution first, browser rendering second.

Generated or noisy folders should stay filtered. For example, `htmlcov` is
currently ignored during scan traversal, and that is still reasonable even if
HTML support is added.

## Security Rules

The HTML viewer should start strict:

- no script execution
- no form submission
- no parent-window navigation
- no remote network fetches by default
- no access to files outside the active vault
- no mutation of source files
- no Markdown renderer changes to allow raw HTML

If a later use case needs remote assets or JavaScript, it should be a separate
explicit decision with visible UI state.

## Implementation Touchpoints

Likely backend changes:

- Add `.html` and `.htm` to `PARSERS` in
  `apps/api/docs_workbench_api/file_parsers/__init__.py`.
- Add those extensions to `VIEW_ONLY_DOC_EXTENSIONS`.
- Add an `html` renderer to `VIEW_ONLY_RENDERERS`.
- Add media types in `VIEW_ONLY_MEDIA_TYPES` in
  `apps/api/docs_workbench_api/main.py`.
- Decide whether `.css` belongs in `ASSET_EXTENSIONS`, a future code-mode
  extension list, or both with different behavior.

Likely frontend changes:

- Add `HtmlViewer` in `apps/web/src/components/ViewOnlyReaders.tsx`.
- Route `document.renderer === "html"` from
  `apps/web/src/components/ReaderWorkspace.tsx`.
- Update labels and icons in `apps/web/src/lib/workbench.ts` and
  `apps/web/src/components/DocumentTree.tsx`.
- Add regression tests for scan, read metadata, `/api/files`, and viewer
  gating.

## Implemented Boundary

- `.html` and `.htm` scan as view-only documents with `renderer: "html"`.
- `/api/files` serves HTML inline with a restrictive Content Security Policy.
- The frontend HTML viewer fetches the source, inlines vault-local CSS, rewrites
  vault-local image references, removes executable/embed surfaces, and renders
  through a sandboxed iframe.
- Vault-local HTML links that resolve to scanned reader documents, including
  parent-folder Markdown links such as `../notes/example.md`, open through the
  docs-workbench reader tab flow. This link support is scoped to the HTML
  preview surface.
- `.css` is allowed through `/api/assets` for HTML previews only. It is not a
  standalone reader document.
- HTML remains excluded from search, compare, annotations, bookmarks, and AI
  context.

## Open Questions For Follow-Up

- Should standalone `.css` files appear in the tree before code-view mode
  exists? Current answer: no.
- Should HTML previews allow only inline CSS and vault-local stylesheets, or
  should they also allow vault-local fonts?
- Should exported docs folders such as `site/`, `dist/`, or `htmlcov/` remain
  ignored by default even after HTML support exists?
- Should there be a visible "unsafe assets blocked" indicator inside the HTML
  viewer?

## Decision Bias

Support HTML/CSS as a safe local preview feature, not as a full browser feature.

Keep Markdown safe and strict. Add HTML support beside the current view-only
readers instead of weakening the Markdown renderer.
