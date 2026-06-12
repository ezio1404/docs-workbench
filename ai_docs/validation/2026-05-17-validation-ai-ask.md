# Validation — AI / Ask Cluster

Date: 2026-05-17
Validates: Ask / AI integration (backend + frontend)
Companion to: `2026-05-17-project-rating-and-suggested-topics.md`,
`2026-05-17-path-to-4-and-5-per-dimension.md`

This is a repo-grounded pressure test of every Ask/AI claim in those two
docs. I quote file paths with line numbers and function names so that
each finding is checkable.

---

## Endpoint reality

Routes are defined in `apps/api/docs_workbench_api/main.py:498-698`. All
of them require `vault_id` as a query parameter (`Query(..., min_length=1)`).
The rating doc does not surface this — every example pretends the routes
are bare.

| Route | Verb | Handler | Request body | Response model |
|---|---|---|---|---|
| `/api/ai/agents` | GET | `ai_agents` (main.py:498-500) | — | `list[AgentInfo]` |
| `/api/ai/pack` | POST | `ai_pack` (main.py:503-508) | `AIPackRequest` | `AIPackResult` |
| `/api/ai/sessions` | GET | `ai_sessions` (main.py:511-516) | — | `AISessionListResult` |
| `/api/ai/sessions` | POST | `ai_session_create` (main.py:519-524) | `AISessionCreateRequest` | `AISessionReadResult` |
| `/api/ai/sessions/{session_id}` | GET | `ai_session_read` (main.py:527-532) | — | `AISessionReadResult` |
| `/api/ai/memory` | GET | `ai_memory` (main.py:535-553) | — (path query) | `AIMemoryReadResult` + ETag / 304 |
| `/api/ai/memory` | POST | `ai_memory_append` (main.py:556-568) | `AIMemoryAppendRequest` | `AIMemoryAppendResult` |
| `/api/ai/run` | POST | `ai_run` (main.py:571-579) | `AIRunRequest` | `AIRunResult` |
| `/api/ai/run/stream` | POST | `ai_run_stream` (main.py:674-698) | `AIRunRequest` | SSE stream (`text/event-stream`) |

What the rating doc got right:

- All six routes exist and accept the request bodies named in `models.py`.
- `AIRunResult` does carry `token_usage` (`models.py:355-370`, populated
  by `finalize_run` at `main.py:637`).

Drift from the rating doc:

1. **Sessions are NOT Markdown sidecars.** They are stored as
   `*.json` under `.airead/sessions/`. See `ai_sessions.py:33-43`
   (`session_path_for` returns `.json`) and
   `ai_sessions.py:185-191` (`write_session_data` writes
   `json.dumps(...)`). Memory IS Markdown (`ai_memory.py:32-40`,
   target `.airead/memory/<source-path>.chat.md`), but the
   "sessions and memory persist as Markdown sidecars" line in
   `2026-05-17-project-rating-and-suggested-topics.md:144-145` is
   half-true. `session-summary-recall-retrieval-strategy.md:45-49`
   acknowledges this correctly — the rating doc did not pick that up.

2. **`/api/ai/memory` is HTTP-cached.** It emits `ETag` and 304s
   (`main.py:540-551`). Neither rating doc mentions this.

3. **`/api/ai/run/stream` is SSE, not chunked JSON.** `StreamingResponse`
   with `media_type="text/event-stream"` (`main.py:698`), discrete
   `event:`/`data:` frames (`main.py:641-642`). Events emitted are
   `pack`, `stdout`, `stderr`, `result`, `error`, plus comment-style
   keepalives. Important for any "tool-call rendering" or "two-pass"
   work because the frontend dispatcher in `AIChatProvider.tsx:629-664`
   only knows these five event types.

4. **`AIRunRequest` extends `AIPackRequest`** (`models.py:342-345`) and
   adds `agent`, `save_memory: bool = True`, `save_session: bool = True`.
   No `model`, no `temperature`, no `max_tokens`, no `stop`. Reach 4
   item 4 ("per-session model + temperature") therefore needs both a
   `models.py` change *and* a backend wiring change because there is
   no model/temperature concept anywhere — the agent IS the model
   (see "Agent extensibility" below).

