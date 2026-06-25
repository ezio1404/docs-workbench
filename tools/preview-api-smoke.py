#!/usr/bin/env python3
"""Preview-origin API smoke (BE/DB Phase 1.3).

Drives health/readiness + scan -> read -> search -> indexing against a running
origin, default the `vite preview` origin (http://127.0.0.1:4173) whose `/api`
proxy forwards to the FastAPI backend. With `docs-workbench-preview` (which
co-starts the API and health-gates it), this needs no manual API startup.

    BASE_URL=http://127.0.0.1:4173 VAULT_PATH=/abs/vault python tools/preview-api-smoke.py

Stdlib only; exits non-zero on the first failed step.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:4173").rstrip("/")
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_VAULT = REPO_ROOT / "ai_docs"
VAULT_PATH = os.environ.get("VAULT_PATH", str(DEFAULT_VAULT if DEFAULT_VAULT.exists() else REPO_ROOT))
TIMEOUT = float(os.environ.get("SMOKE_TIMEOUT", "15"))


def _request(method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    url = f"{BASE_URL}{path}"
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"} if data else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as exc:
        return exc.code, {"error": exc.read().decode(errors="replace")}


def _check(label: str, status: int, ok: bool = True) -> None:
    flag = "ok " if (status == 200) == ok else "FAIL"
    print(f"  [{flag}] {label} -> {status}")
    if (status == 200) != ok:
        sys.exit(f"smoke failed at: {label}")


def main() -> None:
    print(f"Preview API smoke against {BASE_URL} (vault: {VAULT_PATH})")

    status, _ = _request("GET", "/api/health")
    _check("GET /api/health", status)
    status, _ = _request("GET", "/api/ready")
    _check("GET /api/ready", status)

    status, scan = _request("POST", "/api/scan", {"path": VAULT_PATH})
    _check("POST /api/scan", status)
    vault_id = scan.get("vault_id")
    docs = scan.get("documents") or []
    if not vault_id or not docs:
        sys.exit("smoke failed: scan returned no vault_id or no documents")
    doc_path = docs[0]["path"]
    qs = urllib.parse.urlencode({"vault_id": vault_id})

    status, _ = _request("GET", f"/api/read?{urllib.parse.urlencode({'path': doc_path, 'vault_id': vault_id})}")
    _check(f"GET /api/read ({doc_path})", status)

    status, _ = _request("GET", f"/api/search?{urllib.parse.urlencode({'q': 'the', 'vault_id': vault_id})}")
    _check("GET /api/search", status)

    status, indexing = _request("GET", f"/api/indexing?{qs}")
    _check("GET /api/indexing", status)
    print(f"  index: durable={indexing.get('durable')} "
          f"indexed={indexing.get('indexed_count')} stale={indexing.get('stale')}")

    print("preview API smoke ok")


if __name__ == "__main__":
    main()
