# Local Dev HTTPS And HTTP/2 Launchers Closeout

Date: 2026-05-22 (Asia/Manila)
Status: Complete

## Scope

- Added an opt-in trusted local HTTPS path for the Vite frontend using
  `vite-plugin-mkcert`, while keeping the default HTTP dev workflow unchanged.
- Added a separate HTTP/2 frontend launcher that runs Vite HTTPS without the
  Vite `/api` proxy and points the frontend at FastAPI through
  `VITE_API_BASE_URL`.
- FastAPI remains local HTTP; HTTP/2 applies only to the Vite frontend server.

## Changed Files

- `apps/web/vite.config.ts` - gates mkcert and the Vite proxy with env flags.
- `apps/web/package.json` - adds `vite-plugin-mkcert` and `dev:https`.
- `pnpm-lock.yaml` - locks `vite-plugin-mkcert`.
- `docs-workbench-run` - prints the correct frontend scheme for HTTPS mode.
- `docs-workbench-http2-run` - new HTTP/2-oriented local dev launcher.
- `README.md` - documents HTTPS and HTTP/2 launcher usage.
- `docs/3-dev/setup-guide.md` - documents local HTTPS and HTTP/2 behavior.
- `docs/context/current.md` - records the current local dev workflow.

## Verification

- `bash -n docs-workbench-run` - passed.
- `bash -n docs-workbench-http2-run` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm --filter @docs-workbench/web build` - passed with the existing Vite
  large chunk warning.
- `git diff --check -- apps/web/vite.config.ts apps/web/package.json pnpm-lock.yaml docs-workbench-run docs-workbench-http2-run README.md docs/3-dev/setup-guide.md docs/context/current.md ai_docs/closeouts/2026-05-22-local-dev-https-http2-launchers.md` - passed.
- User live-tested the HTTP/2 launcher and reported that it worked.

## Source Of Truth

- `docs/3-dev/setup-guide.md`
- `docs/context/current.md`

## Remaining Risk

- None noted after the user-reported live test.
