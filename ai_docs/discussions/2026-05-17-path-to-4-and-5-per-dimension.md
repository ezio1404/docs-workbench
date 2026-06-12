# docs-workbench — Path to 4+ and 5 Per Dimension

Date: 2026-05-17 (Asia/Manila)
Author: Rating-to-roadmap pass (Claude)
Status: Actionable plan with phase tracker — concrete deliverables per dimension
Tracking updated: 2026-05-18 (Asia/Manila)

Companion to
[`2026-05-17-project-rating-and-suggested-topics.md`](./2026-05-17-project-rating-and-suggested-topics.md).

That file scored the project today.
This file says **what work moves each score to 4, and what makes it a 5.**

Every dimension follows the same shape:

- **Today** — one line on current state with the score.
- **Phase tracker** — checkbox-driven status rows for moving the dimension
  through 4 and then toward 5.
- **Reach 4 (strong, differentiated)** — concrete deliverables, naming
  real files and endpoints. This is the should-do list.
- **Reach 5 (best-in-class for the chosen scope)** — what would make this
  *the* tool a reader-app reviewer points at. This is the could-do list.
- **Acceptance signal** — how we know we landed it.

Scope reminder: "best-in-class" is measured *within docs-workbench's chosen
scope* — a local-first source-grounded reader. A 5 is not "we became a
NotebookLM clone"; a 5 is "for the workflows we said we support, this is
the cleanest tool available."

---

## Completion Tracking Protocol

Use this protocol before changing any phase checkbox from `[ ]` to `[x]`.

1. Verify the phase against the acceptance signal and named files/surfaces.
2. Run `$ai-documentation-policy`.
3. Create or update the required closeout under
   `ai_docs/closeouts/YYYY-MM-DD-<dimension>-phase-<n>.md`.
4. Link that closeout in the phase row or in a short note directly under the
   tracker.
5. Update `docs/context/current.md`, `DECISIONS.md`, or an ADR only if the
   policy says the completed phase changed current state or created a durable
   decision.

Status key:

- `Not started` - no implementation or verification work has begun.
- `In progress` - scoped work exists, but the phase is not accepted yet.
- `Blocked` - the next action is waiting on a decision or dependency.
- `Complete` - acceptance evidence exists and `$ai-documentation-policy` was
  used for the closeout.
- `Historical baseline` - the score was already true when this rating snapshot
  was created; future changes still need the policy gate before checking a
  new phase complete.

---

## 1. UX — 4 → 5

**Today (4 / 5).** Tab model with shared subject, lineage breadcrumbs for
Reader → Compare/Search/Ask, selection actions, command palette, first-run
state.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | UX-0 Baseline score | Historical baseline | Hold 4 | Current tab model, shared subject, lineage breadcrumbs, selection actions, command palette, and first-run state remain true. | Historical snapshot; use `$ai-documentation-policy` for future completion changes. |
| [ ] | UX-1 Defend the 4 | Not started | Defend 4 | Cross-tab state stays owned by `ReaderTabs.tsx`, `SubjectContextBar.tsx`, `LineageNotice.tsx`, and the keyboard map remains complete. | Required before `[x]`. |
| [ ] | UX-2 Consolidate workspaces | Not started | Move toward 5 | Settings tab and Workspace tab exist without scattering control ownership. | Required before `[x]`. |
| [ ] | UX-3 Complete cross-tab flow | Not started | Move toward 5 | Full lineage graph and per-tab empty-state coaching cover Reader, Compare, Search, Ask, Settings, and Workspace. | Required before `[x]`. |
| [ ] | UX-4 Prove the 5 | Not started | Reach 5 | Keyboard parity and reload persistence pass the cold-reviewer flow in the acceptance signal. | Required before `[x]`. |

### Reach 4 (already there — defend it)

Already at 4. Defense work:

- Keep `ReaderTabs.tsx` / `SubjectContextBar.tsx` / `LineageNotice.tsx` as
  the *only* surfaces that own cross-tab state. If a new feature adds a
  fifth tab, it must read from the same subject store.
- Lock in the keyboard map. Every action reachable from the action rail
  must have a shortcut listed in the command palette.

