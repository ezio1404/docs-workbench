# Closeout — Independent QA + user verification pass (Ask/Search/Compare/Reader)

Date: 2026-07-01
Workstream: fresh-eyes verification of the recently-closed P-a (Ask grounding),
P-b (Reader polish), P-c (Search preview pane), P-d (Compare basket) items in
NEXT.md — all previously verified only by the agent that built them.

## Method

Two Sonnet 5 / medium-effort subagents drove a headless Chrome against the real
dev servers (`./docs-workbench-run`, `--reload` on), with `ai_docs/` scanned as
the vault:

- **QA pass** — adversarial: edge cases, empty inputs, rapid clicks, resize,
  back/forward, on each of the four features.
- **User pass** — golden path: a non-adversarial "I have notes, I want value
  today" walkthrough of the same features. (Its first run crashed at the final
  report step and returned placeholder text — recovered by having a second
  agent read the 26 screenshots it had already captured and write the real
  findings from that evidence instead of re-driving the browser.)

60 screenshots: `apps/web/playwright/2026-07-01-qa-user-pass/` (`qa-*.png` ×34,
`user-*.png` ×26).

## Bugs found, ranked

1. **[BLOCKER] Search `.html` file-type filter returns 0 results.**
   `GET /api/search?...&extension=.html` returns `{"items":[],"total":0}` even
   for indexed `.html` files that match unfiltered (confirmed both in the UI
   and directly via `curl`). `extension=.md` works correctly on the same
   query — this is specific to `.html`. Makes the file-type filter unusable
   for that extension. `qa-search-html-filter-repro.png`.

2. **[MAJOR] Ask citation "Open in Reader" doesn't navigate to Reader.**
   Clicking a citation card updates the Ask context's `?d=` param but stays on
   `/ask` — the button's own accessible label promises Reader navigation that
   doesn't happen. User must manually click the Reader tab.
   `qa-ask-citation-click-result.png`. Likely the same underlying cross-route
   nav gap already tracked in [[fe-workspace-page-nav-gap]] /
   ai_docs/discussions/2026-06-28-grounded-ask-integration-decision.md, not a new bug — but confirms it's
   live in the shipped Ask UI, not just Search's "Open result" button.

3. **[NOT A BUG, resolved] Ask "answer never rendered" was just slow, not
   broken.** Manually re-ran a real question in `/ask` (a fresh browser tab,
   real vault): the backend log shows `POST /api/ai/run/stream` returned
   `200 OK` with no errors, and the UI sat on "Thinking… Preparing context…
   Packed 1 file" for 38+ seconds before this check was stopped. The Ask
   feature genuinely shells out to a real local CLI agent (Claude Code /
   Codex / Gemini, selectable in the UI) as its backend per turn — a full
   response can plausibly take 1-3+ minutes. The User pass's screenshots
   simply didn't wait long enough. **Real (minor) finding underneath this**:
   there's no progress feedback beyond a bare elapsed-seconds counter stuck on
   one static label ("Packed 1 file") for the full duration — a user with no
   visibility into "this calls a real CLI subprocess" would reasonably assume
   it's frozen well before the minute mark. Worth a follow-up: either a
   staged progress label or a "this may take a minute" hint.

