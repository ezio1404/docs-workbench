# Lost-tab fix, desktop launcher on the built page, phone layout

Date: 2026-12-30 (Asia/Manila)
Status: Done on branch `fix/tabs-launchers-phone`, merged into `main` 2026-12-31. A real phone
has still not scanned the code.

## Resume here

1. Scan the QR code with a real phone, with the app running on Windows itself, not WSL2.
   Steps: `docs/3-dev/phone-access.md`. The main Windows PC has no `uv`.
2. The Tauri + Rust + Svelte trial is on hold (owner, 2026-12-31). First judge how strongly
   Compare, Board, Search and Ask, and Read are connected. Background:
   [rewrite options closeout](2026-12-28-rewrite-options-and-next-start.md).

## What changed

| Item | Result | Main files |
|---|---|---|
| Lost tab | An edit marks the file unsaved and pins its tab on the keystroke, not 250 ms later | `EditorPane.tsx`, `EditableDocumentBody.tsx` |
| Save state | Save compares what it wrote with the live text. Ctrl+S right after typing no longer leaves the file marked unsaved; text typed during a save stays unsaved | `EditorProvider.tsx`, `useEditorSave.ts` |
| N2 | The desktop launchers show the built page on port 8790. `--dev` keeps live reload, and no longer leaves Vite running | `docs-workbench-desktop`, `.ps1`, `apps/desktop/main.cjs` |
| Phone and tablet | Below 1024 px the side columns are slim bars that open over the document. The document had 0 px on a phone and 72 px on a portrait tablet | `useSideColumnOpen.ts`, `AppShell*.tsx`, `ReaderPage.tsx` |
| Windows timing | See the [performance note](../performance/2026-12-30-windows-file-switch-after-merge.md) | |

`docs-workbench-run` stays the development setup, because the README, the HTTP/2
launcher and the tools rely on it. It now prints a pointer to `./docs-workbench.sh lite`.

## Verification

- API tests: 591 passed. Web lint and build pass.
- Browser, built app: 9 tab and save checks (3 failed before the fix), 17 editing
  and switching checks, 15 layout checks on emulated iPhone 13, iPad Mini and
  desktop. The scripts are not in the repo.
- Desktop self-test under WSLg: built page, port taken, and `--dev`.
- Relay: an emulated iPhone paired through the real link, read a document, and was
  refused a write.

## Remaining

- **A real phone.** From WSL2 the code holds an address the Wi-Fi cannot reach; see
  `docs/3-dev/phone-access.md`.
- `docs-workbench-desktop.ps1` was parsed on Windows but not run there. A
  `docs-workbench-desktop.exe` built earlier still starts the dev build.
- The desktop shell's address changed, so its theme and last folder start fresh once.
- The Compare toolbar is cut off at phone width.
- Found, not fixed: two first-ever scans of one folder at the same moment can fail
  with "database is locked" (`search_index.py`, `_create_schema`).

## Source of truth

Queue: `NEXT.md`. Status: `ROADMAP.md`. Decision: `DECISIONS.md`, 2026-12-30.
