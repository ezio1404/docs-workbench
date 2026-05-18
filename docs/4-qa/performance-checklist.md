# Performance Checklist

Basic performance checks before deploying to production.

---

## Backend / API

- [ ] Key endpoints respond in < 500ms under normal load
- [ ] Database queries are indexed (no full table scans on large tables)
- [ ] N+1 queries are eliminated
- [ ] Pagination is implemented on list endpoints (no unbounded queries)
- [ ] File uploads are size-limited and validated
- [ ] No synchronous blocking calls in async code paths

---

## Frontend (if applicable)

- [ ] Lighthouse score > 80 (Performance)
- [ ] Images are optimized and lazy-loaded
- [ ] No render-blocking scripts
- [ ] Bundle size is reasonable (< 500KB gzipped for initial load)
- [ ] Core Web Vitals in acceptable range (LCP < 2.5s, FID < 100ms, CLS < 0.1)

---

## Load Testing (basic)

Use `locust` (Python) or `k6` for simple load tests:

```bash
# Install locust
pip install locust

# Run a basic load test
locust -f tests/performance/locustfile.py --headless \
  -u 10 -r 2 --run-time 30s --host http://localhost:8000
```

**Minimum targets for small scale:**
- 10 concurrent users → no errors
- Response time p95 < 1s

---

## Tools

| Tool | Purpose | Free? |
|------|---------|-------|
| **Locust** | Python load testing | Yes |
| **k6** | JS/TS load testing | Yes |
| **Lighthouse** | Frontend performance audit | Yes (Chrome DevTools) |
| **pgBadger** | PostgreSQL query analysis | Yes |
