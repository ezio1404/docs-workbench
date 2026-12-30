from __future__ import annotations

"""Signed vault ids.

Vault id payloads are base64-encoded JSON, not encrypted. They should be
treated as local capability tokens and kept out of logs, URLs shared outside the
local app, and other durable diagnostics.
"""

import base64
import hmac
import json
import os
import secrets
import stat
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

from .lan.device_scope import ensure_root_allowed
from .vault import Vault, VaultError, resolve_ai_docs_root


TOKEN_VERSION = 1
SECRET_ENV = "DOCS_WORKBENCH_VAULT_TOKEN_SECRET"
SECRET_FILE_ENV = "DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE"


def default_secret_path() -> Path:
    configured = os.getenv(SECRET_FILE_ENV)
    if configured:
        return Path(configured).expanduser()
    data_home = os.getenv("XDG_DATA_HOME")
    if data_home:
        return Path(data_home).expanduser() / "docs-workbench" / "vault-token-secret"
    return Path.home() / ".local" / "share" / "docs-workbench" / "vault-token-secret"


def validate_secret_file(path: Path) -> None:
    try:
        status = path.stat()
    except OSError as exc:
        raise VaultError(f"Vault token secret file is not readable: {path}") from exc

    if not path.is_file():
        raise VaultError(f"Vault token secret path must be a file: {path}")
    if os.name == "posix":
        mode = stat.S_IMODE(status.st_mode)
        if mode & (stat.S_IRWXG | stat.S_IRWXO):
            raise VaultError(f"Vault token secret file permissions must be private: {path}")
        if not mode & stat.S_IRUSR:
            raise VaultError(f"Vault token secret file must be owner-readable: {path}")
        if hasattr(os, "geteuid") and status.st_uid != os.geteuid():
            raise VaultError(f"Vault token secret file must be owned by the current user: {path}")


def create_secret_file(path: Path) -> None:
    parent_exists = path.parent.exists()
    path.parent.mkdir(parents=True, exist_ok=True)
    if os.name == "posix" and not parent_exists:
        path.parent.chmod(0o700)
    secret = secrets.token_urlsafe(48)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    try:
        fd = os.open(path, flags, 0o600)
    except FileExistsError:
        return
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        file.write(secret + "\n")
    if os.name == "posix":
        path.chmod(0o600)


def ensure_token_secret() -> bytes:
    configured = os.getenv(SECRET_ENV, "").strip()
    if configured:
        return configured.encode("utf-8")

    path = default_secret_path()
    if not path.exists():
        create_secret_file(path)
    validate_secret_file(path)
    value = path.read_text(encoding="utf-8").strip()
    if not value:
        raise VaultError(f"Vault token secret file is empty: {path}")
    return value.encode("utf-8")


def b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def b64decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def sign(payload: str) -> str:
    digest = hmac.new(ensure_token_secret(), payload.encode("ascii"), sha256).digest()
    return b64encode(digest)


def vault_id_for(root: Path) -> str:
    """Sign a vault id for `root`. A phone or tablet only gets one for a folder the PC shares."""
    root_value = str(root.resolve())
    ensure_root_allowed(root_value)
    vault_for_signed_root(root_value)
    payload = b64encode(
        json.dumps(
            {"root": root_value, "version": TOKEN_VERSION},
            separators=(",", ":"),
        ).encode("utf-8")
    )
    return f"{payload}.{sign(payload)}"


@lru_cache(maxsize=128)
def vault_for_signed_root(root_value: str) -> Vault:
    root = Path(root_value)
    if not root.is_absolute():
        raise VaultError("Unsupported vault_id")
    try:
        resolved = resolve_ai_docs_root(root, prefer_ai_docs=False)
    except VaultError as exc:
        raise VaultError("Unsupported vault_id") from exc
    if resolved != root.resolve():
        raise VaultError("Unsupported vault_id")
    return Vault(resolved)


def vault_from_id(vault_id: str) -> Vault:
    clean = vault_id.strip()
    if not clean or "." not in clean:
        raise VaultError("A valid vault_id is required")
    payload, signature = clean.rsplit(".", 1)
    expected = sign(payload)
    if not hmac.compare_digest(signature, expected):
        raise VaultError("Invalid vault_id")
    try:
        data = json.loads(b64decode(payload).decode("utf-8"))
    except (ValueError, json.JSONDecodeError) as exc:
        raise VaultError("Invalid vault_id") from exc
    if data.get("version") != TOKEN_VERSION or not isinstance(data.get("root"), str):
        raise VaultError("Unsupported vault_id")
    vault = vault_for_signed_root(data["root"])
    # Every route that takes a vault id or a document id comes through here, so this
    # one check keeps a phone or tablet inside the folders the PC shares.
    ensure_root_allowed(vault.root)
    return vault


def document_id_for(vault_id: str, rel_path: str) -> str:
    """Stable, route-safe id for a document = (signed vault_id, rel_path).

    No new signature: the embedded vault_id is already HMAC-signed, so the vault
    root can't be forged, and ``Vault.safe_path`` rejects any path that escapes
    the vault. The id is therefore base64url(JSON) with no secret of its own.
    """
    payload = json.dumps({"v": vault_id, "p": rel_path}, separators=(",", ":"))
    return b64encode(payload.encode("utf-8"))


def document_from_id(document_id: str) -> tuple[Vault, str, str]:
    """Decode a document id back to ``(vault, vault_id, rel_path)``.

    Raises ``VaultError`` on a malformed id or a forged/invalid vault_id. The
    returned ``rel_path`` is still untrusted — the caller must run it through
    ``Vault.safe_path``/``document_path`` (which it does to fetch the file).
    """
    clean = (document_id or "").strip()
    if not clean:
        raise VaultError("A valid document id is required")
    try:
        data = json.loads(b64decode(clean).decode("utf-8"))
    except (ValueError, json.JSONDecodeError) as exc:
        raise VaultError("Invalid document id") from exc
    vault_id = data.get("v") if isinstance(data, dict) else None
    rel_path = data.get("p") if isinstance(data, dict) else None
    if not isinstance(vault_id, str) or not isinstance(rel_path, str) or not rel_path.strip():
        raise VaultError("Invalid document id")
    return vault_from_id(vault_id), vault_id, rel_path
