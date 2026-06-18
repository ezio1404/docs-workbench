# QA Fact-Check — Product Positioning & Competitive Claims

Date: 2026-06-16 · Subagent: positioning / competitive QA · Stance: skeptical, grounded
in repo + current (June 2026) web checks.

Scope: pressure-test the **positioning** and **competitive** claims in
`README.md`, `cpo/PRODUCT-CRITIQUE.md`, `ceo/MARKET-CRITIQUE.md`, and
`feature-comparison/zennotes-and-competitors.md`. CTO/implementation correctness
is out of scope (separate QA pass).

Method: read all six grounding docs + PRD + README; verified UI-vs-backend
shipping state in `apps/web/src`; counted tests; ran four web checks on current
Obsidian plugin ecosystem and NotebookLM data handling.

---

## Verdict table

| # | Claim under review | Verdict | Note |
|---|---|---|---|
| 1 | Defensible wedge = "AI-docs cockpit"; only provable user is the author | **CONFIRMED** | Fair to the PRD; strongest available framing. Minor: a 2nd honest user (the author's *future self / any solo builder with an `ai_docs/` pile*) exists and is slightly undersold. |
| 2a | Obsidian: free, local-first, huge plugin ecosystem | **CONFIRMED** | Uncontested. |
| 2b | Obsidian: office formats are "second-class" | **CONFIRMED** | True — DOCX/XLSX/PDF viewing is community-plugin-only, not native. But "second-class" ≠ "absent": multiple mature plugins exist (PDF++, Office Reader, Docxer, OnlyOffice). |
| 2c | Obsidian: "no native local-CLI grounding" | **OVERSTATED** | Literally true (no *native CLI* grounding), but the implied moat is narrower than presented. Copilot/Smart Connections/Local GPT/BMO already do **on-device, no-upload, vault-grounded LLM chat** via Ollama. See claim 6. |
| 3 | NotebookLM/Notion disqualified because cloud/upload | **CONFIRMED (with nuance)** | Fair for this user: files do leave the machine (NotebookLM stores a snapshot on Google infra). Nuance: NotebookLM does **not** train on uploads by default — so "can't upload a private repo" is the honest dealbreaker, not "Google will train on it." |
| 4 | "You compete with Obsidian, not ZenNotes" | **CONFIRMED** | Correct and the single most useful reframing in the review. |
| 5 | CM6 editor was a "strategic mistake to *lead* with" | **CONFIRMED (as worded)** | The review is careful: it says *lead*, not *build*. In-place editing does help close the read→annotate→edit→commit loop; the critique is about marketing emphasis, not the feature. Fair. |
| 6a | "Compare sibling docs" uniquely wins | **CONFIRMED** | No incumbent ships native same-name/sibling compare. Genuinely differentiated. |
| 6b | "AI memory/annotations as diffable sidecars" uniquely wins | **CONFIRMED** | The *committable-sidecar* framing is unique. Caveat: Obsidian annotations are also plain files; the novelty is the `.airead/` *AI-session/memory* model, not annotations-as-files per se. |
| 6c | "Source-grounded AI without upload" uniquely wins | **DISPUTED** | Obsidian + Copilot/Smart Connections does exactly this on-device today. Workbench's edge is *local-CLI* grounding (uses the agent already on disk, no embedding/Ollama setup), not "no-upload grounding" as a category. The matrix ✅ vs Obsidian ⚠️ is too generous. |
| 6d | "Provenance-tagged open metadata over machine-generated frontmatter" uniquely wins | **CONFIRMED (narrow)** | Dataview reads frontmatter, but the *provenance-tagged union across frontmatter + sidecar + path* (ADR-009) is genuinely not a Dataview feature. Keep, but specify *why* it beats Dataview or it reads as overclaim. |
| 7a | Distribution 1.5/5 | **CONFIRMED** | `git clone` + `just setup` + two dev servers, Electron Stage B parked. Accurate. |
| 7b | Docs & process 5/5 | **CONFIRMED (slightly generous)** | Best-in-class is fair; 5/5 leaves no headroom and a stale PRD checkbox (claim below) argues for 4.5. |
| 7c | Overall 4.2 personal / 2.5 shippable | **CONFIRMED** | Both defensible and the *gap* is the right headline. |
| 8a | "426 API tests" | **CONFIRMED** | 437 tests collected today (`pytest --collect-only`); 344 raw `def test_` (rest parametrized). "426" is within drift. |
| 8b | README first line "undersells the differentiator" | **CONFIRMED** | Verified: README line 3 is literally "File reader for folders, similar to documentation website for docs and api." The critique is exactly right. |
| 8c | Feature-comparison ❓ items (hover preview, about-panel) | **CONFIRMED shipped** | `DocumentHoverPreview.tsx`, `ReaderAboutPanel.tsx`, `FacetsView.tsx`, `TagsView.tsx`, `ConnectionsPanel.tsx` all exist — tags/backlinks/facets/about-doc are now UI, not backend-only. The 2026-06-11 grounding doc ("backend only, no UI") is **stale**; the review correctly moved past it. |

---

## Detail

### 1. The central thesis (AI-docs cockpit; only the author is provable)

**CONFIRMED.** The PRD's primary user is a "solo developer/product owner working
across local project docs and generated `ai_docs/` notes" and the secondary is a
"local AI agent operator." The CPO doc's collapse of those into one defensible
user ("the AI-docs operator") is faithful to the PRD, not a strawman. The claim
"the only user you can currently prove exists is yourself" is honest given there
is no installer, no telemetry, and no external users (distribution 1.5/5).

Two small fairness notes:
- The review slightly *under*-credits a legitimate second user that doesn't share
  the author's face: **any solo builder running local coding agents** now
  accumulates an `ai_docs/`-shaped pile. That's a population, not just the author —
  the honest statement is "the only *proven* user is the author," which the review
  does say. Keep the wording precise.
- Is there a **stronger** positioning the review missed? One adjacent framing:
  *"git-native reading layer for agent output"* — i.e. the sidecar/commit story
  (read → ground → annotate → commit) is arguably the sharper wedge than "cockpit,"
  because it's the part Obsidian's AI plugins *don't* do (they don't produce
  diffable, committed AI artifacts). The CEO doc's bet #3 (MCP loop) gestures at
  this but the review never elevates "diffable AI provenance in git" to the
  headline. Minor missed-strength, not an error.

