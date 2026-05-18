# Versioning Guide

This project uses **Semantic Versioning**: `MAJOR.MINOR.PATCH`

---

## Rules

| Version part | Bump when |
|-------------|-----------|
| **MAJOR** (1.x.x) | Breaking changes — existing users must change how they use the app |
| **MINOR** (x.1.x) | New feature added, backwards-compatible |
| **PATCH** (x.x.1) | Bug fix, hotfix, backwards-compatible |

**Examples:**
- `1.0.0` → `2.0.0` — API contract changed, auth method changed
- `1.0.0` → `1.1.0` — New dashboard feature added
- `1.0.0` → `1.0.1` — Fixed a crash on login

---

## Tagging a Release

```bash
git tag -a v1.2.0 -m "Release v1.2.0 — add receipt export feature"
git push origin v1.2.0
```

---

## CHANGELOG Format

Follow [Keep a Changelog](https://keepachangelog.com):

```markdown
## [1.2.0] - 2025-04-17

### Added
- Receipt export to PDF

### Fixed
- Login redirect loop on mobile

### Changed
- Improved OCR accuracy for low-res images
```

Categories: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`
