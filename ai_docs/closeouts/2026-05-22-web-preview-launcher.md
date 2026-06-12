# Web Preview Launcher Closeout

Date: 2026-05-22 (Asia/Manila)
Status: Complete

## Scope

- Added a repo-root bash launcher for a production-like web preview.
- The launcher builds `apps/web` first, then runs Vite preview on
  `127.0.0.1:4173` by default.

## Changed Files

- `docs-workbench-preview` - new build-then-preview launcher.
- `README.md` - documents the preview launcher.
- `docs/3-dev/setup-guide.md` - records the exact preview command and env
  overrides.
- `docs/context/current.md` - adds the preview launcher to current local
  workflow context.

## Verification

- `bash -n docs-workbench-preview` - passed.
- `git diff --check -- docs-workbench-preview README.md docs/3-dev/setup-guide.md docs/context/current.md ai_docs/closeouts/2026-05-22-web-preview-launcher.md` - passed before this live-test note.
- `timeout 15s ./docs-workbench-preview` - build completed, then preview port
  bind was blocked in the sandbox with `listen EPERM`.
- User live-tested `./docs-workbench-preview` locally and reported that it
  worked.

## Source Of Truth

- `docs/3-dev/setup-guide.md`
- `docs/context/current.md`

## Remaining Risk

- None noted after the user-reported live test.
