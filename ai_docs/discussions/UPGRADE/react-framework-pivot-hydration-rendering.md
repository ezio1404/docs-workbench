# React Framework Pivot And Hydration Rendering

Date: 2026-05-18 (Asia/Manila)
Status: Discussion

## Context

The current `docs-workbench` frontend is a Vite + React + TypeScript app that
talks to a FastAPI backend. The backend remains the local filesystem authority
for scanning, reading, search, compare, annotations, bookmarks, file assets,
and local AI agent workflows.

The product question is whether the app should pivot from Vite + React toward a
framework such as Astro, Remix, React Router Framework Mode, TanStack Start, or
Next.js for hydration and rendering benefits.

Current repo evidence:

- `apps/web/package.json` defines Vite, React 19, Tailwind, PDF.js,
  docx-preview, SheetJS, and markdown-it as the frontend base.
- `apps/web/src/App.tsx` composes the app through client-side providers for
  theme, vault, workspace, reader, compare, search, reader cache, and marks.
- `apps/web/src/app/AppShell.tsx` owns the highly interactive workbench shell:
  reader tabs, scan controls, source navigation, search, compare, Ask, marks,
  bookmarks, file opening, and local persistence.
- `docs/2-architecture/system-design.md` defines the architecture as React +
  Vite frontend over a FastAPI local filesystem backend.
- `docs/1-product/ai-docs-reader-docusaurus-prd.md` asks for a
  Docusaurus-like local reader experience, not necessarily a Docusaurus or
  static-site implementation.

## Current Recommendation

Do not pivot the primary app to Astro right now.

The better near-term path is:

```text
Vite + React
+ React Router inside the current app
+ route-level lazy loading
+ targeted bundle and hydration-cost reduction
```

If the app later needs a full React framework, evaluate React Router Framework
Mode before a classic Remix migration. Remix's current React framework path has
largely moved into React Router v7 framework mode.

## Product Lens

The user value is a fast local documentation workbench with reliable reader,
compare, search, and Ask workflows. Most of the screen is interactive and
stateful. The main product risk is not lack of SSR. The main risk is making the
already-complex workspace harder to maintain by splitting state across an
ill-fitting framework boundary.

Success criteria for any pivot:

- Preserve local-first FastAPI filesystem boundaries.
- Preserve current Reader, Compare, Search, and Ask behavior.
- Preserve compact URL state and local workspace persistence.
- Reduce initial JavaScript or improve maintainability enough to justify the
  migration cost.
- Avoid turning the workbench into a static docs publisher unless that becomes
  an explicit product goal.

## Technical Lens

| Option | Fit | Hydration/rendering value | Estimated work |
|---|---:|---:|---:|
| Stay Vite + React, improve splitting | Best | No SSR hydration, but the biggest practical win for this app | 2-5 days |
| Add React Router inside Vite | Strong | Better route ownership and code splitting without server migration | 2-4 days |
| React Router Framework Mode | Good later | SSR, route modules, route loaders, actions, and route code splitting | 1-3 weeks |
| Astro | Weak for the main app | Islands hydration helps static pages, but this app is mostly one connected workspace | 2-6 weeks |
| TanStack Router / TanStack Start | Good but higher churn | Typed routing and search params; Start adds selective SSR | 1-4 weeks |
| Next.js | Heavy for this local app | Server Components and SSR, but adds a larger Node framework boundary | 3-6+ weeks |
| Docusaurus / Nextra | Good for export or published docs | Static docs-site rendering, not a dynamic local workbench | 1-3 weeks |

## Astro Fit

Astro is excellent when most of the page is static HTML and a few components
need selective hydration. That does not match the current workbench shape.

If `docs-workbench` mounted the existing React app inside Astro with
`client:load`, most practical benefits disappear because the whole app still
hydrates as one React application. If the app were split into many Astro
islands, the migration would need to break apart shared provider state,
workspace persistence, URL sync, reader cache, marks, compare state, and AI
chat state. That would be expensive and risky for little product benefit.

Astro may still be useful later as:

- a static read-only export surface,
- a published documentation site for selected `ai_docs` content,
- a marketing or public docs shell around the local workbench.

It should not be the primary runtime for the current workbench.

## Remix / React Router Fit

For this repo, the practical "Remix-like" option is React Router Framework
Mode. It is closer to the current React/Vite app than Astro or Next.js because
it can preserve a React mental model while adding route modules, loaders,
actions, SSR, and code splitting.

The caution is that the app already has a FastAPI backend. Moving too much data
loading into a Node framework could blur the current clean boundary:

```text
React UI -> typed HTTP calls -> FastAPI -> local filesystem
```

React Router is still useful before a full framework migration. Adding route
ownership inside the current Vite app would let Reader, Compare, Search, and
Ask become real app routes while preserving the existing backend.

## Recommended Phases

### Phase 1: Route Shape Without Framework Pivot

Add React Router to the current Vite app and map the major workspaces to
routes:

- `/reader`
- `/compare`
- `/search`
- `/ask`

Keep the existing compact query-state logic. The goal is to make workspace
ownership clearer without changing the backend or rendering model.

Estimated work: 2-4 days.

### Phase 2: Code Splitting And Lazy Loading

Lazy-load the expensive surfaces:

- Compare workspace.
- Ask workspace and AI chat drawer.
- PDF, DOCX, spreadsheet, and HTML view-only readers.
- Command palette if bundle evidence says it matters.

Estimated work: 2-5 days.

### Phase 3: Measure Before Bigger Migration

Run a performance and bundle pass after route splitting. Only continue toward a
framework migration if measurement shows the remaining problem is actually
rendering/hydration architecture rather than local API latency, file parsing,
bundle weight, or cache policy.

Estimated work: 1-2 days.

### Phase 4: Framework Evaluation Gate

Only evaluate React Router Framework Mode, TanStack Start, or Next.js if the
route-shaped Vite app still cannot meet the product goal.

Astro should remain parked for static/export surfaces unless the product goal
changes toward a mostly static documentation site.

## Decision Status

No framework pivot is accepted yet. This discussion records the current
recommendation:

```text
Keep Vite + React as the primary runtime.
Adopt React Router and route-level splitting first.
Treat Astro as an export/static-docs option, not the main workbench runtime.
Treat React Router Framework Mode as the most realistic future full-framework
candidate.
```

## Source Links

- `apps/web/package.json`
- `apps/web/src/App.tsx`
- `apps/web/src/app/AppShell.tsx`
- `docs/2-architecture/system-design.md`
- `docs/1-product/ai-docs-reader-docusaurus-prd.md`
- Astro islands: <https://docs.astro.build/en/concepts/islands/>
- Astro React integration: <https://docs.astro.build/en/guides/integrations-guide/react/>
- React Router modes: <https://reactrouter.com/start/modes>
- React Router v7 / Remix direction: <https://remix.run/blog/react-router-v7>
- TanStack Start selective SSR: <https://tanstack.dev/start/latest/docs/framework/react/guide/selective-ssr>
- Next.js Server and Client Components: <https://nextjs.org/docs/app/getting-started/server-and-client-components>
