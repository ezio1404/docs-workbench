# Rapid file switching closeout

Date: 2026-12-27 (Asia/Manila)
Status: Complete, on branch `perf/rapid-switch`. Verified on WSL2; not yet on native Windows.

## Scope

The owner reported that clicking files 1-2-3-4-5 again and again (about 10 clicks a second) left the page
behind the clicks, while ZenNotes did not. This session measured both, fixed the lag, and fixed a loss of
unsaved edits found on the way. A session that closed mid-benchmark was resumed from its stash.

Cause of the lag: every click ran a full open, one after the other. When an open took longer than the gap
between clicks, the clicks queued up and the screen replayed them.

## Changed files

| File | What |
|---|---|
| `apps/web/src/features/reader/useLatestOpenPerFrame.ts` | New. The tree highlight moves at once; at most one document opens per frame, the latest. Overtaken opens are never rendered |
| `apps/web/src/features/workspace/useAppShellController.ts` | Uses it for every document open |
| `apps/web/src/features/editor/EditableDocumentBody.tsx` | Preview no longer builds a hidden editor or fetches the file a second time. The editor starts on the first Editor/Split use and then stays mounted |
| `apps/web/src/features/editor/EditorProvider.tsx`, `EditorPane.tsx` | Unsaved text is kept when a file switch destroys the editor view. This bug was there before |
| `apps/api/docs_workbench_api/main.py` | `/api/read` writes the recents file after the response is sent |
| `tools/reader-rapid-switch-cdp-measure.cjs` | New measurement; also drives ZenNotes (`--app zn`) |

## Results

Built app, five heavy documents. "Settle" is last click to the right file on screen, in ms.

| Case | Before | After |
|---|---|---|
| Normal CPU, Preview, 30 ms burst: clicks shown before the next | 3/20 | 18/20 |
| CPU slowed 4x, Preview, 30 ms burst: settle | 1449 | 194 |
| CPU slowed 4x, Editor, 30 ms burst: settle (two runs each) | 1362-1594 | 103-285 |
| CPU slowed 4x, Preview, first pass at 10 clicks/s: settle | 760 | 276-329 |
| Normal CPU, 10 clicks/s: clicks kept up | 20/20 | 20/20 |

- Warm 10 clicks/s in Editor mode at 4x is too noisy to call: p50 was 92-295 before and 119-188 after.
- ZenNotes' web build on the same files, normal CPU, 30 ms burst: settle 1196 ms. Its desktop app was not measured.

## Verification

- API tests: 516 passed. Type check, web build, line limit and prefetch policy checks pass.
- Browser run on a copy of the vault, old build against new: provisional tab, double-click pin, edit then
  Preview and back, edit then another file and back, edit typed right before a switch, Save, Ctrl+S on
  another file, Split. The new build passes all nine; the old build loses the edit in two.

## Remaining

- Measure on native Windows. The recents change targets NTFS and has no Windows number yet.
- The dev build was measured only before the last edits.
- Unsaved text still lives in memory only: a reload asks first, a crash loses it.
- `NEXT.md` and `ROADMAP.md` are unchanged at the owner's request. This covers the "reading skips the
  editor" half of N3; "no body unmount on switch" is still open.
