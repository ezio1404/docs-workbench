# CPO Standpoint — Product Critique

Date: 2026-06-16 · Stance: gate to real-world users · Scope: who/what/why + UX

> The CPO question is not "is it good code?" It is "will a person who is not the
> author open this twice?" Everything below is graded against that bar.

---

## 1. Who is this actually for?

The PRD says the primary user is a *"solo developer/product owner working across
local project docs and generated `ai_docs/` notes"* and the secondary is a
*"local AI agent operator."* That is honest, and it is also the problem: **the
only user you can currently prove exists is yourself.**

There are three candidate users. Only one is defensible.

| Candidate | The job | Verdict |
|---|---|---|
| **The AI-docs operator** (you) | "I run Claude/Codex/Gemini locally, they spew `ai_docs/`, closeouts, ADRs, ledgers. I need to *read, ground, annotate, and ask* across that pile where it lives, without uploading it." | **This is the user. Own it.** Nobody else aims here. |
| The generic note-taker | "I want to write and organize my notes." | **Abandon.** Obsidian/ZenNotes/Notion own this. You added editing late and are now the weakest entrant in a crowded category. |
| The docs-site author | "I publish documentation for others." | **Abandon.** Docusaurus/Mintlify own this. You have no publish/host story and shouldn't build one. |

**Recommendation:** Re-title the product in your own head from *"Docs Workbench, a
file reader for folders"* to *"the cockpit for reading AI-generated
documentation."* The features you already shipped — provenance-tagged metadata,
`.airead` AI-memory sidecars, local-CLI Ask grounded to the open file, compare
across sibling generated drafts — are *exactly* an AI-docs cockpit and *not at
all* a generic notes app. Your README's first line ("File reader for folders,
similar to documentation website for docs and api") undersells the one thing
that's actually differentiated.

---

## 2. The job-to-be-done, ranked by how well you do it

1. **"Read a messy local folder of mixed formats fast"** — *5/5.* Markdown +
   wiki syntax, view-only PDF/DOCX/XLSX/CSV/HTML, image lightbox, outline,
   Mermaid/Graphviz, syntax highlighting. This is genuinely better than anything
   else at *one folder, mixed types, zero setup.*
2. **"Search across that folder and jump to the hit"** — *4.5/5.* FTS5 + bm25,
   ripgrep/regex modes, scope chips, search→reader with matched-heading scroll.
3. **"Understand how these docs relate"** — *4/5.* Tags, backlinks, Connections,
   shared-tag edges, faceted filtering over any metadata key. Novel and useful.
4. **"Ground an AI answer in these exact files without uploading"** — *3.5/5.*
   Local-CLI Ask + `.airead` sidecars. Differentiated, but availability varies
   by which CLI the user has, and the value collapses if they have none.
5. **"Annotate / bookmark and have it persist as something I can diff"** — *4/5.*
   Sidecar Markdown is the right call for the target user.
6. **"Edit the doc I'm reading"** — *3/5.* The unified CM6 editor (ADR-010) is
   well-built, but editing is now a *me-too* feature in a category full of
   stronger editors. Keep it as a convenience, do not market on it.

**The product is a reader that learned to edit, not an editor that learned to
read. Lead with that.**

---

## 3. UX critique (the gate is brutal here)

### What's genuinely good

- **Tab model + shared "current subject" + lineage breadcrumbs.** Reader /
  Compare / Search / Ask as one tab strip with a carried subject is the correct
  mental model and is better than Obsidian's pane sprawl for *this* job.
- **Keyboard map + `?` help sheet** (Phase 1 zennotes-borrowables) closed the
  single biggest UX gap from the May snapshot.
- **Theming maturity** — GitHub family (Light/Dark/Dark-Dimmed) + Warm, variant
  segmented control, reading measure capped ~76ch, large-resolution fix verified
  at 1280/2560/3840px. This is real reader-grade polish.
- **Reader chrome** — breadcrumb + status bar (backlinks · words · chars · read
  time) is the kind of detail that signals craft.
- **Empty states, count badges, sort modes** — the tree got the density work it
  needed.

### What will lose a stranger in the first 5 minutes

1. **There is no on-ramp.** First contact is `git clone`, `just setup`, run two
   dev servers, paste a folder path. A non-builder never gets to the good part.
   Even for builders this is a "I'll try it later" moment. **This is the #1 UX
   defect and it is not in the UI — it's the absence of a front door.**
2. **No onboarding/demo inside the app.** ZenNotes has a seedable demo tour
   (`:demo_generate`) and a built-in manual. Workbench drops you on a folder
   picker. A new user has nothing to *do* until they supply their own vault.
3. **The Ask value is invisible until configured.** If no local CLI agent is
   present, the most differentiated surface is dead air. The UX must explain
   what Ask *is* and degrade gracefully — show a "here's what this would do"
   state, not an empty/unavailable panel.
4. **Feature surface is now wide.** Reader, Editor (Editor/Split/Preview),
   Compare, Search (3 modes), Ask, Connections, Facets, About-this-doc,
   annotations, bookmarks, theme picker, command palette. That is a *lot* of
   surface for a single-user tool. Verify (QA) whether discoverability keeps up
   or whether half of it is unreachable without reading the source.
5. **"View-only office formats" is a moat but reads like a limitation.** The UI
   should frame view-only as intentional ("read your exports in place") rather
   than letting it feel like "editing is broken here."

### Score: UX 4.0 / 5 *inside the app*, but the **0-to-first-value path is a 1.5/5**, and that's what a stranger experiences first.

---

## 4. Acceptance-criteria reality check

The PRD's "Must Have" list is almost entirely checked, which is credible given
the ledger. But three PRD items are still unchecked and they are exactly the ones
that matter for *other people*:

- [ ] **Browser smoke test covering scan/open/search/compare/Ask.** Until this
  is a CI gate, "it works" is a per-session belief, not a property.
- [ ] **App decomposition that reduces `App.tsx` ownership.** (See CTO doc.)
- [ ] **"About this doc" vs "Connections" split** — actually shipped per the
  backlog (metadata Phase 4–5); the PRD checkbox is just stale. **Fix the PRD;
  stale acceptance docs erode trust in the whole tracking system.**

---

## 5. CPO verdict

**The product thesis is real and under-claimed. The execution inside the window
is strong. The window has no door.**

Three moves, in order:

1. **Re-aim the identity at "AI-docs cockpit."** One sentence in the README, one
   onboarding screen, one demo vault. Cheap, high-leverage.
2. **Build a zero-config first run** — ship with a seeded demo `ai_docs/` vault
   and a one-command launch so a stranger sees value before supplying anything.
3. **Stop adding surface. Spend the next cycle on the on-ramp and on proving the
   Ask loop is the hero, not the 7th tab.**

Do these and the "shippable product" score moves from 2.5 toward 3.5 without a
single new reader feature.
