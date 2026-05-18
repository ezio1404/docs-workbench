# Security Tests

Use this folder for stack-specific security checks.

Recommended starting points:

- `test_env_contract.py` checks that committed env examples do not contain obvious filled secrets.
- Secret scanning with `gitleaks`.
- Dependency scanning through GitHub Dependabot or the package manager.
- API security checks for authenticated backend routes.
- Burp Suite scans when a running web app exists.
