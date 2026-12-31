# Access from a phone or tablet

Date: 2026-12-29, layout updated 2026-12-30. Status: built and tested on one
Windows 11 PC. No real phone has scanned the code yet.

docs-workbench has no login, so it listens on this PC only (`127.0.0.1`). This
feature lets a phone or tablet on the same network read a folder you choose, by
scanning a QR code on the PC. The method follows the proof of concept in the
`library` project (`library/docs/PHONE-ACCESS.md`, `library/app/src/lib/server/lan.ts`).

## How to use it

1. Run the built app (`./docs-workbench.sh lite`) and open a folder.
2. Open **Settings → Devices**, or go to http://localhost:8788/devices. The
   command palette has it as "Open on a phone or tablet (Devices)".
3. Tick the folder under "Folders a device can open", then press **Turn on and
   show a code**.
4. Scan the code with the phone's camera. The phone must be on the same Wi-Fi.

The phone opens the workspace with the shared folder loaded. It stays connected
for the time set on the page (1 hour, 8 hours, 1 day or 7 days; default 1 day).
The code works for 10 minutes and for any number of devices.

## How it works

The app does not change where it listens. Turning access on starts a relay on
`0.0.0.0:8789` (`DW_LAN_PORT`). The relay runs inside the API process and calls
the app directly, so there is no second HTTP hop. A request reaches the app only
after four checks, in this order:

| # | Check | Answer when it fails |
|---|---|---|
| 1 | The sender is on the same subnet as this PC | 403, "not on the same network" |
| 2 | The `Host` header is exactly this PC's address and port (stops DNS rebinding) | 403, "wrong address" |
| 3 | The request carries a valid 10-minute code (`/pair/<code>`) or a valid pass cookie | 410 for a wrong or old code, 401 with no pass |
| 4 | The device is allowed to do this | 403 with a message |

A valid code gives the device a pass: 32 random bytes in a cookie
(`HttpOnly; SameSite=Lax`). The PC stores only the SHA-256 hash of the pass.
The relay removes the pass cookie before the app sees the request.

WebSocket connections are closed. The app does not use them.

### What a device may do

| What | Rule |
|---|---|
| Read: open documents, pictures, search, outline, compare | Always |
| Ask AI (`/api/ai/*`) | Off by default. A switch on the Devices page |
| Edit, annotate, bookmark, boards, notebooks, index rebuilds | Off by default. A switch on the Devices page; it includes Ask |
| The Devices page and `/api/lan`, the folder dialog, "open in editor", "open folder", Board PDF export, removing a saved folder | Never. These act on the PC itself |

`GET` and `HEAD` are reads. Three `POST` routes also count as reads because they
change nothing: `/api/scan`, `/api/retrieve`, `/api/bundle`. Everything else
needs the "edit" switch. The table lives in `lan/policy.py` and `lan/constants.py`.

### Which folders a device can reach

The library has one library folder. docs-workbench can open any folder on the
PC, so a relay alone would give a phone the whole disk. The rule here:

- A device reaches only the folders ticked on the Devices page.
- The rule is enforced where every folder token is signed and read
  (`vault_tokens.vault_id_for` and `vault_from_id`), so each route is covered
  without its own check. The relay marks a request as coming from a device with
  a context variable (`lan/device_scope.py`), which a device cannot set or forge.
- A folder that is not shared and a folder that does not exist get the same
  answer (403), so a device cannot learn which folders exist.
- `/api/paths` lists only shared folders for a device, and a device's scan does
  not add to the saved-folders list.
- Access cannot be turned on with no folder ticked.

### When it switches itself off

- **Turn off** closes the relay and its open connections, so nothing listens on
  the network. The code and the passes keep their own expiry times, so turning
  it on again lets the same devices back in. **Remove** ends a device's pass at
  once.
- When the code and every pass have expired, the relay closes by itself.
- After a restart, the relay starts again only if it was on and a code or a
  pass is still valid.

### The Devices page

Shows the QR code and its countdown, the address and network adapter, the
switches, the shared folders, and counts: devices connected and active in the
last minute, documents opened, requests, bytes sent, open connections, and
requests turned away with the last reason. Each device has a row with a name
taken from its browser ("Safari on iPad"), its address, times and counts.

The page and `/api/lan` answer only to this PC: the request must not come
through the relay, and its host name must be `127.0.0.1`, `localhost` or `::1`.

## What it does not protect

- **The network can read it.** The relay speaks plain `http`. Anyone who can
  watch the network sees the pages and can copy the pass. Use it on a network
  you trust, not on public Wi-Fi.
- **Anyone who sees the code within 10 minutes gets in**, with the same rights.
  Check the device list.
- **The "edit" switch is a real grant.** A device can then change and delete
  files in the shared folders.
- **The "ask" switch runs the AI tools on this PC** with your sign-ins.
- State is in one file, `~/.local/share/docs-workbench/lan-access.json`
  (`DOCS_WORKBENCH_LAN_STATE_PATH`). It holds pass hashes, device names and
  addresses, and the current code until it expires.

## Limits

- **Built app only.** In development (`./docs-workbench-run`) the API does not
  serve the page, so a device would get the API alone. The Devices page says so.
- **Not in Docker (`full`) or behind WSL2 NAT.** The relay port is not
  published, and the container sees the Docker network, not the Wi-Fi. Under
  WSL2 the code then holds an address such as `192.168.218.234` that a phone
  cannot reach. Run the app on Windows itself, or set
  `networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig` and
  allow port 8789 in the Hyper-V firewall (not tried with this app yet).
- **Firewall.** Other devices must be able to reach port 8789 on the PC. On
  Windows, allow Python when asked. The app does not change firewall rules.
- **Small screens.** Below 1024 px, Sources and the side panel are slim bars that
  open over the document and close when you pick something. Checked in emulated
  iPhone 13 and iPad Mini sizes. The Compare toolbar is still cut off on a phone.
- Some controls a device may not use (such as edit) are still shown and answer
  with the refusal message.
- Finding the network and its mask was tested on Windows only. The Linux
  (`ip`) and macOS (`ifconfig`) paths are written but not run.
- IPv4 only.

## Differences from the library

| | library | docs-workbench |
|---|---|---|
| Relay | A separate HTTP server that forwards to the app's port | Inside the API process; calls the app directly |
| How the app knows a device is asking | A header set by the relay | A context variable set by the relay |
| What a device can open | The one library | Only folders ticked on the Devices page |
| Ask | On by default | Off by default |
| Use count | Pages opened | Documents opened (`/api/read`, `/api/files`) |
| Storage | The app's database | One JSON file |
| Port | 5274 (`LAN_PORT`) | 8789 (`DW_LAN_PORT`) |

## Code

| File | Job |
|---|---|
| `apps/api/docs_workbench_api/lan/relay.py` | The four checks; passes a request on to the app |
| `lan/policy.py` | What a device may do |
| `lan/device_scope.py` | Marks a request as a device's; the folder rule |
| `lan/store.py` | The code, the passes and the counts, in the JSON file |
| `lan/service.py` | Starts and stops the relay; timers; the status |
| `lan/network.py` | Finds this PC's address and subnet |
| `lan/router.py`, `lan/models.py` | `GET`/`POST /api/lan`, `GET /api/device` |
| `lan/naming.py`, `lan/clock.py`, `lan/constants.py` | Device names, time, fixed values |
| `apps/web/src/routes/DevicesRoute.tsx`, `apps/web/src/features/devices/` | The Devices page |
| `apps/api/tests/test_lan_door.py`, `test_lan_rights.py`, `test_lan_routes.py` | 71 tests |