### Reach 5 (best-in-class)

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **Settings tab behind a gear icon** — pull scattered controls (theme, AI provider, prefetch toggles, vault path) into one panel. | New `apps/web/src/components/SettingsWorkspace.tsx`; route through `WorkspaceProvider.tsx`. |
| 2 | **Workspace tab** for synthesis across docs (pinned excerpts, notes, exported brief). | `features/workspace/WorkspaceProvider.tsx` (skeleton exists), new `WorkspaceTab.tsx`. |
| 3 | **Lineage graph** that covers every tab pair, not just Reader → X. Compare → Ask, Search → Reader, Ask → Compare must all leave a trail. | Extend `features/workspace/handoffs.ts` and `LineageNotice.tsx`. |
| 4 | **Empty-state coaching** per tab. First-time Compare shows "pick a counterpart"; first-time Search shows the scope chip; first-time Ask shows the context tray. | `FirstRunState.tsx` becomes per-tab, not per-app. |
| 5 | **Full keyboard parity.** Every mouse-only action gets a binding. Command palette becomes the canonical reference. | `CommandPalette.tsx`, `CommandPaletteProvider.tsx`. |
| 6 | **Selection persistence across reload.** Subject + selection survive a refresh via URL state and `workspaceStorage.ts`. | `features/url-state/useUrlSync.ts`, `features/persistence/workspaceStorage.ts`. |

**Acceptance signal.** A cold reviewer can open a vault, perform
Reader → Compare → Ask → Search → back to Reader, refresh the page, and
land on the exact same subject + selection with breadcrumbs intact. No
mouse required.

---

## 2. Reader feature depth — 4 → 5

**Today (4 / 5).** Markdown + Obsidian + text parsers, headings,
frontmatter, image lightbox, view-only readers for office formats,
annotations + bookmarks persisted to `.airead/`.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | Reader-0 Baseline score | Historical baseline | Hold 4 | Parser registry, Markdown/Obsidian/text parsing, view-only readers, annotations, bookmarks, and `.airead/` persistence remain true. | Historical snapshot; use `$ai-documentation-policy` for future completion changes. |
| [ ] | Reader-1 Defend extension boundaries | Not started | Defend 4 | New formats enter through `file_parsers/`; `.airead/` remains the sidecar convention. | Required before `[x]`. |
| [ ] | Reader-2 Add searchable text sources | Not started | Move toward 5 | `.mdx` safe rendering and extracted sidecars for view-only formats are available to Search and Ask. | Required before `[x]`. |
| [ ] | Reader-3 Stabilize reader memory | Not started | Move toward 5 | Heading-stable anchors and per-document reading-position memory survive source edits and reloads. | Required before `[x]`. |
| [ ] | Reader-4 Deepen reader actions | Not started | Move toward 5 | Scroll-linked outline, note reordering, image OCR badges, and Ask handoff from OCR text are implemented. | Required before `[x]`. |
| [ ] | Reader-5 Prove the 5 | Not started | Reach 5 | A 200-page PDF sidecar can be searched and cited with a heading anchor that survives re-extract. | Required before `[x]`. |

### Reach 4 (already there — defend it)

- Keep the parser registry under `apps/api/docs_workbench_api/file_parsers/`
  as the single extension point. Any new format adds a parser, not a
  branch in `main.py`.
- Keep `.airead/` as the sidecar convention (`DECISIONS.md` 2026-05-13).

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **`.mdx` safe rendering** (no JSX execution). | New `file_parsers/mdx.py`; renderer in `ReaderWorkspace.tsx`. |
| 2 | **PDF/DOCX/XLSX/CSV/HTML text extraction sidecars** at `.airead/cache/<path>.extracted.md`. View-only behavior unchanged; search and ask index the sidecar. | `file_parsers/view_only.py`, new `file_parsers/extractors/`. |
| 3 | **Heading-stable anchors** so bookmarks/annotations survive doc edits (hash the heading path, not the line number). | `annotations.py`, `bookmarks.py`, `models.py`. |
| 4 | **Outline that scrolls with the reader** and supports drag-to-reorder for personal notes (not the source doc). | `ReaderWorkspace.tsx` outline pane; `MarksProvider.tsx`. |
| 5 | **Image alt-text + OCR badge** on figures the user has OCR'd; click pipes OCR text into Ask. | `ImageLightbox.tsx`, new `.airead/cache/<img>.ocr.md` sidecar. |
| 6 | **Reading position memory** per document, per vault. Open a doc, get back to where you were. | `features/persistence/workspaceStorage.ts`, `ReaderProvider.tsx`. |

