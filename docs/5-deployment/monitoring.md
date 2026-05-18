# Monitoring

What to watch after every deployment and in production.

---

## Key Metrics to Watch

| Metric | Healthy | Alert if |
|--------|---------|----------|
| Error rate (5xx) | < 1% | > 5% |
| Response time (p95) | < 500ms | > 2s |
| Health check | 200 OK | Non-200 |
| CPU usage | < 70% | > 85% |
| Memory usage | < 75% | > 90% |
| DB connections | < 80% pool | > 90% pool |

---

## Recommended Tools (free/cheap for small scale)

| Tool | Purpose | Cost |
|------|---------|------|
| **UptimeRobot** | Uptime + health check alerts | Free |
| **Grafana + Prometheus** | Metrics dashboards | Free (self-hosted) |
| **Sentry** | Error tracking + alerts | Free tier |
| **AWS CloudWatch** | If on AWS — logs + metrics | Pay per use |
| **Datadog** | Full observability | Paid |

---

## Minimum Setup (small scale)

1. **UptimeRobot** — monitor `/health` endpoint every 5 minutes
2. **Sentry** — catch and alert on unhandled exceptions
3. **Application logs** — structured JSON logs, searchable

---

## Health Check Endpoint

Your app must expose a `/health` endpoint that returns:
```json
{ "status": "ok", "version": "1.0.0" }
```

This is used by blue-green deploy health checks and uptime monitoring.

---

## Post-Deploy Checks

After every deploy, manually verify:
- [ ] `/health` returns 200
- [ ] Core user flow works (login, main feature)
- [ ] No new errors in Sentry
- [ ] Response times are normal
