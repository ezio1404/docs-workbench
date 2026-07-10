# Compare Basket — Picker Mechanism Decision (2026-06-30)

> **RESOLVED 2026-06-30 — built Option A** (per the standing "use recommended
> approach" directive). Basket of path chips + inline "Add files" tree popover,
> as an override layer over the dormant folder model. See NEXT.md P-d for the
> landed summary. **Correction to this doc:** the "Unchanged / No backend change"
> claims below were **wrong** — `compare_selected` enforced same-name + sibling-
> folder via `validate_sibling_selection` (with tests). Implementing agreed D3,
> that validator was deleted and replaced with a minimal ≥2 + distinct-paths
> guard, and 4 tests were flipped. **Options B (search-to-add) and D (open-tabs
> seed) are still open as fast-follows** on the same basket model — pick them
> later if you want them.

**Status:** ~~open — needs your pick before I build P-d.~~ resolved (Option A).
**Scope:** the *one* genuine fork inside P-d (Compare file-first basket, D3 ·
agreed). Everything else about P-d is already decided; this doc only asks **how
the user adds arbitrary files to the basket.**

---

## Why this is a decision and not a default

The hard part of P-d is already free. The Compare **engine and request path
already take an arbitrary list of paths** — `handleCompare` calls
`compareSelected(vaultId, selectedCompareDocs.map(d => d.path), …)`
(`useCompareInteractions.ts:59`), and `CompareResultContent` already renders N
panes from `result.panes`. Neither changes.

What's folder-gated is purely **how `selectedCompareDocs` gets populated** today:
`selectedSources` (folders) × `selectedFiles` (one file per folder) × `baseSource`
(`ComparePage.tsx:72`, `CompareProvider`). That's the UI framing the discussion
flagged as "drops Compare to zero on real vaults" (PAGE-VALUE §2).

So P-d = replace the folder selection block with a **basket of arbitrary paths**.
The only open question is the **picker affordance** that fills the basket — and
because you've got strong product opinions on Compare ("multiple books open on a
desk"), I'm not picking it blind.

**Unchanged by all options:** `compareSelected` API, `CompareResultContent`
panes, `Compare same filename` / `Compare versions` buttons (they become
auto-fillers that *prefill* the basket), sync-scroll defaulting **off**.

---

## Options

### A — Reuse the file tree (recommended)
Basket = a row of removable path chips. An **"Add files"** button opens the
existing `DocumentTree`/explorer; clicking a file toggles it into the basket.

- **Reuses:** `DocumentTree.tsx` (already renders the vault tree with click
  handlers) — near-zero new UI.
- **Feels like:** pulling books off a shelf onto the desk. Spatial, matches the
  study-desk vision.
- **Cost:** low-med. Rewrite the selection block + swap provider state
  `selectedSources/selectedFiles` → `selectedPaths: string[]`.
- **Weak spot:** a deep tree is slower to pick from than search on a 5k-file vault.

### B — Search-to-add
Basket chips, but the "Add files" affordance is a **search box** (reuse the FTS
search) → click a result to add it.

- **Reuses:** the search endpoint + result list.
- **Feels like:** intent-driven; scales to huge vaults where a tree is unwieldy.
- **Cost:** med — needs an inline search-and-add widget.
- **Weak spot:** less "spatial"; you have to know what to search for.

### C — Widen the per-pane dropdowns (laziest, smallest diff)
Keep today's N panes, but each pane's `<select>` lists **every** vault document
instead of only its folder's files. Drop the folder chips; "panes" become "slots."

- **Reuses:** the entire existing page layout almost unchanged.
- **Cost:** lowest — change `documentsBySource[source]` → all docs, remove the
  folder-chip gating.
- **Weak spot:** a flat `<select>` of thousands of files is miserable; doesn't
  really deliver "basket," just unblocks the same-filename gate. A stopgap, not
  the vision.

### D — Compare current Reader tabs
An **"Compare open tabs"** action that seeds the basket from whatever's open in
the Reader; plus manual add (via A or B) on top.

- **Reuses:** the Reader's open-tab list + existing `startCompareFromReader`
  handoff seam.
- **Feels like:** "I'm reading these three, line them up." Strong for the
  read-then-compare flow.
- **Cost:** low as an *add-on*, but it's not a complete picker on its own — it
  still needs A or B for files you haven't opened.

---

## Recommendation

**A now, B as a fast-follow.** A reuses the existing tree (lazy), gives the
spatial desk feel you described, and the basket-chip + `selectedPaths` model it
introduces is exactly what B and D plug into later — no rework. D is a cheap
bonus button once A's basket exists. C only unblocks the gate without delivering
the desk, so I'd skip it unless you want the absolute minimum tonight.

**If you just say "go," I build A.** Say "C" if you want the one-hour stopgap
instead, or "A+D" to include the open-tabs seed.

---

## What I'll touch when you pick (A)

- `CompareProvider.tsx` — selection state `selectedSources`/`selectedFiles`/
  `baseSource` → `selectedPaths: string[]` (+ keep auto-fillers writing into it).
- `ComparePage.tsx` — replace the folder-chip + per-folder-dropdown block with
  basket chips + an "Add files" tree popover; retitle "Compare siblings".
- `useCompareInteractions.ts` — `handleCompare` already sends the path list;
  same-filename/versions handlers stay, just prefill the basket.
- No backend change. No new dependency.
</content>
</invoke>
