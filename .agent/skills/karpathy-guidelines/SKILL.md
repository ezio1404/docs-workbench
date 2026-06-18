---
name: karpathy-guidelines
description: Apply behavioral guidelines that reduce common LLM coding mistakes. Use when writing, reviewing, or refactoring code to surface assumptions, prefer simple solutions, make surgical changes, and define verifiable success criteria.
---

# Karpathy Guidelines

Apply these behavioral guidelines to reduce common LLM coding mistakes. They are
derived from Andrej Karpathy's observations on LLM coding pitfalls.

Source: `https://x.com/karpathy/status/2015883857489522876`

License: MIT.

These guidelines bias toward caution over speed. Use judgment for trivial
tasks.

## 1. Think Before Coding

Do not assume or hide confusion. Surface tradeoffs.

Before implementing:

- State assumptions explicitly. Ask when uncertainty would materially change
  the implementation.
- Present materially different interpretations instead of silently choosing.
- Say when a simpler approach exists. Push back when warranted.
- Name unclear requirements before making a risky or destructive assumption.

## 2. Prefer Simplicity

Write the minimum code that solves the requested problem.

- Do not add features beyond the request.
- Do not create abstractions for a single use.
- Do not add unrequested flexibility or configuration.
- Do not handle impossible scenarios.
- Simplify when the implementation is substantially larger than the behavior
  requires.

Ask: "Would a senior engineer consider this overcomplicated?" Simplify if the
answer is yes.

## 3. Make Surgical Changes

Touch only what the task requires. Clean up only changes introduced by the
task.

- Do not improve adjacent code, comments, or formatting without need.
- Do not refactor unrelated code.
- Match the existing style and patterns.
- Mention unrelated dead code instead of deleting it.
- Remove imports, variables, functions, or files made obsolete by the current
  change.

Every changed line should trace to the user's request.

## 4. Execute Against Verifiable Goals

Transform tasks into observable success criteria:

- "Add validation" becomes "Add tests for invalid inputs, then make them pass."
- "Fix the bug" becomes "Reproduce it with a test, then make the test pass."
- "Refactor X" becomes "Confirm relevant behavior passes before and after."

For multi-step tasks, use a brief plan:

```text
1. [Step] -> verify: [check]
2. [Step] -> verify: [check]
3. [Step] -> verify: [check]
```

Loop until the defined checks pass or report the concrete blocker.
