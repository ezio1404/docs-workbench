# Closeout — Search preview-in-place pane (P-c)

Date: 2026-06-30
Workstream: page-value near-term ([[PAGE-VALUE-DISCUSSION-2026-06-28]], NEXT.md P-c).
Depends on: nothing — unblocked, existing FTS + read API only.

## Goal

Stop a search-result click from redirecting the user away (losing the result
list). Render the hit in a read-only side pane that reuses the Reader's markdown
rendering, scrolled to the matched heading. D6 · recommended.

## What shipped

- **`apps/web/src/components/SearchPreviewPane.tsx`** (new) — read-only preview.
  Loads the doc via `readDocument(vaultId, …)`, renders with the same
  `renderMarkdownWithMetadata` the Reader uses, scrolls to the matched heading
  (`headingFromSearchMatch` → `headingDomId`), sticky header with the path +
  "Open in Reader" + close. Pane is inert (in-doc link clicks `preventDefault`ed);
  view-only formats (pdf/docx) show a "use Open in Reader" note instead.
- **`SearchWorkspace.tsx`** — result **body** click now opens the preview
  (`setPreviewMatch`) instead of navigating; the ExternalLink "Open result"
  button keeps the full reader handoff. Active card gets a ring. New result set
  (search rerun / page change) clears the stale preview.

## Lazy / scope notes (ponytail)

- **No controller plumbing.** The pane pulls `vaultId` from `useVault()` and
  reads directly, so zero new props thread through `useAppShellController.ts`
  (which is at its 900-line cap — [[fe-route-page-separation]]). First attempt
  passed `loadDocument`/`vaultId` through the controller and tripped the line
  limit; self-supplying is shorter *and* keeps the god-controller from growing.
- **`assetsByPath: {}`** in the preview render context — vault-asset images fall
  back; "Open in Reader" is the full-fidelity path. Acceptable for a preview.
- **Out of scope:** "Open in Reader" inherits the pre-existing cross-route nav
  gap — the existing "Open result" button has the identical behavior from the
  `/search` route ([[fe-workspace-page-nav-gap]]). Not a regression; tracked
  separately.

## Verification

- `tsc --noEmit` green; `tools/check-web-file-lines.cjs` green (components ≤500,
  features ≤900).
- In-browser (chrome-devtools, real `ai_docs` vault, query "reader performance",
  112 hits): clicking a result renders the doc in-place, URL stays
  `/search?q=…`; sticky header reachable while scrolling; close restores the
  full-width list. Screenshots: `apps/web/playwright/pc-search-preview-pane.png`,
  `pc-search-preview-closed.png`.

## Remaining

- Heading-scroll fidelity is "scroll to section start" (no in-pane highlight of
  the exact match span — that needs the marks engine; skipped on purpose).
- The cross-route "Open in Reader" nav gap is the next thing that would make the
  pane's secondary action feel complete; it's the same fix P-a's Ask jump needs.
