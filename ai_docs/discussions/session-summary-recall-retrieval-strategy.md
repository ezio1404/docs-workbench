# Session Summary And Recall Retrieval Strategy

## Current Decision

docs-workbench should keep `.airead/sessions/*.json` as the durable raw chat
history, but prompt packing should not resend the full beginning of a long chat
forever.

The better product behavior is:

```text
Pinned facts
Rolling session summary
Last few raw turns
Current selected source context
Current user prompt
```

For recall-style prompts such as "can you remember", "on the previous", "what
did we say about this", or "where was that", the app should search prior session
history and sidecar memory first, then include a short located-summary with
source locations in the next prompt.

## Product Reason

Users expect chat to remember, but they also expect answers to stay grounded.
Sending every raw turn forever creates large prompts and can hide where an idea
came from.

The useful behavior is not infinite chat replay. It is located recall:

1. Detect that the user is asking about prior context.
2. Search the current session first.
3. Search `.airead/memory/**` and other sessions when needed.
4. Summarize the located evidence.
5. Show where it came from.
6. Use that short recall summary in the next AI context pack.

## Current Repo State

The current implementation already has the raw materials:

| Area | Current behavior |
|---|---|
| Sessions | JSON sessions are stored under `.airead/sessions/` |
| Session context | Selected session messages are inserted under `## Chat Session History` |
| Memory | Per-document Markdown memory is stored under `.airead/memory/<source-path>.chat.md` |
| Reader context | Reader mode packs only the opened file |
| Compare context | Compare mode packs only selected compared files |
| CLI execution | Local CLI agents receive a generated Markdown context through stdin |

This means docs-workbench currently behaves like "new CLI process plus pasted
history", not "native CLI resume". That is acceptable, but the context history
needs a budget policy before long sessions become expensive and noisy.

## Growth Model

The current session-history approach grows linearly per next prompt:

```text
Message 2 includes message 1
Message 3 includes messages 1-2
Message 4 includes messages 1-3
```

Across a long conversation, the total repeated token work can feel quadratic
because old turns are resent many times.

The app should avoid true exponential growth by never saving a full generated
context pack back into session or memory. The current code saves user and
assistant messages, not the whole prompt pack, so the main risk is unbounded
linear replay.

## Recommended Memory Shape

Keep raw session data as the audit trail:

```text
.airead/sessions/<session-id>.json
```

Add a compact session-summary layer:

```text
.airead/session_summaries/<session-id>.summary.md
```

Possible summary format:

```markdown
---
summary_schema: airead.session-summary.v1
session_id: 20260514T120000Z-a1b2c3d4
scope: reader
paths:
  - reads/example.md
covered_message_count: 6
updated: 2026-05-14T12:30:00Z
---

# Session Summary

## Stable Facts

- The user wants bounded context packing instead of full chat replay.
- `.airead/sessions` should remain the raw audit trail.

## Decisions

- Use one rolling summary plus the last few raw turns by default.

## Open Questions

- Whether summaries should update every N turns or when a token budget is hit.

## Pinned Terms

- `.airead/memory`: per-document memory.
- `.airead/sessions`: raw chat sessions.
```

Raw session JSON remains the source of truth for exact history. The summary is a
derived prompt-packing artifact.

## Default Prompt Packing Policy

For normal follow-up messages:

```text
System/product instructions
Selected source list
Pinned facts
Rolling session summary through older turns
Last 2-4 raw turns
Sidecar memory for selected documents, if enabled
Current source content
Current user prompt
```

Suggested initial policy:

| Rule | Value |
|---|---|
| Raw recent turns | Last 4 messages, meaning 2 user/assistant turns |
| Summary trigger | Every 3 user turns or when session history exceeds a token/character budget |
| Summary scope | Current selected session only |
| Summary source | Raw session messages, not previous prompt packs |
| Raw audit trail | Never delete automatically |

## Recall Search Policy

Recall prompts should use a search step before running the main answer.

Trigger examples:

- "can you remember"
- "do you remember"
- "on the previous"
- "earlier you said"
- "what did we decide"
- "where did we discuss"
- "find the part where"
- "what was that located in"

Search order:

1. Current selected session.
2. Current document `.airead/memory` sidecar.
3. Other sessions in the same vault.
4. Other `.airead/memory` files in the same vault.
5. Normal vault search, if the user appears to ask about source documents rather
   than chat history.

The recall result should be small and explicit:

