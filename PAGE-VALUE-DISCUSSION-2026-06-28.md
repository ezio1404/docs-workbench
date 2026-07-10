# Page-Value Product Discussion — 2026-06-28

A working session on **how to give each page more value** and how the four pages
cohere into one workbench. Captures the discussion, the decisions made, and the
questions still open. Grounded in the current code (file/endpoint refs included).

> **The spine:** every page improvement converges on two shared primitives —
> a **Notebook** (the scope/context object) and a **Citation** (the grounding
> currency). Build those once and Search, Compare, and Ask all level up together.

---

## 0. Guiding principles agreed this session

- **Lazy rungs, not big bangs.** Every direction is sequenced so each rung ships
  and is usable on its own.
- **Reuse existing seams before building new ones.** The arbitrary-path compare
  engine, the FTS index, the Search scope model, the marks store, the `.airead/`
  sidecars — most of what we want already exists in pieces.
- **Defer dependencies until a consumer demands them.** Embedding model,
  extraction fork, MCP server — all real, all deferred behind a clear gate.
- **Grounding + transparency over cleverness.** Show the user (and any AI) *how*
  an answer was built from their data.

---

## 1. Reader — *the reading surface*

**Today:** renders Markdown/text/view-only, marks (comment + 5-colour bookmark),
outline, VS Code-style tabs, focus mode, Mermaid, bionic reading, status bar with
backlink count.

**Direction — cheap polish batch first (agreed):**
1. Save-in-progress feedback on mark buttons (they disable silently — reads as broken).
2. Outline search silently caps at 12 (`ReaderOutline.tsx:57`) — show "12 of N".
3. Focus-mode Esc bounce — add a short re-entry guard (`ReaderPage.tsx:150-161`).
4. Bookmark edit can save empty — copy the annotation `.trim()` validation.

