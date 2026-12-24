# Test Plan

---

## Testing Strategy

```
Unit → Integration → E2E → Security
```

Each layer catches different things. Don't skip layers.

---

## Unit Tests
**Goal:** Test individual functions in isolation.
**Location:** `apps/api/tests/` (pytest) and `apps/cli/tests/`. The web app has no unit tests; `tsc --noEmit` is its `test` script.
**When:** After each function or module is written.
**Tools:** pytest / selected JS test runner (match your stack)

What to test:
- Happy path
- Edge cases (empty input, nulls, max values)
- Error cases (invalid input, expected failures)

---

## Integration Tests
**Goal:** Test how components work together (API + DB, service + external API).
**Location:** `apps/api/tests/` (the API tests exercise routes end to end; there is no separate integration folder).
**When:** After a feature's backend is complete.
**Tools:** pytest with real DB / selected JS integration runner

What to test:
- Full request → response cycles
- Database reads and writes
- Auth flows
- Vault file-format behavior:
  - scan includes `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, and `.htm` with
    `pdf`, `docx`, `spreadsheet`, and `html` renderers
  - `/api/read` returns metadata-only payloads for view-only files
  - `/api/files` serves only supported view-only files inline and rejects
    traversal, Markdown/text files, image assets, legacy Office, and PowerPoint
  - search, compare, and AI context omit or reject view-only files

---

## E2E Tests (Playwright)
**Goal:** Test the full user journey through the UI.
**Location:** none yet. `tests/e2e/` does not exist and Playwright is not installed. Browser behavior is checked by hand with the CDP scripts in `tools/`.
**When:** After a feature is complete end-to-end.
**Tools:** Playwright

What to test:
- Happy path user flows
- Frontend regression happy paths from
  `docs/4-qa/frontend-regression-happy-paths.md`
- Critical paths: scan, read, annotate, bookmark, search, compare, Ask, and
  view-only preview
- Responsive behavior (desktop + mobile viewports)
- View-only file flows:
  - sample PDF opens in the reader with page navigation, zoom, fit-width, and
    thumbnail rail controls
  - sample DOCX opens as a read-only page preview
  - sample XLSX and CSV open with sheet tabs, row/column headers, and grid
    truncation behavior for large sheets
  - sample HTML opens in the reader through a sandboxed preview with local CSS
    and image references resolved from the vault
  - vault-local links from an HTML preview to scanned Markdown files open the
    target in the reader, including safe `../` parent-folder paths
  - Compare and AI Chat are unavailable for view-only files

---

## Security Tests
**Goal:** Find vulnerabilities before they reach production.
**Location:** none. `just security` runs `gitleaks` when it is installed.
**When:** Before release and after risky backend changes.
**Tools:** `just security`, `gitleaks`, dependency scanning, optional Burp Suite Pro CLI

What to scan:
- OWASP Top 10
- All authenticated and unauthenticated endpoints
- File upload endpoints (if any)
