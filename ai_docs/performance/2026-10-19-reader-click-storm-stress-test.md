# Reader Click-Storm Stress Test (before vs after the Zustand selection store)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Tool: `tools/reader-stress-click-cdp.cjs` (new)
Related: `ai_docs/closeouts/2026-10-19-zustand-reader-selection-store.md`

## Why

Single-click timing can't see what happens when a user clicks through many
files quickly: overlapping opens, slow responses landing late, the main
thread freezing, or the screen never finishing the last file. The owner
reported "it will hang/lag and the rendering is not completed".

## What the tool checks (per burst of N tree clicks)

| Check | Meaning | Pass rule |
|---|---|---|
| **hang** | Does the last-clicked file ever fully render (breadcrumb == last, no loading surface, H1 == file, body text present)? | Must settle within 15 s |
| **settle** | Time from the *last* click until fully rendered | ≤ budget (prod 1.5 s) |
| **max frame gap** | Longest freeze of the main thread during the burst and settle | ≤ budget (prod 250 ms) |
| **overwrite** | After the last file shows, does a stale earlier response replace it within 1.2 s? | None |
| **state** | Exactly one active tree row == last; URL `?d=` == last | Exact |
| **requests** | `/api` calls issued / cancelled / failed / still pending | No failures |

Intervals 0 / 16 / 50 / 150 ms between clicks:
- 0 is adversarial: every click in one task.
- 16 is one click per frame.
- Each interval runs **cold** (fresh page) and then **warm** (reversed order).

Run it:

```bash
./docs-workbench-preview          # or the dev server on :5173
# headless chromium with --remote-debugging-port=9222 (LANG=en_US.UTF-8)
node tools/reader-stress-click-cdp.cjs [--url http://127.0.0.1:5173] \
  [--vault /abs/path] [--clicks 20] [--mode preview] [--json]
```

Exit code 1 means a check failed.

## Results

20 clicks on the repo `ai_docs` (ext4); 15 clicks on the real `/mnt/c` vault.
`burst` = how long the browser took to accept all the clicks. When this is far
above clicks × interval, input is lagging.

### Dev build (what the daily launchers serve), Editor mode

| Scenario | Before: freeze / burst / settle | After: freeze / burst / settle |
|---|---|---|
| ext4, 0 ms, cold | **1,624 ms freeze** (FAIL) / 1,492 / 134 | 191 / 21 / 319 |
| ext4, 16 ms, cold | 302 / 1,902 / 285 | 178 / 854 / 224 |
| ext4, 50 ms, warm | 442 / 5,841 / 190 | 227 / 2,385 / 120 |
| ext4, 150 ms, cold | 605 / 7,528 / 403 | 308 / 4,643 / 315 |
| /mnt/c, 0 ms, warm | **994 ms freeze** / 912 / 85 | 201 / 24 / 180 |
| /mnt/c, 50 ms, warm | 445 / 3,768 / 159 | 199 / 1,726 / 173 |
| /mnt/c, 150 ms, cold | 313 / 4,026 / 376 | 287 / 3,354 / 254 |

### Production build (after only)

| Vault / mode | Max freeze | Settle range | Result |
|---|---|---|---|
| ext4, Editor | 27–54 ms | 40–160 ms | all pass, zero long tasks |
| ext4, Preview | 51–113 ms | 45–165 ms | all pass |
| /mnt/c, Editor | 38–65 ms | 44–160 ms | all pass |

Dev after, in Preview mode: all pass; freezes 144–399 ms; settle 136–356 ms.

## Findings

1. **The "hang" was real and is fixed.** On the old code, a fast click burst
   froze the page for **0.8–1.6 s in one block**: every click ran a
   synchronous `flushSync` re-render of the whole shell and the tree. After the
   change the same burst completes in ~20–25 ms, and the worst freeze is ~0.2 s
   (dev) or ~0.05 s (prod).
2. **Input lag roughly halved in dev.** For example, 20 clicks at 16 ms used to
   take 1.9–2.1 s to process; they now take 0.85–1.0 s.
3. **No stale overwrites and no stuck "loading" in any run** (48 scenarios
   after, 16 before):
   - the reader's latest-wins request handling holds;
   - superseded requests are cancelled (e.g. 18 of 29 in the instant burst);
   - nothing was left pending.
4. **"Rendering not completed" did not reproduce** in either build, either
   vault or either view mode. The tool does **not** yet verify asynchronous
   Mermaid diagram completion or annotation highlights; if the symptom was
   about those, it needs a dedicated check.
5. **Remaining lag is dev-build overhead plus the shell re-render.** Prod
   freezes are ≤ 65 ms (Editor) / ≤ 113 ms (Preview). Every click still
   re-renders the shell controller and `AppShellSourceColumn`, and intermediate
   files are rendered in full (`shown` ≈ number of clicks at 16–150 ms
   intervals). Next: Track A2/A3 (memo the source column; move tabs and active
   document into the store) and skipping intermediate renders while a burst is
   in progress.

## Caveats

- Headless Chromium on WSL2; synthetic events (pointerdown/up + click).
- The dev "before" was measured by temporarily restoring the four
  pre-change files from `1e47019` over the dev server; they were restored to
  `HEAD` afterwards.
- `/mnt/c` runs read the real vault. `.airead/recents.json` was backed up and
  restored byte-identical (sha256 b7c22da7…). Scan/index updates there are
  normal app behaviour.
