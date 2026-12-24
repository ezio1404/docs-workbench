# Fluid Planning Board And AI Agent Workflow

Date: 2026-05-18 (Asia/Manila)
Status: Discussion

## Purpose

This note captures a product direction for a planning UI inside docs-workbench.
It is intentionally written as discussion material so it can be refined before
becoming a formal product spec, backlog item, implementation plan, or ADR.

The goal is clarity:

- keep Markdown files as the durable source of truth,
- give the user a fast visual planning surface,
- let AI agents suggest, refine, split, and execute work only when explicitly
  directed,
- avoid five competing trackers that drift apart,
- preserve the strengths of `NOW.md`, `TODO.md`, `BACKLOG.md`,
  `docs/context/current.md`, `DECISIONS.md`, and
  `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`.

## Current Repo Grounding

The current repository already has the building blocks for this workflow:

| File or Folder | Current Role |
|---|---|
| `NOW.md` | Current project focus and next checkpoint. |
| `TODO.md` | Short-lived active tasks. |
| `BACKLOG.md` | Prioritized product and technical work, although it currently needs cleanup from template-era items. |
| `DECISIONS.md` | Accepted lightweight decisions. |
| `docs/context/current.md` | Current handoff, verification history, and active source-of-truth pointers. |
| `docs/3-dev/ai-documentation-policy.md` | Routing policy for closeouts, discussions, concerns, handoffs, reviews, case studies, tracking, and decisions. |
| `.agent/skills/ai-documentation-policy/SKILL.md` | Shared agent procedure for applying the documentation policy. |
| `ai_docs/discussions/` | Durable discussion guidance, one topic per Markdown file. |
| `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` | Workstream status tracker for plans, strategies, reviews, and implementation notes. |
| `ai_docs/closeouts/` | Compact records for meaningful AI/dev sessions. |

The proposed UI should not replace these files. It should read from them,
write back to them, and make their meaning easier to see.

## Product Framing

Recommended product name:

```text
Planning Workspace
```

Alternative names:

- Work Tracker Workspace
- Product Board
- Execution Board
- AI Planning Board

The strongest name is **Planning Workspace** because it fits the existing
docs-workbench pattern. It is broader than "task manager" and does not imply a
generic SaaS clone. It says this is a documentation-native place for deciding,
sequencing, and executing work.

Recommended navigation placement:

```text
Reader | Compare | Search | Ask | Planning
```

## Core Principle

The core principle should be strict:

```text
Markdown remains the source of truth.
The UI is a set of views and actions over the Markdown source of truth.
AI can suggest freely, but execution requires a clear user action.
```

This protects the system from becoming unclear. If the UI stores separate task
state that does not update the Markdown files, the board will eventually drift
from the docs. If the AI agent can pick work without a user-selected execution
gate, the board becomes unpredictable.

## Why This Belongs In docs-workbench

This feature fits docs-workbench because the project already works with local
documents, Markdown, AI context, comparison, search, and durable workflow notes.
The planning board is not a separate product category. It is a natural
extension of document-centered work:

- read docs,
- discuss ideas with AI,
- turn useful ideas into feature candidates,
- rank feature candidates,
- select what to do today,
- let the AI agent plan or implement selected work,
- verify the result,
- write closeouts and update durable tracking files.

This is stronger inside docs-workbench than as a separate app because the
planning objects already live in the same repository and documentation system.

## User Problem

The user talks to AI agents and produces many kinds of outputs:

- raw ideas,
- possible features,
- product concerns,
- implementation plans,
- architecture decisions,
- active tasks,
- verification gaps,
- completed work,
- future follow-ups.

Without a clear routing and planning UI, these outputs can blur together. The
user then has to ask:

- Is this only a discussion?
- Is this a real feature candidate?
- Is this accepted?
- Is this planned?
- Is this today's work?
- Is an AI agent already working on it?
- Was it verified?
- Where did the final result get documented?

The Planning Workspace should answer those questions visually.

## Desired User Experience

The user should be able to open the Planning Workspace and quickly see:

