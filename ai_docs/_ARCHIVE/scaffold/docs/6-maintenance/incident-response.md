# Incident Response

What to do when production breaks.

---

## Severity Levels

| Level | Definition | Response time |
|-------|------------|--------------|
| **P1 — Critical** | App is down or data loss | Immediate |
| **P2 — High** | Core feature broken, many users affected | < 1 hour |
| **P3 — Medium** | Feature degraded, workaround exists | < 4 hours |
| **P4 — Low** | Minor issue, cosmetic | Next sprint |

---

## Response Playbook

### 1. Detect
- Alert from UptimeRobot / Sentry / user report
- Confirm the issue is real (not a false alarm)

### 2. Assess
- What is broken?
- How many users affected?
- Is data at risk?
- Assign severity (P1–P4)

### 3. Communicate
- If P1/P2: note start time, keep a running log of actions taken

### 4. Mitigate
- Can you rollback? → See `rollback-plan.md`
- Can you disable the broken feature (feature flag)?
- Can you apply a hotfix? → See `hotfix-process.md`

### 5. Resolve
- Confirm fix is live and working
- Monitor for 15 minutes after fix

### 6. Document
- Write a post-mortem → See `post-mortem-template.md`
- Create GitHub Issue if not already existing
- Update CHANGELOG.md
