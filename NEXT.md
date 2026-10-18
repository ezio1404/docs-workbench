# What's Next — Feature Flow

**As of 2026-06-28.** The one-page flow of what's left to build, in order.
Full status lives in [`ROADMAP.md`](ROADMAP.md); this file is only the
"what do I implement next" view distilled from §3–§5 there.

> 5 product tracks shipped, BE/DB foundation done. Version-aware Compare (BE
> H-30) shipped 2026-06-26, FE "Compare versions" affordance wired 2026-06-26.
> The fork is **committed (infra-first) 2026-06-26**: BE Phase A's dep-light
> control plane (A-4 cache + A-5 jobs) landed; **A-1 Docling + A-2 OCR both
> shipped 2026-07-05** (PDFs/scans/images retrievable from the extraction cache,
> citations carry page/engine/confidence). Phase A is done except the optional
> A-3 MarkItDown spike.
>
> **2026-06-28 page-value session** ([`PAGE-VALUE-DISCUSSION-2026-06-28.md`](PAGE-VALUE-DISCUSSION-2026-06-28.md))
> reframed the near-term: the **Notebook + Citation** spine and a grounded+cited
> **Ask over markdown** are the highest-value next moves — and the markdown slice
> is **unblocked** (no embedding model, no extraction fork). See "Page-value
> spine — near-term" below.

---

## How to read this file — what kind of change is each task?

Every open task below carries one of these tags so you can tell at a glance
whether you'll *see* anything when it lands:

| Tag | Means | Will you see it? |
|---|---|---|
| `[NEW-UX]` | New screen, panel, or capability in the app | **Yes** — a new thing appears |
| `[UX-POLISH]` | Existing screen behaves better (feedback, fewer clicks) | Yes, but subtle |
| `[PERF]` | Same UI, faster | Only as speed |
| `[INFRA]` | Backend plumbing that enables later UX | **No** — invisible until a `[NEW-UX]` task consumes it |
| `[DECIDE]` | A decision, not code | No |

Each open task also carries:

- **Feature:** — the app feature/page the task targets (Ask · Search · Compare
  · Reader · Notebook · Board · Studio · Indexing), so you know *where* to look
  for its effect.
- **Goal:** — the user-visible win, phrased as "done when …" you can verify in
  30 seconds of using the app.

Rule of thumb: if you finish an `[INFRA]` task and the app looks identical,
that's expected — check its **Feature:** and **You'll see:** lines for which
surface (and which later task) makes it visible.

---

## The flow

```mermaid
flowchart TD
    START([Pick next work]) --> FREE

    FREE["A. Close FE Phase 4 soak<br/>decision only, no code · FE 6→7"]:::done
    FREE --> COMPARE

    COMPARE["B1. Version-aware Compare<br/>BE H-30 · shipped 2026-06-26"]:::done
    COMPARE --> BOARD

    BOARD{"B2. Visual Source Board<br/>north-star P7 · independent"}:::gate
    BOARD -->|needs phase plan + tldraw/Excalidraw decision| BOARD_DO["tldraw canvas +<br/>Assistant Console"]:::ready
    BOARD_DO --> FORK

    FORK{{"C. THE FORK<br/>commit to extraction lane?"}}:::fork
    FORK -->|no / park| PARKED["Default forward work =<br/>polish + Compare only"]:::parked
    FORK -->|yes| A

    A["BE Phase A — Extraction lane<br/>Docling / OCR / MarkItDown · opt-in"]:::chain
    A --> B["BE Phase B — Retrieval lane<br/>POST /api/retrieve · grounded citations"]:::chain
    B --> C["BE Phase C — Studio generators<br/>briefing / FAQ / timeline"]:::chain
    C --> FE7["FE Phase 7 — full dashboards<br/>SSE job status · citations debug"]:::chain
    FE7 --> FE8["FE Phase 8 — Optimistic UI<br/>needs enforced version guards"]:::chain

    classDef done fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef gate fill:#fef9c3,stroke:#ca8a04,color:#713f12
    classDef ready fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    classDef fork fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef chain fill:#f3e8ff,stroke:#9333ea,color:#581c87
    classDef parked fill:#f1f5f9,stroke:#94a3b8,color:#334155
```

---

## Order of operations