5. **`save_memory` gating is stricter than the field name suggests.**
   `should_save_memory` (`ai_memory.py:98-112`) only persists when
   `mode == "reader"`, `len(included_paths) == 1`, exit code is 0,
   and no timeout. Memory is silently NOT saved for compare-mode
   runs. The rating doc never mentions this.

---

## Sidecar reality

`.airead` is the root for all AI persistence (`vault.py:38`,
`AIREAD_DIR = ".airead"`). Exact paths used today:

| Artifact | Path | Format | Producer |
|---|---|---|---|
| Per-document memory | `.airead/memory/<source-rel-path>.chat.md` | Markdown with YAML frontmatter (`memory_schema: airead.v1`) | `ai_memory.memory_path_for` (`ai_memory.py:32-40`), `append_memory_turn` (`ai_memory.py:69-95`) |
| Chat sessions | `.airead/sessions/<session-id>.json` | JSON with `session_schema: airead.session.v1` | `ai_sessions.session_path_for` (`ai_sessions.py:33-43`), `write_session_data` (`ai_sessions.py:185-191`) |
| (Proposed only) Session summaries | `.airead/session_summaries/<session-id>.summary.md` | Markdown (NOT IMPLEMENTED) | `session-summary-recall-retrieval-strategy.md:84-86` |

Memory frontmatter (`ai_memory.py:56-66`) records `doc`, `doc_sha`,
`created`, and `memory_schema`. The `doc_sha` is the SHA-256 of the
source bytes captured at creation — useful for cache invalidation but
NOT updated when the source changes (the file is only rewritten on
append, and `existing` is reused verbatim). Reach 5 item 3
("Heading-stable anchors so bookmarks/annotations survive doc edits")
implicitly applies here too — memory rot when the doc moves is real.

Session ID format: `YYYYMMDDTHHMMSSZ-<8hex>` (`ai_sessions.py:46-47`).
ID validation regex is strict (`ai_sessions.py:22-23`).

The `.airead/` directory is excluded from scans by
`vault.py:87` and treated as ignored at `vault.py:92`, matching the
DECISIONS.md 2026-05-13 entry.

---

## Agent extensibility

The rating doc says "agents pluggable" and "`ai_agents.py` is already
pluggable; do not over-design until a second concrete agent forces it"
(`2026-05-17-project-rating-and-suggested-topics.md:332-334`). That
claim has a sharp catch.

Read `ai_agents.py:19-23`:

```python
DEFAULT_COMMANDS = {
    "cc": "claude",
    "codex": "codex exec -",
    "gemini": "gemini",
}
```

And `ai_agents.py:255-261`:

```python
def configured_agents() -> dict[str, AgentCommand]:
    agents: dict[str, AgentCommand] = {}
    for alias, default in DEFAULT_COMMANDS.items():
        raw = os.getenv(f"DOCS_WORKBENCH_AGENT_{alias.upper()}_COMMAND", default).strip()
        ...
```

The "agent interface" is **a CLI subprocess that reads a Markdown
prompt on stdin and writes free-form text to stdout** (`stream_agent`
at `ai_agents.py:299-387` calls `subprocess.Popen(...)` and pipes
`context_markdown` to `process.stdin`). There is no SDK abstraction,
no per-agent message shape, no tool-call protocol, no streaming
events from the agent itself — the line-by-line yield is whatever the
underlying CLI prints.

What the "extension point" actually is:

- Add a new alias to `DEFAULT_COMMANDS`.
- Add the same alias to `AGENT_LABELS` (`agent_labels.py:4-8`).
- Set `DOCS_WORKBENCH_AGENT_<ALIAS>_COMMAND` to the binary.
- The frontend default also needs to know about the alias —
  `DEFAULT_AGENTS` is hard-coded in
  `apps/web/src/components/AIChatProvider.tsx:107-111` (only
  three entries).

What pluggability means in practice:

- Adding a fourth CLI that already prints clean Markdown: trivial
  (two-line dict edit).
- Adding **Ollama** (Reach 5 item 9): you would write a small shim
  binary, or invoke `ollama run <model>` directly with the Markdown
  packed prompt on stdin. The pack already speaks Markdown
  (`ai_context.py:178-272`), so this is doable. But there is no
  passthrough for model name, temperature, system-prompt separation,
  tool calls, or streaming token chunks. Ollama-as-a-CLI is the only
  shape this can take today.
