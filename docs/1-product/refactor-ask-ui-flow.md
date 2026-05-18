# Refactor: Ask UI Flow

Status: implemented — 2026-05-18
Scope: `apps/web/src/components/AskWorkspace.tsx` and related presentational
components only. No backend, routing, data model, file scanning, or AI
execution logic changes.

## Goal

Make the Ask screen feel calmer, more focused, and more chat-like while
preserving document-grounded context transparency.

## Out of Scope

- Reader, Compare, and Search workspaces.
- Backend behavior.
- New dependencies (unless absolutely necessary).
- Removal of existing features.

## Changes

### 1. Compact ContextSummary component

Replace repeated context text/chips with a single compact summary row.

Collapsed row shows:

- selected file name
- selected folder or scope
- memory state
- ask mode

Example:

> Using: Google Document AI Strategy…md · `__research` · Memory off · Quick summary

Add an expand/collapse control labeled **Details**.

Expanded details show:

- full selected file path
- folder path
- memory state
- current ask mode
- assistant behavior summary

Keep all current context data intact.

### 2. Simplify the Ask composer

- Composer is the main visual focus of the Ask page.
- Provider/model selector and **New session** button stay in the composer header.
- Ask-mode dropdown stays above the text area.
- Memory and assistant behavior controls stay, but as compact secondary controls.
- **Preview** and **Send** in the lower-right of the composer.
- **Send** remains the primary action.

### 3. Remove duplicate context messaging

- Drop repeated lines such as “Codex will answer using …” when the same
  information already appears in ContextSummary.
- Keep one concise context sentence only if needed.
- The same file path must not appear multiple times in the Ask panel.

### 4. Chat-style turns

Replace full-width dark teal prompt bars with a `ChatTurn` layout.

- User prompts → label **You**, content is the prompt text.
- Assistant responses → label is the current provider name (e.g. **Codex**,
  **Claude Code**), content is the existing response markdown.
- System/runtime messages (rate limits, exit codes, errors) → compact
  `SystemEvent` cards, visually distinct from assistant answers.
- Do not lose timestamps, exit codes, durations, or provider names if they
  already exist.

### 5. Visual hierarchy

- Reduce strong accent borders/backgrounds on non-primary elements.
- Reserve the main accent color for:
  - active Ask tab
  - Send button
  - selected document item
  - active mode/state
- Use neutral borders/backgrounds for metadata, context chips, and secondary
  controls.

### 6. Left sidebar in Ask mode

- Keep the document sidebar.
- Preserve selected-file highlighting.
- Add or improve a collapsed/narrow option **only if** an existing pattern
  already exists in Reader/Compare/Search.
- Long document titles get a tooltip or accessible full-title display.
- Do not remove file type badges.

### 7. Copy updates

| Before | After |
|---|---|
| Use selected file memory | Use memory from this file |
| Selected file memory off | File memory off |
| Quick summary on this file only | Summarize selected file only |

Replace long file-path status text with concise user-facing language.

### 8. Accessibility and usability

- Preserve keyboard navigation.
- Accessible labels for icon-only buttons.
- Visible focus states.
- Works at common desktop widths.
- Do not make the composer or answer area harder to scroll.

## Acceptance Criteria

- Ask screen shows only one primary context summary by default.
- Text input is visually the main action area.
- User prompts and assistant answers display as chat turns, not full-width
  command banners.
- System errors and rate-limit messages are visually distinct from assistant
  responses.
- Existing Ask functionality still works: provider selection, new session,
  preview, send, memory toggle, assistant behavior editing, selected file
  context, folder context, and ask mode selection.
- No backend behavior changes.
- No loss of existing response content or metadata.

## Verification

- `pnpm --dir apps/web run lint` — passed.
- `pnpm run smoke` — passed; existing Vite large-chunk warning remains.
- HTTP health checks passed for `http://127.0.0.1:5173/` and
  `http://127.0.0.1:8787/docs`.
- Browser-level verification passed through cached Chromium CDP using
  `http://127.0.0.1:5173/?p=a&d=README.md`. Verified the Ask tab, compact
  `Using:` context row, expanded Details content, composer controls, empty
  message state, and absence of stale duplicate context copy. Screenshot:
  `/tmp/docs-workbench-ask-ui-cdp.png`.
- Playwright MCP still cannot launch because `chrome-for-testing` is not
  installed in this runtime; this is a browser-tooling issue, not an app
  availability issue.

## Open Questions (resolve during implementation)

1. Should `ContextSummary`, `ChatTurn`, and `SystemEvent` live as standalone
   components under `apps/web/src/components/` (or `components/ui/`), or stay
   inlined in `AskWorkspace`? Default: standalone if reused, inlined otherwise.
2. Is there an existing collapsed-sidebar pattern in Reader/Compare/Search to
   reuse? If not, skip change 6’s collapse option.
3. Does the current Ask data stream already distinguish system events
   (rate limits, exit codes, errors) from assistant turns, or must they be
   classified heuristically? The latter is riskier — flag before committing
   to a treatment.