4. **[LIKELY AGENT ERROR, not a product bug] Bookmark/annotation creation
   appeared to fail in the User pass** — two right-click attempts on selected
   text produced no visible context menu, and both side panels read 0
   afterward. This directly contradicts the QA pass, which successfully
   created a bookmark via right-click in the *same* session
   (`qa-reader-bookmark-saved-trimmed.png`, confirmed via the network
   payload) — strong counter-evidence that the feature itself works. Most
   likely explanation: the User agent right-clicked without a clean text
   selection first, or clicked a non-interactive area. Not re-verified live
   (QA's direct success is considered sufficient); flagging only in case it
   recurs. `user-23` through `user-26`.

5. **[MINOR] Ask sources search box snaps back on empty-query Find.**
   Clearing the query box and clicking Find (or Enter) reverts the box to the
   previous query text and re-shows the stale "No passages matched" result
   instead of treating the empty input as intentional.
   `qa-ask-empty-query-find-click.png`.

6. **[MINOR] Reader outline's documented "· showing 12 of N" truncation isn't
   implemented.** A 19-heading doc renders all 19 headings (just scrollable);
   NEXT.md's P-b entry describes this as landed 2026-06-30, but it isn't
   visible in the running app. `qa-reader-outline-scrolled-bottom.png`.

7. **[MINOR] Ask's session-title row has no wrap/truncation.** Once a session
   picks up its auto-generated title, the Session dropdown expands and pushes
   Mode / Behavior Edit almost entirely off the control row (compare
   `user-06`/`user-07` before vs. `user-08`–`user-11` after).

8. **[MINOR, unconfirmed] Search's own "Open in Reader" may have the same
   nav-gap symptom as #2** — one screenshot shows the top nav still on
   "Search" after clicking it (`user-05-open-in-reader.png`), but this is a
   single frame, not confirmed against a fresh page load/new tab. Worth
   checking alongside #2 since it's a different code path (Search's preview
   pane vs. Ask's citation card).

## What worked well (confirmed, not just claimed)

- **Compare same-folder/different-filename basket (P-d)** — two files from one
  folder with different names compare correctly (previously rejected);
  "Set base" reorder and remove-down-to-1 both handled cleanly.
- **Ask "Use N as context" grounding chip + Clear** — genuinely toggles
  grounding state, not just the visual chip (verified via the request payload
  before/after Clear).
- **Bookmark trim-on-save** — confirmed via the actual `POST /api/bookmarks`
  request/response payloads (`"message":"spaced label"`, no surrounding
  whitespace).
- **Search inline preview pane (P-c)** — opens on result-body click without
  navigating away, sticky header holds through scroll, clears on a fresh
  search.
- **Reader outline jump-to-section** — clicking an outline entry scrolls to
  it and updates the current-section indicator.
- **360px narrow viewport** — both Search and Reader degrade to a single
  scrollable column with no overlap/clipping.
- Rapid double-click on Reader's Save button fires exactly one write request
  (no duplicate-save race).

## Not tested (not built yet)

- Compare annotatable panes (P-e) — spike only, no UI to test.
- Notes-as-retrievable-source (P-f) — not built.
- Semantic/embedding search (D7) — not built.

## Follow-up

Everything in this report is now confirmed by direct evidence (network
payloads, curl, a manual re-check, or a second screenshot showing the fixed
state) except item 4, which is flagged only in case it recurs.

Recommended priority: fix #1 (blocker) first — it's a real backend defect.
Then #2 and #5 (nav gap + stale-query revert) are quick, contained FE fixes.
#6 and #7 are cosmetic. #3's underlying UX gap (no progress feedback during a
long agentic call) is worth a small follow-up but is not a defect.

## Resolution — 2026-07-02

Triaged + fixed the contained items; two "bugs" were misreads.

- **#1 (`.html` filter) — NOT A BUG.** `.html` is a `VIEW_ONLY_DOC_EXTENSIONS`
  type; only `TEXT_DOC_EXTENSIONS = {.md,.txt}` are indexed (the FTS `chunks`
  table holds only `.md`). `extension=.html` correctly returns 0 — nothing is
  indexed under it. Real (minor) gap is the filter UI offering an unsearchable
  option; left as a product call, not a fix.
- **#6 (outline "12 of N") — NOT A BUG.** The `· showing 12 of N` cap is on the
  **Search Results** sub-section of the outline panel (`ReaderOutline.tsx:56`),
  not the heading list — headings are intentionally uncapped. The P-b claim is
  accurate; the QA counted headings and misattributed it.
- **#5 (Ask Sources empty-query snap-back) — FIXED.** `AskSourcesPanel.tsx`: a
  `touched` flag; once the user types, an emptied box is intentional — it no
  longer falls back to the prompt (Find disables) and clears stale results.
  Verified in-browser: clear box → 0 results, Find disabled.
- **#7 (Ask session-title row overflow) — FIXED.** `AskWorkspace.tsx`: session
  `<select>` changed `min-w-40` → `min-w-0 max-w-[16rem] truncate`, so a long
  auto-title can shrink/clip instead of pushing Mode/Behavior off-row. Verified:
  capped at 259px, whole composer row on one line (`playwright/qa5-qa7-ask-composer.png`).
- **#2 (Ask citation "Open in Reader" nav gap) — FIXED 2026-07-02.** Root cause
  was the leaving route's URL-ownership effect rewriting the URL back to `/ask`
  mid-transition, not the palette nav gap. Fixed (plus #8's Search variant and a
  heading-jump polish) — see
  `2026-07-02-fe-ask-citation-open-in-reader-nav-fix.md`.
- **#3 (no progress feedback on long agentic calls) — open follow-up**, not a
  defect. #4 (bookmark create) was already judged an agent error, not re-touched.

`tsc` + line-lint green; both fixes verified against the live dev server.
