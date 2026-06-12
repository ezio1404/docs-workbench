# Frontend Regression Happy Path Scenarios

Date: 2026-05-21
Status: Active scenario catalog
Promoted from: `ai_docs/discussions/_promoted/frontend-regression-happy-path-promotion.md`

## Purpose

This document is the happy-path regression catalog for Docs Workbench frontend
changes. Use it before and after feature work so new Reader, Search, Compare,
Ask, highlighting, bookmarking, routing, or view-only updates do not break the
core product flows.

These scenarios are written for manual regression today and Playwright E2E
automation later. Keep scenario IDs stable. Add new IDs instead of renumbering
old scenarios.

## Scope

Covered:

- Reader, source tree, document navigation, outline, pagination, pins, recents,
  editor/reveal actions, image lightbox, annotations, and bookmarks.
- Search scopes, filters, pagination, search-to-reader handoff, and retained
  highlighted search hits.
- Compare sibling file flows, compare modes, sync scroll, and Markdown export.
- Ask workspace, local agent selection, prompt preview, streaming run, sessions,
  and reader memory.
- View-only PDF, DOCX, spreadsheet, CSV, and HTML preview flows.
- Vault scan, saved folders, watch refresh, theme, tabs, and route restoration.

Not covered here:

- Error paths, security abuse cases, path traversal, unavailable local CLIs,
  broken files, empty vaults, or performance thresholds. Keep those in separate
  negative, security, and performance test docs.

## Current Evidence

Primary UI and API surfaces used to derive these scenarios:

