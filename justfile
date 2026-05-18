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
