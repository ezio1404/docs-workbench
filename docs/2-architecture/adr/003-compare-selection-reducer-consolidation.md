# ADR-003: Compare Selection Reducer Consolidation

**Date:** 2026-05-18
**Status:** Accepted

Accepted by user instruction to proceed on 2026-05-18.

---

## Context

The Compare tab in `apps/web` keeps user selection in three primary pieces of
state — `selectedCompareSources`, `selectedCompareFiles`, `baseCompareSource` —
plus the derived `compareTargetName`. Today these are written from at least
five places: a context reducer in
`apps/web/src/features/compare/CompareProvider.tsx`, three imperative handlers
in `apps/web/src/app/AppShell.tsx`, and four `useEffect`s in the same file
(`AppShell.tsx:773-798`, `:800-806`, `:808-821`, `:823-830`).

The effects each own part of the same invariant — base ∈ sources, files ⊆
sources, target name matches selected files, selection ⊆ limit — and re-fire
on overlapping dependencies. The current shape produces user-visible bugs that
are documented in `ai_docs/refactors/2026-05-18-compare-state-consolidation-plan.md`:

- empty selection silently auto-refills
- target name freezes when filenames differ
- lowering the limit silently drops the base
- effect cascades flicker selection mid-render
- limit input clamps on every keystroke
- toggling off the base chip silently re-bases

Phase 1 of that plan applies targeted fixes without changing shape. Phase 2 —
the subject of this ADR — needs an architecture decision because it changes
where selection state lives, who is allowed to write it, and what the public
contract of `CompareProvider` looks like.

---

## Decision

Make the Compare reducer the single source of truth for all selection
invariants. Replace the effect cascade in `AppShell.tsx` with reducer actions
plus pure `useMemo` derivations.

**New reducer actions** (added to `compareReducer` in `CompareProvider.tsx`):

- `selection/sourceToggled` — add or remove a source; if removing the base,
  pick a new base atomically or flag the selection as `baseDropped` for the UI
  to confirm.
- `selection/baseChosen` — user explicitly picks a base; must already be in
  sources or the action is rejected.
- `selection/fileChosen` — user picks a file for a source; updates files map
  and, depending on policy, target name.
- `selection/limitChanged` — clamp sources to the new limit; if base was
  dropped, flag `baseDropped` instead of silently re-basing.
- `selection/targetNameChanged` — user-driven rename; reconciles files map.
- `selection/scanRefreshed` — scan results changed; prune sources/files to
  what is still available; only auto-fill when the previous selection is
  invalid, not when the user emptied it on purpose.
- `selection/restored` — restore from URL/storage; validates base ∈ sources
  before commit.

**Derived (not stored) values**, computed with `useMemo` in `AppShell.tsx`:

- `selectedCompareDocs` — from `selectedCompareSources`,
  `selectedCompareFiles`, and `compareDocumentsBySource`.
- `nameMismatch` — whether any selected file's name differs from
  `compareTargetName`.
- `readinessLabel` — replaces the current "Filenames differ" string with one
  derived label naming the offending folder.

**Effect removal.** The four effects at `AppShell.tsx:773-830` are deleted.
Their work is split between (a) reducer cases that run atomically on user
intent, and (b) `useMemo` derivations that never write state.

**Public contract.** `CompareProvider`'s context exports a small set of
`dispatchSelection*` callbacks in place of the current
`setSelectedCompareSources` / `setSelectedCompareFiles` /
`setBaseCompareSource` setters. The setters are removed; callers must use
actions so invariants cannot be partially applied.

---

## Reasons

- Selection state is a derived view of user intent, not a primary store.
  Centralizing it in the reducer eliminates the class of bugs where two
  effects race to enforce the same invariant.
- Reducer actions express user intent (`sourceToggled`) instead of state
  shape (`setSelectedCompareSources`). Intent is testable and refactor-safe;
  shape is not.
- `useMemo` derivations remove the "stale frame" problem from bugs 7 and 8 —
  if the value is computed during render, it cannot lag by a tick.
- Surfaces a clear seam to introduce a `baseDropped` flag, which is the
  alternative to silently re-basing for bugs 3 and 6.
- Keeps the change frontend-only and inside the existing Compare feature
  module; no API or backend contract moves.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Land Phase 1 only and stop | Phase 1 fixes the visible bugs but leaves four effects writing overlapping state. The next change in this area will re-introduce the same class of bug. |
| Move selection state to a Zustand or Jotai store | Adds a new dependency and a second pattern alongside the existing reducer. The reducer is already wired through context and persisted; the shape, not the technology, is the problem. |
| Keep effects, add a coordinating ref/guard | Solves bug 1 narrowly but does not address the cascade ordering. Future invariants still leak across effects. |
| Replace reducer with `useState` per field | Strictly worse: more independent setters, more places to write the same invariant. |
| Move pairing/readiness to backend | Out of scope; the bugs are selection bugs, not pairing bugs, and the pairing code in `apps/api/` is correct. |

---

## Consequences

**Positive:**
- One place to read and reason about Compare selection invariants.
- Effect cascade and its flicker disappear.
- Reducer actions are unit-testable without rendering `AppShell`.
- Restored URL/storage state is validated before commit, removing the
  one-frame stale state today.
- `baseDropped` flag lets the UI ask the user instead of silently re-basing.

**Negative / Trade-offs:**
- Public surface of `CompareProvider` changes; callers must migrate from
  setters to dispatch helpers. This is a breaking change inside the module
  but does not cross the API boundary.
- `useMemo` derivations recompute every render of `AppShell`; cheap today
  but worth measuring on very large selections.
- A new `baseDropped` UI affordance must be designed (chip warning,
  re-base prompt, or modal) before Phase 2 ships.

**Risks:**
- URL/storage restore paths share state with the reducer; the
  `selection/restored` action must remain idempotent so re-restores during
  navigation do not clobber a fresh user pick.
- If `selectedCompareDocs` is consumed outside `AppShell.tsx`, the move from
  state to memo changes referential stability; downstream `useEffect`
  dependencies may need adjustment.
- Test coverage for the existing effects is implicit (visual). Phase 2 should
  add focused reducer tests so the migration is not invisible to CI.

---

## Implementation Notes (non-binding)

- Land Phase 1 from `ai_docs/refactors/2026-05-18-compare-state-consolidation-plan.md` first.
  Phase 2 builds on the same files but is a separate PR.
- Suggested order: introduce new actions alongside existing setters → migrate
  callers one effect at a time → delete setters and effects in a final
  cleanup commit.
- Add a `__compare/selection` reducer test file under `apps/web/src/features/compare/`
  exercising each new action and the `baseDropped` paths.
- Update `docs/2-architecture/system-design.md` once Phase 2 ships so the
  Compare module description matches the new contract.
