# File-switch fixes after the Windows latency audit

Date: 2026-12-24
Status: Done in the working tree. Covers NEXT N3 (fast path steps 1 and 4).
Follows: [2026-12-23 audit](2026-12-23-windows-native-switch-latency-audit.md).
This note is also the closeout for the two sessions that did the work.

## Scope

The owner reported that clicking down a list of about 35 files makes the content
and the tree highlight fall behind, and asked for ZenNotes-class switch latency.
The audit's findings 1, 2, 4, 5 and 6 are fixed here. The launcher (N2, audit
finding 8) is not changed.

## What changed

- **Editor.** One CodeMirror view per pane. Switching documents swaps the
  view's state; each document's text, undo history, selection and scroll offset
  are parked on its session. Preview mode builds no editor and does not fetch
  the raw file.
- **Startup.** Editor tabs are no longer restored. The restore fetched every
  file opened before and kept nothing the reader does not load again.
- **Forced layouts removed** from the switch: selection check, scroll restore,
  tab-strip overflow check, active-tab scroll, outline follower.
- **Loading surface.** The previous document stays on screen while the next one
  loads. The surface takes over after 180 ms, or when nothing is open.
- **Preloading.** The editor's raw text is read on hover and at click time,
  next to the document read. The next and previous files are preloaded 60 ms
  after a document is shown, raw text included.
- **Recents.** `GET /api/read` no longer writes `recents.json`. The web client
  calls the new `POST /api/recents` once a document has been open for 1 s.

## Results

Native Windows, production build, headless Chrome 1600×950, real mouse input.
"Before" is a build of the code before these changes, served next to the new
build and run against the same API. Values are p50 in ms over 12 documents.

Click to content, Editor mode. Each range is the spread over four runs that
alternated between the two builds:

| Case | Before | After |
|---|---|---|
| Cold, no hover, file never opened before | 86–97 | 30–67 |
| Cold, no hover, file opened in an earlier session | 28–55 | 30–67 |
| 150 ms hover, then click | 28–45 | 20–32 |
| Re-open in the same session | 28–35 | 15–29 |
| After a reload | 29–57 | 32–80 |

The old build restored every editor tab at startup and fetched its text, so a
file opened in an earlier session was already loaded. The new build does not,
so its cold number is the same in both rows.

Click to content, Preview mode, one pair of runs: cold 24 → 18, hover then
click 25 → 16, re-open 21 → 13, after a reload 25 → 13.

The loading surface appeared on 0 of 12 cold clicks after, and on up to 12 of
12 before.

Clicking down the 35-file list at a fixed pace, Editor mode. p50 ms from the
click to the content; after the fixes the highlight lands in the same frame:

| Pace | Before | After |
|---|---|---|
| One click every 120 ms | 22–43 | 15–19 |
| One click every 250 ms | 23–32 | 16–22 |

API `GET /api/read`: 18.2 ms before, 5.7 ms after (p50, 60 documents).

## What the numbers do not show

- **Two Editor cases did not improve:** a click after a reload, and a cold
  click on a file opened in an earlier session. The old build was already fast
  there because it fetched every previously open file at startup.
- **Slow CPU (6× throttle), production build, a click every 250 ms.** No
  consistent change in content lag: about 120–780 ms after and 170–740 ms
  before, across runs. In the last series the highlight's p90 was 130–150 ms
  after and 260–290 ms before. One of three runs of the old build in that
  series gave no result within the script's 200 s limit; the cause was not
  investigated.
- **Slow CPU, dev build.** Every variant, old and new, was about 700 ms behind
  the click. The dev build is what the daily launchers run.
- **The owner's "lags indefinitely" was not reproduced** on this PC, before or
  after. Every run settled on the right file. The previous session saw 9 of 35
  clicks never shown on the throttled dev build once; that did not recur.
- Timings on this machine moved by half or more between runs, most of all right
  after a build. The conclusions above rest on runs alternated between builds on
  one server, not on single numbers.

## Tried and dropped

- **Rendering opens as a React transition** when clicks come within 400 ms. It
  made the highlight quicker and the content later on every build: 30–34 ms
  against 14–17 ms at normal speed. Removed.
- **A 200 ms pause before preloading neighbours.** A quick run down a list
  never found the next file loaded (31–41 ms against 16–19 ms). No pause at all
  added two React commits and about 10 ms to a cold open. 60 ms keeps both.
- **Writing `recents.json` after the response**, with `GET /api/read` still
  recording. Prefetched documents still entered Recents. Replaced by the
  explicit call.

## Changed files

- API: `main.py`, `models.py`, `recents.py`; tests `test_recents_pins.py`,
  `test_file_ops.py`, `test_vault_token_enforcement.py`.
- Editor: `EditorPane.tsx`, `EditorProvider.tsx`, `EditableDocumentBody.tsx`;
  new `editorExtensions.ts`, `editorConstants.ts`, `useWarmEditorReads.ts`.
- Reader: `useReaderLifecycle.ts`, `useReaderPrefetch.ts`, `useReaderScroll.ts`,
  `readerConstants.ts`, `ReaderPage.tsx`, `ReaderTabs.tsx`, `readerMarks.ts`;
  new `useRecordRecentDocument.ts`, `useDelayedFlag.ts`, `pageSelection.ts`.
- `lib/api.ts`, and `lib/generated/api-types.ts` regenerated from
  `app.openapi()`.
- `CHANGELOG.md`, `DECISIONS.md`, `NEXT.md`, `NOW.md`, `ROADMAP.md`.

## Verification

- `pnpm --dir apps/web run lint` (line caps and `tsc --noEmit`) and
  `pnpm --dir apps/web run build` pass.
- The six `smoke:prefetch` policy checks pass.
- API tests: 494 pass, 12 fail, 11 skipped. The same 12 failed before this work
  (symlink privilege, folder opener and CLI streaming on Windows).
- Editor behaviour in the browser on the production build: 20 of 22 scripted
  checks pass with no console errors. They cover the right text per file, an
  unsaved edit and undo history surviving a switch, scroll restore, Ctrl+S, and
  the Preview and Editor toggles. The two failures are faults in the script: it
  looks for the Split preview under the wrong selector, and it reads the first
  lines of an editor that is scrolled down, where CodeMirror keeps only the
  visible lines in the page. The text matched the file once scrolled to the top.
- Recents after the measurement runs held only documents that were clicked, plus
  the document open at startup.
- Not run: the behaviour script against the dev server on the final code, and
  any check inside the Electron shell.

## Source of truth

`NEXT.md` for the queue, `ROADMAP.md` §3.3 for the fast-path steps, this note
for the numbers. The measurement scripts are not in the repo.

## Remaining risk

- The switch harness is still not in `tools/`, and there is no `perf:switch`
  budget check (fast path step 10). A later change can undo these gains unseen.
- A document open for less than 1 s is not recorded in Recents, and `dw read`
  no longer records one. Nothing in the web app or the CLI reads
  `GET /api/recents` today.
- `file_ops.py` rewrites `recents.json` on move and delete without the write
  lock that `record_recent` takes.
- A preloaded raw-text read is used only for 3 s. After a longer pause the
  editor text is fetched again on click, unless the pointer hovered the row.