**Verify-need-first (don't build blind):** keyboard-accessible mark creation
(the one real a11y blocker), stale-mark integrity warning (fuzzy `indexOf`
relocation in `readerMarks.ts:283-314` can silently mis-place highlights on edit).

**Explicitly deferred:** the "scroll jank / sync-render" performance findings —
Reader perf was already measured as **fetch-bound, not render-bound (Gate A)**.
Profile a real large doc + 100 marks before touching the render pipeline.

**The real Reader lever** is not on this page: citations rendered *in* the Reader
(click an Ask/Search result → jump + highlight in place). That rides on the
Citation primitive below.

---

## 2. Compare — *from file-diff to a study desk*

**The problem (owner):** Compare only matches **same filenames across folders**.
Real vaults don't mirror structure, so its value drops to zero.

**Key finding:** this is a *frontend framing* limit, not an engine limit. The
backend already compares an **arbitrary list of paths** —
`compareSelected(vaultId, paths[], …)` (`useCompareInteractions.ts:59`).
"Compare same filename" / "Compare versions" are just convenience auto-fillers.
The UI is folder-gated (one file per folder, keyed by source) and *titled*
"Compare siblings", which hides the manual path.

**The vision (owner):** mimic studying — *multiple books open to different pages,
highlight as needed, take notes as needed.* Reading-driven and spatial, not
search-driven. Today's panes (`CompareResultContent.tsx`) are **read-only** — no
highlight, no notes; all that lives in the Reader and Compare doesn't use it.

**DECISION — surface shape:** **Row of independent, annotatable Reader panes**
(chosen over a freeform tldraw canvas). Each pane is a full Reader you can scroll,
highlight, and annotate freely, plus a notes column. Reuses the existing marks
engine; the same per-pane primitive is what a future Visual Source Board (P7)
would need anyway, so it's not throwaway.

**Sequencing (lazy rungs):**
1. **Basket + multi-pane (read-only).** File-first picker → open any N files as
   columns; reuse `compareSelected`. Drop filename framing; sync-scroll off by
   default. *Ships "books on the desk" immediately.*
2. **Panes become annotatable.** Per-pane highlight painter + selection menus.
   Marks are already path-keyed, so the data layer is shared — the work is making
   paint + selection run per-pane. **First action: a ~30-min coupling spike** to
   measure how tightly `ReaderDocumentSurface` is bound to the single-active-doc
   `ReaderProvider`. *Don't scope blind.*
3. **Notes.** No notes DB — either collect the panes' annotations with source
   anchors, or open a scratch `.md` and reuse the editor.
4. **(Parked)** Query-align panes to a topic; AI cross-reference synthesis.

---

## 3. Search — *intent + don't make me bounce*

**Today:** FTS5 BM25F ranked (`search_index.py`) + ripgrep exact/regex
(`rg_search.py`); scopes vault/folder/document/saved-set; filters; snippets;
click → open in Reader at line.

**Two distinct wishes (owner):** (a) **intent over keywords** = semantic search;
(b) **don't redirect me away** = peek in place.

**Decisions / recommendations:**
- **Preview-in-place pane (do regardless, no ML).** Select/hover a result →
  render the hit in a side pane (reuse Reader surface). Highest value-per-effort;
  directly answers the "clicking redirects" complaint.
- **Semantic search = a yes/no gate on a *local* embedding model.** This is
  roadmap **B-7** (`sqlite-vec` + embeddings, score-fused with FTS). Local, not
  API — sending the vault out breaks local-first. **No cheap fake** for "knows
  what you mean" (Porter stemming is already in FTS; synonym lists are a dead end).
- **Search → Saved Set → Notebook loop.** Saved sets already exist as a scope;
  let a search *become* a durable collection that Compare and Ask consume.

---

## 4. Ask — *where all pages cohere*

**Today:** chat scoped to the **open file** (or compared files) with per-vault
sessions; local subprocess agents (Claude Code / Codex / Gemini); personalization
(tone/detail/memory); streaming. Under the hood it packs **whole files, unranked,
no citations** — i.e. "chat with a pasted document," which falls over past a few
small files.

**The owner's spec (RAG, grounded, transparent):**
question → **semantic retrieve under the hood** → pack retrieved passages →
ask the LLM → **answer with citations** → **show what it searched**. The LLM
becomes an *expert on the user's files*, not a generic answerer. Context is no
longer limited to the open file; it includes the **Compare notes** too.

**Lazy insight (changes the cost calculus):** grounded + cited Ask over
**markdown** needs **neither** the embedding model **nor** the extraction fork.
- **Retrieval** → wire the existing FTS as the retriever; pack ranked chunks, not
  whole files (roadmap says B-7 is "MATCH first **(done)**").
- **Citations** → those chunks already carry `path/heading/line`; surface them.
- Embedding model (B-7) = the *semantic upgrade*, optional. Extraction (Docling)
  = only needed to bring **PDFs** into the retrievable set; markdown is ready now.

**DECISION — scope is a control, not hardcoded.** Reuse Search's `SourceSet`
model (roadmap B-8 shares it across `/api/search` and `/api/retrieve`).
Default ladder, **defaulting to folder + nested (recursive)**:

| Scope | When |
|---|---|
| This document | "explain this specific thing" |
| **This folder + nested** ← default | the normal case |
| Parent (this + siblings) | "across the related folders" |
| Whole vault | "anywhere in everything" |
| Notebook / saved-set | curated cross-folder set (best) |

**Notes become a *source*.** Annotations + study-desk notes get indexed and
grounded alongside the docs — synthesizing the literature *and* the user's own
marginalia. That's genuinely RRL. (Storage exists; it just needs to feed the
retriever — D-16/D-17.)

**The "show what it searched" panel = one surface, three values.** A Sources
panel beside the answer shows the query, the scope, and the **ranked passages
actually retrieved** (snippet + anchor + score). The answer cites *into* it;
click → jump + highlight in Reader. **This single panel delivers citations + the
RRL view + transparency at once** — no black box.

**Sequence:** (1) FTS retrieval + Sources panel + scope picker; (2) notes as a
source; (3) embedding model for semantic recall.

---

## 5. Cross-cutting — the two multipliers

Per-page features are additive; **two shared objects are multiplicative.**

1. **Notebook / Collection** — a named bundle of sources + notes + chats + saved
   searches. Seed already exists (*saved sets*). Promote it to first-class and
   every page gains shared context: search *into* it, compare *within* it, ask
   *over* it, read *with* it. This is NotebookLM's actual unit and the cheapest
   big bet.
2. **Citation anchor** — `path/heading/line/page/snippet/source/score/version`.
   Once any passage is addressable, Search preview, Compare cross-reference, and
   Ask grounding all speak one language and link to each other. This is roadmap
   **B-6**.

