set shell := ["bash", "-uc"]

default:
  @just --list

setup:
  @if [ -f pyproject.toml ]; then if command -v uv >/dev/null 2>&1; then uv sync; else echo "uv is the default Python package manager for this template. Install uv, then run: uv sync"; fi; fi
  @if [ -f package.json ]; then if command -v pnpm >/dev/null 2>&1; then pnpm install; else echo "pnpm is the default Node package manager for this project. Install pnpm, then run: pnpm install"; fi; fi
  @if [ ! -f pyproject.toml ] && [ ! -f package.json ]; then echo "No pyproject.toml or package.json found. Add stack tooling, then update justfile."; fi

# lint, unit and smoke run through turbo: apps/api (py_compile, pytest, import smoke) and apps/web (line caps, tsc, vite build).
lint:
  pnpm run lint

unit:
  pnpm run test:unit

integration:
  pnpm run test:integration

test: unit integration

e2e:
  @if [ -f package.json ]; then pnpm run test:e2e --if-present; else echo "No package.json found; skipping Playwright."; fi

security:
  @if command -v gitleaks >/dev/null 2>&1; then gitleaks detect --source . --redact; else echo "gitleaks not installed; install it or enable the GitHub security workflow."; fi

smoke:
  pnpm run smoke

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