**Acceptance signal.** Open a 200-page PDF: view-only render is instant,
`Search` finds a phrase from page 137 via the sidecar, `Ask` cites the
PDF with a heading anchor that survives a re-extract.

---

## 3. Compare — 3 → 4 → 5

**Today (3 / 5).** `GET /api/compare` with sibling + same-name heuristics.
Compare v2 (5 counterpart modes, N-way, saved sets) is in the proposal
in `2026-05-16-ux-redesign-flow-and-tabs.md`.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [ ] | Compare-1 Pairing modes | Not started | Reach 4 | Sibling, same-name, versioned, cross-folder, and manual-pin counterpart modes are available. | Required before `[x]`. |
| [ ] | Compare-2 Heading navigation | Not started | Reach 4 | Sync-scroll locks on heading boundaries and selection-aware diff hints highlight counterpart headings. | Required before `[x]`. |
| [ ] | Compare-3 Saved review sets | Not started | Reach 4 | Saved compare sets persist under `.airead/compare/<slug>.md` and reload correctly. | Required before `[x]`. |
| [ ] | Compare-4 N-way review | Not started | Move toward 5 | Three or more panes work with one scroll leader and no layout collapse. | Required before `[x]`. |
| [ ] | Compare-5 Semantic handoff | Not started | Reach 5 | Semantic prose diff and Compare-to-Ask handoff seed the ask context with both docs and the diff hunk. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **5 counterpart modes**: sibling, same-name, versioned (`prd-v1.md` ↔ `prd-v2.md`), cross-folder (`docs/api/foo.md` ↔ `ai_docs/foo.md`), manual pin. | `vault.py` (counterpart resolution), `apps/api/.../main.py:478` (`/api/compare`), `CompareWorkspace.tsx`. |
| 2 | **Sync-scroll** that locks on heading boundaries, not pixel offsets. | `CompareWorkspace.tsx`, `CompareProvider.tsx`. |
| 3 | **Selection-aware diff hints** — clicking a Markdown heading in one pane scrolls and highlights the counterpart heading in the other. | `CompareWorkspace.tsx`. |
| 4 | **Saved compare sets** persisted to `.airead/compare/<slug>.md` so a 4-doc review pair survives a session. | New `apps/api/.../compare_sets.py`; `CompareProvider.tsx`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 5 | **N-way compare** (3+ panes) with a single scroll-leader. | `CompareWorkspace.tsx`. |
| 6 | **Semantic diff** for prose — group reorderings and rewrites instead of line-diff noise. | Backend: token + heading + sentence diff; render in `CompareWorkspace.tsx`. |
| 7 | **Compare-to-Ask handoff** that drops both docs into the ask context tray with the diff hunk as the seed prompt. | `features/workspace/handoffs.ts`, `AskWorkspace.tsx`. |

**Acceptance signal.** Pick two PRD versions, hit Compare, see headings
aligned, ask "what changed about the north-star metric?" — the answer cites
the exact hunk in both panes.

---

## 4. Search — 2.5 → 4 → 5

