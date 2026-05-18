# Git Workflow

---

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready code only |
| `stg` | Staging — mirrors what's going to prod |
| `dev` | Integration branch for features |
| `feat/description` | New feature |
| `fix/description` | Bug fix |
| `chore/description` | Non-functional changes (deps, config) |
| `docs/description` | Documentation only |

**Branch from:** `dev`
**Merge to:** `dev` → `stg` → `main`

---

## Commit Messages

Format: `type(scope): short description`

| Type | When |
|------|------|
| `feat` | New feature |
| `fix` | Bug fix |
| `test` | Adding or updating tests |
| `docs` | Documentation |
| `refactor` | Code change, no behavior change |
| `chore` | Dependencies, config, tooling |
| `security` | Security-related fix |

**Examples:**
```
feat(auth): add JWT token refresh endpoint
fix(ocr): handle empty image input gracefully
test(user): add integration tests for registration flow
security(api): sanitize file upload input
```

---

## Pull Requests

- PRs go from `feat/*` → `dev`
- Use the PR template (`.github/PULL_REQUEST_TEMPLATE.md`)
- All CI checks must pass before merge
- Self-review is acceptable for solo projects — be honest

---

## Tags & Versioning

Use semantic versioning: `MAJOR.MINOR.PATCH`

```bash
git tag -a v1.0.0 -m "First release"
```
