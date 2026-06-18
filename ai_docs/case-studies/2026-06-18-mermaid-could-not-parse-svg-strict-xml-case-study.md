---
title: Mermaid "Could Not Parse Mermaid SVG" — Strict image/svg+xml vs Mermaid's HTML Output Case Study
date: 2026-06-18
status: implemented
tags:
  - docs-workbench
  - case-study
  - reader
  - editor-preview
  - mermaid
  - diagram
  - svg
  - domparser
  - xml
related:
  - "[[2026-06-17-mermaid-code-to-diagram-toggle-shift-case-study]]"
  - "[[2026-06-16-mermaid-diagram-scroll-jump-case-study]]"
  - "[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]"
  - "../../apps/web/src/features/reader/useDiagramRendering.ts"
---

# Mermaid "Could Not Parse Mermaid SVG" — Strict image/svg+xml vs Mermaid's HTML Output Case Study

## Summary

A reader doc (`docs/reviews/2026-06-18-backend-pipeline-review.md`, heading
*Architecture at a Glance*) showed the inline error **"Could not parse Mermaid
SVG."** instead of its flowchart. Mermaid rendered the diagram fine — the failure
was downstream, in how the app re-parses Mermaid's output before sanitizing and
mounting it.

Root cause: `parseMermaidSvg` in `useDiagramRendering.ts` parsed the rendered SVG
string with the **strict `image/svg+xml`** DOMParser. Even with
`flowchart: { htmlLabels: false }`, Mermaid emits HTML inside a `<foreignObject>`
that is invalid as standalone XML in two common situations, so the strict parse
returned a `<parsererror>`, `parseMermaidSvg` returned `null`, and
`sanitizedMermaidDiagram` threw "Could not parse Mermaid SVG."

Fix: keep the strict XML parse as the primary path (exact, zero-regression for
every diagram that already worked) and add a fallback to the tolerant
`text/html` parser, which handles foreign SVG/HTML content and still preserves
camelCase attributes like `viewBox`. One function, one file.

## Background

Same diagram subsystem as the three prior Mermaid case studies
([[2026-06-17-mermaid-code-to-diagram-toggle-shift-case-study]],
[[2026-06-16-mermaid-diagram-scroll-jump-case-study]],
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]) — but a
different failure class. Those were layout/lifecycle bugs (scroll re-commits,
toggle re-renders) on diagrams that *did* render. This one is a **parse failure**:
the diagram never mounted at all for certain Mermaid source.

The pipeline is: `mermaid.render()` → SVG string → `parseMermaidSvg()` (re-parse
to a live `SVGSVGElement`) → `stripUnsafeSvgContent()` (sanitize) → `XMLSerializer`
→ inject into `[data-diagram-output]`. The re-parse step exists so the sanitizer
can walk a real DOM. It was using XML-strict parsing on output that is not strict
XML.

## Root Cause

`mermaid.render()` returns markup intended to live **inside an HTML document**,
not as a standalone XML file. With `htmlLabels: false` Mermaid still wraps node
labels in `<foreignObject>` containing xhtml, and two label constructs make that
fragment invalid under `image/svg+xml`:

| Label construct | Strict `image/svg+xml` result |
|---|---|
| `<br/>` or `<br>` (line break in a node label) | `error … Unexpected closing tag: {http://www.w3.org/1999/xhtml}p` |
| `&nbsp;` (or any HTML named entity) | `error … Unexpected entity: nbsp` |

XML only predefines five entities (`&amp; &lt; &gt; &quot; &apos;`), so `&nbsp;`
is undefined; and the `<br>` inside the xhtml `<p>` is unbalanced under XML, so the
following `</p>` is reported as a mismatched close. An *Architecture at a Glance*
flowchart almost always uses `<br/>` line breaks in node labels — the reliable
trigger here.

Old code (`apps/web/src/features/reader/useDiagramRendering.ts`):

```ts
function parseMermaidSvg(svg: string) {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (parsed.querySelector("parsererror")) return null;   // <- returns null here
  const root = parsed.documentElement;
  if (root instanceof SVGSVGElement) return root;
  const nestedSvg = parsed.querySelector("svg");
  return nestedSvg instanceof SVGSVGElement ? nestedSvg : null;
}
```