**Today (2.5 / 5).** `GET /api/search` is a substring scan. Fine for small
vaults; degrades fast.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | Search-1 Index foundation | Complete | Reach 4 | SQLite FTS5 index is keyed by vault fingerprint and rebuilt when the fingerprint changes. | Closeout: `ai_docs/closeouts/2026-05-18-search-1-index-foundation.md`. |
| [x] | Search-2 Result quality | Complete | Reach 4 | Results include snippet highlights, heading context, line context, and stable model fields. | Closeout: `ai_docs/closeouts/2026-05-18-search-2-result-quality.md`. |
| [x] | Search-3 Scope and handoff | Complete | Reach 4 | Vault/current-folder/current-doc/saved-set scope chips work, and Search-to-Reader scrolls to matched headings. | Closeout: `ai_docs/closeouts/2026-05-18-search-3-scope-and-handoff.md`. |
| [ ] | Search-4 Sidecar coverage | Not started | Reach 4 | Extraction sidecars are indexed alongside source Markdown/text files. | Required before `[x]`. |
| [ ] | Search-5 Hybrid search | Not started | Move toward 5 | Local lexical + semantic search works through `semantic:` or equivalent explicit mode. | Required before `[x]`. |
| [ ] | Search-6 Search memory loop | Not started | Reach 5 | Saved searches and Ask-history query expansion are persisted and visibly scoped. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **SQLite FTS5 index** keyed by vault fingerprint, rebuilt on fingerprint change. | New `apps/api/.../search_index.py`; integrate with `vault.py:scan_fingerprint`. |
| 2 | **Snippet highlights** with heading + line context. | Update `SearchMatch` in `models.py`; render in `SearchWorkspace.tsx`. |
| 3 | **Scope chips**: vault / current folder / current doc / saved set. | `SearchWorkspace.tsx`, `SearchProvider.tsx`. |
| 4 | **Search-to-Reader handoff** scrolls to the matched heading, not the byte offset. | `features/workspace/handoffs.ts`, `ReaderProvider.tsx`. |
| 5 | **Search indexes the extraction sidecars** from Reader item 2 above, so PDF/DOCX content is searchable. | `search_index.py` reads `.airead/cache/**/*.extracted.md`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 6 | **Hybrid lexical + semantic** with `sqlite-vec` (or equivalent), local-only. | `search_index.py`, model wiring through `ai_agents.py` for embeddings. |
| 7 | **Saved searches** as sidecars under `.airead/searches/<slug>.md`. | New endpoint, `SearchProvider.tsx`. |
| 8 | **Query expansion via the active session memory** — Ask history primes the next search. | Hook `ai_memory.py` into `search_index.py`. |

**Acceptance signal.** 10k-file vault: cold search query returns first
results in under 100 ms; the same query with a `semantic:` prefix returns
paraphrase matches and PDF-sidecar hits.

---

## 5. Ask / AI integration — 3.5 → 4 → 5

**Today (3.5 / 5).** Agents pluggable (`ai_agents.py`), sessions and
memory persist as sidecars under `.airead/`, run + streaming endpoints
shipped. UX still maturing.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [ ] | Ask-1 Prompt transparency | Not started | Reach 4 | Context-pack preview shows exactly what will be sent, with removable/toggleable chips. | Required before `[x]`. |
| [ ] | Ask-2 Citation anchors | Not started | Reach 4 | Assistant citations render as anchors and scroll Reader to the cited heading. | Required before `[x]`. |
| [ ] | Ask-3 Session memory control | Not started | Reach 4 | Memory pinning and per-session model/temperature are owned by the session, not global state. | Required before `[x]`. |
| [ ] | Ask-4 Budget visibility | Not started | Reach 4 | Streaming token meter shows tokens used and remaining budget per turn. | Required before `[x]`. |
| [ ] | Ask-5 Two-pass answers | Not started | Move toward 5 | Fast draft + strong final pass can be stopped at draft and still preserves citations. | Required before `[x]`. |
| [ ] | Ask-6 Tooling, recall, local agent | Not started | Reach 5 | Tool-using Ask, cross-session memory recall, and a local-first agent option share the same agent interface. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **Context-pack preview** before send — show the exact prompt that will be sent, with toggles per chip. | `apps/api/.../ai_context.py` already returns the pack; expose in `AskWorkspace.tsx` and `AIChatDrawer.tsx`. |
| 2 | **Citations rendered as anchors** that scroll Reader to the cited heading. | `ChatMessageList.tsx`, `features/workspace/handoffs.ts`. |
| 3 | **Memory pinning** — promote a chat turn into `.airead/memory/<slug>.md` with a one-click "remember this." | `ai_memory.py`, `AIChatProvider.tsx`. |
| 4 | **Per-session model + temperature**, not global. | `AISessionCreateRequest` in `models.py`, `ai_sessions.py`. |
| 5 | **Streaming token meter** — show tokens used + remaining budget per turn. | `ai_agents.py:token_usage_dict` already exists; surface it in `AIChatDrawer.tsx`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 6 | **Two-pass ask**: a fast model drafts citations, a strong model finalizes the answer. The user can stop at the draft. | `ai_agents.py`, new `ai_pipelines.py`. |
| 7 | **Tool-using ask** that can run a Search or open a doc as part of answering, with each tool call visible. | `ai_agents.py`, render in `ChatMessageList.tsx`. |
| 8 | **Cross-session memory recall** — when a question matches a past session, surface it as a chip in the context tray. | Build on `session-summary-recall-retrieval-strategy.md`. |
| 9 | **Local-first agent option** (Ollama / llama.cpp) wired through the same agent interface. | `ai_agents.py` second concrete agent. |

