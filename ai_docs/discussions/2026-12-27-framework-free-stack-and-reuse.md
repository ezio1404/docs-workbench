# Discussion: a stack not tied to one front-end framework, and reuse in other projects (2026-12-27)

**Status: `<doc-view>` is built as a working sample in [`packages/doc-view`](../../packages/doc-view/README.md) (step 3). The renderer has not moved out of the app, and no app code changed. The plan itself is not decided; the open choices are in section 9.**

**Update 2026-12-28:** the owner now wants to rewrite the standalone app, so "don't rewrite" below is no longer the direction. Options and next step:
[closeout](../closeouts/2026-12-28-rewrite-options-and-next-start.md).

## Your questions

> 1. I want to do a refactoring on this. I don't want to tie in to 1 front-end framework or library. I want to use Svelte, Remix, Vue etc.
> 2. The current stack is React and TanStack, and BE Python, Postgres. What tech stack would you recommend, full, with the pros and cons?
> 3. I want it cost-effective, performant, compatible and stable.
> 4. I also want to integrate this in the other projects but I don't know where to start. Can it be a lite version, lean, or what?

## Answers

1. **Don't rewrite the app in another framework. Take the document parts out of React.** Move rendering, links,
   highlights and diagrams into one plain TypeScript package. Svelte, Vue, Remix, React and Laravel pages can then all use it.
2. **The recommended stack is mostly what you have:** plain TypeScript core + one web component + FastAPI + files + SQLite.
   React stays for the full app for now. Section 3 has the full table.
3. **You are not using Postgres here, and you don't need it.** The app stores files plus SQLite. No API module imports a Postgres driver;
   it is only an optional extra in `apps/api/pyproject.toml`.
4. **Yes, make a lite version, and start there.** It is a `<doc-view>` element: you give it Markdown, it shows the document with highlights.
   It needs no server, no React and no database.
5. **I tested that idea.** Today's renderer and highlight code run in a plain page, Svelte, Vue and React, and give the same document in all four (section 2).
6. **First project: `myharness`.** It is Svelte, so it proves the point, and it already decided that every tool must stand alone and connect (its D37).
7. **If you want one framework for new screens, choose Svelte 5.** Remix is the weakest fit of the three (section 4).

## 1. How tied to React is it today?

| Part | Lines | Tied to React? |
|---|---|---|
| API (Python) | 9,649 | No. Any front end can call it, and it publishes an OpenAPI description |
| Web: generated API types | 5,419 | No |
| Web: other plain TypeScript | about 5,700 | No |
| Web: components, hooks and files that import React | about 26,100 | Yes, or treated as yes |

So about 80 % of the hand-written web code would have to be rewritten for each new framework. The valuable part is much smaller:

| Worth sharing | File | Lines | React in it |
|---|---|---|---|
| Markdown to HTML, links, sanitizing | `apps/web/src/lib/markdown/` | 1,235 | None |
| Selection and highlight painting | `apps/web/src/components/reader/readerMarks.ts` | 493 | One type import (line 1) |
| Mermaid diagrams | `apps/web/src/features/reader/useDiagramRendering.ts` | 679 | One hook at the end; the rest is plain DOM code |
| HTML file preview | `apps/web/src/components/view-only/htmlPreview.ts` | 255 | None |

The method-by-method list is in [`rendering-methods.html`](../../docs/2-architecture/rendering-methods.html).

**React is not the reason the app feels slow.** ZenNotes switches files in about 15 ms on the same React and CodeMirror stack
([study](2026-10-17-product-test-latency-and-category-comparison.md)). The remaining causes are the editor being built while reading
and the page being unmounted on a switch (`NEXT.md` N3). A rewrite would not fix those by itself.

## 2. What I tested

A throwaway build outside the repo, using the current source unchanged:

| Check | Result |
|---|---|
| React modules in the bundle | 0 |
| `<doc-view>` in a plain HTML page, given `ROADMAP.md` | Rendered: 11 headings, 6 tables |
| Paint a saved annotation on it | 1 highlight, on the right text |
| Time to build and insert the page | 21–32 ms (first render, headless Chromium, 3 runs) |