```text
Recall summary:
- We discussed bounded context packing and preferred one rolling summary plus
  the last few raw turns.

Located in:
- .airead/sessions/20260514T120000Z-a1b2c3d4.json, messages 3-6
- .airead/memory/reads/example.md.chat.md, 2026-05-14 12:18 section
```

Then the main context pack can include this recall summary instead of dumping
all matching raw turns.

## Retrieval Behavior

### If The User Says "Previous"

Use current session first. "Previous" usually means the current chat, not the
whole vault.

If no good match exists, search broader history and say that the match was not
found in the selected session.

### If The User Says "Can You Remember"

Treat it as a memory retrieval request, not as a request to use the model's
implicit memory.

The answer should be based on located `.airead` records:

```text
I found this in the current session summary and in one raw turn...
```

### If Multiple Matches Are Found

Return a short candidate list or ask the AI to answer with uncertainty:

```text
I found three likely matches:
1. Current session, messages 5-8, about session summaries.
2. reads/api-plan.md sidecar memory, about CLI execution.
3. Compare session, about source sets.
```

The UI can later show these as selectable recall candidates before running the
main prompt.

## UX Direction

Add a compact "Recall" surface inside the future Ask workspace:

- Session selector.
- Summary status: fresh, stale, missing.
- Raw turns included count.
- Memory included count.
- Recall matches with paths and timestamps.
- Button to refresh summary.
- Button to include or exclude recall matches from the next prompt.

The user should be able to see:

- what is being remembered
- what was searched
- where the recalled fact came from
- what raw turns are still included

This keeps the app honest: memory is not magic, it is located project data.

## Implementation Plan

### Phase 1: Summary Data Model

Add session summary helpers:

- `session_summary_path_for(vault, session_id)`
- `read_session_summary(vault, session_id)`
- `write_session_summary(vault, session_id, content, covered_message_count)`
- `summary_is_stale(session, summary)`

Keep summaries under `.airead/session_summaries/`.

### Phase 2: Prompt Packing Budget

Update context packing so selected sessions include:

- summary through older messages, when available
- last N raw messages
- a clear omitted-history note

Example omitted-history note:

```text
Older raw turns were summarized in .airead/session_summaries/<id>.summary.md.
Only the last 4 raw messages are included.
```

### Phase 3: Summarization Action

Add a backend action to create or refresh a summary:

```text
POST /api/ai/sessions/{session_id}/summary
```

The summary action can initially use the configured local CLI agent, but the
stored summary should be plain Markdown that can be inspected and replaced.

### Phase 4: Recall Search

Add recall search over local files:

- current `.airead/sessions/<id>.json`
- `.airead/session_summaries/*.summary.md`
- `.airead/memory/**/*.chat.md`
- normal vault documents when requested

Start with text search and simple scoring. SQLite FTS can come later if the
number of sessions or memory files grows.

### Phase 5: Ask Workspace UX

Expose summary and recall controls in the Ask workspace after the AI drawer is
promoted into a full tab.

## Acceptance Criteria

- A 10-turn session does not include all 10 raw turns by default.
- The prompt preview shows the rolling summary and exact count of raw recent
  turns included.
- Raw session JSON remains available for audit and exact reconstruction.
- Recall-style prompts search the selected session before broader vault memory.
- Recall results include concrete locations such as session id, message range,
  memory path, timestamp, or source path.
- `.airead/**` remains hidden from normal reader/search/compare lists unless the
  user explicitly opens memory/session/recall views.
- The app never saves a generated full context pack back into session history.

## Non-Goals

- Do not use provider-hosted memory.
- Do not rely on native CLI session resume as the only memory mechanism.
- Do not silently search the whole vault when the user selected one source.
- Do not delete raw session history as part of summary creation.
- Do not make embeddings required for the first version.

## Repo Evidence

- `apps/api/docs_workbench_api/ai_sessions.py` stores JSON session files under
  `.airead/sessions/` and appends user/assistant turns.
- `apps/api/docs_workbench_api/ai_context.py` inserts selected session messages
  into the generated Markdown context under `## Chat Session History`.
- `apps/api/docs_workbench_api/ai_memory.py` stores per-document Markdown memory
  under `.airead/memory/<source-path>.chat.md`.
- `apps/api/docs_workbench_api/ai_agents.py` runs configured local CLI commands
  by sending the generated context through stdin.
- `apps/api/tests/test_ai_workflow.py` verifies `.airead` hiding, memory
  sidecars, session persistence, and selected session history in prompt packs.
- `ai_docs/discussions/notebooklm-inspired-product-path.md` already frames sessions and
  `.airead/memory` as part of a local-first source-grounded knowledge workbench.
