# Rollback Plan

How to recover quickly when a deployment goes wrong.

---

## Blue-Green Rollback (Staging & Production)

Because blue is kept running until green stabilizes, rollback is a traffic switch:

```bash
# Revert traffic back to blue (replace with your actual load balancer command)
# AWS ALB example:
aws elbv2 modify-listener \
  --listener-arn $LISTENER_ARN \
  --default-actions Type=forward,TargetGroupArn=$BLUE_TARGET_GROUP_ARN
```

**Time to rollback:** < 1 minute (traffic switch only, no redeploy)

---

## Database Rollback

If a migration was applied:
1. Run the down migration: `alembic downgrade -1` (or your ORM equivalent)
2. Verify data integrity after rollback
3. Do NOT rollback migrations if data was written by the new version — assess manually

---

## Rollback Decision Criteria

Roll back if any of the following occur within 15 minutes of deploy:
- [ ] Error rate increases by > 5%
- [ ] Health check endpoint returns non-200
- [ ] Response time doubles
- [ ] Critical user flow is broken
- [ ] Unhandled exceptions in logs

---

## After Rollback

1. Keep blue running — do not decommission
2. Create a GitHub Issue describing what went wrong
3. Write a post-mortem (see `ai_docs/_ARCHIVE/scaffold/docs/6-maintenance/post-mortem-template.md`)
4. Fix the issue on a new branch before re-attempting deploy