### 2. Obsidian claims

- **Free / local-first / huge ecosystem (2a):** uncontested, CONFIRMED.
- **Office formats second-class (2b):** CONFIRMED but worth softening. Obsidian
  has *no native* DOCX/XLSX/PDF-viewing, but the plugin coverage is real and
  mature (PDF++ for annotation, Office Reader / Docxer / Office Preview for
  DOCX/XLSX/PPTX, OnlyOffice for editing). "Second-class" is the right word;
  "office exports are second-class" should not be read by the reader as "Obsidian
  can't open a DOCX." Workbench's edge here is *zero-setup* (works on first scan,
  no plugin install), which is the honest, narrower claim.
- **No native local-CLI grounding (2c):** OVERSTATED in implication. Literally
  accurate (Obsidian has no built-in "ground a local CLI agent in this file").
  But the surrounding narrative implies Obsidian has no on-device grounded AI at
  all, which is false — see claim 6c.

### 3. NotebookLM / Notion disqualified for being cloud

**CONFIRMED with nuance.** For a user whose hard constraint is "this private repo
must not leave the machine," both are correctly disqualified: NotebookLM creates
"a secure analytical snapshot of your files ... stored on Google's
Infrastructure" — i.e. the bytes leave the device. That is a genuine dealbreaker
and the review is right.

The nuance the review should preserve for intellectual honesty: NotebookLM
**does not train models on uploads** by default and uploads aren't human-reviewed
(verified, June 2026). So the precise objection is *"I cannot upload this repo at
all"* (policy/IP/scale), **not** *"Google will train on my repo."* The current
docs don't overclaim the training angle, but any sharpening of the pitch should
avoid drifting into "they'll train on you," which would be unfair.