**Acceptance signal.** Ask a question that needs both Reader and Search;
the answer cites three docs with clickable heading anchors, the prompt
pack is inspectable, the memory turn is promotable, and the same answer
is reproducible offline with a local agent.

---

## 6. Performance — 4 → 5

**Today (4 / 5).** Phases 1–9 shipped. Cold p95 < 250 ms gate held.
Prefetch waste cut from 5–6× to 0–1.24×.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | Perf-0 Baseline score | Historical baseline | Hold 4 | Phase 1-9 performance state, cold p95 gate, and prefetch-waste reduction remain true. | Historical snapshot; use `$ai-documentation-policy` for future completion changes. |
| [ ] | Perf-1 Defend regression gate | Not started | Defend 4 | `tools/reader-perf-cdp-measure.cjs` runs in CI on a fixture vault and prefetch attribution remains collected. | Required before `[x]`. |
| [ ] | Perf-2 Perceptual budget | Not started | Move toward 5 | Time-to-first-readable-paint and time-to-outline-render are measured and budgeted. | Required before `[x]`. |
| [ ] | Perf-3 Adaptive cache policy | Not started | Move toward 5 | Prefetch horizon adapts from hit/waste data and reader cache has a documented memory ceiling. | Required before `[x]`. |
| [ ] | Perf-4 Vault-scale indexing | Not started | Reach 5 | 1k/10k/50k vault benchmarks and a yielding background indexer are wired into verification. | Required before `[x]`. |

### Reach 4 (already there — defend it)

- Keep the measurement script `tools/reader-perf-cdp-measure.cjs` in CI
  on a fixture vault. Regressions should fail the build.
- Keep `readerPerfCollector.ts` collecting prefetch-reason attribution so
  the next regression is debuggable.

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **Perceptual perf budget**, not just p95. Track time-to-first-readable-paint and time-to-outline-render. | `readerPerfCollector.ts`. |
| 2 | **Adaptive prefetch** — measure click-vs-prefetch hit ratio and tune horizon live. Cap waste at 1× per opened doc. | `ReaderResourceCacheProvider.tsx`. |
| 3 | **Vault-scale benchmark** — fixtures at 1k, 10k, 50k files; track scan time, tree render, search latency. | New `tools/vault-scale-bench.cjs`. |
| 4 | **Background indexer** for FTS5 / extraction sidecars that yields to the reader. | Tie into the FTS work from §4. |
| 5 | **Memory ceiling** for the reader cache with a documented eviction policy. | `ReaderResourceCacheProvider.tsx`. |

**Acceptance signal.** A 10k-file vault opens in under 1 s, idle reader
holds steady RAM, and a CI regression on prefetch waste fails the PR.

---

## 7. Implementation quality — 3.5 → 4 → 5

