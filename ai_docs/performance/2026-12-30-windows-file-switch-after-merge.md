# File switching on native Windows after the N3 merge

Date: 2026-12-30
Status: Measured. These are today's numbers for any comparison with a rewrite.

## Method

- Native Windows, NTFS: Python 3.13 from a portable `uv`, the built page on one
  port (`web_app:app`), headless Edge, AMD Ryzen 7 5800X3D.
- Code: `main` at `b93d12d` plus the 2026-12-30 fixes.
- 12 documents from `ai_docs/`, 3 to 63 KB, in a flat folder. Real mouse input
  from `tools/reader-rapid-switch-cdp-measure.cjs`. Two runs per mode, one after
  another, each with a new browser profile and state folder.
- Time runs from the click to the frame that shows the file.

## Results (ms; two runs)

| Case | Editor p50 | Editor p90 | Preview p50 | Preview p90 |
|---|---|---|---|---|
| First open, one click a second | 49, 38 | 53, 52 | 36, 37 | 50, 45 |
| Re-open, one click a second | 15, 25 | 17, 31 | 27, 19 | 32, 33 |
| First open, 10 clicks a second | 23, 26 | 28, 47 | 23, 20 | 38, 34 |
| Re-open, 10 clicks a second | 16, 17 | 20, 24 | 22, 23 | 31, 32 |

Every click at one and at 10 a second was on screen before the next one. In a
burst 30 ms apart, 18 to 24 of 24 were, and the last file settled in 17 to 48 ms.

## Limits

- Not a before-and-after. The 2026-12-23 audit's 89 ms and 24 ms used other files
  and another script, so the difference is not only the fixes.
- Runs differ by up to 10 ms at p50. Treat smaller differences as noise.
- Edge loads synced extensions into a new profile. With them on, p90 roughly
  doubled in some cases, so those runs were dropped. Use `--disable-extensions`.
- The desktop shell and a slowed CPU were not measured.
