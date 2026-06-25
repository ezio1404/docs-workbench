set shell := ["bash", "-uc"]

default:
  @just --list

setup:
  @if [ -f pyproject.toml ]; then if command -v uv >/dev/null 2>&1; then uv sync; else echo "uv is the default Python package manager for this template. Install uv, then run: uv sync"; fi; fi
  @if [ -f package.json ]; then if command -v pnpm >/dev/null 2>&1; then pnpm install; else echo "pnpm is the default Node package manager for this project. Install pnpm, then run: pnpm install"; fi; fi
  @if [ ! -f pyproject.toml ] && [ ! -f package.json ]; then echo "No pyproject.toml or package.json found. Add stack tooling, then update justfile."; fi

lint:
  @if [ -f package.json ]; then pnpm run lint --if-present; else echo "No package.json lint target."; fi
  @if [ -d src ] && find src -name "*.py" -print -quit | grep -q .; then find src -name "*.py" -print0 | xargs -0 -r python -m py_compile; else echo "No Python lint target."; fi

unit:
  @if [ -f package.json ]; then pnpm run test:unit --if-present; fi
  @if [ -d tests/unit ] && find tests/unit -name "test_*.py" -print -quit | grep -q .; then PYTHONDONTWRITEBYTECODE=1 python -m pytest tests/unit; else echo "No Python unit tests found."; fi

integration:
  @if [ -f package.json ]; then pnpm run test:integration --if-present; fi
  @if [ -d tests/integration ] && find tests/integration -name "test_*.py" -print -quit | grep -q .; then PYTHONDONTWRITEBYTECODE=1 python -m pytest tests/integration; else echo "No Python integration tests found."; fi

test: unit integration

e2e:
  @if [ -f package.json ]; then pnpm run test:e2e --if-present; else echo "No package.json found; skipping Playwright."; fi

security:
  @if [ -d tests/security ] && find tests/security -name "test_*.py" -print -quit | grep -q .; then PYTHONDONTWRITEBYTECODE=1 python -m pytest tests/security; else echo "No Python security tests found."; fi
  @if command -v gitleaks >/dev/null 2>&1; then gitleaks detect --source . --redact; else echo "gitleaks not installed; install it or enable the GitHub security workflow."; fi

smoke:
  @if [ -f package.json ]; then pnpm run smoke --if-present; fi
  @if [ -f src/template_contract.py ]; then python -c 'from src.template_contract import project_contract; contract = project_contract(); assert contract["status"] == "template"; print("smoke ok")'; else echo "No Python smoke target found."; fi

# Preview-origin API smoke (BE/DB Phase 1.3): scan/read/search/indexing against a
# running origin. Start it with `./docs-workbench-preview` (co-starts the API and
# health-gates it), then run this in another shell. Override BASE_URL / VAULT_PATH.
preview-smoke:
  python3 tools/preview-api-smoke.py

# Run the desktop shell in dev (Phase 5, Stage A). Starts the Vite dev server,
# then launches Electron, which spawns the API on a free port and gates the
# window on /api/health, killing the backend on quit. The browser flow is
# unchanged; this is additive.
desktop:
  #!/usr/bin/env bash
  set -euo pipefail
  pnpm --filter @docs-workbench/web dev > /tmp/dw-web-dev.log 2>&1 &
  WEB_PID=$!
  trap 'kill "$WEB_PID" 2>/dev/null || true' EXIT
  export DW_DEV_SERVER_URL="${DW_DEV_SERVER_URL:-http://127.0.0.1:5173}"
  pnpm --filter @docs-workbench/desktop start

# Build the renderer bundle the desktop shell will package. electron-builder
# packaging + the Python sidecar are Stage B; for now this confirms the web
# build the shell depends on is clean.
desktop-build:
  pnpm --filter @docs-workbench/web build