**Today (3.5 / 5).** Clean FastAPI; React has four oversized components
violating `RULES.md`.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | Quality-1 Reader decomposition | Complete | Reach 4 | `ReaderWorkspace.tsx` and `ViewOnlyReaders.tsx` are split into focused files with each target under the agreed line budget. | Closeout: `ai_docs/closeouts/2026-05-18-implementation-quality-decomposition-and-typed-client.md`. |
| [x] | Quality-2 Cache and AI decomposition | Complete | Reach 4 | `ReaderResourceCacheProvider.tsx` and `AIChatProvider.tsx` are split into focused provider/service modules. | Closeout: `ai_docs/closeouts/2026-05-18-implementation-quality-decomposition-and-typed-client.md`. |
| [x] | Quality-3 Effect and line gates | Complete | Reach 4 | `useEffect` audit is complete and a max-file-lines lint gate exists. | Closeout: `ai_docs/closeouts/2026-05-18-implementation-quality-effect-audit.md`; audit: `ai_docs/refactors/2026-05-18-useeffect-audit-and-provider-migration.md`. |
| [x] | Quality-4 Typed client and providers | Complete | Move toward 5 | OpenAPI client generation replaces hand-written fetch wrappers and provider-pattern enforcement is documented. | Closeout: `ai_docs/closeouts/2026-05-18-implementation-quality-decomposition-and-typed-client.md`. |
| [ ] | Quality-5 Backend service split | Not started | Move toward 5 | Routes call service/repository layers instead of growing route-local logic. | Required before `[x]`. |
| [ ] | Quality-6 Vault module split | Not started | Reach 5 | `vault.py` is split into path normalization, fingerprint, scan, and asset-resolution modules. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **Decompose `ReaderWorkspace.tsx`** (1,841 lines as of 2026-05-18) into reader chrome, document surface, outline, selection-actions. Each under ~400 lines. | `apps/web/src/components/reader/*`. |
| 2 | **Decompose `ViewOnlyReaders.tsx`** (855) per format: `PdfReader.tsx`, `DocxReader.tsx`, `XlsxReader.tsx`, `CsvReader.tsx`, `HtmlReader.tsx`. | `apps/web/src/components/view-only/*`. |
| 3 | **Decompose `ReaderResourceCacheProvider.tsx`** (901) into cache store, prefetch engine, and reason attribution. | `features/reader-cache/*`. |
| 4 | **Decompose `AIChatProvider.tsx`** (773) into session state, streaming, memory, context-pack. | `components/AIChatProvider.tsx` → `features/ai/*`. |
| 5 | **`useEffect` audit** — inventory every effect under `apps/web/src/components/`, classify and migrate to providers / reducers per `TODO.md`. | All component files. |
| 6 | **Lint gate** for max file lines (e.g. 500). | `apps/web/eslint.config` or `.eslintrc`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 7 | **Typed API client** generated from FastAPI OpenAPI — no hand-written fetch wrappers. | `pnpm` script reading `/openapi.json`. |
| 8 | **Provider-pattern enforced** — no top-level `useEffect` for state sync; all data flows through providers + reducers. | All `features/**/*Provider.tsx`. |
| 9 | **Backend follows controller → service → repository** (per `RULES.md` BE), not route → ad-hoc module. | Refactor `main.py` routes to call `services/*.py`. |
| 10 | **`vault.py` (771 lines) split** into path normalization, fingerprint, scan, asset resolution. | `apps/api/.../vault/*.py`. |

**Acceptance signal.** No file in `apps/web/src/components/` exceeds 500
lines; component `useEffect` usage is audited and limited to browser/viewer
bridges; OpenAPI client is generated, not written. `AppShell.tsx` remains a
future orchestration split target before this gate is broadened beyond
`apps/web/src/components/`.

---

## 8. Docs & process — 4.5 → 5

**Today (4.5 / 5).** `ai_docs/` is treated as a real artifact, `.agent/`
shared, living state split correctly.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [x] | Docs-0 Baseline score | Historical baseline | Hold 4.5 | `ai_docs/`, `.agent/`, and living state remain split by purpose. | Historical snapshot; use `$ai-documentation-policy` for future completion changes. |
| [x] | Docs-1 Reset living state | Complete | Move toward 5 | `NOW.md` reflects the actual focus and `CHANGELOG.md` backfills shipped phases. | Closeout: `ai_docs/closeouts/2026-05-18-docs-1-living-state-reset.md`. |
| [ ] | Docs-2 ADR hygiene | Not started | Move toward 5 | ADR index exists and large `DECISIONS.md` entries with architecture weight are promoted. | Required before `[x]`. |
| [ ] | Docs-3 Session handoff automation | Not started | Move toward 5 | Session-end hook/script can update `docs/context/current.md` from live state without becoming a transcript log. | Required before `[x]`. |
| [ ] | Docs-4 Public architecture guide | Not started | Reach 5 | `docs/2-architecture/system-design.md` is public-readable and includes folder, request-flow, and sidecar diagrams. | Required before `[x]`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **`NOW.md` reset** — replace template placeholders with the actual current focus. | `NOW.md`. |
| 2 | **`CHANGELOG.md` backfill** for phases 1–9 + UX redesign MVP + view-only readers. | `CHANGELOG.md`. |
| 3 | **ADR index page** at `docs/2-architecture/adr/README.md` that lists ADRs and their status. | `docs/2-architecture/adr/`. |
| 4 | **Promote large `DECISIONS.md` entries to ADRs** — the `.airead/` sidecar decision is ADR-grade. | New `docs/2-architecture/adr/0001-airead-sidecar.md`. |
| 5 | **Session-end hook** (or script) that writes `docs/context/current.md` from the live state. | `tools/handoff.sh`, optional. |
| 6 | **Public-readable architecture page** with diagrams (folder structure, request flow, sidecar layout). | `docs/2-architecture/system-design.md`. |

