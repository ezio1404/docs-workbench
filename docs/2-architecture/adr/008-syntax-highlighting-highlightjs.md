# ADR-008: Syntax Highlighting via highlight.js in markdown-it + CodeMirror 6

**Date:** 2026-06-13
**Status:** Accepted (owner ratified 2026-06-13, see `DECISIONS.md`; shipped in the zennotes-polish track; status line corrected 2026-12-23)

---

## Context

The Reader emits monochrome `<pre><code>` blocks: `codeBlockHtml` in
`apps/web/src/lib/markdown/index.ts` HTML-escapes the source and wraps it with
Fold/Copy controls but applies no token colouring. Against ZenNotes this is the
single biggest visual gap — its code blocks are fully highlighted and recolour
with the active theme.

A highlighter must drop into markdown-it's `highlight` hook, recolour with the
Family × Mode × Variant themes from ADR-007, keep the existing Fold/Copy
buttons, and stay light enough for a local, dependency-conscious app. The CM6
editor (`features/editor/EditorPane.tsx`) also needs its highlighting to track
the app theme.

---

## Decision

Use **highlight.js** for Reader code blocks, wired into markdown-it's
`highlight` option in `lib/markdown/index.ts` while preserving the Fold/Copy
wrapper. Token colours are driven by **theme CSS variables** (the syntax vars in
the ADR-007 registry) so code recolours with `data-theme`/`data-variant` rather
than swapping a stylesheet per theme. The CM6 editor keeps using its native
Lezer/`@codemirror` highlight, themed from the same token variables so Reader
and Editor stay consistent.

Ratified 2026-06-13: **highlight.js over Shiki.**

---

## Reasons

- highlight.js ships official GitHub light/dark themes and drops into the
  existing markdown-it `highlight` hook with minimal code.
- It is markedly lighter than Shiki (no WASM/oniguruma, no bundled VS Code
  grammars) — appropriate for a local-first app already watching bundle size.
- Driving colours from CSS variables means one palette source feeds both the
  app chrome and code blocks, avoiding a second per-theme stylesheet to
  maintain.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Shiki | Higher fidelity (TextMate grammars, VS Code themes) but heavier (WASM + grammar payloads) and more build/runtime complexity than the polish gap warrants; recorded here as the upgrade path if fidelity is later wanted |
| Prism.js | Comparable to highlight.js but weaker default theme story for the GitHub look the owner wants |
| Keep monochrome blocks | Leaves the single biggest visual gap vs ZenNotes unaddressed |
| Server-side highlighting in the API | Couples rendering to the backend and breaks the client-only markdown pipeline for no benefit |

---

## Consequences

**Positive:**
- Colored code in Reader and Editor that recolours with the active theme; the
  biggest single visual win in the plan.
- One token source (ADR-007 registry) for chrome and code.

**Negative / Trade-offs:**
- A new runtime dependency (highlight.js) plus the languages it must register;
  keep the language set scoped to what vaults actually contain.
- Syntax token vars must be defined for every family/variant or code falls back
  to unstyled.

**Risks:**
- Bundle growth if the full highlight.js language pack is pulled in; mitigate by
  registering a curated language subset.
- If Shiki-level fidelity is later required, this is a swap behind the same
  `highlight` hook and token-variable contract (low switching cost).