- what is active today,
- what is planned next,
- what is only a candidate,
- what is parked,
- what is blocked,
- what has verification risk,
- what AI discussions can be promoted into features,
- which dimension of the product each item affects,
- which item has the strongest value-to-effort ratio,
- which items are urgent but not strategically valuable,
- which items are important but should not interrupt today.

The UI should be fluid enough for product thinking, but strict enough for
execution.

## Recommended Board Columns

Use a Kanban-style board, but make the columns match this repository's
documentation workflow instead of copying a generic Jira board.

| Column | Meaning | Primary File Impact |
|---|---|---|
| Inbox | Raw ideas from AI chats, user notes, or loose discussions. | Usually `ai_docs/discussions/`. |
| Candidate | A possible feature or improvement with enough shape to evaluate. | `BACKLOG.md`. |
| Planned | Accepted for future work, but not active today. | `BACKLOG.md` and sometimes `implementation-ledger.md`. |
| Do Today | Explicitly selected for today's execution focus. | `NOW.md` and `TODO.md`. |
| In Progress | User or AI agent is actively working on it. | `TODO.md`, `docs/context/current.md`, and possibly `implementation-ledger.md`. |
| Verify | Implementation exists but needs lint, test, smoke, browser, or manual verification. | `TODO.md`, `docs/context/current.md`, closeout draft. |
| Done | Completed with evidence, closeout, and source-of-truth update. | `ai_docs/closeouts/`, ledger row if tracked. |
| Parked | Valid idea, intentionally paused. | `BACKLOG.md`, ledger, or `ai_docs/concerns/` depending on reason. |

The most important column is **Do Today**. It should act as the execution gate.
AI agents should not start random backlog work. They should work only when a
card is moved to Do Today or the user clicks a clear action such as Start With
AI.

## Why Kanban Helps

Benefits:

- Makes status visible.
- Separates raw ideas from executable work.
- Shows bottlenecks such as too many Verify cards.
- Gives the user a concrete place to move work.
- Makes "what is active today?" obvious.
- Gives AI agents a clear operating surface.

Pros:

- Easy to understand.
- Good for daily execution.
- Good for dragging a feature from idea to completion.
- Works well with Markdown-backed task cards.
- Makes status drift easier to spot.

Cons:

- Weak at deciding what matters most.
- Can become a dumping ground if every idea becomes a card.
- Can hide strategic balance if all cards are treated the same.
- Needs clear rules for when AI can act.
- Needs stable IDs or cards will be hard to trace across files.

Conclusion:

Kanban should be the **state view**, not the whole prioritization model.

## Eisenhower Matrix Role

The Eisenhower Matrix sorts work by importance and urgency:

| Quadrant | Meaning | Recommended Action |
|---|---|---|
| Important and urgent | Matters now and affects outcomes soon. | Consider for Do Today. |
| Important and not urgent | Strategic, valuable, but not time-sensitive. | Keep Planned or Candidate. |
| Not important and urgent | Noisy interruption. | Defer, reduce, or reject. |
| Not important and not urgent | Low-value distraction. | Park or remove from active views. |

Benefits:

- Prevents urgent noise from taking over the day.
- Helps explain why something is not today's work even if it feels loud.
- Forces distinction between immediate pressure and durable value.

Pros:

- Very simple.
- Good for daily triage.
- Good for conversations with AI agents: "Is this urgent or only interesting?"

Cons:

- Too simple for product strategy by itself.
- Does not include effort, risk, confidence, or dependencies.
- Can undervalue foundational work that is important but quiet.

Conclusion:

Eisenhower should be a **triage view**, not the final priority system.

## Value-Based Prioritization Role

Value-based prioritization asks:

```text
What gives the biggest useful outcome for the least acceptable cost and risk?
```

Recommended fields:

| Field | Purpose |
|---|---|
| Value | Expected user or product benefit. |
| Urgency | How soon it matters. |
| Confidence | How sure we are that the value is real. |
| Effort | Expected implementation size. |
| Risk | Chance of regressions, architecture damage, or UX confusion. |
| Strategic Fit | How well it supports the current product direction. |
| Dependency Impact | Whether it unlocks other work. |
| Dimension | Which capability area it improves. |