### 4. "Competing with Obsidian, not ZenNotes"

**CONFIRMED — strongest claim in the review.** ZenNotes is an *authoring* tool
(Vim, templates, tasks, CSV DBs, calendar); the grounding doc itself frames it as
"which UX patterns to borrow," not a competitor. The user who would adopt
Workbench already has Obsidian open. Every feature should be justified as
"Obsidian + N plugins can't do this, or does it worse." Agree without reservation.

### 5. CM6 editor as a "strategic mistake to lead with"

**CONFIRMED as worded.** Both the CPO and CEO docs are careful to say *lead with*
/ *market on*, and explicitly keep editing "as a convenience." That's the
defensible version. In-place editing genuinely **strengthens** the cockpit wedge
(it closes read→annotate→**edit**→commit without leaving the tool), and the
review acknowledges this. The critique is purely about *positioning emphasis*, and
on that axis it's correct: a CM6 editor invites comparison to ZenNotes/Obsidian
editors, a fight Workbench loses. No overstatement. (One internal-consistency
nit: the README scorecard rates Editing 3.0/5 "competes with full editors now" —
that's the cost the CEO doc is warning about, so the two docs agree.)

### 6. The "uniquely wins" rows — pushed hard

- **6a Compare sibling docs — CONFIRMED unique.** No web evidence of any incumbent
  shipping native same-name/sibling compare. Best-supported uniqueness claim.
- **6b AI memory/annotations as diffable sidecars — CONFIRMED, scope it.** The
  unique part is the `.airead/` *AI-session + memory* model committed beside
  source. Plain annotations-as-files is *not* unique (Obsidian notes are files
  too; PDF++ writes annotations to markdown). The matrix should attribute the win
  to *AI memory/session provenance*, not "annotations as files."
- **6c Source-grounded AI without upload — DISPUTED.** This is the row that needs
  correction. As of June 2026, Obsidian + Copilot (or Smart Connections "Smart
  Chat", Local GPT, BMO) does **vault-grounded RAG chat entirely on-device** via
  Ollama (`localhost:11434`), no upload. So "source-grounded AI without upload" is
  **not** a category Workbench owns. Workbench's *actual* edge is narrower and
  still real: it grounds via the **local CLI agent already installed** (Claude
  Code / Codex / Gemini CLI) with **zero embedding/Ollama setup** and grounds to
  the **exact open file** rather than a similarity-retrieved set. The matrix
  giving Workbench ✅ and Obsidian ⚠️ on this row overstates the gap; it should be
  Workbench ✅ (CLI-native, zero-setup) / Obsidian ✅-with-setup.
- **6d Provenance-tagged metadata — CONFIRMED narrow.** Dataview queries
  frontmatter and is very capable, so "✅ vs ⚠️ Dataview" needs the *why*: the
  unique part is the **provenance-tagged union across frontmatter + sidecar
  `metadata.md` + path conventions reconciled into one namespace** (ADR-009),
  which Dataview does not do. Stated bare, "we have metadata + facets, Obsidian
  only has Dataview" reads as an overclaim.

### 7. Scorecard numbers

- **Distribution 1.5/5 — CONFIRMED.** Verified: no installer; `apps/desktop`
  exists but Electron is Stage-B parked (`PHASE-5-electron-shell.md`,
  `CLOSEOUT-HANDOFF.md`). README start path is clone + `just setup` + run servers.
- **Docs 5/5 — CONFIRMED, slightly generous.** Genuinely best-in-class, but the
  same review flags a **stale PRD checkbox** ("About this doc vs Connections"
  shipped but unchecked) and the 2026-06-11 grounding doc is stale on UI status.
  Those are exactly the "living docs drifted from reality" symptoms a 5/5 implies
  don't exist. 4.5 would be more defensible; not a material error.
- **Overall 4.2 / 2.5 — CONFIRMED.** Both numbers are reasonable and, crucially,
  the review's thesis is the *gap*, which is the correct framing.
- **426 API tests — CONFIRMED.** 437 collected today; the number is honest.

### 8. Where the review is unfair or undersells

- **Undersells (git-native AI provenance):** The strongest differentiator vs the
  Obsidian-AI-plugin stack is *not* "grounded AI" (they have it) but **"AI work
  product that lands as diffable, committed files in your repo."** Obsidian's
  Copilot chat is ephemeral; Workbench's `.airead/` sessions/memory/annotations
  are versioned artifacts. The review has all the pieces but never makes this the
  headline contrast — it's the cleanest answer to "why not Obsidian + Copilot?"
- **Mildly unfair (6c framing):** The matrix implies on-device grounded AI is a
  Workbench-only capability. It isn't anymore. The honest, still-winning claim is
  *zero-setup, CLI-native, exact-file* grounding.
- **Mildly unfair (office "moat"):** Framing view-only office as a moat is thin —
  Obsidian plugins cover viewing *and* annotation (PDF++) and even editing
  (OnlyOffice). Workbench's real office edge is **zero-config, in the same scan**,
  not "only we can show a DOCX."

---

## Corrections the main review should make

1. **Soften / re-scope the "source-grounded AI without upload" uniqueness
   (6c).** Obsidian + Copilot / Smart Connections / Local GPT does on-device,
   no-upload, vault-grounded RAG via Ollama as of 2026. Change the matrix from
   Workbench ✅ / Obsidian ⚠️ to "Workbench ✅ (CLI-native, zero-setup, exact-file)
   / Obsidian ✅ (with Ollama + plugin setup)." Re-pitch Workbench's edge as
   **zero-setup, CLI-native, exact-file grounding**, not "no-upload grounding."
2. **Promote the real moat: git-native AI provenance.** Make "AI sessions /
   memory / annotations as *committed, diffable* files" the headline contrast vs
   the Obsidian AI stack (whose chat is ephemeral). This is the cleanest "why not
   Obsidian + Copilot?" answer and the review currently buries it.
3. **Attribute 6b precisely.** The unique part is the `.airead/` *AI-session/memory*
   model, not "annotations as files" (Obsidian/PDF++ also write annotations to
   files).
4. **Justify 6d against Dataview explicitly.** State that the win is the
   *provenance-tagged union across frontmatter + sidecar + path* (ADR-009), which
   Dataview does not do — otherwise "✅ vs ⚠️ Dataview" reads as overclaim.
5. **Add the NotebookLM nuance.** Keep the cloud/upload disqualification, but note
   NotebookLM does not train on uploads by default; the honest objection is
   "cannot upload a private repo," not "they'll train on it."
6. **Soften "office formats second-class" / the office "moat."** Accurate as
   "second-class (plugin-only, not native)"; reframe Workbench's edge as
   *zero-config in the same scan*, since Obsidian plugins do view, annotate, and
   even edit office files.
7. **Consider Docs 4.5/5, not 5/5**, given the review itself found a stale PRD
   checkbox and a stale grounding doc — minor, optional.
8. **Fix the README first line** (the critique is verified correct): line 3 is
   "File reader for folders…", which undersells the AI-docs-cockpit differentiator.

---

## Sources (web checks, June 2026)

- [Obsidian + Local LLM: 5 Plugins (2026)](https://www.promptquorum.com/power-local-llm/local-llm-with-obsidian-2026)
- [Local AI + Obsidian](https://localaimaster.com/blog/local-ai-obsidian-integration)
- [Smart Connections — Copilot alternative](https://smartconnections.app/obsidian-copilot/)
- [NotebookLM privacy/training (Google support)](https://support.google.com/notebooklm/answer/17004255?hl=en)
- [NotebookLM data security guide (Devoteam)](https://www.devoteam.com/expert-view/a-guide-to-notebooklm-data-security/)
- [obsidian-docx-viewer](https://github.com/gk2k23/obsidian-docx-viewer)
- [PDF++ (obsidian-pdf-plus)](https://github.com/RyotaUshio/obsidian-pdf-plus)
- [Obsidian OnlyOffice plugin](https://github.com/PixeroJan/obsidian-onlyoffice)
