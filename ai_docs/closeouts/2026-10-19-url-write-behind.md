# Closeout — URL as a write-behind mirror (Track A4, first slice)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/zustand-unified-renderer/README.md`

## Question (owner)

"Improve the URL params, avoid them at any cost? What is better for
performance, and how can Zustand help?"

## Measured first (dev, Editor mode, same session, 2 interleaved runs, load ≈ 1)

| | URL write on click | URL write disabled | Cost |
|---|---|---|---|
| First open | 174–196 ms | 158–159 ms | ~15–40 ms |
| Re-open | 147–151 ms | 133–138 ms | ~10–15 ms |
| Tab switch | 104–105 ms | 97–99 ms | ~5 ms |

The URL was ~10% of a click, not the bottleneck. Removing it would cost deep
links, restore on refresh and Back. Decision: keep the URL and take it off the
click path.

## What changed

- `useReaderUrlOwnership`: the write is debounced 300 ms (the effect cleanup
  cancels a pending write on each change and on route leave). A burst of clicks
  or a scroll through many sections becomes one router navigation after things
  settle. State is owned by the stores/providers; the URL only mirrors it.
- `tools/reader-prefetch-hit-rate-policy-check.cjs`: tokens updated for the A1
  tree-row rename (`node.path` → `path`). It was already failing at HEAD;
  hover/focus prefetch is still wired.

## Verification

- Same-session A/B, immediate vs debounced (medians): first open
  **190–196 → 162–163 ms**, re-open **149–155 → 131–133 ms**, tab
  **109–114 → 94–112 ms**. This matches "URL disabled", so the URL is now
  free on the click path.
- Stress tool, Editor mode: all 8 scenarios pass; the URL equals the last click
  after settle.
- Behaviour: the URL updates ~300 ms after a click or outline jump; reload
  restores the doc, heading and outline highlight. All 5 `tools/*policy-check.cjs`
  pass. `pnpm run lint` and `vite build` pass.

## Not done / options

- Back/forward still use `replace` (unchanged behaviour). Pushing on file switch
  so Back walks documents is a product choice for the owner.
- A pure `store.subscribe` → `history.replaceState` writer (no router at all)
  would also drop the router match/loader after settle. It is not worth it now
  (that work is already off the click path) and it risks router/history drift.
- Cosmetic route cleanup (`/read/<path>#heading`, dropping `p=`) from the
  2026-10-18 discussion stays optional.