Simple scoring formula:

```text
Priority = Value + Urgency + Strategic Fit + Confidence + Dependency Impact
           - Effort - Risk
```

This does not need to be numeric at first. High, Medium, and Low are enough.
The point is to make tradeoffs explicit.

Benefits:

- Focuses work on outcomes, not activity.
- Helps AI agents explain recommendations.
- Keeps the board from becoming first-in-first-out.
- Supports product manager thinking.

Pros:

- Better than priority labels alone.
- Makes decisions explainable.
- Helps choose between competing useful ideas.

Cons:

- Can be subjective.
- Can slow down small decisions if overused.
- Needs periodic recalibration after implementation reality is known.

Conclusion:

Value-based prioritization should be the **ranking model**.

## Dimension-Led Capability Roadmap

The better wording for "feature list in sequential and focuses each dimension"
is:

```text
Dimension-Led Capability Roadmap
```

Definition:

A roadmap that improves the product by capability area, one coherent slice at a
time.

Possible dimensions for docs-workbench:

| Dimension | Scope |
|---|---|
| Reader | Reading experience, document rendering, navigation, annotations. |
| Compare | Folder/file comparison, diff views, selected source behavior. |
| Search | Search UX, indexing, filtering, result ranking. |
| Ask | AI chat, file context, folder context, memory, response quality. |
| Planning | Backlog, Kanban, prioritization, AI work orchestration. |
| Performance | Cold open, tab switching, prefetch, caching, responsiveness. |
| Documentation | `ai_docs`, closeouts, handoffs, current context, ledger quality. |
| Platform | API, file parsing, vault safety, local runtime, tooling. |
| AI Memory | `.airead`, sessions, summaries, retrieval, prompt packing. |

Benefits:

- Prevents the product from improving only in one area.
- Helps identify neglected capability areas.
- Makes long-term maturity easier to reason about.
- Gives AI agents a stable classification for feature suggestions.

Pros:

- Strong product clarity.
- Helps roadmap planning.
- Supports "what area are we improving next?" decisions.

Cons:

- Can slow down urgent bug fixing if treated too rigidly.
- Can create artificial balance when one dimension truly deserves more focus.
- Needs a clear current focus to avoid spreading work too thin.

Conclusion:

The dimension roadmap should be the **balance model**.

## Today, Tomorrow, Planned, Backlog Tracker

The user also wants a tracker that shows:

- running today,
- tomorrow,
- planned,
- backlog,
- parked,
- done,
- blocked or waiting.

This is an execution view, not the same as the full backlog.

Recommended grouping:

| Time Bucket | Meaning | Source |
|---|---|---|
| Today | Work selected for active execution. | `TODO.md`, mirrored in `NOW.md`. |
| Tomorrow | Likely next task if today completes. | `TODO.md`. |
| This Week | Small set of near-term tasks. | `TODO.md` or `BACKLOG.md`. |
| Planned | Accepted but not active. | `BACKLOG.md`. |
| Backlog | Possible future work. | `BACKLOG.md`. |
| Waiting | Blocked by verification, user decision, dependency, or runtime issue. | `TODO.md`, `docs/context/current.md`, concern if durable. |
| Parked | Valid but intentionally paused. | `BACKLOG.md` or ledger. |
| Done | Completed with evidence. | `ai_docs/closeouts/`, ledger if tracked. |

Benefits:

- Gives daily clarity.
- Reduces the question "what now?"
- Makes AI execution safer because Do Today is explicit.

Pros:

- Very practical.
- Easy to inspect at session start.
- Works with existing `NOW.md` and `TODO.md`.

Cons:

- Can become stale if not updated after sessions.
- Not enough for long-term strategy.
- Needs promotion/demotion rules to avoid duplicate truth.

Conclusion:

Today/Tomorrow should be the **execution model**.

## How The Models Fit Together

Use each model for one job:

| Model | Job |
|---|---|
| Kanban | Show status. |
| Eisenhower Matrix | Triage importance and urgency. |
| Value-Based Prioritization | Rank what should matter most. |
| Dimension-Led Capability Roadmap | Keep product capability balanced. |
| Today/Tomorrow Tracker | Execute the selected work. |
| AI Documentation Policy | Route outcomes into the right Markdown files. |

The combined workflow:

```text
AI discussion or user idea
  -> Inbox
  -> Candidate
  -> prioritized by value, urgency, effort, risk, confidence, dimension
  -> Planned
  -> Do Today
  -> In Progress
  -> Verify
  -> Done or Parked
  -> closeout, ledger, decision, concern, or handoff as needed
```

## AI Agent Role

The AI agent should behave like a product and engineering copilot, not an
autonomous backlog consumer.

Allowed AI suggestions:

- suggest priority,
- explain tradeoffs,
- identify missing acceptance criteria,
- split a feature into smaller slices,
- propose a Do Today candidate,
- turn a discussion into a feature candidate,
- detect stale or conflicting docs,
- suggest verification steps,
- draft closeouts or ledger updates,
- identify whether a result belongs in discussions, backlog, concerns, bugs, or
  decisions.

Allowed AI execution only after explicit user action:

- Start With AI,
- Generate Plan,
- Implement This,
- Verify This,
- Move To Done,
- Write Closeout,
- Promote To Backlog,
- Park This.

Strict execution rule:

```text
AI can suggest freely.
AI should not implement until the user explicitly selects the item for
execution or gives a direct implementation command.
```

This keeps the board fluid without losing user control.

## Feature Card Fields

Each feature card should have enough metadata for multiple views without
turning the card into a heavy project-management object.

Recommended fields:

| Field | Required | Purpose |
|---|---|---|
| ID | Yes | Stable reference across Markdown files and UI. |
| Title | Yes | Human-readable feature name. |
| Status | Yes | Kanban column or lifecycle state. |
| Dimension | Yes | Reader, Compare, Ask, Search, Planning, etc. |
| Value | Yes | Expected benefit. |
| Urgency | Yes | Timing pressure. |
| Effort | Yes | Size estimate. |
| Confidence | Yes | Certainty that the feature is worth doing. |
| Risk | Yes | UX, architecture, regression, or complexity risk. |
| Source | Yes | Originating discussion, backlog row, plan, closeout, or decision. |
| Next Action | Yes | The next concrete step. |
| Owner | Optional | User, AI agent, or named agent/tool. |
| Verification | Optional | Required checks before Done. |
| Dependencies | Optional | Blocking or prerequisite items. |
| Evidence | Optional | Links to files, closeouts, tests, screenshots, or commands. |

Example card:

```md
ID: DW-PLN-001
Title: Planning Workspace MVP
Status: Candidate
Dimension: Planning
Value: High
Urgency: Medium
Effort: Medium
Confidence: Medium
Risk: Medium
Source: ai_docs/discussions/fluid-planning-board-ai-agent-workflow.md
Next Action: Convert this discussion into a product spec after refinement.
```

## Markdown File Mapping

The UI should update the existing files according to the type of action.

| UI Action | Markdown Destination |
|---|---|
| Capture raw idea | `ai_docs/discussions/` |
| Promote idea to feature candidate | `BACKLOG.md` |
| Accept a feature as planned work | `BACKLOG.md` and possibly `implementation-ledger.md` |
| Select active focus | `NOW.md` |
| Select today's execution task | `TODO.md` |
| Start tracked multi-step workstream | `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` |
| Record durable risk | `ai_docs/concerns/` |
| Record serious bug | `ai_docs/bugs/` |
| Accept lightweight decision | `DECISIONS.md` |
| Accept architecture decision | `docs/2-architecture/adr/` |
| Finish meaningful session | `ai_docs/closeouts/` |
| Update handoff or verification truth | `docs/context/current.md` |

## Recommended Source-Of-Truth Rules

To avoid drift:

