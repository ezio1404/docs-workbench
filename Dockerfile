# docs-workbench app image for FULL mode (./docs-workbench.sh full). LITE mode runs the app on your machine instead.
# Your documents, the app's state and the Ask agents (claude, codex) are NOT in the image: docker-compose.yml
# mounts your home folder at the same path and runs as your user, so the container sees the same folders, logins
# and binaries as your terminal. Ubuntu 24.04 matches the host's glibc, which the claude binary needs.

FROM node:22-bookworm-slim AS web
WORKDIR /src
RUN corepack enable
# Every workspace member's package.json, so the lockfile resolves; only the web app's dependencies are installed.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/desktop/package.json apps/desktop/
COPY apps/web/package.json apps/web/
COPY packages/doc-view/package.json packages/doc-view/
RUN pnpm install --frozen-lockfile --filter @docs-workbench/web...
COPY apps/web apps/web
RUN pnpm --dir apps/web run build

FROM ubuntu:24.04
# Extras from apps/api/pyproject.toml, space-separated. "docling" reads PDFs, Office files and scans; with it the
# image is about 6 GB (PyTorch, CPU only here), without it about 300 MB: DW_API_EXTRAS= ./docs-workbench.sh full
ARG API_EXTRAS=docling
# git for document history, ripgrep for search, libgl1 and libglib for OpenCV (Docling imports it).
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3 python3-venv git ripgrep ca-certificates \
       libgl1 libglib2.0-0t64 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.8.4 /uv /usr/local/bin/uv
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never UV_NO_CACHE=1 UV_LINK_MODE=copy \
    PATH=/opt/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/apps/api
# Dependencies before the source, so a code change does not reinstall them.
COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN for extra in $API_EXTRAS; do set -- "$@" --extra "$extra"; done \
    && uv sync --frozen --no-dev --no-install-project "$@"
# Docling's OCR (rapidocr) downloads its models into its own package folder, which your user cannot write to
# when the app runs, so they are fetched here.
RUN if python -c "import rapidocr" 2>/dev/null; then python -c "from rapidocr import RapidOCR, EngineType as E; \
    RapidOCR(params={'Det.engine_type': E.TORCH, 'Cls.engine_type': E.TORCH, 'Rec.engine_type': E.TORCH})"; fi
COPY apps/api/docs_workbench_api ./docs_workbench_api
COPY --from=web /src/apps/web/dist /app/apps/web/dist
EXPOSE 8788
# 0.0.0.0 inside the container only; compose publishes it on 127.0.0.1 of your machine.
CMD ["python", "-m", "uvicorn", "docs_workbench_api.web_app:app", "--host", "0.0.0.0", "--port", "8788"]
