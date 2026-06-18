# Docs Workbench — UI Inventory & Design Critique

> Captured 2026-06-15 from the running app (`127.0.0.1:5173`) at 1440×900 against the
> seeded *Architecture and Infra Study* vault. Each screenshot below is a real state
> of the current build, not a mockup.

The review has two parts:

1. **[Screen inventory](#part-1--screen-inventory)** — every primary surface and the
   behavior behind its clickable controls, with screenshots.
2. **[Design critique](#part-2--design-critique)** — strengths, then problems ranked
   by severity, then a prioritized fix list.

---

## Part 1 — Screen inventory

### 1. Reader (default landing)

![Reader default](./screenshots/01-reader-default.png)

The app boots into a classic three-pane reader:

- **Left — Sources rail.** A `Tree / Sources / Tags / Facets` mode switch, a
  `Name / Recent` sort, a status line (`Status: loaded`, root path), then the file
  tree grouped by top-level folder with per-folder counts.
- **Center — Document.** An open-tabs strip (`Open 1`, focus-mode toggle, close-all),
  the document title + breadcrumb, a per-document action bar
  (`Pin · Editor · Reveal · Compare · Search · Ask · Hide side panel`), the rendered
  Markdown, and a footer with reading stats (`0 backlinks · 444 words · 3,182 chars ·
  3 min read`).
- **Right — Context rail.** Tabs for `Outline · Annotations · Bookmarks · Library ·
  Connections`, a `CURRENT SECTION` indicator, and the document outline.
- **Top — Header** (three rows): wordmark + global actions
  (`Add workspace · Watch · Open folder · AI Chat · Theme · Settings`), the workspace
  tab row (`Reader · Compare · Search · Ask`), and a horizontally-scrolling
  **saved-folders bar** (`Folders 10`).

### 2. Right-rail tabs — Annotations & Connections

| Annotations | Connections |
| --- | --- |
| ![Annotations](./screenshots/02-reader-annotations.png) | ![Connections](./screenshots/03-reader-connections.png) |

Each right-rail tab swaps the panel body and writes a query param (`?r=a`, `?r=c`,
`?r=l`) so the state is shareable/bookmarkable. On a fresh doc most are empty
(`No comments yet`, backlink counts of 0).

### 3. Right-rail tab — Library

![Library](./screenshots/04-reader-library.png)

`Library` lists pinned + recent reader files with per-row quick actions
(`Open · Open in editor · Reveal · Pin`) and counters (`items / pins / recent`).

### 4. Focus mode

![Focus mode](./screenshots/05-reader-focus-mode.png)

The focus toggle in the tab strip collapses **both** rails to a single centered
reading column — the strongest single reading affordance in the app.

### 5. Left-rail modes — Tags & Facets

| Tags | Facets |
| --- | --- |
| ![Tags](./screenshots/06-source-tags.png) | ![Facets](./screenshots/07-source-facets.png) |

`Tags` and `Facets` replace the file tree with a flat, filterable list of
tags / metadata facets pulled from front matter.

### 6. Theme popover

![Theme popover](./screenshots/08-theme-popover.png)

A quick popover with `Mode` (Light / Dark / Auto) and a **family** list — GitHub,
Warm, Nord, Catppuccin, Solarized, Tokyo Night, One, Gruvbox — plus a
"More appearance settings…" link into the full Settings modal.

### 7. Dark mode

![Dark mode](./screenshots/09-reader-dark-mode.png)

Dark mode is well-executed: consistent surfaces, legible body text, the active tab
and accents keep their meaning. No obvious contrast breakage in chrome.

### 8. Settings modal — Appearance

![Settings](./screenshots/10-settings-popover.png)

A full modal with a left category nav (`Appearance`, `Typography`) and a detail pane.
Appearance repeats `Mode` + the 8 theme families as descriptive cards, plus
`Interface` toggles (Tinted sidebar, Disclosure arrows). Saves automatically.

### 9. Add workspace dialog

![Add workspace](./screenshots/11-add-workspace.png)

A clean, well-scoped dialog: folder-path combobox, `Browse`, a `Prefer ai_docs`
toggle with an inline explanation, and `Cancel / Scan workspace`.

### 10. AI Chat drawer

![AI Chat](./screenshots/12-ai-chat.png)

A right-side drawer with context (selected file), a model picker (`Claude Code`),
session memory, and a stack of persona/verbosity/characteristic controls.

### 11. Compare workspace

![Compare](./screenshots/13-compare.png)

Folder-to-folder comparison: pick a base + compare folders, choose a mode
(side-by-side), sync-scroll. Empty until ≥2 folders are chosen.

### 12. Search workspace

| Empty | With results |
| --- | --- |
| ![Search empty](./screenshots/14-search.png) | ![Search results](./screenshots/16-search-results.png) |

Scope chips (`Vault / Current folder / Current doc / Saved set`), mode
(`Ranked / Exact / Regex`), and dropdown filters (source, file type, match kind,
page size). Results show ranked rows with **highlighted snippets** and a
`TOP MATCHES` rail — a strong, well-built results view.

### 13. Ask workspace

![Ask](./screenshots/15-ask.png)

A document-scoped conversation: context chips (file, `File memory on`, `Mentor`),
agent/session/mode controls, and a composer with `Preview / Send`.

### 14. Rich document — frontmatter & body rendering

| "About this doc" header | Body: tables + diagram block |
| --- | --- |
| ![Frontmatter](./screenshots/17-reader-rich-content.png) | ![Tables](./screenshots/18-reader-tables-scrolled.png) |

Documents with YAML front matter render an `ABOUT THIS DOC` key/value panel before
the body. Tables render cleanly; a Mermaid `Decision Flow` exposes a `Code / Diagram`
toggle.

---

## Part 2 — Design critique

### What's working well

- **Coherent design system.** One type scale, one accent treatment, consistent
  uppercase section labels, and disclosure patterns repeat across every pane. Nothing
  looks bolted on.
- **Theming is a real feature, not a checkbox.** 8 curated families × light/dark, each
  described in plain language, with a fast popover *and* a deep settings pane. Dark
  mode holds up (screenshot 9).
- **Reading-first touches.** Focus mode, breadcrumb, outline with current-section
  tracking, and footer reading stats (words / chars / min-read) show genuine attention
  to the reading task.
- **Search results are excellent.** Highlighted snippets, match-kind filtering, and a
  top-matches rail make scanning fast (screenshot 16).
- **State lives in the URL.** Right-rail tab, active doc, and search query are all
  query params — shareable and back-button-friendly.

### Problems, by severity

#### 🔴 High — Density: three stacked header bars

The top ~120px stacks **three** full-width bars (global actions → workspace tabs →
saved-folders scroller) before any content (screenshot 1). The saved-folders bar
compounds it: each of 10 chips carries **four** controls (label, prefer-ai_docs star,
open-in-Explorer, remove). That's ~40 micro-targets in one horizontally-scrolling
strip.

- **Impact:** high cognitive load on every screen; tiny tap targets fail
  WCAG 2.5.5 (44px) and are hard to hit on laptops/touch.
- **Direction:** collapse global actions into the workspace-tab row (or an overflow
  menu); make folder chips a single click to switch, with secondary actions behind a
  hover affordance or right-click/⋯ menu — not four always-visible buttons.

#### 🔴 High — Redundant entry points for the same verb

`Compare`, `Search`, and `Ask` each appear as **(a)** a global workspace tab,
**(b)** a per-document action-bar button (screenshot 1, center), and for AI also
**(c)** the `AI Chat` drawer + the `Ask` tab + per-doc `Ask`. Three doors to one room.

- **Impact:** users can't predict whether "Ask" means *the Ask tab*, *ask about this
  file*, or *the AI Chat drawer*; mental model fractures.
- **Direction:** pick one canonical surface per verb. Keep the per-doc buttons as
  *"…scoped to this file"* shortcuts that deep-link into the single canonical
  Search/Compare/Ask view, and unify `Ask` and `AI Chat` into one assistant entry.

#### 🟠 Medium — Right rail duplicates center controls

On Compare and Search the right rail largely re-states what the center already shows —
Compare repeats `Total folders / Mode / Sync scroll` and a third `Choose at least 2
folders` prompt (screenshot 13); Search repeats `Run search` (screenshot 14).

- **Impact:** the rail spends prime screen real estate on duplication instead of
  results, history, or guidance.
- **Direction:** let the right rail carry things the center can't — saved searches,
  recent comparisons, diff summary, result facets — or drop it on these tabs and widen
  the working area.

#### 🟠 Medium — Quiet, non-instructive empty states

`No comments yet`, `No pinned docs for this vault`, `No comparison run yet`,
`Run a search to see ranked…` (screenshots 2–4, 13–15) are accurate but inert. First-
run users see a lot of grey "nothing here."

- **Impact:** weak discoverability of how to *create* the missing thing.
- **Direction:** turn each empty state into a one-line "how to start" with the actual
  trigger (e.g., *"Select text in the reader to add your first annotation"* + the
  shortcut).

#### 🟠 Medium — Visual hierarchy is uniformly low-contrast

Almost every label is small, grey, and uppercase (`SOURCES`, `SORT`, `CURRENT
SECTION`, `SELECTION`, `OPTIONS`, `TOP MATCHES`). When everything is a faint micro-
label, nothing is a heading — the eye has no anchor.

- **Impact:** slow scanning; weak primary/secondary distinction; borderline contrast
  for secondary text.
- **Direction:** establish 2–3 real tiers (section heading vs. helper text vs. value);
  reserve all-caps for the top tier only; verify ≥4.5:1 contrast on secondary text.

#### 🟡 Low — Two overlapping theme controls

The Theme popover (screenshot 8) and the Settings → Appearance pane (screenshot 10)
are near-identical. Fine as a shortcut, but the duplication invites drift.

- **Direction:** make the popover an explicit *subset* ("Mode + family; more in
  Settings") and keep one source of truth for the option list.

#### 🟡 Low — Frontmatter panel pushes body content down

`ABOUT THIS DOC` renders a long vertical key/value list (type, status, difficulty,
confidence, dates, tags, related…) above the prose (screenshot 17), so the actual
document starts well below the fold.

- **Direction:** make it collapsible (collapsed by default after first view), or move
  it into the right rail as a "Metadata" tab so reading starts at the title.

#### 🟡 Low — Mermaid renders as code-first

The `Decision Flow` block shows a `Code / Diagram` toggle but presents raw Mermaid
source by default (screenshot 18). For a documentation reader, the *diagram* is the
payload.

- **Direction:** default to the rendered diagram with `Code` as the opt-in.

### Prioritized recommendations

| # | Change | Severity | Effort | Payoff |
| --- | --- | --- | --- | --- |
| 1 | Consolidate the three header bars; fold per-chip actions into a hover/⋯ menu | 🔴 High | M | Reclaims vertical space + fixes tap targets app-wide |
| 2 | Define one canonical surface per verb; unify `Ask` + `AI Chat` | 🔴 High | M–L | Repairs the core mental model |
| 3 | Repurpose or remove the right rail on Compare/Search | 🟠 Med | S–M | More room for results; less duplication |
| 4 | Make empty states instructive (trigger + shortcut) | 🟠 Med | S | Better first-run discoverability |
| 5 | Introduce a real 2–3 tier label hierarchy + contrast pass | 🟠 Med | S | Faster scanning, accessibility |
| 6 | Collapse frontmatter; default Mermaid to rendered | 🟡 Low | S | Reading starts at the content |
| 7 | Make Theme popover an explicit subset of Settings | 🟡 Low | S | Removes drift risk |

**If only three things ship:** #1 (header density), #2 (one door per verb), and #4
(instructive empty states) would move the perceived polish the most for the least
risk.
