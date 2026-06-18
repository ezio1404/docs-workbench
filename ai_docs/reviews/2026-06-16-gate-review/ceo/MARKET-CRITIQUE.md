# CEO Standpoint — Market & Strategy Critique

Date: 2026-06-16 · Stance: gate to real-world users · Scope: market, moat, positioning, go/no-go

> The CEO question: is there a market, a defensible wedge, and a reason a stranger
> picks this over what they already use? "I built it well" is not a strategy.

---

## 1. The market reality

You are entering the **most overcrowded category in software**: local Markdown /
notes / knowledge tools. The incumbents are free, mature, beloved, and already
installed:

- **Obsidian** — free, local-first, enormous plugin ecosystem, graph, backlinks,
  Canvas, community. **This is your real competitor, not ZenNotes.**
- **Notion** — cloud, collaboration, databases, AI, polish, mobile. Owns teams.
- **ZenNotes** — your design inspiration; a keyboard-first local editor with Vim,
  tasks, CSV databases, calendar, MCP, Raycast, signed installers.
- **Docusaurus / Mintlify** — published documentation sites.
- **NotebookLM** — cloud, source-grounded AI over uploaded docs. The closest
  *conceptual* competitor to your Ask surface.

In a crowded market, "another good notes app" dies. **You only survive on a wedge
nobody else is standing on.** The good news: you already built one and are
under-claiming it.

---

## 2. The wedge that's actually defensible: the AI-docs cockpit

Every incumbent assumes **a human authored the documents.** Your real user has the
opposite problem: **a swarm of local AI agents generated the documents** —
`ai_docs/`, closeouts, ADRs, ledgers, handoffs, discussion logs — faster than any
human can read them, and that pile lives in a private repo that must not be
uploaded.

Nobody is squarely aimed there:

| Incumbent | Why it doesn't serve the AI-docs operator |
|---|---|
| Obsidian | Assumes you write the notes; no native "ground a local CLI agent in this exact file"; office exports are second-class. |
| Notion / NotebookLM | **Cloud.** The honest disqualifier is *you can't upload a private repo* — not a training-data risk (NotebookLM does not train on uploads by default). For the target user, "no upload" is still a hard line. |
| Docusaurus | For *publishing*, not for *reading a working folder* that changes every agent run. |
| ZenNotes | An *authoring* tool; doesn't center reading/grounding generated docs. |

Your differentiated, already-shipped assets that map to this wedge (re-ranked
after the QA fact-check):
1. **Git-native AI provenance — THE headline moat.** `.airead/` annotations, AI
   memory, and sessions land as *committed, diffable Markdown* next to the
   source. Obsidian's AI plugins produce **ephemeral** chat that vanishes. An
   AI-native workflow wants its grounding artifacts in version control; no
   incumbent offers this. *Lead with this sentence, not with "grounded AI."*
2. **Compare across sibling generated drafts** — agents produce v1/v2/variants;
   diffing them is a native need here and a bolt-on everywhere else.
3. **Zero-setup, CLI-native exact-file grounding** — uses the coding agent
   already on disk; no embedding index or Ollama to install. **Honesty
   correction (QA):** *on-device source-grounded chat is no longer unique —
   Obsidian + Copilot / Smart Connections / Local GPT already do vault RAG via
   Ollama.* Your edge is the zero-config CLI path and exact-file (not
   similarity-retrieved) grounding, not on-device-ness itself.
4. **Read the folder where it lives** — no import, no build, mixed formats
   including view-only office exports in the *same scan*. (Obsidian can view
   office files via plugins; the edge is zero-config-in-one-scan, not
   exclusivity.)
5. **Open, provenance-tagged metadata + faceting** — ADR-009 source-union over
   machine-generated frontmatter/sidecar/path; distinct from Obsidian Dataview,
   which queries but doesn't reconcile provenance.

