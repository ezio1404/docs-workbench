# Coding Standards

Language-agnostic standards. Add language-specific sections as needed.

---

## General

- **Clarity over cleverness** — write code that reads like prose
- **One responsibility per function/class** — if you need "and" to describe it, split it
- **No magic numbers** — use named constants
- **No dead code** — delete it, git history has it
- **Fail loudly** — raise errors explicitly, don't swallow exceptions silently
- **No hardcoded secrets** — use env variables, never commit credentials

---

## Naming

| Thing | Convention | Example |
|-------|------------|---------|
| Variables | descriptive nouns | `user_count`, `isLoading` |
| Functions | verb + noun | `get_user()`, `sendEmail()` |
| Classes | PascalCase noun | `UserService`, `OrderRepository` |
| Constants | UPPER_SNAKE | `MAX_RETRIES`, `BASE_URL` |
| Files | kebab-case or snake_case | `user-service.ts`, `user_service.py` |

---

## Functions
- Max 20 lines per function (aim for 10)
- Max 3 parameters — use an object/dict if more needed
- Return early to avoid deep nesting

---

## Comments
- Comment the **why**, not the **what**
- If code needs a comment to explain what it does, refactor it instead
- TODOs must include a reason: `# TODO: remove after migration is complete`

---

## Git
See `git-workflow.md` for branch and commit standards.

---

## Language-Specific

### Python
- Follow PEP 8
- Use `ruff` for linting
- Use type hints on all functions
- Use `uv` for package management

### TypeScript / JavaScript
- Use TypeScript (strict mode)
- Use ESLint + Prettier
- Prefer `const` over `let`, never `var`

### React Frontend

- Keep domain state in `apps/web/src/features/**/*Provider.tsx` with reducers
  or focused provider actions; components should render state and raise events.
- Do not add new top-level component `useEffect` blocks for cross-workspace
  state sync. Move sync behavior into the owning provider or a focused hook.
- Use `apps/web/src/lib/openapiClient.ts` for JSON API calls. Public endpoint
  helpers may stay in `apps/web/src/lib/api.ts`, but they should delegate to
  the generated OpenAPI client types instead of building raw `fetch()` URLs.
- Regenerate `apps/web/src/lib/generated/api-types.ts` from the running API
  with `pnpm --dir apps/web run typegen:api` when backend routes or schemas
  change.
