# Product UI Patterns

Use these patterns when a UI task touches Docs Workbench reading, navigation,
editing, search, compare, Ask, connections, annotations, or desktop behavior.

## Reader And Navigation

- Optimize long-form Markdown for legibility, stable line length, heading
  orientation, and predictable scrolling.
- Keep the active file, source folder, reader tab, and current mode visible.
- Preserve reading position and open-tab context across file switches and
  restarts.
- Keep outlines, previous/next links, backlinks, tags, and document trees
  useful without crowding the document surface.
- Distinguish temporary text selection from saved bookmarks and annotations.

## Editor

- Keep editing an explicit action separate from the read-only Reader.
- Show dirty, saving, saved, conflict, and failed-save states without relying
  on transient notifications alone.
- Preserve unsaved input after validation or network failures.
- Warn before closing a dirty tab or overwriting a newer disk version.
- Do not expose edit affordances for PDF, DOCX, XLSX, CSV, or HTML files.

## Search And Connections

- Show the active query, result count, ranking cues, and source path.
- Highlight useful snippets without losing heading or document context.
- Make opening a result predictable and preserve the user's search state.
- Keep backlinks, outgoing links, tags, and hover previews grounded to the
  selected document.
- Explain empty results and provide a concrete next action.

## Compare

- Keep base and comparison sources visibly identified.
- Align corresponding content and preserve synchronized navigation where useful.
- Expose missing files, stale results, and partial comparisons explicitly.
- Make export behavior clear, including where the Markdown output goes.
- Avoid hiding source paths or comparison scope behind generic labels.

## Ask And AI Context

- Show which document, comparison, or workspace scope grounds the request.
- Keep agent availability, running, failed, canceled, and completed states
  visible.
- Separate generated answers from source content and provide source links or
  evidence where available.
- Preserve non-AI reading, search, and compare behavior when local CLI agents
  are unavailable.

## Workbench Shell And Desktop

- Use dense but organized navigation for repeated local work.
- Keep workspace tabs, command palette actions, keyboard shortcuts, and selected
  state consistent.
- Preserve browser behavior in Electron unless native file or menu integration
  requires an explicit difference.
- Make platform-specific failures actionable without obscuring the document
  workflow.

## Visual Direction

- Prefer existing local styling, spacing, and component patterns first.
- When a visual reference is useful, select one primary `DESIGN.md` reference
  through `awesome-design-md` and translate it into local components.
- Do not clone brand assets, copywriting, or protected visual identity.
- Avoid decorative gradients, oversized cards, and animation unless they make
  reading, navigation, editing, or comparison easier.
