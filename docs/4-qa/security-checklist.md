# Security Checklist — OWASP Top 10

Run stack-appropriate security checks before release and after risky backend
changes. Use Burp Suite only when a running web app and Burp project config
exist.

---

## OWASP Top 10 Checklist

- [ ] **A01 — Broken Access Control**
  - Users cannot access resources they don't own
  - Admin routes require admin role
  - Direct object references are validated

- [ ] **A02 — Cryptographic Failures**
  - No sensitive data in plain text (DB or logs)
  - Passwords hashed with bcrypt/argon2
  - HTTPS enforced in stg/prod

- [ ] **A03 — Injection**
  - No raw SQL queries — use ORM or parameterized queries
  - User input is validated and sanitized
  - File uploads are type-checked and scanned

- [ ] **A04 — Insecure Design**
  - Rate limiting on auth endpoints
  - No sensitive info in error messages returned to client

- [ ] **A05 — Security Misconfiguration**
  - Debug mode off in stg/prod
  - No default credentials
  - No unnecessary endpoints exposed

- [ ] **A06 — Vulnerable Components**
  - Dependencies up to date
  - No known CVEs in production dependencies

- [ ] **A07 — Auth & Session Failures**
  - Tokens expire appropriately
  - Logout invalidates token server-side
  - Brute force protection on login

- [ ] **A08 — Data Integrity Failures**
  - Untrusted data not deserialized without validation
  - CI/CD pipeline not injectable from PRs

- [ ] **A09 — Logging & Monitoring Failures**
  - Auth events are logged
  - Errors are logged (not swallowed)
  - No passwords or tokens in logs

- [ ] **A10 — SSRF**
  - User-supplied URLs are validated
  - Internal services not reachable via user input

---

## Automated Checks

- [ ] `just security` passes.
- [ ] Secret scanning passes (`gitleaks` locally or GitHub workflow).
- [ ] Dependency scanning is enabled for the selected stack.
- [ ] Burp Suite scan is configured for backend web apps that need it.

## Optional Burp Suite Scan

Create `tests/security/burp-config.json` before enabling Burp in CI.

```bash
# Run headless Burp scan (requires Burp Suite Pro)
java -jar burpsuite_pro.jar --project-file=tests/security/burp-config.json --unpause-spider-and-scanner
```

Results saved to `tests/security/reports/`.