**Positioning statement to adopt:**
> *Docs Workbench is the local cockpit for reading, grounding, and annotating
> AI-generated documentation — the private, on-disk answer to NotebookLM for
> people who can't upload their repo.*

That sentence is winnable. "A better Obsidian" is not.

---

## 3. Honest competitive scorecard (for the chosen wedge)

| Capability | Workbench | Obsidian | Notion | NotebookLM | ZenNotes |
|---|:--:|:--:|:--:|:--:|:--:|
| Local-first, no upload | ✅ | ✅ | ❌ | ❌ | ✅ |
| Read mixed local folder incl. office view | ✅ | ⚠️ plugins | ⚠️ import | ⚠️ upload | ⚠️ |
| On-device source-grounded AI | ✅ | ✅ plugins (Ollama) | ✅ cloud | ✅ cloud | ⚠️ MCP |
| Zero-setup CLI-native **exact-file** grounding | ✅ | ❌ | ❌ | ❌ | ❌ |
| AI memory/annotations as **git-committed** sidecars | ✅ | ❌ | ❌ | ❌ | ⚠️ comments |
| Provenance-tagged open metadata + facets | ✅ | ⚠️ Dataview | ✅ DB | ❌ | ⚠️ |
| Compare sibling docs | ✅ | ❌ | ❌ | ❌ | ❌ |
| Maturity / ecosystem / plugins | ❌ | ✅✅ | ✅✅ | ✅ | ⚠️ |
| Distribution (installers, onboarding) | ❌ | ✅ | ✅ | ✅ | ✅ |
| Mobile / collaboration | ❌ | ⚠️ | ✅ | ⚠️ | ❌ |

**Read:** on the *chosen wedge* you win or tie the top row and lose the bottom
three rows badly. The top rows are product. The bottom rows are company. **You
have a product wedge and no company.** That is fixable and is the correct order
(wedge first), but it must be named.

---

## 4. Brutal truths

1. **"Compare against everything" is a trap.** Trying to be competitive with
   Obsidian *and* Notion *and* Docusaurus *and* ZenNotes guarantees losing to all
   of them. The breadth in this repo (editor + tasks-adjacent + themes + …) is
   drifting toward "small Obsidian," your weakest possible position. **Cut toward
   the cockpit, not toward parity.**
2. **Editing was a strategic mistake to *lead* with** (it's fine as a
   convenience). Adding a CM6 editor put you in a fight you can't win against
   tools that do only that. The reader + grounding is where you're unbeatable.
3. **No distribution = no users = no market signal.** Every score against a
   "shipped product" is hypothetical until a stranger can install this in under 2
   minutes. The parked Stage-B installer is not a backlog item; it's the gate.
4. **The moat is shallow if Obsidian ships native local-LLM grounding.** Your
   defensibility is *timing and focus*, not technology. Move while the incumbents
   are cloud-first about AI.

---

## 5. CEO go/no-go

- **As a personal tool / engineering showcase:** unqualified **GO** — it's a
  4.2/5 artifact and a strong portfolio piece.
- **As a product for strangers, today:** **NO-GO** — no on-ramp, no identity, no
  installer, competes on its weakest axis.
- **As a product for strangers, if you make three bets:** **conditional GO.**

The three bets, in order:
1. **Re-aim everything at the AI-docs cockpit wedge.** Kill the "notes app"
   framing. One sentence, one demo vault, one hero loop (read → ground → annotate
   → commit sidecar).
2. **Ship a sub-2-minute install** (one installer or a single `npx`/`uvx`-style
   launcher) + an in-app demo. Without this, market = {you}.
3. **Add an MCP server** exposing the vault to the agents that *generate* the
   docs. Closing that loop (agents write → Workbench reads/grounds → agents read
   back via MCP) is the thing no incumbent can copy quickly, and it's a natural
   extension of the `dw` CLI you already built.

Do those and you're not the 9th-best notes app — you're the **only** AI-docs
cockpit, which is a category of one.
