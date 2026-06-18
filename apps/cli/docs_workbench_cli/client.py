from __future__ import annotations

"""Thin HTTP client for the docs-workbench API.

`dw` never touches vault files directly (see Phase 4 decision): every read and
write goes through the running API so indexing and the vault log stay
consistent. Transport is stdlib-only (``urllib``) so the CLI installs without
extra dependencies; tests inject a ``TestClient``-backed transport via the
``http`` argument.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Protocol

DEFAULT_API_URL = "http://127.0.0.1:8787"

_json_dumps = json.dumps


class ApiError(Exception):
    """API returned a non-2xx response."""

    def __init__(self, status_code: int, detail: Any) -> None:
        super().__init__(f"API error {status_code}: {detail}")
        self.status_code = status_code
        self.detail = detail


class ConnectionFailed(Exception):
    """The API could not be reached."""


@dataclass
class Response:
    status_code: int
    body: Any

    def json(self) -> Any:
        return self.body


class Transport(Protocol):
    def request(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | None = None,
    ) -> Response: ...


class _UrllibTransport:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")

    def request(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | None = None,
    ) -> Response:
        full = self.base_url + url
        if params:
            query = urllib.parse.urlencode(
                [(k, v) for k, v in params.items() if v is not None], doseq=True
            )
            full = f"{full}?{query}"
        data = None
        headers = {"Accept": "application/json"}
        if json is not None:
            data = _json_dumps(json).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(full, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req) as resp:  # noqa: S310 - localhost API only
                payload = resp.read().decode("utf-8")
                return Response(resp.status, _loads(payload))
        except urllib.error.HTTPError as exc:
            payload = exc.read().decode("utf-8")
            return Response(exc.code, _loads(payload))
        except urllib.error.URLError as exc:
            raise ConnectionFailed(
                f"Could not reach the workbench API at {self.base_url}. "
                "Start the workbench, or set DOCS_WORKBENCH_API_URL. "
                f"({exc.reason})"
            ) from exc


def _loads(payload: str) -> Any:
    try:
        return json.loads(payload)
    except json.JSONDecodeError:
        return payload


class Client:
    def __init__(self, base_url: str = DEFAULT_API_URL, http: Transport | None = None) -> None:
        self.base_url = base_url
        self.http: Transport = http or _UrllibTransport(base_url)

    def _call(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> Any:
        resp = self.http.request(method, path, params=params, json=json_body)
        if resp.status_code >= 400:
            detail = resp.body.get("detail", resp.body) if isinstance(resp.body, dict) else resp.body
            raise ApiError(resp.status_code, detail)
        return resp.json()

    def get(self, url: str, **params: Any) -> Any:
        return self._call("GET", url, params=params)

    def post(self, url: str, *, params: dict[str, Any] | None = None, json_body: dict[str, Any] | None = None) -> Any:
        return self._call("POST", url, params=params, json_body=json_body)

    def resolve_vault_id(self, vault_path: str) -> str:
        result = self.post("/api/scan", json_body={"path": vault_path})
        vault_id = result.get("vault_id")
        if not vault_id:
            raise ApiError(500, "scan did not return a vault_id")
        return vault_id
