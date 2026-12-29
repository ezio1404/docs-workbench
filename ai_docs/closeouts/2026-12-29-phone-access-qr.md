# Phone and tablet access by QR code closeout

Date: 2026-12-29 (Asia/Manila)
Status: Complete. Committed on the branch `feat/phone-access-qr` on 2026-12-29
and opened as a pull request, not merged. Verified on one Windows 11 PC by
script and headless browser. No real phone has scanned the code.

## Scope

The owner asked for docs-workbench to get the QR code access for the local
network that the `library` project has as a proof of concept
(`library/docs/PHONE-ACCESS.md`, `library/app/src/lib/server/lan.ts`).

The method is the library's: the app keeps listening on `127.0.0.1`, and a relay
on the network passes a request on after four checks (same subnet, exact `Host`,
a 10-minute code or a pass cookie, and what a device may do). A Devices page on
the PC shows the code and the connected devices.

Three things differ, because docs-workbench differs:

- The library has one library folder. docs-workbench opens any folder on the
  PC, so a device reaches only the folders ticked on the Devices page. The rule
  sits where folder tokens are signed and read, so every route is covered.
- Ask and editing are both off by default. In the library, Ask is on.
- The relay runs inside the API process and calls the app directly, and state
  is one JSON file. The API has no database for this and no Node runtime.

## Changed files

| File | What |
|---|---|
| `apps/api/docs_workbench_api/lan/` (12 files) | The feature: `relay.py` (the checks), `policy.py` (rights), `device_scope.py` (the folder rule), `store.py` (code, passes, counts), `service.py` (start, stop, timers, status), `network.py` (address and subnet), `router.py` and `models.py` (`/api/lan`, `/api/device`), `naming.py`, `clock.py`, `constants.py` |
| `apps/api/docs_workbench_api/vault_tokens.py` | `vault_id_for` and `vault_from_id` refuse a folder that is not shared when a device asks |
| `apps/api/docs_workbench_api/main.py` | Creates the relay service at startup and stops it at shutdown; adds the router and the 403 for an unshared folder; for a device, `scan` does not save the folder and `paths` lists only shared folders |
| `apps/api/tests/test_lan_door.py`, `test_lan_rights.py`, `test_lan_routes.py`, `lan_helpers.py`, `conftest.py` | 71 tests; the test setup points the state file at a temporary folder |
| `apps/web/src/routes/DevicesRoute.tsx`, `apps/web/src/features/devices/` (9 files) | The Devices page: QR code, switches, shared folders, counts, device table |
| `apps/web/src/routes/router.tsx`, `app/AppProviders.tsx`, `routes/IndexingRoute.tsx` | The `/devices` route as a standalone page; `OpsPage` takes a `wide` option |
| `apps/web/src/features/settings/SettingsDialog.tsx`, `features/command-palette/useCommandItems.ts` | A link to the page from Settings and from the command palette |
| `apps/web/src/lib/generated/api-types.ts`, `lib/queryKeys.ts` | Regenerated API types; query keys for the page |
| `apps/web/package.json`, `pnpm-lock.yaml` | New dependency `qrcode-generator` 2.0.4 (MIT, no dependencies of its own) |
| `docs/3-dev/phone-access.md`, `README.md`, `CHANGELOG.md`, `DECISIONS.md` | How it works and its limits, usage, changelog entry, decision row |

## Verification

- API tests: 564 passed, 12 failed, 11 skipped. The 12 failures are in
  `test_ai_workflow.py` (5), `test_assets_api.py` (1), `test_file_write.py` (2),
  `test_path_registry.py` (2) and `test_path_traversal.py` (2). The same 12
  fail on an untouched checkout on this Windows PC (symlinks, POSIX commands),
  so they do not come from this change. Before this change: 493 passed.
- Web: `pnpm --dir apps/web run lint` (line caps and `tsc`) and `build` pass.
- Live, by script through `http://192.168.1.12:8789` against the running built
  app: 36 of 36 checks passed. They cover the four door checks, pairing and the
  cookie's flags, reading a note, an HTML page, a picture and search, refusal
  of an unshared folder with the same answer as a missing one, each PC-only
  route, refusal of write, delete, annotate and ask, the counts on the PC, and
  removal of a device. The app's own port did not answer on the network address.
- Headless Chrome with a phone and a tablet user agent opened the pairing
  address and landed in the workspace with the shared folder loaded (390 px
  and 820 px wide). The Devices page on the PC listed both by name.
- Switching itself off: with every device removed, the running app closed the
  relay within 10 seconds of the code's expiry and reported "It switched itself
  off because the code and every device had expired." Port 8789 stopped
  listening; port 8788 kept running.
- The app's log files contain no pairing address and no device address.

Not verified: a real phone or tablet; whether Windows Firewall lets another
device reach port 8789 (an inbound allow rule for this Python exists on the
Public profile, but all test traffic came from the PC itself); Linux and macOS
network detection; the Ask and edit switches turned on from a device in a
browser (covered by unit tests only).

## Source of truth

- How it works, what it does not protect, limits: `docs/3-dev/phone-access.md`.
- Usage: `README.md`, section "On a phone or tablet".
- Decision: `DECISIONS.md`, row 2026-12-29.

## Remaining risk

- The relay speaks plain `http`. On an untrusted network the pages and the pass
  can be read. The Devices page says so next to the code.
- The workspace is not laid out for phone widths: the toolbar is cut off and
  the panels stack at 390 px. A tablet shows it well.
- Controls a device may not use (edit, open folder, Ask) are still shown to it.
  They answer with the refusal message. `GET /api/device` exists so the page
  can hide them later; nothing reads it yet.
- The "edit" switch lets a device change and delete files in a shared folder.
- Test runs on this PC left one shared folder (`D:\ezio\research`) ticked in
  `~/.local/share/docs-workbench/lan-access.json`. Access itself is off and the
  test devices are cleared.