- Adding **Anthropic / OpenAI SDK directly**: not compatible without
  redesign. `stream_agent` shells out; it does not call into the
  Anthropic SDK. There is no `Agent` ABC to subclass. Reach 5 item 9
  is meaningfully more work than the rating doc implies if you want
  to call a non-CLI provider.

So the doc's call-out that "agents are pluggable" is fair only at the
CLI level. Calling the abstraction "Anthropic-shaped" is wrong — it is
not Anthropic-shaped, it is *CLI-shaped*, with three specific Codex
quirks (preamble stripping at `ai_agents.py:65-77`, transcript role
parsing at `ai_agents.py:88-130`, output-filter at `ai_agents.py:239-252`)
baked in. That codex-specific cleanup is also called from
`ai_memory.py:52` and `ai_sessions.py:143` whenever stored output is
re-rendered — a hidden coupling.

---

## Context pack — what's in it

`build_context_pack` at `ai_context.py:128-175` assembles a single
Markdown string. The shape (rendered by `render_context_markdown` at
`ai_context.py:178-272`):

1. `# Docs Workbench AI Context`
2. Mode + Current section line
3. `## User Prompt` — the literal request.prompt
4. `## Response Settings` — six personalization knobs from
   `AIChatSettings` (tone, output format=markdown, detail level,
   warmth, enthusiasm, structure, learning mode) plus a hard-coded
   "Learning guardrail" line.
5. `## Included Files` — list of paths.
6. `## Explicit Omissions` — a fixed list:
   - reader mode: compare panes, search results, other vault files.
   - compare mode: reader-only doc, search results, other vault files.
7. `## Sidecar Memory` — present only if `request.include_memory`
   (`ai_context.py:111-125`). Inlines the entire `.chat.md` content
   per included path.
8. `## Chat Session History` — present only if `request.include_session`
   AND `request.session_id` (`ai_context.py:136-142`, attached via
   `session_attachment` at `ai_sessions.py:232-252`). Inlines every
   turn from the session — unbounded.
9. `## Document Content` — for each included document: source path,
   renderer name, line count, optional frontmatter fence, then the
   full body inside a ` ````markdown` fence.

What is NOT in the pack:

- No `.airead/memory` of *other* files in the same folder.
- No search-result preview.
- No bookmarks or annotations.
- No selected text excerpt — `current_section` is only the heading
  label, not the highlighted span. `SubjectContextBar.tsx:41-46`
  surfaces `subject.selectedText` to the user, but
  `AIPackRequest` has no `selected_text` field (`models.py:266-275`).
  This is a real gap.

Visibility today (frontend):

- `AIChatDrawer.tsx:197-209` already renders a `<details>` panel
  titled **"Prompt preview"** that dumps `pack.context_markdown` in a
  `<pre><code>` block. It shows included paths, tone/detail/learning
  knobs, and the session title.
- `AskWorkspace.tsx:158-161` ships a **Preview** button next to Send
  that calls `previewPrompt`, which hits `/api/ai/pack` and dispatches
  a `preview_loaded` action (`AIChatProvider.tsx:588-612`).

**Therefore Reach 4 item 1 ("Context-pack preview before send") is
already shipped**, not a new feature. What is missing is:

- A **per-chip toggle** ("exclude this file", "exclude memory",
  "exclude session") to let the user surgically trim the pack
  before send. Today removal is binary at the workspace-chip level
  (`AskWorkspace.tsx:182-190`, `onRemoveIncludedPath`), and the
  memory/session toggles are global booleans
  (`AIPackRequest.include_memory`, `include_session`).
- A **token / character estimate** of the pack — the preview shows
  the Markdown but not a budget number.
- A **diff** against the previous pack (especially when the session
  history is included, the pack grows monotonically as the
  session-summary doc warns about).

Rewrite the rating doc's framing: the Reach-4 deliverable is **"per-chip
pack controls + token meter on the existing preview"**, not "build the
preview from scratch."

---

## Streaming and token usage