---

## 6. AI-for-AI / MCP stance

**Grounded fact:** no MCP server exists, **but the app is already a rich HTTP API
over a local vault** — `search`, `read`, `documents`, `backlinks`/`links`,
`annotations` (incl. `by-tag`), `bookmarks`, `compare`, `tree`, `ai/pack`. It's a
knowledge server that happens to have a UI.

**Two directions:** the workbench *consumes* AI (Ask — being built) vs the
workbench *serves* AI (API/MCP — nearly free given the surface above).

**What an AI actually wants from the vault:**
- `retrieve(query, scope) → Citation[]` — **the crown jewel, missing (B-6).**
  Relevant cited passages, not the whole vault.
- `search` / `read` / `compare` / `tree` — already exist.
- `get_annotations` / **`add_note`** — **write-back is the sleeper**: let AI work
  *accumulate* in `.airead/memory` instead of evaporating each session.
- `list_changed(since)` — freshness (fingerprint/versions exist).

**DECISION — don't build the MCP server yet (YAGNI, no client).** The prep that
matters — and that the human Ask page needs anyway:
1. Lock the **Citation schema** as a stable contract.
2. Keep **`retrieve`** a clean, provider-agnostic endpoint.

Then MCP is a ~1-day adapter over `/api/retrieve` whenever a client appears.
*Strategic flip:* serving every AI (Claude Desktop/Code, Cursor, …) beats
embedding one. **The file format is the moat, not the app** — a vault where every
passage is addressable and every AI session leaves durable cited memory is a
compounding asset.

---

## 7. Decision log

| # | Decision | Rationale | Status |
|--:|---|---|---|
| D1 | Reader cheap-polish batch (save feedback, outline cap, Esc guard, bookmark validation) | Hours of work, removes "looks broken" friction | Agreed · not started |
| D2 | Reader perf refactor deferred | Gate A = fetch-bound, not render-bound | Deferred (profile first) |
| D3 | Compare → file-first **basket**; keep same-filename/versions as auto-fillers | Engine already takes arbitrary paths; limit is UI framing | Agreed |
| D4 | Compare study-desk = **row of annotatable Reader panes** (not freeform canvas) | Reuses marks engine; reusable toward P7 board | **Chosen** |
| D5 | Compare Rung 2 starts with a **coupling spike** | Size the single-active-doc decoupling before building | Agreed · next action |
| D6 | Search **preview-in-place pane** | Cheap, no ML, answers "clicking redirects" | Recommended |
| D7 | Semantic search = **local** embedding model (sqlite-vec, B-7) | Local-first; no cheap fake for intent | **Open gate (yes/no)** |
| D8 | Ask grounded+cited over **markdown on existing FTS** | No embedding dep, no extraction fork needed | Recommended path |
| D9 | Ask **scope = control**, default folder+nested, reuse Search `SourceSet` | Question decides scope; one mental model | **Chosen** |
| D10 | Ask context includes **notes as a retrievable source** | Ground on literature *and* user's marginalia (RRL) | Agreed direction |
| D11 | Ask **Sources panel** = citations + RRL + transparency in one | Show how the answer was built; trust | Agreed direction |
| D12 | **Notebook** + **Citation** are the two cross-page primitives | Multiplicative, not additive | **Adopted as the spine** |
| D13 | **No MCP server yet**; build the Citation schema + clean `retrieve` instead | YAGNI until a client; MCP = thin adapter later | **Chosen** |

---

## 8. Open questions / next actions

- **Compare:** start Rung 1 (basket) or run the Rung-2 coupling spike first? *(unanswered)*
- **Search:** commit to a local embedding model — **yes/no**? (D7 gate)
- **Ask:** confirm the build order (retrieval+Sources panel → notes-as-source → embeddings).
- **Contract:** sketch the concrete **Citation schema** + `retrieve`/`memory`
  endpoints — the thing both the UI and a future MCP server lock onto. *(offered, not yet done)*

---

## 9. Recommended first move

Build **`retrieve → Citation[]` (FTS-backed) + the Ask Sources panel**, with a
stable Citation schema. It is the single layer that: makes Ask trustworthy and
scalable, powers Search preview and Compare cross-reference, and *is* the AI
contract a future MCP server would expose — all without a new dependency.