1. Every card gets one stable ID.
2. `BACKLOG.md` owns feature candidate and planned-work ranking.
3. `NOW.md` owns the current focus, not the full task list.
4. `TODO.md` owns today's and tomorrow's execution tasks.
5. `implementation-ledger.md` owns long-running status for tracked plans,
   strategies, reviews, and implementation notes.
6. `docs/context/current.md` owns handoff and verification truth.
7. `ai_docs/discussions/` owns reusable discussion guidance.
8. `ai_docs/closeouts/` owns completed session memory.
9. The UI should not persist a second hidden task database until the Markdown
   read/write contract is proven.

## Recommended Board Actions

Each card should expose actions based on its state:

| Action | Purpose |
|---|---|
| Suggest Priority | AI explains value, urgency, effort, risk, confidence, and dimension. |
| Refine | AI asks for missing product details or acceptance criteria. |
| Split | AI breaks a large item into smaller slices. |
| Promote To Candidate | Moves a discussion into `BACKLOG.md`. |
| Plan | Produces a scoped plan without implementing. |
| Do Today | Adds the item to `NOW.md` and `TODO.md`. |
| Start With AI | Begins implementation only after user confirmation. |
| Verify | Runs or lists required checks, then updates status. |
| Write Closeout | Creates a compact session record after meaningful work. |
| Park | Keeps the idea but removes it from active execution. |
| Decide | Records an accepted decision in `DECISIONS.md` or ADR. |

## Fluid Workflow

"Fluid" should mean the board supports movement and refinement without losing
control.

Good fluid behavior:

- user can drag a card between status columns,
- AI can suggest a better status,
- AI can explain why a card should or should not be Do Today,
- AI can split a large card into smaller cards,
- AI can convert a discussion into a candidate,
- AI can detect that a card needs a concern, bug, decision, or closeout,
- user approves execution before code changes start,
- the Markdown files update immediately after accepted changes.

Bad fluid behavior:

- AI starts implementing because a card exists,
- the UI changes status without updating Markdown,
- priority becomes a vague label with no value/effort/risk reasoning,
- every AI chat becomes backlog clutter,
- done cards lack evidence,
- discussions, backlog, now, todo, and ledger all repeat the same text.

## Biggest-Value Approach

A biggest-value approach is useful, but it should not be the only lens.

Benefits:

- pushes the product toward meaningful outcomes,
- prevents low-value polish from dominating,
- gives AI a clear recommendation criterion,
- helps justify why something is today's work.

Risk:

- foundational work can look low value even when it prevents future pain,
- high-value features can be too large unless split,
- uncertain value can be overestimated,
- urgent bugs may need to interrupt value-ranked work.

Recommended rule:

```text
Choose high-value work when it is clear and feasible.
Split high-value work if it is too large.
Do urgent safety or correctness work even when it is not the highest visible
product value.
Keep foundational work visible under Platform, Performance, Documentation, or
AI Memory dimensions so it is not ignored.
```

## Product Manager Integration

A product manager would integrate the models like this:

1. Capture raw ideas without judgment.
2. Classify each idea by routing result: discussion, candidate, concern, bug,
   decision, or active work.
3. Promote only clear opportunities into the backlog.
4. Evaluate backlog items by value, urgency, effort, risk, confidence,
   strategic fit, dependency impact, and dimension.
5. Keep the roadmap balanced across product dimensions.
6. Select a small number of current focus items into `NOW.md`.
7. Select today's concrete actions into `TODO.md`.
8. Let AI suggest plans and implementation steps only inside the selected
   active scope.
9. Verify the result.
10. Write closeout, update ledger if needed, and move the card to Done or
    Partial.

This keeps the good parts of each method:

- Kanban clarity,
- Eisenhower urgency control,
- value-based product judgment,
- dimension-led product balance,
- today/tomorrow execution,
- Markdown durability,
- AI assistance without uncontrolled execution.

## Proposed UI Views

The Planning Workspace should not be only one board. It should have multiple
views over the same card data.

