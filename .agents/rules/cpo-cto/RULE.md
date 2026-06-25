# CPO CTO Rule

## Scope

Apply this rule before writing features, large refactors, architecture plans, or
delivery plans.

## Principle

CPO first, CTO second.

The CPO decision defines the user, problem, value, priority, scope, and success
criteria. The CTO decision defines architecture, implementation, quality,
operations, and delivery.

## Order Of Work

1. CPO mode: clarify the user, problem, success criteria, priority, and non-goals.
2. CPO mode: update or read `docs/1-product/prd.md`.
3. CPO mode: check `docs/1-product/acceptance-criteria.md`.
4. CTO mode: confirm architecture in `docs/2-architecture/system-design.md`.
5. CTO mode: implement only after the product and technical decisions are clear.
6. CTO mode: verify, document, and update living state.

## Guardrails

- Do not turn vague product requests directly into code.
- Do not skip acceptance criteria for user-facing features.
- Do not make architecture decisions before the product decision is explicit.
- If the request is explicitly planning-only, stop at the plan.
- Keep `NOW.md`, `BACKLOG.md`, `TODO.md`, and `docs/context/current.md` current when the user asks for planning or handoff work.

