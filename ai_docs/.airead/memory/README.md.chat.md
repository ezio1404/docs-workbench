---
doc: README.md
doc_sha: "ad90e7fba5b7a3ae8f1eda455b6204136b5cb5503771589fcbeddef63877b8bb"
created: 2026-07-01T06:32:25Z
memory_schema: airead.v1
---

## 2026-07-01 06:32 - cc - current-section: Whole file

**User:** What is the compare basket feature and how does it work?

**Claude Code:** ## Compare Basket — what it is

The **compare basket** is Docs Workbench's answer to a specific problem: the original Compare feature only let you compare files that shared a name across sibling folders (e.g. two `README.md`s in different folders). On a real vault, that same-name/sibling-folder rule meant Compare was usable almost never — most things worth comparing don't share a filename.

The basket removes that constraint. It's simply: **pick any N files (2–12), get them side-by-side as columns.** No naming coincidence required.

> Note: I'm answering this from the actual repo docs (the decision note and closeout for this feature), not from the README.md that was scoped into this Ask context — README.md is about `ai_docs/` note-taking conventions, not product features, so it doesn't cover Compare at all. Wanted to flag that I stepped outside the stated "Included Files" to actually answer your question.

## How it works

**Backend — contract relaxed, not rewritten.**
`vault.compare_selected` used to enforce a `validate_sibling_selection` check. That check was deleted outright and replaced with a minimal guard: at least 2 files, all distinct paths, still capped at 12, still text-only via `safe_path`. The sibling/version-based auto-discovery flows (`compare_siblings`, `compare_versions`) were left alone — they still do their own thing for the "find related files automatically" use case.

**Frontend — an override layer, not a new model.**
This is the interesting design decision, and worth internalizing as a pattern: rather than rewrite Compare's whole selection model (which the author estimated would've touched ~11 files — persistence schema, AI-title, reader-focus, restore, etc.), they added a new field, `selectedComparePaths: string[]`, to `CompareProvider`:

- When this array is **non-empty**, it's authoritative — index 0 is the "base" file, order matters.
- When it's **empty**, the old folder-based selection model still drives things (auto-seeded comparisons, reader-to-compare handoffs).

`selectedCompareDocs` and a new `compareBasketReadiness` derivation read the basket first and fall back to the folder model otherwise. Successful compares also mirror their result panes back into the basket, so auto-filled comparisons "graduate" into basket-editable ones.

**UI.**
Folder chips + per-folder dropdowns were replaced with removable path chips (click to set as Base, reorder, or ×-remove), plus an "Add files" popover that reuses the existing file-tree components (`TreeItems`/`buildTree`) rather than building a new picker.

**Restore.**
Reloading a Compare URL rebuilds the basket from the `f` query param list (the ordered path list) rather than from the localStorage snapshot — that's the one source that can actually represent "two files, same folder, different names," which the old folder+filename model couldn't reconstruct.

## The pattern worth noting

This is a good example of the "override layer" trick for de-risking a feature change: instead of replacing a model everywhere it's threaded through the app, add a new model that takes precedence *only when populated*, and let the old model keep working as the fallback path for everything you didn't touch. It cost some ongoing debt — there's a `ponytail:` comment in `CompareProvider.tsx` marking "two models coexist, collapse once folder chips are fully retired" — but it turned an ~11-file rewrite into a 5-file frontend change plus one backend relax.

**Next step if you want to go deeper:** the closeout lists two deferred fast-follows on the same basket model — "search-to-add" (Option B) and "seed the basket from open reader tabs" (Option D). Either would be a good next slice to pick up since the basket plumbing is already in place for them.