`stream_agent` (`ai_agents.py:299-387`) opens a subprocess and streams
stdout/stderr lines via a `Queue`. Two key emissions:

- Per line: `AgentStreamEvent(stream="stdout"|"stderr", text=...)`,
  optionally filtered for Codex preamble (`AgentOutputFilter` at
  `ai_agents.py:239-252`).
- Heartbeat: `AgentStreamEvent(stream="keepalive")` every
  `DOCS_WORKBENCH_AI_HEARTBEAT_SECONDS` (default 15s,
  `ai_agents.py:284-285`).
- Terminal: a single
  `AgentStreamEvent(stream="result", result=AgentRun(...))`.

Token usage is computed only at the END, via regex against the joined
stdout+stderr buffer (`ai_agents.py:385`,
`parse_token_usage(f"{raw_stdout}\n{raw_stderr}")`). Patterns are at
`ai_agents.py:41-50`. So:

- The rating doc's claim that **`ai_agents.py:token_usage_dict`
  exists** is correct (`ai_agents.py:172-180`):

  ```python
  def token_usage_dict(token_usage: AgentTokenUsage | None) -> dict[str, int | str | None] | None:
      if token_usage is None:
          return None
      return {
          "input_tokens": token_usage.input_tokens,
          "output_tokens": token_usage.output_tokens,
          "total_tokens": token_usage.total_tokens,
          "source": token_usage.source,
      }
  ```

  It is plumbed through `finalize_run` (`main.py:637`) and serialized
  into `AIRunResult.token_usage` (`models.py:370`). The frontend even
  formats it (`AIChatProvider.tsx:141-148`,
  `formatTokenUsage`) and appends to message detail at line 151.

