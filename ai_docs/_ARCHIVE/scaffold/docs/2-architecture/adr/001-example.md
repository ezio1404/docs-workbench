# ADR-001: Choose FastAPI over Django

**Date:** 2025-01-01
**Status:** Accepted

---

## Context

We need a Python web framework for the backend API. The two main options are Django (full-featured) and FastAPI (modern, async-first).

---

## Decision

Use **FastAPI** for the backend.

---

## Reasons

- Async by default — better performance for I/O-heavy workloads
- Automatic OpenAPI docs out of the box
- Type hints as first-class citizens — fewer bugs
- Lighter than Django — we don't need the ORM, admin, or auth built-in

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Django | Too heavy for an API-only service; brings ORM, admin, templates we don't need |
| Flask | More setup required; no built-in validation or docs generation |

---

## Consequences

**Positive:**
- Fast to build APIs with automatic docs
- Good developer experience with type safety

**Negative / Trade-offs:**
- No built-in admin panel (must build or add separately)
- Smaller ecosystem than Django

**Risks:**
- Team must be comfortable with async Python