- `apps/web/src/components/AppShellHeader.tsx`
- `apps/web/src/components/WorkspacePageTabs.tsx`
- `apps/web/src/components/AppShellSourceColumn.tsx`
- `apps/web/src/components/ReaderSidePanel.tsx`
- `apps/web/src/components/reader/ReaderPage.tsx`
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx`
- `apps/web/src/components/reader/ReaderMarksPanels.tsx`
- `apps/web/src/components/reader/ReaderMenus.tsx`
- `apps/web/src/components/SearchWorkspace.tsx`
- `apps/web/src/components/compare/ComparePage.tsx`
- `apps/web/src/components/AskWorkspace.tsx`
- `apps/web/src/features/ai/AIChatProvider.tsx`
- `apps/web/src/components/view-only/`
- `apps/api/docs_workbench_api/main.py`
- `apps/api/docs_workbench_api/vault.py`
- `apps/api/docs_workbench_api/search_index.py`
- `apps/api/docs_workbench_api/annotations.py`
- `apps/api/docs_workbench_api/bookmarks.py`

## Fixture Requirements

A complete regression fixture should include one local vault with:

- One normal Markdown file with frontmatter, headings, table, code block, image,
  and configured previous/next pagination.
- One Obsidian-style Markdown file with wikilinks, heading links, callouts, tags,
  note embed, and image embed.
- One plain text file with several searchable lines.
- At least two sibling source folders containing the same filename for Compare.
- One source folder missing that same filename so the missing-sibling state can
  be observed after Compare.
- One PDF, one DOCX, one XLSX, one CSV, and one HTML file.
- One HTML file that references vault-local CSS/image assets and links to a
  scanned Markdown file.
- Searchable terms that hit title, heading, and body rows.
- A configured local CLI agent or test stub for a successful Ask run.

## Scenario Groups

Run **Core Smoke** for any frontend change. Run additional groups when the
changed feature touches that area.

| Group | Scenario IDs | When to run |
|---|---|---|
| Core Smoke | FR-HP-001 to FR-HP-008 | Any frontend or routing change |
| Reader | FR-HP-009 to FR-HP-019 | Reader, Markdown, navigation, or source tree changes |
| Marks | FR-HP-020 to FR-HP-026 | Highlight, annotation, bookmark, or sidecar changes |
| Search | FR-HP-027 to FR-HP-034 | Search UI, index, URL, or handoff changes |
| Compare | FR-HP-035 to FR-HP-041 | Compare UI/API changes |
| Ask | FR-HP-042 to FR-HP-049 | AI Chat, context, sessions, or memory changes |
| View Only | FR-HP-050 to FR-HP-057 | PDF, DOCX, spreadsheet, CSV, HTML preview changes |
| Persistence | FR-HP-058 to FR-HP-062 | URL, storage, theme, cache, or saved-folder changes |
| Source And Commands | FR-HP-063 to FR-HP-064 | Source column or command palette changes |

## Core Smoke

### FR-HP-001 - Launch The Local App

- Given the backend and frontend are running locally
- When the user opens the frontend URL
- Then Docs Workbench renders the header, path input, workspace tabs, and empty
  Reader state without blocking errors

### FR-HP-002 - Scan A Project With ai_docs Preferred

- Given the path input contains a project folder that has an `ai_docs/` folder
- When the user leaves `Prefer ai_docs` enabled and clicks `Scan`
- Then the scan completes, status is loaded, the detected root is the
  `ai_docs/` folder, and supported documents appear in the source tree

### FR-HP-003 - Scan A Direct Docs Folder

- Given the path input contains a folder with supported documents
- When the user disables or bypasses `Prefer ai_docs` as needed and clicks
  `Scan`
- Then that folder becomes the active vault and the source tree shows supported
  Markdown, text, and view-only files

### FR-HP-004 - Use The Folder Picker

- Given the user opens the folder picker from the header
- When a valid docs folder is selected
- Then the selected path is placed into the path input and can be scanned

### FR-HP-005 - Switch Workspace Tabs

- Given a vault is loaded
- When the user selects `Reader`, `Compare`, `Search`, and `Ask`
- Then each workspace renders its main content without losing the active vault

### FR-HP-006 - Use Saved Folder Tabs

- Given at least one folder has been scanned successfully
- When the user selects its saved folder tab
- Then the app rescans or restores that folder and keeps the saved folder row
  usable

### FR-HP-007 - Open The Active Folder In The OS

- Given a vault is loaded
- When the user clicks the header folder-open button
- Then the backend receives the folder-open request and the UI shows the action
  as started without changing the active document

### FR-HP-008 - Toggle Theme

- Given the app is open
- When the user toggles the theme button
- Then the UI switches between light and dark styling and remains usable across
  Reader, Search, Compare, and Ask

## Reader

### FR-HP-009 - Open A Markdown Document

- Given a scanned vault includes a Markdown file
- When the user selects it from the source tree
- Then Reader shows the file name, path, rendered Markdown body, frontmatter
  metadata, and outline headings

### FR-HP-010 - Navigate Reader Outline

- Given a Markdown document with multiple headings is open
- When the user clicks a heading in the right-side outline
- Then the Reader scrolls to that heading and the active outline item updates

### FR-HP-011 - Open An Obsidian-Style Note

- Given a scanned vault includes an Obsidian-style Markdown note
- When the user opens the note in Reader
- Then wikilinks, callouts, tags, embeds, metadata, and local image references
  render through the Obsidian-aware path

### FR-HP-012 - Follow A Vault-Local Markdown Link

- Given a Markdown or Obsidian document has a vault-local link to another scanned
  document
- When the user clicks the link
- Then Reader opens the target document and updates the active path

### FR-HP-013 - Open A Plain Text File

- Given a scanned vault includes a `.txt` file
- When the user opens it in Reader
- Then the file renders as escaped plain text with monospaced formatting and text
  selection remains available

### FR-HP-014 - Use Previous And Next Reader Pagination

- Given a document has frontmatter pagination or neighboring reading-order files
- When the user clicks the previous or next card below the document
- Then Reader opens the target document and preserves the active vault

### FR-HP-015 - Use Reader Search Handoff

- Given a text-capable document is open
- When the user clicks the Reader `Search` button
- Then the Search workspace opens with document scope set for the current file

### FR-HP-016 - Use Reader Compare Handoff

- Given a text-capable document has same-name sibling documents
- When the user clicks the Reader `Compare` button
- Then the Compare workspace opens with the current file ready as the base
  context

### FR-HP-017 - Use Reader Ask Handoff

- Given a text-capable document is open
- When the user clicks the Reader `Ask` button
- Then the Ask workspace opens with reader context for the current file

### FR-HP-018 - Pin And Reopen A Reader Document

- Given a text-capable or view-only document is open
- When the user pins it, switches to another file, opens the Library panel, and
  selects the pinned item
- Then Reader reopens the pinned document and the Library still separates pinned
  and recent files

### FR-HP-019 - Open A Vault Image In The Lightbox

- Given a rendered Markdown image is visible
- When the user clicks the image
- Then the image lightbox opens with the image path, zoom controls, reset, and
  close action

## Marks

### FR-HP-020 - Create An Annotation From Selected Text

- Given a text-capable Reader document is open
- When the user selects text, right-clicks, chooses `Comment`, enters a comment,
  and saves
- Then the selected text is highlighted and the annotation appears in the
  Annotations panel

### FR-HP-021 - Open An Annotation From The Highlight

- Given a document has a saved annotation
- When the user clicks or right-clicks the highlighted text and opens it in the
  panel
- Then the Annotations panel selects that annotation and shows the saved comment

### FR-HP-022 - Resolve And Reopen An Annotation

- Given a document has an open annotation
- When the user resolves it and then reopens it from the Annotations panel
- Then the annotation count and card state move between open and done correctly

### FR-HP-023 - Delete An Annotation

- Given a document has a saved annotation
- When the user deletes it from the Annotations panel
- Then the annotation is removed from the panel and its highlight is removed
  from the Reader

### FR-HP-024 - Create A Colored Bookmark From Selected Text

- Given a text-capable Reader document is open
- When the user selects text, right-clicks, chooses `Bookmark`, picks a color,
  enters a message, and saves
- Then the selected text is highlighted with the bookmark color and the bookmark
  appears in the Bookmarks panel

### FR-HP-025 - Edit A Bookmark

- Given a document has a saved bookmark
- When the user edits the bookmark message and color from the Bookmarks panel
- Then the updated message and color are shown in the panel and Reader highlight

### FR-HP-026 - Delete A Bookmark

- Given a document has a saved bookmark
- When the user deletes it from the Bookmarks panel
- Then the bookmark is removed from the panel and its highlight is removed from
  the Reader

## Search

### FR-HP-027 - Search The Whole Vault

- Given a vault with indexed Markdown and text files is loaded
- When the user enters a query, selects `Vault`, and runs Search
- Then ranked results show path, match kind, score, line, heading context, and
  highlighted snippets

### FR-HP-028 - Search Current Folder

- Given a current Reader subject exists
- When the user switches Search scope to `Current folder` and runs Search
- Then results are limited to the current folder context

### FR-HP-029 - Search Current Document

- Given a current Reader subject exists
- When the user switches Search scope to `Current doc` and runs Search
- Then results are limited to the active document

### FR-HP-030 - Search The Saved Set

- Given Compare has a selected set of files
- When the user searches with `Saved set` scope
- Then results are limited to the active Compare selection set

### FR-HP-031 - Filter Search Results

- Given Search has a query with matching results
- When the user changes source, file type, match kind, and page-size filters
- Then the result list updates using the selected filters and keeps the active
  query

### FR-HP-032 - Page Through Search Results

- Given Search returns more results than the current page size
- When the user clicks `Next` and then `Previous`
- Then Search shows the expected page counts and result ranges

### FR-HP-033 - Open A Search Result In Reader

- Given Search shows a result from a text-capable document
- When the user opens the result
- Then Reader opens the target file, scrolls near the matched heading or line,
  and keeps the matched text highlighted

### FR-HP-034 - Search Selected Reader Text

- Given text is selected in Reader
- When the user right-clicks the selection and chooses `Search`
- Then Search opens with document scope and the selected text as the query

## Compare

### FR-HP-035 - Compare Same Filename Across Sibling Folders

- Given at least two sibling folders contain the same filename
- When the user selects the base folder, selects compare folders, and clicks
  `Compare same filename`
- Then the matching files are selected for each folder and the readiness label
  allows Compare

### FR-HP-036 - Run Side-By-Side Compare

- Given Compare has a valid same-filename sibling selection
- When the user runs `side-by-side` Compare
- Then the result renders one pane per selected file and shows missing sibling
  information when applicable

### FR-HP-037 - Toggle Compare Sync Scroll

- Given side-by-side Compare results are visible
- When the user toggles `Sync scroll`
- Then the toggle updates the result behavior without clearing the selected
  compare files

### FR-HP-038 - Run Headings Compare

- Given Compare has a valid same-filename sibling selection
- When the user selects `headings` mode and runs Compare
- Then Compare renders a heading matrix for the selected files

### FR-HP-039 - Run Diff Compare

- Given Compare has a valid same-filename sibling selection
- When the user selects `diff` mode and runs Compare
- Then Compare renders unified diff content from the base file to each selected
  sibling file

### FR-HP-040 - Run Tables Compare

- Given Compare has a valid same-filename sibling selection with Markdown tables
- When the user selects `tables` mode and runs Compare
- Then Compare renders extracted table content grouped by file

### FR-HP-041 - Export Compare Markdown

- Given Compare has a result
- When the user clicks `Export MD`
- Then a Markdown export is produced for the current Compare result

## Ask

### FR-HP-042 - Open Ask From Reader Context

- Given a text-capable Reader document is open
- When the user opens Ask from the Reader button or the workspace tab
- Then Ask shows reader context, included path, agent selector, session selector,
  behavior settings, prompt composer, Preview, and Send controls

### FR-HP-043 - Ask About Selected Reader Text

- Given text is selected in Reader
- When the user right-clicks the selection and chooses `Ask`
- Then Ask opens with reader context and a prompt prefilled from the selection

### FR-HP-044 - Preview An Ask Prompt

- Given Ask has ready context and a non-empty prompt
- When the user clicks `Preview`
- Then a context pack is built and the chat shows a system message confirming the
  included file count

### FR-HP-045 - Run A Local Agent Prompt

- Given Ask has ready context, an available local agent, and a non-empty prompt
- When the user clicks `Send`
- Then the UI shows a thinking state, streams the local agent output, and appends
  the assistant response when the run succeeds

### FR-HP-046 - Create A New Ask Session

- Given Ask has ready reader or compare context
- When the user clicks `New`
- Then a new session is created for the current scope and appears in the session
  selector

### FR-HP-047 - Reload An Ask Session

- Given a saved session exists for the current workspace context
- When the user selects the session
- Then prior messages load into the Ask conversation

### FR-HP-048 - Include Reader Memory

- Given Ask is in reader mode and memory exists for the current document
- When the user enables `Memory` and previews or sends a prompt
- Then the context pack includes the reader memory attachment

### FR-HP-049 - Ask From Compare Context

- Given Compare has an active result
- When the user opens Ask
- Then Ask uses compare mode and includes the selected compare paths as context

## View Only

### FR-HP-050 - Open A PDF

- Given a scanned vault includes a PDF
- When the user opens it in Reader
- Then the PDF viewer shows page controls, thumbnail rail, zoom controls, fit
  width, and the first page canvas

### FR-HP-051 - Navigate PDF Pages

- Given a PDF with multiple pages is open
- When the user clicks next, previous, or a thumbnail
- Then the active page changes and the page number display updates

### FR-HP-052 - Open A DOCX

- Given a scanned vault includes a DOCX file
- When the user opens it in Reader
- Then the DOCX renders as a read-only page preview

### FR-HP-053 - Open An XLSX Workbook

- Given a scanned vault includes an XLSX workbook
- When the user opens it in Reader
- Then the spreadsheet viewer shows sheet tabs, row headers, column headers, and
  cell values

### FR-HP-054 - Open A CSV File

- Given a scanned vault includes a CSV file
- When the user opens it in Reader
- Then the spreadsheet viewer shows the CSV content in the grid

### FR-HP-055 - Open An HTML Preview

- Given a scanned vault includes an HTML file with local CSS and image assets
- When the user opens it in Reader
- Then the HTML renders in a sandboxed preview with local assets resolved from
  the vault

### FR-HP-056 - Follow An HTML Link To A Scanned Document

- Given the HTML preview contains a link to a scanned Markdown document
- When the user clicks the link in the preview
- Then Reader opens the target Markdown document

### FR-HP-057 - Confirm View-Only Exclusions

- Given a view-only file is open
- When the user views Reader actions and side-panel marks
- Then annotations, bookmarks, Search handoff, Ask context, and Compare are
  disabled or explain that view-only files are excluded

## Persistence And Routing

### FR-HP-058 - Restore A Direct Reader Route

- Given a valid Reader URL points to a scanned vault and document state
- When the page reloads or the direct `/reader` route is opened
- Then the Reader workspace is active and the document state is restored as far
  as the compact URL contract allows

### FR-HP-059 - Restore Direct Workspace Routes

- Given the app has direct URLs for `/reader`, `/search`, `/compare`, and `/ask`
- When the user opens each direct route
- Then the matching workspace tab is active

### FR-HP-060 - Preserve Compact URL State During Workspace Use

- Given a vault is loaded and the user changes Reader, Search, Compare, or Ask
  state
- When the URL changes
- Then existing compact URL key names are preserved and legacy root compact URLs
  still redirect to the expected route

### FR-HP-061 - Refresh Changed Files

- Given `Watch` is enabled and the app detects changed files
- When the user clicks the changed-files refresh button
- Then the changed-file count clears and the active document/search index can be
  refreshed without losing the active vault

### FR-HP-062 - Keep Reader Side Panel State

- Given the Reader side panel is set to Outline, Annotations, Bookmarks, or
  Library
- When the user navigates between Reader documents
- Then the chosen side-panel tab remains selected and updates its count/content
  for the active document

## Source And Commands

### FR-HP-063 - Switch Source Column Modes

- Given a vault with multiple sources and folders is loaded
- When the user switches the source column between `Tree` and `Sources`, toggles
  source filters, and uses collapse or clear
- Then visible documents update to match the selected source mode without
  changing the active vault

### FR-HP-064 - Run A Command Palette Item

- Given the app is open
- When the user presses `Ctrl+K` or `Meta+K`, searches for a command, and presses
  Enter on the first enabled command
- Then the command runs, the palette closes, and the command query is cleared

## Exit Criteria For A Regression Pass

A happy-path pass is acceptable when:

- Every scenario in the selected group can be completed.
- The active vault, selected document, selected workspace, and route do not drift
  unexpectedly.
- No user-facing action loses already-loaded Reader, Search, Compare, Ask,
  annotation, bookmark, or session state unless the scenario explicitly changes
  it.
- View-only files remain read-only and excluded from text-context features.
- Any skipped scenario is recorded with the reason, such as missing fixture file,
  missing local agent stub, or not yet automated.
