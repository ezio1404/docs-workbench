# Gate Review — Docs Workbench (2026-06-16)

**Reviewer stance:** "Gate to real-world users." I am the last person between this
build and a stranger who downloads it. I am not grading effort. I am grading
whether a person who is not you would keep using this, and whether it wins
against the tool they already have open.

This review is split into separate standpoints so each lens stays honest and
does not get diluted by the others:

| Folder | Standpoint | Question it answers |
|---|---|---|
| [`cpo/`](cpo/PRODUCT-CRITIQUE.md) | Chief Product Officer | Who is this for, what is the job, is the UX good enough to keep them? |
| [`cto/`](cto/TECHNICAL-CRITIQUE.md) | Chief Technology Officer | Is the implementation sound, fast, tested, and maintainable? |
| [`ceo/`](ceo/MARKET-CRITIQUE.md) | Chief Executive Officer | Is there a market, a moat, and a reason to pick this over Obsidian/Notion/etc.? |
| [`feature-comparison/`](feature-comparison/zennotes-and-competitors.md) | Analyst | Feature-by-feature vs ZenNotes, Obsidian, Notion, Docusaurus, NotebookLM. |
| [`qa/`](qa/) | Verification | Subagent reports that check the claims in this review against the live repo. |

---

## One-paragraph verdict

Docs Workbench is an **unusually well-engineered, well-documented, single-user
local "AI-docs cockpit"** — a read-first workbench for the pile of Markdown and
AI-generated `ai_docs/` a builder accumulates, with annotations, compare, search,
local-CLI "Ask", and provenance-tagged metadata, all stored as diffable sidecars.
As a *personal power tool and as a portfolio-grade engineering artifact, it is a
4.2/5*. As a *product you could hand to a stranger today, it is a 2.5/5* — there
is no installer for normal humans, no onboarding, no identity, and its closest
competitor (Obsidian) is free, mature, and already on the user's machine. The gap
between those two numbers **is the entire strategic problem.**

## Scorecard (fresh, supersedes the 2026-05-17 3.7/5 snapshot)

| Dimension | Score | Movement | One-line read |
|---|---:|:--:|---|
| Product clarity / target user | 3.0 / 5 | ↑ | Sharp for the author; the "who else" is still fuzzy. |
| UX (flow, chrome, discoverability) | 4.0 / 5 | ↑ | Tab+subject model, keyboard map, theming are strong; onboarding is the hole. |
| Reader feature depth | 4.5 / 5 | ↑ | Best-in-class for "read a local folder of mixed docs." |
| Editing | 3.0 / 5 | ↑ (new) | Unified CM6 editor shipped, but it competes with full editors now. |
| Search | 4.0 / 5 | ↑↑ | FTS5 + bm25 + ripgrep/regex + scoped chips. Real strength now. |
| Metadata / connections | 4.0 / 5 | ↑↑ (new) | Open provenance-tagged property bag + facets + tags-as-edges is genuinely novel. |
| AI integration | 3.5 / 5 | → | Local-CLI Ask + `.airead` sidecars is differentiated; no MCP server (yet). |
| Performance | 4.0 / 5 | → | Measurement-driven, cache-tiered; the slow `/mnt/c` vault is the real-world risk. |
| Implementation quality | 3.5 / 5 | → | Clean FastAPI; a handful of 500–900 line React god-files remain. |
| Test coverage | 3.0 / 5 | ↑ | 437 API tests passing is strong; **web E2E / Playwright is screenshots-only, not asserted CI**. |
| Docs & process | 5.0 / 5 | → | `.agent/` + `ai_docs/` + ADRs + ledger is genuinely best-in-class. |
| Distribution / readiness for strangers | 1.5 / 5 | → | `git clone` + `just setup` + two dev servers. Stage B installers parked. |

**Overall (personal tool): 4.2 / 5. Overall (shippable product): 2.5 / 5.**

## The three things that matter most

1. **Pick a target user you do not share a face with.** (CPO) Right now the only
   provable user is the author. The most defensible non-author user is the
   *"builder drowning in AI-generated docs"* — lean all the way into "AI-docs
   cockpit," not "another notes app."
2. **You are not competing with ZenNotes. You are competing with Obsidian.** (CEO)
   ZenNotes is the inspiration, but Obsidian is what your target user already has
   open. Every feature decision should be justified as "Obsidian + 3 plugins
   can't do this, or does it worse."
3. **Close the test/distribution gap or accept this is a personal tool.** (CTO)
   No web E2E gate and no installer means "real-world users" is currently
   aspirational. Either build the on-ramp or stop measuring against shipped
   products.

See each standpoint folder for the full argument and evidence.

## QA reconciliation (post-review verification)

Two subagents verified the claims above against the live repo
([`qa/01-implementation-and-feature-verification.md`](qa/01-implementation-and-feature-verification.md),
[`qa/02-positioning-factcheck.md`](qa/02-positioning-factcheck.md)). The review
held up overall; corrections already folded back in:

- **API tests: 437 passing** (not 426), clean from this tree.
- **Heading-jump palette, file lifecycle ops (rename/move/delete + tree menu),
  and Settings search are all shipped** — earlier marked partial/❓; matrix
  corrected to ✅.
- **"Local source-grounded AI" is no longer category-unique** — Obsidian + Ollama
  plugins do vault RAG today. The corrected, defensible moat is **git-native AI
  provenance** (committed/diffable `.airead` sidecars) + zero-setup CLI-native
  exact-file grounding. CEO doc and matrix updated.
- Confirmed as stated: **no asserted web E2E test** (screenshots only), KaTeX
  absent, MCP absent, `docsworkbench://` is a stub, the god-file line counts, and
  the 4.2-personal / 2.5-shippable split.
