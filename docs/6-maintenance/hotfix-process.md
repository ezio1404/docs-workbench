# Hotfix Process

For emergency fixes that cannot wait for the normal deploy cycle.

---

## When to use a hotfix

- P1 or P2 incident in production
- Security vulnerability discovered
- Data integrity issue

Do NOT use hotfixes for P3/P4 issues — use the normal `feat/*` → `dev` → `stg` → `main` flow.

---

## Hotfix Flow

```
main (prod) ──┬── hotfix/fix-name ── fix → test → merge back
              └── (stays live while fix is prepared)
```

### Steps

```bash
# 1. Branch off main (not dev)
git checkout main
git pull
git checkout -b hotfix/describe-the-fix

# 2. Make the fix — keep it minimal, targeted
# 3. Write or update tests for the fix

# 4. Merge to main (triggers prod blue-green deploy)
git checkout main
git merge hotfix/describe-the-fix

# 5. Also merge to dev so it's not lost
git checkout dev
git merge hotfix/describe-the-fix

# 6. Tag the release
git tag -a v1.0.1 -m "Hotfix: describe the fix"
git push --tags
```

---

## After the Hotfix

- [ ] Write post-mortem (`post-mortem-template.md`)
- [ ] Update CHANGELOG.md
- [ ] Create GitHub Release
- [ ] Verify fix is stable in production after 30 minutes