| # | Next feature | Gate before coding | Deps |
|--:|---|---|---|
| ~~1~~ | ~~**Close FE Phase 4 soak**~~ | ✅ done 2026-06-26 — soak closed, FE 6 → 7 | none |
| ~~2~~ | ~~**Version-aware Compare** (BE H-30)~~ | ✅ done 2026-06-26 — prefix+vN heuristic, opt-in via `.airead/config.yaml` (DECISIONS.md) | none heavy |
| ~~3~~ | ~~**Decide the extraction fork**~~ | ✅ committed (infra-first) 2026-06-26 — A-4/A-5 landed, A-1 code landed (install deferred) | — |
| 1 | **Page-value first move** — Ask FTS retrieval + **Sources panel** + stable Citation schema (B-6 markdown slice) — ✅ BE `/api/retrieve` + Citation schema + **FE Sources panel (retrieval · scope · doc-level jump)** landed 2026-06-28; ✅ **grounded answer (Option 2 "Use as context")** landed 2026-06-30; ✅ **citation "Open in Reader" nav fix + heading-scroll on jump** landed 2026-07-02 — item complete | None — **unblocked**, does not wait on the fork (D8) | existing FTS |
| ~~2~~ | ~~**Finish A-1** — Docling install → extend retrieval to **PDFs**~~ | ✅ done 2026-07-05 — docling 2.95.0 installed (`uv sync --extra docling`), real 2-page fixture at `tests/fixtures/sample.pdf`, page-number exit criterion green; **PDFs now enter search/retrieve from the A-4 cache (job-driven)** — extract a PDF once (`POST /api/extract`) and it surfaces as a `page`+`engine`-carrying citation in Ask Sources (`p. N` shown). 500 API tests, 0 skips (DECISIONS.md 2026-07-05) | docling |
| ~~1~~ | ~~**A-2 OCR fallback** for images/scanned PDFs~~ | ✅ done 2026-07-05 — spike showed **docling ≥2.95 bundles rapidocr (torch backend): scanned PDFs OCR out of the box, no `[ocr]` install** (extra repointed to a no-op). Image suffixes (`.png .jpg .jpeg .tiff .bmp .webp`) added to the docling lane; citations from extracted docs now carry **`confidence`** (docling's doc-level `ocr_score`, None for born-digital text). E2E: scanned fixture → extract job → citation `page 1 · engine docling · confidence 0.99`. 501 API tests green (DECISIONS.md 2026-07-05) | none — rapidocr came with docling |
| ~~1~~ | ~~`[DECIDE]` **Pick the next lane**~~ | ✅ resolved 2026-07-06 — recommended lane taken: **P-g Notebook** built on the recommended v1 data model (sources-only bundle in `.airead/notebooks.json`, DECISIONS.md 2026-07-06). Visual Source Board (tldraw vs Excalidraw) remains the open `[DECIDE]` | — |
| ~~1~~ | ~~`[DECIDE]` **Visual Source Board — canvas SDK**~~ | ✅ resolved 2026-07-06 — **tldraw** (recommended pick; v5.2.2, React 19-ok, snapshot stored opaquely so the BE stays SDK-agnostic). Watermark caveat noted in DECISIONS.md | — |
| ◐ | `[NEW-UX]` **Visual Source Board** — **rungs 1–2 shipped 2026-07-06**: standalone `/board` route, tldraw canvas, search-to-add doc cards (`meta.path`), save/load `.airead/boards/<name>.json` (e2e: cards + bound arrow survive reload); **card→Open in Reader** (pending-open handoff, DECISIONS.md) + **header Board nav entry**. **Sources rail shipped 2026-07-10** (left panel lists every `meta.path` card, reactive; click → select + zoom-to-card, enables Open in Reader). **Assistant Console shipped 2026-07-10** (rail panel: ask a question → `/api/retrieve` → previewed checklist of proposed source cards → approve/uncheck → add as cards; reuses existing retrieve + `addCard`, no new BE, no LLM; ops are undoable via tldraw history). **Custom card shapes shipped 2026-07-10** (`docCard` — a `BaseBoxShapeUtil` rendering filename title + full-path subtitle instead of a sticky note; `meta.path` preserved so rail + Open-in-Reader are untouched; survives save/reload round-trip). **All board rungs done.** | none — build incrementally | tldraw ✅ |

**The fork is committed (YES).** The chain still unlocks roughly in this order —
but the 2026-06-28 session decoupled the front of it:

```
BE Phase A (extraction)  ← adds PDFs/scans to the retrievable set
   → BE Phase B (retrieval + citations)  ← B-6 markdown slice is UNBLOCKED, runs without A
   → BE Phase C (Studio generators)
   → FE Phase 7 (full SSE/citation dashboards)
   → FE Phase 8 (optimistic UI)
```

> **Decoupling (D8):** grounded+cited Ask over **markdown** runs on existing FTS —
> no Phase A, no embeddings. Phase A only brings **PDFs** into retrieval. Build the
> B-6 markdown slice + Sources panel first; Docling extends it later.

---

## Page-value spine — near-term (2026-06-28)

From [`PAGE-VALUE-DISCUSSION-2026-06-28.md`](PAGE-VALUE-DISCUSSION-2026-06-28.md):
how to give each page more value. Two shared primitives are *multiplicative*
(build once, every page levels up):

- **Notebook / Collection** — a named bundle of sources + notes + chats + saved
  searches. Seed exists (*saved sets*); promote to first-class.
- **Citation** — `path/heading/line/page/snippet/source/score/version` (= **B-6**).
  Once any passage is addressable, Search preview, Compare cross-reference, and
  Ask grounding speak one language. Also the AI/MCP contract (D13).

**Recommended first move:** build `retrieve → Citation[]` (FTS-backed) + the Ask
**Sources panel** with a stable Citation schema. One layer makes Ask trustworthy,
powers Search preview + Compare cross-reference, and *is* the future MCP contract
— **no new dependency**.

| # | Near-term move | Cost | Dep | Decision |
|--:|---|---|---|---|
| P-a | **Ask: FTS retrieval + Sources panel + scope picker** (default folder+nested, reuse Search `SourceSet`); answer cites into ranked passages, click → jump+highlight in Reader | med | none (existing FTS) | D8/D9/D11 · **first move** · ✅ BE `/api/retrieve` + Citation schema + FE Sources panel (retrieve · scope vault/folder/file · click→open cited doc in Reader) done 2026-06-28. Scope defaults **vault** (BE folder filter is exact, not nested). ✅ **Grounded answer landed 2026-06-30** (Option 2 "Use as context": `grounding: Citation[]` on the pack request → BE appends `## Retrieved Sources` to the context — GROUNDED-ASK-INTEGRATION-2026-06-28.md). **Deferred:** heading/line scroll on jump |
| P-b | **Reader cheap-polish batch** — mark save-in-progress feedback, outline "12 of N" (`ReaderOutline.tsx:57`), focus-Esc re-entry guard, bookmark `.trim()` validation | hours | none | D1 · ✅ **landed 2026-06-30**: save buttons show "Saving…" (`ReaderMenus.tsx` create + `ReaderMarksPanels.tsx` both panels); outline shows "· showing 12 of N" when capped; bookmark inline edit now trims on save (matches create). **Focus-Esc guard skipped** — the keydown dispatcher already drops `event.repeat`/`defaultPrevented` and a single Esc has no competing binding, so the "bounce" has no repro (verify-first if it resurfaces). `tsc` + line-lint green |
| P-c | **Search: preview-in-place pane** — render the hit in a side pane (reuse Reader surface); answers "clicking redirects me away" | low | none | D6 · ✅ **landed 2026-06-30**: clicking a result body now opens a read-only preview (`SearchPreviewPane.tsx` — reuses `renderMarkdownWithMetadata`, scrolls to the matched heading, sticky header) instead of navigating; the ExternalLink "Open result" button still does the full reader handoff. Self-contained: the pane pulls `vaultId` from `useVault()` + reads via `readDocument`, so no new prop threads through the (line-capped) controller. `tsc` + line-lint green; verified in-browser — URL stays on `/search`, close restores full-width list (`apps/web/playwright/pc-search-preview-*.png`). **Note:** "Open in Reader" inherits the pre-existing cross-route nav gap (same as the old "Open result" button; `fe-workspace-page-nav-gap`) — out of scope for P-c |
| P-d | **Compare: file-first basket + multi-pane** — open any N paths as columns; drop the same-filename framing (keep it as an auto-filler); reuse `compareSelected` | med | none | D3 · agreed · ✅ **landed 2026-06-30 (Option A — reuse file tree).** Selection block is now a **basket of removable path chips** (first = Base, "Set base" reorders) + an inline **"Add files" tree popover** (reuses `TreeItems`/`buildTree`). Built as an **override layer** (`selectedComparePaths` in `CompareProvider`) over the dormant folder model — basket wins when non-empty, folder model stays as auto-seed/reader-handoff fallback (`ponytail:` comment marks the two-model debt). **BE contract correction:** the decision doc's "no backend change" was wrong — `compare_selected` enforced same-name/sibling-folder via `validate_sibling_selection`, with tests encoding it. Implementing agreed **D3**, that validator was **deleted** and replaced with a minimal ≥2 + distinct-paths guard; 3 `test_vault` tests + 1 `test_ai_workflow` test flipped to assert the relaxed contract. Verified in-browser: two **same-folder, differently-named** files (`_ONGOING/metadata-model/CLOSEOUT-HANDOFF.md` + `CHECKLIST.md`) now compare (old contract → 400) — `apps/web/playwright/pd-compare-basket-*.png`. `tsc` + line-lint green; 493 API tests green (2 docling skips). **B (search-to-add) / D (open-tabs seed) remain fast-follows** on the same basket model. |
| P-e | **Compare: annotatable panes** — per-pane highlight + notes | med | ~~spike~~ ✅ | D4/D5 · ✅ **coupling spike done 2026-06-30** (COMPARE-ANNOTATABLE-PANES-SPIKE-2026-06-30.md). Sizing: **small-to-medium, not a rewrite** — `Reader` surface, mark cache, and `createAnnotation/createBookmark` API are all already path-scoped; only `useMarksActions` is single-active-doc-coupled (reads `useReader().activeDocument` + navigates to the Reader page on save). Build = one `<MarksProvider>` **per pane** (per-path cache underneath = the multi-doc store; no provider rewrite). **Two decisions surfaced for review:** (1) per-pane save wiring — fork lean `useComparePaneMarks(doc)` [rec] vs parametrize `useMarksActions`; (2) notes storage — anchored annotations [rec] vs scratch `.md` (= the open D5). ✅ **Landed 2026-07-01** on both recommendations (1A + 2A, COMPARE-ANNOTATABLE-PANES-DECISION-2026-07-01.md): new **Desk** view mode on the Compare page renders the basket paths as a row of independent annotatable `ComparePane` columns — each is a self-contained `<MarksProvider>` + Reader surface + `useComparePaneMarks` (create annotations/bookmarks bound to `doc.path`, **no** reader-page nav). Reuses the ratio scroll-sync; Diff mode unchanged. Ask/Search selection-menu buttons made optional so the pane menu is just Comment + Bookmark. **Slice 2 (same day):** each pane grew a collapsible **Notes (N)** drawer reusing the pure-props `AnnotationsPanel` (read/delete/resolve; save form stays dormant since panes annotate via the surface menu) — the "notes" half is now create-**and**-manage. `tsc` + line-lint green; verified in-browser (2 same-folder panes, selection→annotate→`POST /api/annotations` 200 without leaving `/compare`, heading-anchored, highlight paints, Notes drawer lists + deletes): `apps/web/playwright/pe-compare-desk-*.png`. **Deferred:** per-pane *bookmark* list (annotations list shipped), open-tabs seed (D), search-to-add (B) |
| P-f | **Notes as a retrievable source** — index annotations + study-desk notes so Ask grounds on the user's marginalia too (RRL) | med | P-a + D-16/D-17 | D10 · agreed · ✅ **Landed 2026-07-02 (BE scan, not FTS-index).** `retrieve.py` now also scans `.airead` annotation sidecars for the scope (reuses D-16 `read_vault_annotations`), token-AND-matches comment/selected_text/heading, and merges matches as `engine="note"` citations (score 250 → surface above body hits, below titles). Flows into the existing Ask Sources panel + grounding with no schema change; FE adds a **NOTE** badge + "your note" meta (`AskSourcesPanel.tsx`). 3 `test_retrieve` tests (inclusion, merge-ranking, folder-scope isolation); 496 API tests green; verified in-browser (note → retrieve → NOTE-badged citation → "Use as context"): `apps/web/playwright/pf-ask-note-as-source.png`. **ponytail:** linear sidecar scan (annotations are few); move to an FTS-indexed lane only if volume grows. Bookmarks not indexed (notes = annotations, 2A) |
| P-g | `[NEW-UX]` **Promote saved sets → Notebook** — first-class bundle Search/Compare/Ask all consume | med | — | D12 · ✅ **landed 2026-07-06.** Data model resolved (recommended defaults): v1 = named bundle of **source paths** in `<vault>/.airead/notebooks.json` (`airead.notebooks.v1`); notes/chats/saved-searches = future additive fields; on the wire "notebook" is FE-only over the existing `saved-set`+`paths` lane (zero BE scope change). BE `notebooks.py` + `/api/notebooks` CRUD (504 API tests green); FE `useNotebooks` + Compare basket **Save as notebook / Load notebook** + Search **Notebook** scope select + Ask Sources **Notebook** scope. Done-when met in-browser: one saved notebook drove Search (scoped hits only), Compare (basket restore), and Ask (citations from members only) in a single session — `apps/web/playwright/pg-notebook-*.png`. **Deferred:** rename/delete UI (API exists), notebook scope across reload |

**Deferred / verify-first (don't build blind):** keyboard-accessible mark creation
+ stale-mark integrity warning (Reader); Reader perf refactor — Gate A says
**fetch-bound, not render-bound**, profile a real large doc + 100 marks first (D2).

**Resolved — Compare start order (2026-06-28): basket (P-d) first.** It's the
standalone win — fixes the same-filename gating that drops Compare to zero on real
vaults, reuses `compareSelected`, needs no investigation. The ~30-min coupling
spike only sizes P-e (annotation), so run it **in parallel** — it gates the next
rung, not this one.

---

## Open questions — no decision yet `[DECIDE]`

Genuinely undecided. Each blocks something downstream; resolve it before the
dependent build, not before — sequenced, not all up front.

| Question | Blocks | What resolves it |
|---|---|---|
| **D7 — commit to a local embedding model?** (`sqlite-vec` + embeddings, = B-7) | Semantic Search + semantic Ask recall (the "knows what you mean" upgrade). FTS retrieval + citations ship without it. | A yes/no. Local-only (local-first), no API; no cheap fake for intent. |
| ~~**Notebook — data model + persistence** (D12)~~ | ~~P-g~~ | ✅ **Resolved 2026-07-06** — v1 = named source-path bundle in `.airead/notebooks.json`, additive fields later (DECISIONS.md); P-g shipped on it |
| ~~**Compare notes — storage** (study-desk Rung 3)~~ | ~~P-e notes column~~ | ✅ **Resolved 2026-07-01 (D5 → anchored annotations, Decision 2A).** A pane note = an anchored annotation (reuse marks engine + `.airead` sidecar); feeds P-f. Scratch `.md` deferred (YAGNI, no ask). |
| ~~**Visual Source Board — canvas SDK** (⛏)~~ | ~~the P7 board surface~~ | ✅ **Resolved 2026-07-06 — tldraw** (DECISIONS.md); first board rung shipped on it same day |
| **Ask build order — confirm** | sequencing P-a → P-f → embeddings | Owner confirms: FTS retrieval + Sources panel → notes-as-source → embeddings |

> **Already resolved this session** (so they're *not* open): **Citation schema =
> forward-compat union, locked + implemented 2026-06-28** (CITATION-SCHEMA-DECISION-2026-06-28.md);
> Compare start order = basket-first; Compare surface = annotatable Reader panes,
> not a freeform canvas (D4); **Compare notes storage = anchored annotations
> (D5, resolved 2026-07-01, Decision 2A)**; MCP server = not yet (D13); Ask scope = control
> defaulting to folder+nested (D9). See the decision log in `PAGE-VALUE-DISCUSSION-2026-06-28.md`.

---

## Explicitly NOT next (evidence-gated)

- **DB Phase 3** (Postgres + pgvector) — only with a documented SQLite bottleneck.
- **DB Phase 4** (Celery + Redis) — only after Phase 3 exists.
- **BE G-28** — needs extraction (A-1).
- **ZenNotes Evolution Stage-B installers** — parked.
- **MCP server** — not yet (D13, YAGNI: no client). The app is already a rich
  local HTTP API; MCP is a ~1-day adapter over `/api/retrieve` once a client
  appears. Prep instead: lock the **Citation schema** + keep `retrieve`
  provider-agnostic (both needed by the human Ask page anyway).
- **Semantic search / embeddings** (B-7, `sqlite-vec`) — **open yes/no gate (D7)**.
  Local model only (local-first); no cheap fake for "intent". FTS ships retrieval
  + citations first; embeddings are the optional semantic upgrade on top.

---

## Phase checklist

Tasks grounded in `_ONGOING/upgrade-plan/{BE,FE,DB}-PLAN.md` and
`_ONGOING/local-knowledge-workbench-roadmap.md`. `⛏` = gated/blocked, decide before coding.

### ☑ FE Phase 4 — close the soak *(done 2026-06-26, no code)*
- [x] Retired the router-compatibility soak; FE Phase 4 marked complete (FE 6 → 7 by count). `urlState.ts` stays load-bearing — see DECISIONS.md 2026-06-26.

### ☑ Version-Aware Compare — BE **H-30** / north-star P1 *(done 2026-06-26)*
- [x] Heuristic decided: **prefix + vN markers**, opt-in via `<vault>/.airead/config.yaml` (`versions.enabled`) — DECISIONS.md
- [x] `GET /api/documents/{id}/versions` — version discovery (off → doc is its own only version)
- [x] Compare API gains a `version_pair` mode; existing path-based Compare unchanged until selected
- [x] Tests: heuristic units + same-folder grouping + endpoint/compare routes (`test_versions.py`, 15 tests)
- [x] FE: "Compare versions" button on the Compare page (gated on the active doc, not folder selection, so flat dated-file vaults work). Calls `compareVersions` (`version_pair=true`); BE errors surface inline when versions are off / no siblings. Verified in-browser (`apps/web/playwright/h30-compare-versions.png`). Command-palette entry deferred — workspace-page nav from a route page is a known gap in the in-progress route migration.

### ☑ Visual Source Board — north-star P7 *(all rungs shipped by 2026-07-10)* `[NEW-UX]`
> **You'll see:** a brand-new page — a freeform canvas where docs, search hits,
> citations, and notes are cards you place, group, and connect, with an AI
> console that proposes board edits you approve.
>
> **Feature:** Board (new page). **Goal:** think *spatially* about a research
> question instead of in lists — done when you can lay out 5+ sources as
> connected cards, save the board, and reopen it exactly as you left it.
> **Lazier precursor (D4, 2026-06-28):** the Compare **study-desk** — a row of
> independent **annotatable Reader panes** (file-first basket → open any N paths;
> per-pane highlight + notes, see P-d/P-e). It reuses the marks engine and *is*
> the per-pane primitive this board needs, so the board grows from it rather than
> throwing it away. Chosen over a freeform canvas as the first rung.
- [x] ⛏ Decide canvas SDK — ✅ **tldraw** (2026-07-06, DECISIONS.md; v5.2.2, React 19-ok, watermark caveat)
- [x] New standalone board route — ✅ `/board` (bare page like `/indexing`; sources rail / inspector / Assistant Console are later rungs)
- [x] Board objects — doc cards shipped (search-to-add; select card → **Open in Reader** via the pending-open handoff, DECISIONS.md 2026-07-06); **custom `docCard` shape shipped 2026-07-10** (`BaseBoxShapeUtil`, filename title + full-path subtitle, `meta.path` preserved, survives save/reload) — replaced the built-in note stopgap; citations/annotations/images card variants later. Header **Board** nav entry shipped. **Sources rail shipped 2026-07-10** — left panel derived reactively from `meta.path` cards; click a row → select + zoom-to-card
- [x] Connectors — tldraw built-in arrows bind to cards and survive save/reload; groups/highlights/regions are tldraw built-ins too
- [x] Assistant Console — ✅ **shipped 2026-07-10** (lazy rung): rail panel asks a research question → `/api/retrieve` → previewed **add-card** operations (checklist, uncheck to reject) → approve → cards added (undoable via tldraw history). Reuses existing retrieve + `addCard`; no new BE, no LLM-emitted JSON. Structured multi-op console (move/group/connect) deferred until a use case appears. E2E: `apps/web/playwright/p7-board-assistant-console.png`
- [x] Persist boards as `.airead/boards/<board>.json` sidecars — `airead.board.v1`, opaque tldraw snapshot, `GET/PUT/DELETE /api/boards` (`test_boards.py`)
- [x] Exit: **place + connect cards ✅, save/load sidecar ✅, custom card shape ✅, AI ops previewed ✅** (Assistant Console) — e2e `apps/web/playwright/p7-board-*.png`

---

## ⛏ The fork — extraction → retrieval → citations *(commit or keep parked)*

### ◐ BE Phase A — Extraction lane *(fork committed 2026-06-26, infra-first; heavy parsers still deferred)* `[INFRA]`
> **You'll see:** nothing directly — this whole phase is invisible plumbing.
> Its payoff shows up in *existing* UI: PDF/DOCX/scanned files start appearing
> in Ask Sources citations and Search results, which today are markdown-only.
>
> **Feature:** Ask (Sources panel) · Search — via the retrieval pipeline.
> **Goal:** ask a question and get a cited answer from a PDF that today
> returns nothing — done when a real vault PDF shows up in the Ask Sources
> panel with a page number on the citation.
Infra-first slice landed: dep-light plumbing proven end-to-end with a passthrough
parser so Docling/OCR drop into the same seams without touching it. New module
`apps/api/docs_workbench_api/extraction/` (`parsers`, `cache`, `jobs`, `router`);
`test_extraction.py` (6 tests); 482 API tests green.
- [x] **A-1** Docling parser (PDF/DOCX/PPTX/HTML/XLSX) behind `[docling]` — ✅ **done 2026-07-05**. docling 2.95.0 installed (`uv sync --extra docling --extra dev`); real 2-page PDF fixture at `tests/fixtures/sample.pdf`; `test_docling_pdf_blocks_carry_pages` (page-number exit criterion) green. **Plus the retrieval hookup:** search-index schema v3 — view-only docs with a **fresh A-4 cache entry** are indexed from their page-anchored blocks (`_index_extracted_file`), so extracted PDFs surface in Search and as Ask citations with `page`+`engine` filled; stale cache (edited file) self-evicts. Job-driven only — the indexer never triggers extraction (DECISIONS.md 2026-07-05). E2E proven: scan → extract job → `page: 2, engine: docling` citation.
- [x] **A-2** OCR for images/scanned PDFs — ✅ **done 2026-07-05, no new dependency**: docling ≥2.95 bundles rapidocr (torch backend), so scanned PDFs already OCR through the A-1 lane; the `[ocr]` extra (rapidocr-onnxruntime) was repointed to a no-op. Docling lane now also accepts image suffixes. Citations carry `engine` + **`confidence`** (doc-level `ocr_score`, NaN→None for born-digital docs; search-index schema v4). Exit test `test_docling_ocr_reads_scanned_pdf_with_confidence` (fixture `tests/fixtures/scanned.pdf`) green; e2e scanned→extract→citation `confidence 0.99` proven over HTTP
- [ ] `[INFRA]` **A-3** Optional MarkItDown wrapper (`[markitdown]`) — **Feature:** Ask · Search (more file types retrievable); only after a spike on real vault files
- [x] **A-4** Sidecar cache contract keyed by `(path, mtime, size, parser_name, parser_version)`; `GET /api/cache?path=` (`extraction/cache.py`)
- [x] **A-5** Extraction job control plane — `ProcessPoolExecutor` (forkserver, not threads/BackgroundTasks), `POST /api/extract`, `GET /api/jobs/{id}` + `/events` (SSE `{type,payload,ts}`) + `/cancel`, durable `.airead/jobs/jobs.sqlite3` ledger (`extraction/jobs.py`, `extraction/router.py`)

### ◐ BE Phase B — Retrieval lane *(B-6 markdown slice runs without A; PDFs need A)*
- [~] **B-6** `POST /api/retrieve` → `Citation[]` (path/heading/line/page/snippet/engine/confidence/rank). **Markdown slice landed (2026-06-28, BE):** `retrieve.py` reuses `vault.search_page` (bm25-ranked), packs one passage per heading-section (over-fetch + dedupe, not whole files), reshapes to the stable `Citation` model. Schema locked = forward-compat union, `page`/`confidence`/`version` nullable until A-1/A-2/versions fill them (CITATION-SCHEMA-DECISION-2026-06-28.md). `test_retrieve.py` (4 tests), 486 API tests green. **FE landed (2026-06-28):** `AskSourcesPanel.tsx` — query (defaults to the prompt) + scope picker (vault/folder/file) → ranked Citation cards; click → opens the cited doc in the Reader via `ctx.reader.onOpenTab` + route nav (verified in-browser, `apps/web/playwright/ask-sources-*.png`). Types regenerated into `api-types.ts`; `tsc` + line-lint green. **Grounded answer landed (2026-06-30):** Option 2 ("Use as context") — `grounding: list[Citation] | None` on `AIPackRequest`, `render_context_markdown` appends a `## Retrieved Sources` block (path · heading · line · snippet) when present; FE threads panel citations through `buildRequest` + a grounding chip with clear. `test_ai_workflow.py` +2 (492 API tests green, 2 docling skips); verified in-browser (FE sends `grounding[3]` on the pack request → BE renders the section): `apps/web/playwright/grounded-ask-*.png`. **Remaining:** heading/line scroll on jump (reader URL-ownership gap). ✅ **PDFs entered the set 2026-07-05** (A-1 done — extracted docs indexed from the A-4 cache, citations carry `page`/`engine`); scans wait on A-2.
- [ ] `[UX-POLISH]` **B-7** Hybrid search: MATCH first (done), optional `sqlite-vec` + embeddings lane, score-fused merge — same Search/Ask UI, but results start matching what you *mean*, not just the exact words (gated on D7). **Feature:** Search · Ask retrieval. **Goal:** search finds "auth flow" when the doc says "login sequence" — done when a meaning-only query on the real vault returns a hit FTS misses
- [ ] `[UX-POLISH]` **B-8** Scope filters — shared `SourceSet` model used by both `/api/search` and `/api/retrieve` — **Feature:** Search · Ask; visible as one consistent scope picker across both
- [ ] `[INFRA]` **B-9** ⛏ Optional `PgVectorBackend` behind the `SearchBackend` protocol — **Feature:** Search backend only, no UI change (gated on B-7 landing + DB Phase 3)

### ☐ BE Phase C — Studio generators *(each requires `citations: Citation[]`; ~2 weeks each)* `[NEW-UX]`
> **You'll see:** new one-click generators on the Ask page — pick documents,
> press "Briefing" (or FAQ, Timeline…), get a cited artifact you can read and
> jump from back into your sources.
>
> **Feature:** Ask → Studio (new generator buttons). **Goal:** turn a folder of
> raw docs into a study artifact without writing a prompt — done when one click
> on a real vault folder produces a briefing whose every claim clicks through
> to its source passage.
- [ ] `[NEW-UX]` **C-10** Briefing · **C-11** FAQ · **C-12** Timeline
- [ ] `[NEW-UX]` **C-13** Glossary · **C-14** Study guide / flashcards · **C-15** Compare-diff narrative
- [ ] `[INFRA]` `StudioCitationResolver` binds free-text markers → `Citation` rows; fail closed after N retries

### ☐ BE Phase D — Annotation / memory *(also behind A)* `[INFRA]`
> **Feature:** Reader marks · Ask memory (future surfaces). **You'll see:**
> nothing until an FE surface consumes it — these endpoints enable future
> "all my notes tagged X" views and Ask remembering past chats.
- [ ] `[INFRA]` **D-16** Cross-document annotation graph (`/api/annotations/by-tag`, `/by-source`) — **Feature:** Reader/Compare marks, queried across docs
- [ ] `[INFRA]` **D-17** Memory promotion → `.airead/memory/<path>.chat.md`, re-indexed by Search-4 — **Feature:** Ask (chats become searchable sources)
- [ ] `[INFRA]` **D-18** Entity index (optional, later) — `.airead/index/entities.sqlite3` — **Feature:** Search (entity lookups)

### ☐ FE Phase 7 — full dashboards *(foundation slice shipped; these are the gated rest)* `[NEW-UX]`
> **Feature:** Indexing (new page) · Document inspector (new page) · Ask.
> **You'll see:** three new/upgraded pages — a live extraction-progress
> dashboard, a per-document inspector, and Ask growing Studio buttons.
> **Goal:** never wonder "did it finish indexing my PDFs?" — done when a
> running extraction shows live progress you can watch.
- [ ] `[NEW-UX]` `/indexing` extraction job dashboard — SSE `GET /api/jobs/{id}/events` (needs BE A-5), reuse `AIChatProvider` envelope
- [ ] `[NEW-UX]` `/documents/$id` metadata + versions + chunks debug (needs BE B + DB chunk tables)
- [ ] `[NEW-UX]` `/ask` becomes the Studio entry surface (one button per BE Phase C generator)

### ☐ FE Phase 8 — Optimistic UI *(do not enable earlier)* `[PERF]`
> **Feature:** Reader marks · bookmarks · rename/move — every mutating surface.
> **You'll see:** no new UI — saves just feel instant instead of waiting on the
> server round-trip. **Goal:** done when creating an annotation on the slow
> /mnt/c vault paints immediately instead of after the save completes.
- [ ] ⛏ Wait for BE `document_version_id` on mutation payloads (BE B + DB Phase 2)
- [ ] Enable per-surface behind a flag: annotations · bookmarks · memory promotions · rename/move
- [ ] Each mutation sends cached `document_version_id`; on conflict roll back + toast

### ☐ DB Phase 3 — Postgres + pgvector *(only with a proven SQLite bottleneck)* `[PERF]` `[INFRA]`
> **Feature:** none — storage layer under Search/marks. **You'll see:**
> nothing — same app, swapped engine. Only pursued if SQLite measurably chokes.
- [ ] `db/` dir (SQLAlchemy 2 models + Alembic), install `pg_trgm`/`pgvector` on connect
- [ ] `PgVectorBackend(SearchBackend)`; `POST /api/admin/migrate-to-postgres` round-trip; CI matrix slot
- [ ] Exit: top-K overlap > 0.8 vs SQLite; migration loses no data; degrades gracefully without `[postgres]`

### ☐ DB Phase 4 — Celery + Redis *(only when Phase 3 lands)* `[INFRA]`
> **Feature:** none — job queue under the Indexing dashboard. **You'll see:**
> nothing — background jobs move to a different queue.
- [ ] `workers/` Celery app; move A-5 handlers to Celery tasks under `[celery]`
- [ ] `BackgroundTaskBackend` protocol so `ProcessPoolExecutor` and Celery share an interface + the same state machine
