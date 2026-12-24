# Deployment Strategy

## Tiered Deployment Model

| Branch | Environment | Strategy | Who triggers |
|--------|-------------|----------|-------------|
| `feat/*` | — | Tests only, no deploy | Developer push |
| `dev` | Dev | Normal push deploy | Merge to dev |
| `stg` | Staging | Blue-green | Merge to stg |
| `main` | Production | Blue-green + manual approval | Merge to main |

---

## Blue-Green Deployment (Staging & Production)

Two identical environments run side by side during a deploy:

```
Traffic: 100% → Blue (current)

Step 1: Deploy Green (new version) — Blue still serves traffic
Step 2: Health check Green
Step 3: Switch traffic → Green (100%)
Step 4: Monitor Green for stability period
Step 5: Decommission Blue
```

**Rollback:** If Green fails health check → keep Blue, alert. Zero downtime.

---

## Infrastructure

| Layer | Tool | Config location |
|-------|------|----------------|
| Local containers | Docker Compose | `infra/docker/docker-compose.yml` |
| Staging containers | Docker Compose (stg override) | `infra/docker/docker-compose.stg.yml` |
| Cloud infrastructure | Terraform | `infra/terraform/environments/` |
| Local cloud simulation | LocalStack | `infra/terraform/environments/local/` |
| CI/CD pipelines | GitHub Actions | `.github/workflows/` |

---

## Environment Variables

| File | Environment | Committed? |
|------|-------------|-----------|
| `envs/.env.example` | Reference | Yes |
| `envs/.env.local` | Local | No |
| `envs/.env.stg` | Staging | No |
| `envs/.env.prod` | Production | No |

Production secrets should use a secrets manager (AWS Secrets Manager, HashiCorp Vault) — not flat files.