**Acceptance signal.** A new contributor can read `NOW.md` →
`docs/2-architecture/system-design.md` → the ADR index and be productive
within an hour.

---

## 9. File-type support — 3 → 4 → 5

**Today (3 / 5).** Tier 1 (md/txt) excellent; Tier 2 view-only;
Tier 3 assets served.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [ ] | Types-1 MDX support | Not started | Reach 4 | `.mdx` renders safely without executing JSX and enters through the parser registry. | Required before `[x]`. |
| [ ] | Types-2 Extraction sidecars | Not started | Reach 4 | PDF/DOCX/XLSX/CSV/HTML sidecars are written and made available to Search and Ask. | Required before `[x]`. |
| [ ] | Types-3 Explicit image OCR | Not started | Reach 4 | User-triggered image OCR writes `.airead/cache/<img>.ocr.md` and marks the source image. | Required before `[x]`. |
| [ ] | Types-4 Rich structured formats | Not started | Move toward 5 | Code view, `.pptx`, and `.ipynb` support are implemented without polluting the docs tree. | Required before `[x]`. |
| [ ] | Types-5 Media transcripts | Not started | Reach 5 | Audio/video transcription is explicit, out-of-process, and stored as sidecar transcripts. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **`.mdx` safe rendering** (no JSX execution). | New `file_parsers/mdx.py`. |
| 2 | **Extraction sidecars** for PDF/DOCX/XLSX/CSV/HTML so search indexes content, not just metadata. | `file_parsers/view_only.py`, new `extractors/`. |
| 3 | **OCR pipeline** for images, gated behind explicit user action — writes `.airead/cache/<img>.ocr.md`. | New `extractors/ocr.py` (Docling / RapidOCR per existing strategy doc). |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 4 | **Code view mode** behind a toggle — supports common source files without polluting the docs tree. | New `file_parsers/code.py`, tree filter in `DocumentTree.tsx`. |
| 5 | **`.pptx` view-only rendering** (slide thumbnails + extracted text sidecar). | New `file_parsers/pptx.py`, `ViewOnlyReaders.tsx`. |
| 6 | **Jupyter `.ipynb`** rendered as Markdown + code cells, with outputs visible. | New `file_parsers/notebook.py`. |
| 7 | **Audio / video transcription** behind explicit action — sidecar `.airead/cache/<media>.transcript.md`. | Out-of-process worker. |

**Acceptance signal.** Drop a folder containing `.md`, `.mdx`, `.pdf`,
`.docx`, `.pptx`, `.ipynb`, and `.png` into the picker. Tree shows all,
Search finds content in all, Ask can cite all.

---

## 10. Test coverage — 2.5 → 4 → 5

**Today (2.5 / 5).** `tests/unit`, `tests/integration`, `tests/e2e`,
`tests/security` directories exist. API tests under `apps/api/tests/`.
Coverage is light.

### Phase tracker

| Done | Phase | Status | Target | Exit criteria | Policy gate |
|---|---|---|---|---|---|
| [ ] | Test-1 API endpoint baseline | Not started | Reach 4 | Every endpoint in `main.py` has a happy-path and one error-path test. | Required before `[x]`. |
| [ ] | Test-2 Vault security baseline | Not started | Reach 4 | Path-traversal and symlink tests cover `vault.py` and `vault_tokens.py`. | Required before `[x]`. |
| [ ] | Test-3 Core E2E flow | Not started | Reach 4 | Playwright covers pick folder, open doc, annotate, bookmark, compare, search, and ask. | Required before `[x]`. |
| [ ] | Test-4 Parser snapshots | Not started | Reach 4 | Markdown, Obsidian, text, and view-only metadata outputs have snapshot tests. | Required before `[x]`. |
| [ ] | Test-5 CI gates | Not started | Reach 4 | PR CI runs `just test` and `just e2e` or documented equivalents. | Required before `[x]`. |
| [ ] | Test-6 Hardening suite | Not started | Reach 5 | Property, perf regression, mutation, accessibility, and coverage-floor checks are enforced. | Required before `[x]`. |

