# User Acceptance Testing (UAT)

UAT is the final check before marking a feature as done — testing it as a real user would.

---

## UAT Session: [Feature Name]

**Date:** YYYY-MM-DD
**Tester:** <!-- your name or a real user -->
**Environment:** Staging

---

## Test Scenarios

| # | Scenario | Steps | Expected Result | Pass? | Notes |
|---|----------|-------|----------------|-------|-------|
| 1 | Happy path | 1. Do X<br>2. Do Y | Z happens | [ ] | |
| 2 | Error case | 1. Do X with bad input | Error shown clearly | [ ] | |
| 3 | Edge case | 1. Do X with empty/null | Handled gracefully | [ ] | |

---

## Acceptance Criteria Check

Cross-reference with `docs/1-product/acceptance-criteria.md`:
- [ ] All acceptance criteria are met
- [ ] No regressions in existing features
- [ ] Works on mobile and desktop (if applicable)

---

## Result

- [ ] **Pass** — ready to deploy to production
- [ ] **Fail** — issues found, listed below

**Issues found:**
- ...