| View | Purpose |
|---|---|
| Board | Kanban status: Inbox, Candidate, Planned, Do Today, In Progress, Verify, Done, Parked. |
| Today | Focused daily execution: Today, Tomorrow, Waiting. |
| Matrix | Eisenhower: important/urgent triage. |
| Value | Value versus effort/risk ranking. |
| Dimensions | Capability roadmap by Reader, Compare, Search, Ask, Planning, Performance, Documentation, Platform, AI Memory. |
| Discussions Inbox | AI discussions that may become candidates. |
| Verification | Items that are implemented but not proven. |

The default view should be **Today** or **Board**, depending on the user's mode:

- Today for execution,
- Board for planning and grooming.

## Suggested MVP

The first slice should stay narrow:

1. Read `NOW.md`, `TODO.md`, `BACKLOG.md`, and
   `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`.
2. Display a Planning Workspace with Board and Today views.
3. Support stable IDs for cards.
4. Let the user move cards between Candidate, Planned, Do Today, In Progress,
   Verify, Done, and Parked.
5. Write changes back to the correct Markdown file.
6. Add a card action: Suggest Priority.
7. Add a card action: Break Into Tasks.
8. Add a card action: Start With AI, gated by explicit user confirmation.
9. Add closeout creation only after implementation or verification changes
   occur.

Do not include every prioritization view in the first slice. Prove the
Markdown read/write contract first.

## Later Enhancements

After the MVP is stable:

- Eisenhower Matrix view.
- Value versus effort view.
- Dimension roadmap view.
- Discussion-to-feature promotion.
- AI-generated acceptance criteria.
- Dependency graph.
- Verification reminders.
- Stale-doc detection.
- Bulk grooming of parked or stale candidates.
- Cross-file conflict detection.
- Card history based on closeouts and ledger evidence.

## Risks And Guardrails

| Risk | Guardrail |
|---|---|
| Board becomes a second source of truth. | Markdown read/write first; no hidden task database in MVP. |
| AI executes the wrong task. | Require Do Today or Start With AI confirmation. |
| Backlog becomes noisy. | Keep raw ideas in discussions until promoted. |
| Priority becomes arbitrary. | Store value, urgency, confidence, effort, risk, and dimension. |
| Work loses evidence. | Done requires closeout, verification, or explicit evidence. |
| Status drifts across files. | Use stable IDs and source-of-truth rules. |
| Product balance is lost. | Use dimensions as a required card field. |
| User spends too much time managing cards. | Keep MVP card fields minimal and let AI draft metadata. |

## Open Questions For Refinement

These should be answered before writing a formal spec:

1. Should the first UI be called Planning, Work Tracker, or Product Board?
2. Should the default landing view be Today or Board?
3. Should card IDs be generated manually, by the UI, or by an agent command?
4. Should `BACKLOG.md` become a structured table, or should cards live in a
   dedicated Markdown file and only summarize into `BACKLOG.md`?
5. How strict should the Do Today gate be for AI execution?
6. Should AI be allowed to move cards automatically after verification, or only
   suggest the move?
7. Should discussions become cards automatically, or only through a Promote
   action?
8. What dimensions should be official for docs-workbench?
9. What evidence is required before a card can move to Done?
10. Should blocked/waiting be a column, a label, or both?

## Current Recommendation

Build this as a docs-workbench **Planning Workspace**.

Use Markdown as the source of truth, with a Kanban board and Today view as the
first UI. Add AI actions that help triage, split, plan, execute, verify, and
document work, but require explicit user approval before implementation starts.

Start with:

```text
Board + Today view
+ stable IDs
+ Markdown read/write
+ Suggest Priority
+ Break Into Tasks
+ Start With AI gate
```

Add Matrix, Value, and Dimension views after the Markdown-backed workflow is
reliable.

## Source Of Truth

- `docs/3-dev/ai-documentation-policy.md`
- `.agent/skills/ai-documentation-policy/SKILL.md`
- `ai_docs/discussions/README.md`
- `NOW.md`
- `TODO.md`
- `BACKLOG.md`
- `docs/context/current.md`
- `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`
