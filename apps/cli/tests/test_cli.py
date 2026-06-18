from __future__ import annotations

import io
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main as api_main
from docs_workbench_cli import __main__ as cli
from docs_workbench_cli.client import Client, ConnectionFailed, Response


class ApiTransport:
    """Adapts a FastAPI TestClient to the CLI's Transport protocol."""

    def __init__(self, app_client: TestClient) -> None:
        self._client = app_client

    def request(self, method: str, url: str, *, params=None, json=None) -> Response:
        resp = self._client.request(method, url, params=params, json=json)
        try:
            body: Any = resp.json()
        except ValueError:
            body = resp.text
        return Response(resp.status_code, body)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


@pytest.fixture
def project(tmp_path: Path) -> Path:
    root = tmp_path / "project"
    write(root / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nTODO: write alpha.\n[[reads/beta]]\n")
    write(root / "ai_docs" / "reads" / "beta.md", "---\ntags: [draft]\n---\n# Beta\n\nbody of beta.\n")
    return root


@pytest.fixture
def run(project: Path):
    client = Client(http=ApiTransport(TestClient(api_main.app)))

    def _run(argv: list[str], stdin: str = "") -> tuple[int, str, str]:
        import contextlib

        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            old_stdin = cli.sys.stdin
            cli.sys.stdin = io.StringIO(stdin)
            try:
                code = cli.main(["--vault", str(project), *argv], client=client)
            finally:
                cli.sys.stdin = old_stdin
        return code, out.getvalue(), err.getvalue()

    return _run


def test_list_plain_and_json(run) -> None:
    code, out, _ = run(["list"])
    assert code == 0
    assert "reads/alpha.md" in out and "reads/beta.md" in out

    code, out, _ = run(["--json", "list"])
    assert code == 0
    import json

    assert {d["path"] for d in json.loads(out)["documents"]} >= {"reads/alpha.md", "reads/beta.md"}


def test_list_path_filter(run) -> None:
    code, out, _ = run(["list", "reads"])
    assert code == 0
    assert "reads/alpha.md" in out


def test_read(run) -> None:
    code, out, _ = run(["read", "reads/beta.md"])
    assert code == 0
    assert "body of beta." in out


def test_search_fts(run) -> None:
    code, out, _ = run(["search", "beta"])
    assert code == 0
    assert "reads/beta.md" in out


def test_search_regex_json(run) -> None:
    code, out, _ = run(["--json", "search", "^TODO", "--regex"])
    assert code == 0
    import json

    items = json.loads(out)["items"]
    assert any(m["path"] == "reads/alpha.md" and m["line"] == 3 for m in items)


def test_tags_and_tag_documents(run) -> None:
    code, out, _ = run(["tags"])
    assert code == 0
    assert "draft" in out

    code, out, _ = run(["tags", "draft"])
    assert code == 0
    assert "reads/beta.md" in out


def test_backlinks(run) -> None:
    code, out, _ = run(["backlinks", "reads/beta.md"])
    assert code == 0
    assert "reads/alpha.md" in out


def test_append_visible_in_search(run) -> None:
    code, out, _ = run(["append", "reads/beta.md"], stdin="\nUNIQUEMARKER token here.\n")
    assert code == 0, out

    code, out, _ = run(["search", "UNIQUEMARKER"])
    assert code == 0
    assert "reads/beta.md" in out


def test_append_empty_stdin_fails(run) -> None:
    code, _, err = run(["append", "reads/beta.md"], stdin="")
    assert code == cli.EXIT_FAIL
    assert "nothing on stdin" in err


def test_connection_failure_exit_code() -> None:
    class DeadTransport:
        def request(self, *a, **k):
            raise ConnectionFailed("no server")

    client = Client(http=DeadTransport())
    code = cli.main(["--vault", "/tmp", "list"], client=client)
    assert code == cli.EXIT_CONNECTION
