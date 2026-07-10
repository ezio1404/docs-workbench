# Closeout — Ask citation "Open in Reader" nav fix + heading jump

Date: 2026-07-02 · Status: done, verified in-browser
Workstream: QA pass bug #2 (2026-07-01 QA closeout) + NEXT.md item 1's last
remaining piece ("heading-scroll on jump").

## Scope / root cause

QA #2: clicking an Ask citation updated `?d=` but stayed on `/ask`. Instrumented
`history.pushState/replaceState` live: `openCitation` **did** push `/reader`,
but ~150 ms later — when the cited doc's fetch resolved — `useAskUrlOwnership`
(Ask route still mounted during the transition) saw the new `activeDocument`
and `navigate({search, replace:true})`-ed the URL **back to `/ask`**. That's why
it "worked" only when the cited doc was already the active doc (no state change,
no rewrite). All four URL-ownership hooks had the same latent clobber.

Three fixes:

1. **Ownership write guard** — new `useRouteUrlWriteGuard(route)`: an ownership
   hook may only rewrite the URL while its route owns the committed pathname.
   Applied to all four hooks (reader/search/compare/ask). Kills the whole
   stale-route-rewrite class. (A `router.status !== "pending"` condition was
   tried and reverted — it read stuck-pending and blocked legit rewrites.)
2. **Handoffs navigate** — `activatePageFromHandoff` in `WorkspaceProvider` now
   also moves the router when the destination differs (a handoff is an explicit
   cross-page gesture). This closes the same nav gap for Search "Open result"
   (QA #8, confirmed live) and reader→search/ask handoffs. Plain `activatePage`
   deliberately left state-only (scan-restore calls it with a snapshot page).
3. **Heading jump (polish)** — `ctx.reader.onOpenTabAtHeading(path, slug)` seam:
   queues the citation's `heading_slug` on the pending-heading channel, then the
   existing consume-on-doc-arrival effect scrolls. Two hardenings were needed:
   `pendingUrlHeadingRef` is now `{slug, path?}` (path-scoped, so the slug isn't
   consumed against the *previous* doc while the target is still loading), and
   `scrollToHeading` retries over up to 30 frames (CM6 view/preview DOM mounts a
   few frames after the doc opens; `scrollToLine` returned false silently).

## Changed files

- `apps/web/src/features/url-state/useRouteUrlWriteGuard.ts` (new)
- `apps/web/src/features/url-state/use{Ask,Search,Compare,Reader}UrlOwnership.ts`
- `apps/web/src/features/workspace/WorkspaceProvider.tsx`
- `apps/web/src/features/workspace/useAppShellController.ts`
- `apps/web/src/features/marks/useMarkNavigation.ts`
- `apps/web/src/features/vault/useScanRestore.ts`
- `apps/web/src/routes/workspaceRouteContext.tsx`
- `apps/web/src/components/AskWorkspace.tsx`

## Verification

- Live browser (real dev servers, `ai_docs` vault, chrome-devtools CDP):
  - Ask citation → cold unopened doc: lands on
    `/reader?d=…HANDOFF-CLAUDE-2026-05-22.md&h=d-16-cross-document-annotation-graph`,
    CM6 scrolled to line 54, outline "Current section" correct.
    Screenshot: `apps/web/playwright/fix-ask-citation-open-in-reader.png`.
  - Ask citation → open-but-inactive doc: same, scrolled to `## Verification`.
    Screenshot: `apps/web/playwright/fix-ask-citation-jump.png`.
  - Search "Open result" from `/search`: now navigates to `/reader` with
    `d`/`q`/`sh` params (QA #8 symptom gone).
  - Reader ownership still writes `d=`/`h=` on tab switch + outline click;
    browser back/forward across ask→search→reader clean; zero console errors.
- `tsc --noEmit` exit 0; `pnpm run lint:lines` green. No BE changes.

## Source of truth

This closeout; QA report `2026-07-01-qa-user-verification-pass.md` (#2/#8 now
resolved — resolution section updated).

## Follow-on (same day): nav gap fully closed + locale wedge finding

- **`activatePage` now navigates by default** (`WorkspaceProvider`), closing the
  rest of [[fe-workspace-page-nav-gap]]: command-palette "Ask AI"/"Open Search",
  tree doc clicks from any route, `handleSearch`, marks jumps, `openReaderTab`.
  `useScanRestore` passes `{navigate: false}` — a mid-session rescan re-applies
  snapshot state without yanking the user off their page. `openCitation`'s
  explicit `navigate()` became redundant and was removed.
- **Verification wedge root-caused to the test browser, not the app**: headless
  chromium under a POSIX LANG reports `navigator.language = "en-US@posix"`, an
  invalid BCP-47 tag; `toLocaleDateString()` in `ReaderAboutPanel` then throws
  mid-render and kills the /reader route transition (router stuck `pending`,
  old route body kept). Launch verification chromium with
  `LANG=en_US.UTF-8 … --lang=en-US`. Both Intl call sites (`ReaderAboutPanel`,
  `SpreadsheetViewer`) got a try/catch ISO-date fallback so an exotic locale
  can degrade a label, never a navigation.
- Verified on fresh loads with valid locale: palette Ask AI `/reader→/ask` ✓,
  palette Open Search `/ask→/search` ✓, tree doc click `/search→/reader?d&h` ✓,
  rescan on /ask stays on /ask ✓, citation → `/reader?d=…&h=verification` with
  body rendered ✓, router `idle` + `/reader:success` after the previously
  wedging sequence ✓.

## Remaining risk

- `scrollToHeading` retry caps at ~30 frames; a doc whose editor takes >0.5 s to
  mount would still land un-scrolled (silent, same as before).
- Other `toLocale*` call sites (`ReaderStatusBar` counts, AI usage labels) are
  untouched — only the two date sites provably wedged; harden the rest only if a
  real environment ever hits them.
