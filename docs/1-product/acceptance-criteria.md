# Acceptance Criteria — Definition of Done

A feature is **done** when ALL of the following are true:

## Code
- [ ] Feature works as described in the user story
- [ ] Code follows project coding standards (`docs/3-dev/coding-standards.md`)
- [ ] No hardcoded secrets or env values
- [ ] PR has been reviewed (even if solo — self-review counts)

## Tests
- [ ] Unit tests written and passing
- [ ] Integration tests written and passing (if applicable)
- [ ] E2E test covers the happy path (Playwright)
- [ ] Security checks run and no new critical findings

## Documentation
- [ ] `setup-guide.md` updated if setup changed
- [ ] API contract updated if endpoint changed (`docs/2-architecture/api-contracts.md`)
- [ ] Data model updated if schema changed

## CI/CD
- [ ] All GitHub Actions workflows passing
- [ ] No regressions in existing tests

## Deployment
- [ ] Works on local environment
- [ ] Works on staging (if stg environment exists)
