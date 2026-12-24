# Grounded Ask — Integration Decision (2026-06-28)

The Ask **Sources panel** now retrieves ranked `Citation[]` (FTS) and jumps to the
Reader (P-a FE, landed this session). What it does **not** yet do is feed those
passages into the agent's context so the *answer itself* is grounded in and cites
them. That's a real product + architecture fork — surfaced here for you to pick;
the panel ships value standalone in the meantime.

**Recommended: Option 2 (manual "Use as context" → BE appends a Sources section).**
Smallest change that makes the answer actually grounded, keeps the user in control,
and reuses the panel already built.

> **✅ Implemented 2026-06-30 (Option 2).** `grounding: list[Citation] | None` on
> `AIPackRequest`; `render_context_markdown` appends a `## Retrieved Sources` block
> (path · heading · line · snippet) when present — existing reader/compare packing
> untouched. FE: a "Use N as context" button on the Sources panel sets grounding,
> a chip shows the count with a Clear action, and `buildRequest` threads it into the
> pack/run. Verified in-browser (FE sends `grounding[3]` on the pack request → BE
> renders the section); `test_ai_workflow.py` +2. **Option 3 (auto-retrieve on every
> ask) remains the reversible next step** if you later want zero-click grounding.

---

## What's already shipped (no decision needed)

- `POST /api/retrieve → Citation[]` (BE, last session) — bm25-ranked passages.
- Ask **Sources panel**: query (defaults to the prompt) + scope picker
  (vault / folder / file) + ranked citation cards + click → open in Reader.
- The panel is **decoupled from the agent run**: it's a "find + jump to grounding
  passages" tool today. Useful on its own; the question below is whether the
  *answer* consumes it.

## The fork: does the answer get grounded?

Today the agent context (`build_context_pack` in `ai_context.py`) packs **whole
opened documents** (reader/compare mode). Retrieved passages are *not* in it. To
make the answer cite the passages, the retrieved snippets must reach the context.

| # | Option | What it does | Cost | Trade-off |
|--:|---|---|---|---|
| 1 | **Panel stays standalone** (status quo) | User reads citations, clicks to jump, asks separately | 0 | Answer is never grounded; panel ~= embedded Search. Lowest value. |
| **2** ✅ | **Manual "Use as context"** | A button packs the current citations into the run; BE appends a `## Retrieved Sources` section to the context markdown | **~½ day**: 1 nullable `grounding: Citation[]` field on `AIPackRequest` + ~15 lines in `render_context_markdown`; FE threads panel citations into `buildRequest` | User decides when to ground; no surprise latency/cost; reuses the panel as-is |
| 3 | **Auto-retrieve on every ask** | Each send first calls `/api/retrieve(prompt)`, packs top-K, shows the panel as "sources used" | ~1 day: option 2 + auto-run wiring + dedupe vs opened docs + loading UX | Always grounded, zero clicks — but every ask pays a retrieve; noisy when the user just wants to chat about the open file |

## Why Option 2

- **Reuses everything built**: the panel already holds the citations; grounding is
  one button + one BE field. Option 3 is option 2 plus auto-wiring, so 2 is the
  reversible first step toward 3 if you later want zero-click.
- **No hidden cost**: grounding only when the user asks for it — no retrieve on
  every keystroke-send, no surprise token spend.
- **BE change is additive**: `grounding: list[Citation] | None` on the pack request;
  when present, append a `## Retrieved Sources` block (path · heading · line ·
  snippet) to the context. Existing reader/compare packing untouched.

## Secondary calls embedded above (flag if you disagree)

- **Scope default** = `vault` (not the roadmap's "folder+nested"). The FTS folder
  filter is **exact-folder only** — true nested scope needs a BE prefix filter
  (small, deferred). `vault` is the robust default for "find grounding anywhere";
  folder/file narrow it.
- **Jump fidelity** (verified in-browser): a citation click reuses the reader's
  tab-open (`ctx.reader.onOpenTab(path)` + route → `/reader`) and reliably opens
  the **cited document**. It lands at the doc top, **not** the cited heading — the
  reader's URL-ownership effect rewrites an incoming `h` to the active heading, so
  a plain `/reader?d=…&h=…` navigate doesn't scroll to the section. Heading/line
  scroll needs the reader's `setActiveHeadingKey` + `readerScrollRef` wiring
  (what Search's `scrollToSearchMatch` does); deferred as a follow-up. This is the
  known route-migration reader-ownership gap, not a panel bug.
- **Notes/marginalia as sources** (P-f) and **semantic recall** (D7 embeddings)
  layer on top of this same Citation contract later — no rework.