| Download size, gzip | KB |
|---|---|
| Renderer only | 120 |
| Renderer + highlights | 129 |
| CodeMirror editor, if a project wants editing | 205 more at most |
| React itself | 60 |
| Today's app start script | 438 |

After that, the kept package `packages/doc-view` was built. Its `check` command tests these in headless Chromium:

| Check | Result |
|---|---|
| Same document in a plain page, Svelte, Vue and React | Identical HTML in all four |
| Select text, highlight it, click it, follow a link | Works in all four |
| A page whose own CSS restyles headings, tables, lists and code | The document does not change |
| Built files, gzip | 123 KB script, 3 KB styles |

Not tested: diagrams (they show as code), and `<doc-view>` inside one of your other projects or a real Laravel page.

**mydraw already works this way.** One core, with thin bindings per framework (Svelte 44 lines, Solid 42). Against React, its Svelte app starts
with 10 % less script, and the UI part alone is 30 % smaller (mydraw `docs/ui-frameworks/PLAN.md`).

## 3. Recommended full stack

```
 myharness (Svelte)   mypdftool (React)   inventory, forge (Laravel)   future Vue / Remix
        \                   |                    |                        /
         `------------ <doc-view>  one web component, plain JS file -----'
                             |
                      doc-core (plain TypeScript)
              render | links | highlights | diagrams | styles
                             ^
                             |
        Docs Workbench app (React today) ----HTTP----> FastAPI ----> files + SQLite
                                                          ^
                        AI agents ------- MCP ------------'
```

| Layer | Recommended | Change from today | Pros | Cons |
|---|---|---|---|---|
| Shared logic | Plain TypeScript package, `packages/doc-core` | New home for existing code | Outlives any framework; testable without a UI | Needs tests first; there are none in the web code |
| Shared UI | Hand-written web component `<doc-view>` | New, small | A browser standard; works in Svelte, Vue, React 19 and plain Laravel pages | No server-side rendering; your CSS and the host's CSS can clash |
| Full app UI | Keep React 19 + Vite | None | Works today; no rewrite cost | Still React inside this one app |
| Server state, routing | Keep TanStack Query and Router in the app; keep both out of `doc-core` | A rule, not a change | Query also has a Svelte version, which myharness uses | Router code would not carry over |
| Editor | CodeMirror 6 | None | No framework needed; myharness has it too | Large; load only when editing |
| Board | mydraw, as already planned | Swap from tldraw | Yours; has several framework bindings | The swap gate in `GOALS.md` is not passed yet |
| API | FastAPI + Pydantic | None | 513 tests at the last count; same as myharness and mypdftool; Docling is Python | A Python process must run for search and saving |
| Storage | Files + SQLite | None | Free, nothing to run, backup is a folder copy | One machine; not for many writers at once |
| Postgres | Don't add it | Remove from the mental picture | Less to run and upgrade | Revisit for many users, a shared server, or measured SQLite trouble |
| Agents | Small MCP server over `POST /api/retrieve` | New | All agents get the same document search | Search needs a fix first (section 7) |
| Styles | Plain CSS variables for the component; Tailwind only in the app | Split `index.css` (2,294 lines) | The host can set its own theme | Splitting takes care |
| Running it | `./docs-workbench.sh`, one port | None | Already built | — |

I would not add Lit, Turborepo changes, GraphQL or a public npm package. None is needed for this.

## 4. The front-end options compared

| | Core + web component, app stays React **(recommended)** | Rewrite in Svelte 5 | Rewrite in Vue 3 | Rewrite in Remix 3 | Only embed the whole app in an iframe |
|---|---|---|---|---|---|
| **Frees you from one framework** | Yes, for the shared parts | No, you swap React for Svelte | No | No | Yes |
| **Work** | Medium, in small steps | Very large, about 26,000 lines | Very large | Very large, and the server role overlaps FastAPI | Small |
| **Speed** | Same app; lean pages elsewhere | Somewhat smaller download | Similar to React | Unknown here | Loads the full 438 KB app each time |
| **Works in your other projects** | All of them | Best in myharness | None use Vue | None use it | All, but looks like a separate app |
| **Stability** | High: browser standard | High, 5.63 | High on 3.5; 3.6 is still a release candidate | New: 3.x this autumn, already 3.5 | High |
| **Main risk** | CSS clashes | Months with no new features, and lost behaviour with no tests to catch it | Same | Same, plus React libraries don't carry over | No shared look, no real interaction |

Version numbers were read from npm on 2026-12-27.

**Why not Remix?** The name now covers two things. The old Remix became React Router, so it is still React. Remix 3 is a separate framework that
dropped React, and it brings its own server side. You already have a server in Python, so you would pay for a second one.

**Why Svelte 5 if you pick one?** You already run it in myharness (about 25,700 lines of components), and mydraw measured smaller bundles with it.
Vue is a good framework, but it would be one more to maintain for no gain here.

**Writing the same app in several frameworks** means fixing every bug several times. Share the core and let each project keep its own framework.

## 5. Against your four goals

| Goal | How this meets it |
|---|---|
| Cost-effective | Everything recommended is free. The one licence problem is tldraw, which mydraw replaces. No database server. The main cost is your time, so nothing that works is rewritten |
| Performant | Other projects load about 129 KB instead of 438 KB. File switching in the app improves through N3, not through this |
| Compatible | Web components work in React 19, Svelte and Vue. Vue templates need lowercase event names, so use those |
| Stable | The shared part depends on browser standards, markdown-it, DOMPurify and highlight.js, not on a framework's release cycle |

## 6. The lite version and your other projects

Three levels. Each works without the next one:

| Level | What the project gets | Needs our API? |
|---|---|---|
| **1. View** (the lite version) | `<doc-view>`: Markdown in, document out, highlights shown, events for clicks and selections | No |
| **2. Connect** | Search, saved annotations, PDF and Office text, through HTTP or MCP | Yes |
| **3. Embed** | The whole app in a frame | Yes |

Proposed use of level 1 (not final):

```html
<script type="module" src="/doc-view/doc-view.js"></script>
<doc-view></doc-view>
<script type="module">
  const view = document.querySelector("doc-view");
  view.doc = { path: "docs/plan.md", content: markdown };
  view.annotations = savedAnnotations;                       // optional
  view.addEventListener("doclink", (e) => open(e.detail.path));