`null` → `sanitizedMermaidDiagram` throws `new Error("Could not parse Mermaid SVG.")`
→ surfaced as the inline diagram error.

## Fix

`parseMermaidSvg` now falls back to the HTML parser when the strict XML parse
fails. The strict path stays first so already-working diagrams are byte-for-byte
unchanged:

```ts
function parseMermaidSvg(svg: string) {
  const xml = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (!xml.querySelector("parsererror")) {
    const root = xml.documentElement;
    if (root instanceof SVGSVGElement) return root;
    const nestedSvg = xml.querySelector("svg");
    if (nestedSvg instanceof SVGSVGElement) return nestedSvg;
  }
  const html = new DOMParser().parseFromString(svg, "text/html");
  const fromHtml = html.querySelector("svg");
  return fromHtml instanceof SVGSVGElement ? fromHtml : null;
}
```

Why `text/html` is safe here:
- The browser's HTML parser handles inline SVG as *foreign content* with defined
  adjustment tables, so camelCase attributes (`viewBox`, `preserveAspectRatio`,
  …) and SVG element names survive — verified `viewBox` is preserved and the
  element is a real `SVGSVGElement`.
- It tolerates `<br>`, `&nbsp;`, and unbalanced xhtml exactly as a normal page
  would, which is the environment Mermaid output was designed for.
- `stripUnsafeSvgContent` still runs afterward on the parsed element, so the
  sanitization guarantees are unchanged regardless of which parser produced it.

The error message is now reachable only when **both** parsers fail to yield an
`SVGSVGElement` — a genuinely malformed render rather than ordinary `<br/>`/entity
output.

## Verification

- `cd apps/web && npx tsc --noEmit` — clean (exit 0). `npm run lint`
  (`lint:lines` + `tsc --noEmit`) — clean.
- **Independent browser reproduction** (subagent, headless Chromium on :9222 via
  chrome-devtools, against the app's own bundled Mermaid). Rendered three sources
  and parsed each with both the old (strict-only) and new (strict→html) logic:

  | Case | Old strict-only | New strict→html | Path taken |
  |---|---|---|---|
  | `A["Line one<br/>Line two"]` | FAIL `Unexpected closing tag …{xhtml}p` | OK, real `SVGSVGElement`, round-trips | html-fallback |
  | `A["a&nbsp;b"]` | FAIL `Unexpected entity: nbsp` | OK, round-trips | html-fallback |
  | subgraph w/ `<br/>` + `&nbsp;` mix | FAIL `Unexpected closing tag …{xhtml}p` | OK, 10 paths, round-trips | html-fallback |
  | `A[Start] --> B[End]` (sanity) | OK | OK | **strict-xml** (no regression) |

- End-to-end in-page through the real `parseMermaidSvg` + serialize/mount steps:
  all three problem cases produce a mounted `<svg>` with real path geometry; the
  plain diagram still takes the strict-XML branch.

## Remaining Risk / Follow-ups

- **No automated regression test.** The web app has no JS test runner (`test` =
  `tsc --noEmit`) and the logic depends on the browser's `DOMParser`, which isn't
  available in Node without jsdom. Adding vitest+jsdom for one function was judged
  over-engineering; the browser repro is the check. Add a real test if/when a JS
  test harness lands in `apps/web`.
- **HTML-parser edge cases.** Exotic SVG that the HTML foreign-content adjustment
  tables don't cover could parse differently than under XML. Mermaid output is
  constrained and the sanitizer runs after, so this is low risk; the strict path
  still runs first for everything that already worked.
- The fallback masks the underlying Mermaid quirk (it ignores `htmlLabels: false`
  for `<br/>`). Not worth chasing upstream — tolerant parsing is the right local
  contract for "render whatever Mermaid emits."

## Source Of Truth

`apps/web/src/features/reader/useDiagramRendering.ts` — `parseMermaidSvg`
(strict-XML-then-HTML fallback) and its caller `sanitizedMermaidDiagram`, plus
this case study. Complements the layout/lifecycle fixes in
[[2026-06-17-mermaid-code-to-diagram-toggle-shift-case-study]],
[[2026-06-16-mermaid-diagram-scroll-jump-case-study]], and
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]; this is the
parse-path fix those did not cover.
