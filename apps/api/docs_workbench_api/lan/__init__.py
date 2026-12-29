"""Access from a phone or tablet on the same network, by scanning a QR code.

The app keeps listening on this PC only. When access is turned on, a relay opens a
second door on the network and passes a request on only after its checks. How it
works, and what it does not protect, is in `docs/3-dev/phone-access.md`.

Keep this file free of imports: `vault_tokens` imports `lan.device_scope`, and
must not pull in the relay or the server with it.
"""