</script>
```

| Project | Its stack | Start with | Why |
|---|---|---|---|
| **myharness** | Svelte 5, FastAPI, Postgres | Level 1, then MCP | First. It has its own Markdown renderer (781 lines in `utils/markdown`), and MCP for this tool is already its F45 |
| **mypdftool** | React 19, FastAPI | Take, don't give | Its PDF viewer is meant to be richer; use it here later instead of ours |
| **inventory** | Laravel, Filament | Level 1 | Second. Proves it works with no JavaScript framework around it |
| **forge** | Laravel, React | Later | Its docs are HTML, so there is less to gain |
| **mybrowser** | Browser tool | Level 2 | It plans to save notes into docs-workbench (its DAY15) |
| **finance-suite** | React, FastAPI | Only if needed | No document-reading need found |

**How the file gets there:** copy what `myharness/scripts/mydraw.sh` does. It builds into the other project and records the commit in a `VERSION` file.
Each project updates when it chooses. No package registry is needed.

**Level 3 has a gap today.** The app can be framed, because it sends no header against it. But the address holds only the file, not the folder,
so a frame opens whichever folder was used last. It needs a folder parameter first.

## 7. Fix these before sharing the code

Otherwise every project copies the problems. The first three come from [`rendering-methods.html`](../../docs/2-architecture/rendering-methods.html).

| # | Problem | Effect |
|---|---|---|
| 1 | No tests for rendering or highlights | Nothing shows whether the move broke something |
| 2 | Annotation positions are checked against the raw file instead of the shown text | A save moves positions and marks good annotations as out of date |
| 3 | Headings are matched by order, and the two parsers count differently | Outline and heading links can go to the wrong place |
| 4 | Search treats the whole question as one exact phrase (`search_index.py`, `_fts5_phrase`) | myharness asked a full question and got 0 results |
| 5 | `xlsx` 0.18.5 has two known security problems, fixed only in the version on SheetJS's own site | A bad spreadsheet could hang or tamper with the page |
| 6 | Any page on `localhost` may call the API, and there is no login | Fine on your PC. Don't expose it to a network |
| 7 | This repo's `LICENSE` says "TBD" | Settle it before sharing outside your own projects |

## 8. Where to start

Small steps; the app keeps working after each. Sizes use the `NEXT.md` scale.

| Step | What | Done when | Size |
|---|---|---|---|
| 0 | Tests that record today's output for the fixture files (already planned as X1 B0) | The tests pass on the current code | S |
| 1 | Create `packages/doc-core`; move the renderer, link and highlight code there; the app imports it | Same tests pass, no visible change, no React import in the package | M |
| 2 | Fix problems 2 and 3 above, once, in the core | An unchanged save moves no annotation | M |
| 3 | `<doc-view>` with its own styles. **Built early, 2026-12-27**; it imports the renderer from the app until step 1 | It works in a plain page, in light and dark | M |
| 4 | Use it in myharness for one screen | One real document opens there; the old code for that screen is gone | S–M |
| 5 | Fix the search (problem 4), then add the MCP server | An agent asks a full question and gets the right passage | M |
| 6 | Use it in inventory | Same file, no changes to the component | S |
| 7 | Decide about the app's own framework | Based on steps 4 and 6 | — |

**Stop rule:** if step 4 needs special code for Svelte inside `<doc-view>`, stop and rethink before adding a second project.

**Effect on current plans:**

- N3 (reading skips the editor) should still go first. It is small and you feel it every day.
- X1, the switch from markdown-it to a new renderer, should wait until after step 1. It then happens in one place.
- X1 step B4 turns the renderer's output into React blocks. Drop it: it ties the renderer back to React.

## 9. Open decisions

1. **Go with the core + web component plan?** Recommended: yes, steps 0 to 4, then look again.
2. **Is myharness the first project?** Recommended: yes. Which screen: file viewer, card details or chat replies? I suggest the file viewer, since it shows whole documents.
3. **Where are annotation positions counted?** Recommended: in the shown text, because that is what every stored annotation uses.
4. **Do you want to leave React in the app itself?** Recommended: decide at step 7. If yes, Svelte 5, one screen at a time.
5. **Which licence?** myharness suggests MIT for the shared projects.
6. **Does `doc-core` stay in this repo or move to `shared-kit`?** myharness `docs/NEXT.md` plans `shared-kit` as a library for parts several tools need.
   Recommended: start here, next to its first user, and move it once a second project uses it.

## Sources

Repo: [`GOALS.md`](../../GOALS.md), [`NEXT.md`](../../NEXT.md), [`ROADMAP.md`](../../ROADMAP.md), [fast-path study](2026-10-18-routes-screens-and-read-fast-path.md),
[renderer plan](../_ONGOING/zustand-unified-renderer/README.md). Other projects: myharness `docs/NOW.md` (D36, D37), `docs/NEXT.md` (F45),
`docs/DISCUSSION-2026-12-22-EVIDENCE.md`; mydraw `docs/ui-frameworks/PLAN.md`; mypdftool `docs/SDK.md`; mybrowser `FEATURES.md`.

Web:

- [Remix 3 release candidate](https://remix.run/blog/remix-3-release-candidate); that it dropped React: [Prompt Shelf](https://thepromptshelf.dev/blog/react-router-v7-remix-3-claude-md-2026/) (a secondary source)
- [Custom Elements Everywhere](https://custom-elements-everywhere.com/): framework support for web components
- [Svelte custom elements](https://svelte.dev/docs/custom-elements-api): possible, but with limits, which is why the component is hand-written
- [Vue 3.6 status](https://blog.openreplay.com/vue-vapor-mode/)
- [When to use SQLite](https://www.sqlite.org/whentouse.html)
- SheetJS advisories: [CVE-2023-30533](https://cdn.sheetjs.com/advisories/CVE-2023-30533.html), [CVE-2024-22363](https://cdn.sheetjs.com/advisories/CVE-2024-22363.html)

## Telemetry

Main agent: Claude Opus 5.6, no subagents. Token and cost totals were not collected; `/cost` in the session has them.
