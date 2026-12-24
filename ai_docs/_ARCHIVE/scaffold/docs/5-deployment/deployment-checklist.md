# Deployment Checklist

Run through this before every deployment to staging or production.

---

## Before Deploy

### Code
- [ ] All tests passing (unit, integration, E2E)
- [ ] Security checks passing
- [ ] No secrets or credentials in code
- [ ] PR reviewed and merged cleanly
- [ ] CHANGELOG.md updated

### Environment
- [ ] Environment variables updated in target env (`envs/.env.stg` or `.env.prod`)
- [ ] Database migrations prepared (if any)
- [ ] Dependent services are running and healthy

### Infrastructure
- [ ] Terraform plan reviewed (`terraform plan`)
- [ ] No unexpected resource changes in plan

---

## During Deploy

- [ ] Monitor logs during green deployment
- [ ] Health check passes on green instance
- [ ] Traffic switched to green
- [ ] No spike in error rate after switch

---

## After Deploy

- [ ] Smoke test the key user flows in the deployed environment
- [ ] Check monitoring dashboards (see `monitoring.md`)
- [ ] Create a GitHub Release with the version tag
- [ ] Update CHANGELOG.md if not already done

---

## If Something Goes Wrong

See `rollback-plan.md`.