- BUT the **"streaming token meter"** framing in the rating doc
  (Reach 4 item 5) is misleading: tokens arrive **only at the result
  event**, not as a live counter during streaming. To get a true
  streaming meter you would need either (a) per-event token deltas
  from the underlying CLI (Claude Code prints them; Codex prints
  them at the end; Gemini's CLI shape is not parsed) or (b) a local
  token-counter (e.g. `tiktoken`) running over the assistant delta
  buffer in the frontend. Neither exists.

- The token-usage regex relies on the CLI printing it in a recognized
  form. If you swap in Ollama or anything else, `token_usage` will be
  `None` until you teach `TOKEN_USAGE_PATTERNS` the new format.

Also worth flagging: there is **no cancel endpoint**. Once a stream
starts, the only way to stop it is to kill the underlying subprocess
via timeout (`DOCS_WORKBENCH_AI_TIMEOUT_SECONDS`, default 120,
`ai_agents.py:307`). The frontend has no abort button — only a busy
state (`AIChatProvider.tsx:614-682`). Reach 5 item 6 ("two-pass ask
where the user can stop at the draft") cannot be built without a
cancel path.

---

## Citations — what renders today

`ChatMessageList.tsx` is 110 lines and **does not parse citations**.
Lines 79-100:

```tsx
message.role === "assistant" ? (
  <>
    <div
      className="markdown-body markdown-chat-body min-w-0"
      onClick={handleMarkdownBodyClick}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(message.text) }}
    />
    ...
```

The assistant's free-form Markdown is rendered via `renderMarkdown`
(`@/lib/markdown`) and dropped into `dangerouslySetInnerHTML`. The
click handler (`handleMarkdownCopyClick`) handles code-block copy
buttons only. There is:

- No tag/regex for citations like `[file.md:123]` or `[^1]`.
- No anchor remap to Reader handoffs.
- No hover preview of the cited heading.
- No `data-cite=...` attributes the chat list could intercept.

The prompt pack does NOT instruct agents to emit a stable citation
format either (`ai_context.py:178-272` is silent on citation shape).
So even before frontend work, **Reach 4 item 2 ("Citations rendered
as anchors") needs a prompt-side contract**: tell the agent what
citation token to emit (e.g. `[reads/example.md#heading-id]`),
*then* parse and rewrite to clickable anchors that drive
`features/workspace/handoffs.ts`. Neither half exists today.

Adjacent missing pieces:

- **Heading-stable IDs.** Anchors need IDs that survive doc edits.
  Reach 5 item 3 in the Reader dimension (heading-hash anchors) is a
  hard prerequisite for citation anchors that don't rot.
- **Reader scroll API.** The Reader currently scrolls by section
  label (`SubjectContextBar.tsx:30-40`); a citation click handler
  needs a callable like `subjectStore.scrollTo({ path, headingId })`.

---

## Pressure-test of Reach 4 / Reach 5

### Reach 4 — Ask (5 items in the path doc)

| # | Claim | Real state | Verdict |
|---|---|---|---|
| 1 | Context-pack preview, "`ai_context.py` already returns the pack; expose in `AskWorkspace.tsx` and `AIChatDrawer.tsx`" | Already exposed (`AIChatDrawer.tsx:197-209`, `AskWorkspace.tsx:158-161`). | **Misframed.** The real work is per-chip toggles + token meter + diff vs last pack, not "expose." Rename to "Context-pack inspector." |
| 2 | Citations rendered as anchors in `ChatMessageList.tsx` | No citation parser. No prompt contract for citation tokens. | **New work end-to-end** — prompt-side schema + frontend regex + Reader scroll API + heading-hash IDs. Bigger than the line item implies. |
| 3 | Memory pinning — `.airead/memory/<slug>.md` | Memory today is keyed by source-document path (`<source>.chat.md`), not a free `<slug>`. A pinned-memory store is a NEW directory shape (`.airead/memory/pinned/<slug>.md`?). | **Schema change needed.** Define how pinned memory is included in the pack — is it folded into `## Sidecar Memory` or a new `## Pinned Facts` section per the session-summary doc? |
| 4 | Per-session model + temperature in `AISessionCreateRequest`, `ai_sessions.py` | No model/temperature anywhere — `agent` is a CLI alias, not a model. `AIRunRequest` (`models.py:342-345`) only adds `agent`, `save_memory`, `save_session`. | **Needs deeper redesign.** "Model" only exists if you treat each `(alias, optional flag set)` as a model variant. Implies a new `AISessionCreateRequest.agent_options: dict[str, str]` and a way to inject them into the subprocess command (env vars or extra CLI args). |
| 5 | Streaming token meter — `token_usage_dict` already exists | Function exists, but token usage arrives only with the `result` event — not during the stream. | **Half true.** Adding a live meter means either parsing per-event token reports (Claude prints them periodically) or doing local tokenization in JS. |

### Reach 5 — Ask (4 items)

| # | Claim | Real state | Verdict |
|---|---|---|---|
| 6 | Two-pass ask in `ai_agents.py`, new `ai_pipelines.py` | `run_agent` (`ai_agents.py:292-296`) returns the FINAL `AgentRun` only. No notion of "draft then refine." Frontend has one assistant slot per run (`AIChatProvider.tsx:262-283`). | **Significant redesign.** Need a pipeline that runs two agents in sequence, a stop-at-draft control (which means a cancel endpoint — see below), and a frontend that can render "draft" + "final" turns linked together. Implies an SSE event grammar change too. |
| 7 | Tool-using ask — render tool calls in `ChatMessageList.tsx` | `stream_agent` yields plain text lines. Tool calls (if the underlying CLI emits them, e.g. Codex `tool_use` blocks) are TODAY actively stripped: `strip_codex_transcript` (`ai_agents.py:88-130`) drops blocks marked `exec` and keeps only the post-tool assistant text. | **Backwards from the rating doc.** The code currently HIDES tool calls. To render them you'd have to invert that filter, add a stable tool-call event shape over the SSE wire, and define a UI affordance per tool. |
| 8 | Cross-session memory recall — build on `session-summary-recall-retrieval-strategy.md` | Strategy doc exists. Implementation does not. No `.airead/session_summaries/`, no recall search step, no detector for "do you remember…" phrases. | **Greenfield.** The strategy doc has a clear shape, but every block needs to be built. Probably the most NotebookLM-feeling deliverable on the list. |
| 9 | Local-first agent (Ollama) via the same agent interface | Agent interface is "CLI binary that reads stdin Markdown, writes stdout text." `ollama run <model>` fits this shape. | **Doable as a CLI agent**, NOT as a native SDK client. Edit `DEFAULT_COMMANDS` + `AGENT_LABELS` + frontend `DEFAULT_AGENTS`. Token usage will be unparsed unless you teach `TOKEN_USAGE_PATTERNS` Ollama's output. No streaming-token telemetry. The rating doc is right that this is shallow; it just shouldn't be sold as "now we have proper provider abstraction." |

---

## Gaps the rating docs missed

These are real Ask-cluster surfaces the rating + roadmap docs do not
even name. Each is grounded in something already in the code.

1. **No cancel / abort path.** Once `/api/ai/run/stream` starts, the
   only stop is `DOCS_WORKBENCH_AI_TIMEOUT_SECONDS`. The frontend has
   no AbortController over the SSE fetch (`AIChatProvider.tsx:622-664`
   does not pass a signal to `runAiAgentStream`). Two-pass ask cannot
   stop at the draft, and a runaway prompt costs a full timeout.

2. **No retry-on-the-same-pack.** Failed runs surface as an error
   message (`run_failed` action). There is no "Retry" button keeping
   the pack and the prompt intact.

3. **No prompt budget.** Session history is inlined verbatim
   (`ai_context.py:241-253`). For a long session this grows linearly
   per turn and `session-summary-recall-retrieval-strategy.md:58-72`
   already warns that effective token cost feels quadratic. No
   budget guard before send.

4. **No redaction.** The pack ships every byte of the included file
   to a subprocess. Secrets, API keys, customer data — there is no
   detector and no allowlist of "do not send these paths or strings."
   For a local-first reader this is OK *for the user's own machine*
   but is a real safety surface if the alias points at a cloud CLI
   (`claude`, `codex`, `gemini` are all cloud-backed by default).

5. **No cost tracking.** Token usage is shown per turn but not
   aggregated per session or per day. `.airead/sessions/*.json`
   records exit codes and durations on each assistant message
   (`AIChatSessionMessage` at `models.py:285-296` has
   `duration_ms`, `exit_code`) but no token totals. Reach 5 work on
   provider mix would benefit from a cost ledger.

6. **No session forking.** Sessions are an append-only JSON array.
   Branching a conversation at turn N to try a different question
   is not possible.

7. **No pack diff across runs.** `AIChatProvider.tsx:248-261`
   stores the latest `pack` only. Comparing "what changed between
   the pack I previewed and the pack I sent" is impossible.

8. **No reader-mode multi-file ask.** Reader sessions are limited to
   exactly one file (`ai_sessions.py:83-85`,
   `validate_session_shape`). To Ask across two reader docs you must
   pivot to Compare mode (≥2 files required, ≤12 allowed —
   `ai_context.py:80-86`). This is a real product limitation hidden
   by the "selection-driven context tray" framing.

9. **Codex output cleanup leaks into stored memory.** `clean_agent_output`
   is invoked when *reading* stored memory and sessions
   (`ai_memory.py:52`, `ai_sessions.py:143`). Adding a new agent
   whose output looks Codex-like in any way risks the cleanup
   stripping legitimate content. This is a maintenance trap, not a
   bug today.

10. **No `selected_text` in the pack** even though the UI tracks it
    (`SubjectContextBar.tsx:41-46`,
    `AskWorkspace.tsx:208-213` show the chip). The pack only carries
    `current_section`. Reach 4 item 2 (citation anchors) is half the
    selection round-trip; the other half is sending the selection in.

11. **`AIChatProvider.tsx` is 773 lines.** The implementation-quality
    section of the rating doc flags this, but the *Ask-specific* cost
    is that streaming dispatch, memory cache plumbing, session
    persistence, and prompt-pack handling all live in one reducer.
    Any Reach 4/5 Ask deliverable will collide with the
    decomposition work in Implementation §7.4.

12. **Agent availability is checked by `shutil.which`** at request
    time (`ai_agents.py:191`). A user who installs a CLI mid-session
    must reload the agents list — there is no watcher. Low priority,
    but listed for completeness.

13. **Memory append uses `display_timestamp()` (minute precision)**
    and `utc_timestamp()` for frontmatter (`ai_memory.py:16-21`).
    Two appends within the same minute produce ambiguous turn
    headers — fine for a single user, awkward if a session ever
    becomes shared.

---

## Suggested follow-up topics

Six concrete `ai_docs/` follow-ups, in the order I would write them.
Each is sized to a single session and grounded in the observations
above.

1. **`2026-05-18-ai-context-pack-inspector-spec.md`** — Replaces the
   misframed Reach 4 item 1. Specify per-chip toggles
   (exclude file / exclude memory / exclude session), a
   character+approx-token meter, and a "diff vs last pack" view.
   Grounded in the existing `AIChatDrawer.tsx:197-209` preview and
   `AIPackRequest`/`AIPackResult` shapes.

2. **`2026-05-18-ai-citation-protocol-and-anchors.md`** — Pin a
   citation token format (e.g. `[[reads/example.md#heading-slug]]`),
   add it as a hard rule in `ai_context.render_context_markdown`,
   write the `ChatMessageList.tsx` regex pass, and define the
   handoff into Reader scroll. Calls out heading-hash anchors as
   the prerequisite.

3. **`2026-05-18-ai-run-cancel-and-retry.md`** — Add a cancel
   endpoint, plumb `AbortController` through `runAiAgentStream`,
   add a "Stop" + "Retry with same pack" button to `AskWorkspace`.
   Prerequisite for two-pass ask.

4. **`2026-05-19-ai-prompt-budget-and-redaction.md`** — Implement
   the budget policy from `session-summary-recall-retrieval-strategy.md`,
   including approximate token counting, last-N-turns trimming, and
   a redaction step that scrubs simple secret patterns
   (`AWS_SECRET_`, `BEGIN PRIVATE KEY`, etc.) before send.
   Surface a "redacted N spans" notice in the preview.

5. **`2026-05-19-ai-agent-interface-pluggability-deepdive.md`** — Document
   the actual extension contract: CLI binary, stdin Markdown,
   stdout text, optional token-usage regex contribution. Walk through
   adding Ollama as the worked example. Be explicit about what does
   NOT exist (no SDK calls, no per-message structure, no tool-call
   wire format) and what would be required to add an Anthropic /
   OpenAI SDK agent. Settles the "Anthropic-shaped?" question.

6. **`2026-05-20-ai-session-summaries-and-recall.md`** — Implementation
   plan for `session-summary-recall-retrieval-strategy.md`: file
   layout (`.airead/session_summaries/`), summary-trigger policy,
   recall-phrase detector, search order across
   `sessions/`, `memory/`, and the vault. Include the prompt-pack
   change to swap raw session history for the rolling summary.

Optional seventh, lower-priority but cheap:

7. **`2026-05-20-ai-cost-and-token-ledger.md`** — Aggregate
   `token_usage` into a per-session and per-day ledger written to
   `.airead/ledger/<YYYY-MM>.jsonl`. Surfaces in Settings tab later.

---

## Net verdict on Ask score

The rating doc gives Ask **3.5 / 5**. Repo evidence supports a score
between **3.2 and 3.5**:

- **What earns the 3.x.** Endpoints exist and are well-shaped;
  prompt-pack preview already exists; memory + session sidecars are
  written; streaming works with heartbeats; token usage is parsed
  and surfaced; agent labels and frontend wiring are clean; the
  CPO/CTO discipline shows in the personalization knobs in
  `ai_context.py:11-46`.

- **What docks half a point.** Sessions are JSON (not Markdown);
  citations don't render; selected-text never reaches the pack;
  there is no cancel / retry; per-chip pack controls don't exist
  ("preview" is a flat dump, not an inspector); reader-mode Ask is
  hard-limited to one file; the agent extension story is shallower
  than the doc implies; memory save is silently gated to reader-mode
  single-file successful runs.

Calibrated score: **3.3 / 5**, with a credible jump to **4 / 5**
behind the five concrete deliverables in §1-5 of the follow-up topics
above. Reach 5 (two-pass ask, tool-using ask, cross-session recall,
local agent) is ~2–3 sessions of work each and dependent on the
prerequisites in §2 and §3 (citation protocol, cancel path).

The rating doc's "do not over-design" note about
`ai_agents.py` is correct as policy. But its companion roadmap
treats a few items (context-pack preview, per-session model +
temperature, streaming token meter, citation anchors) as smaller than
they actually are. Treat this validation as the cost-adjusted version
of that roadmap.