### Reach 4

| # | Deliverable | Files / surfaces |
|---|---|---|
| 1 | **API test baseline** — every endpoint in `main.py` has a happy-path + one error-path test. | `apps/api/tests/`. |
| 2 | **Path-traversal + symlink tests** against `vault.py` and `vault_tokens.py`. | `tests/security/`. |
| 3 | **Playwright e2e** for the core flow: pick folder → open doc → annotate → bookmark → compare → search → ask. | `tests/e2e/`. |
| 4 | **Snapshot tests** for parser outputs (`markdown`, `obsidian`, `text`, view-only metadata). | `apps/api/tests/parsers/`. |
| 5 | **CI gate** — `just test` and `just e2e` run on PRs. | `.github/workflows/`. |

### Reach 5

| # | Deliverable | Files / surfaces |
|---|---|---|
| 6 | **Property tests** for path normalization across Linux, WSL, Windows, and macOS forms. | `tests/unit/`. |
| 7 | **Perf regression tests** wired to `tools/reader-perf-cdp-measure.cjs` on a fixture vault. | `.github/workflows/perf.yml`. |
| 8 | **Mutation testing** on `vault.py`, `annotations.py`, `bookmarks.py` (Mutmut for Python). | New `tests/mutation/`. |
| 9 | **Accessibility tests** in Playwright (axe-core). | `tests/e2e/`. |
| 10 | **Coverage floor** enforced in CI (e.g. 70% lines on the API, 60% on the web). | CI config. |

**Acceptance signal.** A PR that touches `vault.py` fails CI when it
regresses path-traversal protection or perf p95; a PR that touches
`CompareWorkspace.tsx` fails CI when it breaks the compare e2e.

---

## Sequencing — what to do first

Optimize for *broad uplift per session*. The order:

1. **§7.1–7.4 (component decomposition)** — unblocks every other web-side
   change. Also closes the active `TODO.md` bullets.
2. **§8.1–8.2 (`NOW.md` reset + `CHANGELOG.md` backfill)** — cheap, big
   credibility win.
3. **§4 (Search FTS5)** — single largest jump in any dimension (2.5 → 4).
4. **§9.2 (extraction sidecars)** — multiplies the value of §4 across
   Tier 2 formats.
5. **§3 (Compare v2)** — next-highest dimension uplift.
6. **§5.1–5.5 (Ask 4)** — pack preview + citations + memory pinning
   change the everyday Ask experience.
7. **§10.1–10.5 (test baseline)** — once the rest of the surface is
   stable enough that tests stop churning.

Each numbered item should land as its own session with a handoff under
`ai_docs/`. The companion rating doc has the suggested file names.

---

## What "5 across the board" actually means

If every dimension hits 5, the project is:

- The **default local reader** for any folder of project knowledge.
- Faster than opening files in an IDE for read-heavy workflows.
- The **cheapest path** from "I have a folder of docs" to "I have a
  cited, source-grounded answer."
- The **most extensible** parser/agent surface in the local-reader space
  (drop in a new file type or agent without touching `main.py`).
- The **best-documented** project of its size — process docs alone
  could be a template.

That is the target. Today the project is at **3.7 / 5 overall**. The
plan above is a credible path to **4.5 / 5 within one quarter** and
**5 / 5 within two**, gated only by author bandwidth.

---

## Sources

Same set as the companion rating doc:
[`2026-05-17-project-rating-and-suggested-topics.md`](./2026-05-17-project-rating-and-suggested-topics.md).
Primary evidence: `apps/api/docs_workbench_api/main.py`,
`apps/web/src/App.tsx`, `apps/web/src/components/*.tsx`,
`apps/web/src/features/**`, `RULES.md`, `TODO.md`, `BACKLOG.md`,
`NOW.md`, `DECISIONS.md`, `CHANGELOG.md`,
`ai_docs/performance/2026-05-17-reader-performance-phase-8-prefetch-tuning.md`,
`ai_docs/discussions/2026-05-16-ux-redesign-flow-and-tabs.md`,
`ai_docs/discussions/supported-file-types-strategy.md`.
