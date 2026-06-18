from __future__ import annotations

import base64
import json
import os
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import file_opener, folder_opener, folder_picker
from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.folder_picker import FolderPickCancelled, FolderPickCommandResult
from apps.api.docs_workbench_api.models import FolderPickRequest
from apps.api.docs_workbench_api.path_registry import PathRegistry


def test_path_registry_records_valid_paths(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    result = registry.record(
        path=r"\\wsl.localhost\Ubuntu\home\ejanton\personal\projects\finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )

    assert result.paths[0].path == "/home/ejanton/personal/projects/finance-suite"
    assert result.paths[0].normalized_path == "/home/ejanton/personal/projects/finance-suite"
    assert result.paths[0].vault_root == "/home/ejanton/personal/projects/finance-suite/ai_docs"
    assert result.paths[0].prefer_ai_docs is True
    assert result.paths[0].scan_count == 1
    assert json.loads((tmp_path / "valid-paths.json").read_text(encoding="utf-8"))["version"] == 1


def test_path_registry_updates_existing_path(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    registry.record(
        path="/home/ejanton/personal/projects/finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )
    result = registry.record(
        path="/home/ejanton/personal/projects/finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )

    assert len(result.paths) == 1
    assert result.paths[0].scan_count == 2


def test_path_registry_records_ai_docs_preference(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    result = registry.record(
        path="/home/ejanton/docs",
        normalized_path="/home/ejanton/docs",
        vault_root="/home/ejanton/docs",
        prefer_ai_docs=False,
    )

    assert result.paths[0].prefer_ai_docs is False
    assert json.loads((tmp_path / "valid-paths.json").read_text(encoding="utf-8"))["paths"][0]["prefer_ai_docs"] is False


def test_path_registry_dedupes_by_vault_root(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    registry.record(
        path=r"\\wsl.localhost\Ubuntu\home\ejanton\personal\projects\finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )
    result = registry.record(
        path=r"\home\ejanton\personal\projects\finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )

    assert len(result.paths) == 1
    assert result.paths[0].path == "/home/ejanton/personal/projects/finance-suite"
    assert result.paths[0].scan_count == 2


def test_path_registry_keeps_existing_paths_in_place(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    registry.record(
        path="/home/ejanton/personal/projects/first",
        normalized_path="/home/ejanton/personal/projects/first",
        vault_root="/home/ejanton/personal/projects/first/ai_docs",
    )
    registry.record(
        path="/home/ejanton/personal/projects/second",
        normalized_path="/home/ejanton/personal/projects/second",
        vault_root="/home/ejanton/personal/projects/second/ai_docs",
    )
    result = registry.record(
        path="/home/ejanton/personal/projects/second",
        normalized_path="/home/ejanton/personal/projects/second",
        vault_root="/home/ejanton/personal/projects/second/ai_docs",
    )

    assert [entry.path for entry in result.paths] == [
        "/home/ejanton/personal/projects/first",
        "/home/ejanton/personal/projects/second",
    ]
    assert result.paths[1].scan_count == 2


def test_path_registry_collapses_multi_key_matches_without_reusing_stale_index(tmp_path: Path) -> None:
    storage = tmp_path / "valid-paths.json"
    storage.write_text(
        json.dumps(
            {
                "version": 1,
                "paths": [
                    {
                        "path": "/docs/first",
                        "normalized_path": "/docs/first",
                        "vault_root": "/docs/first/ai_docs",
                        "last_scanned_at": "2026-01-01T00:00:00+00:00",
                        "scan_count": 1,
                    },
                    {
                        "path": "/docs/second",
                        "normalized_path": "/docs/shared-normalized",
                        "vault_root": "/docs/second/ai_docs",
                        "last_scanned_at": "2026-01-01T00:00:00+00:00",
                        "scan_count": 2,
                    },
                    {
                        "path": "/docs/third",
                        "normalized_path": "/docs/third",
                        "vault_root": "/docs/shared-root",
                        "last_scanned_at": "2026-01-01T00:00:00+00:00",
                        "scan_count": 3,
                    },
                ],
            }
        ),
        encoding="utf-8",
    )
    registry = PathRegistry(storage)

    result = registry.record(
        path="/docs/new",
        normalized_path="/docs/shared-normalized",
        vault_root="/docs/shared-root",
    )

    assert [entry.path for entry in result.paths] == ["/docs/first", "/docs/shared-normalized"]
    assert result.paths[1].scan_count == 4


def test_path_registry_ignores_invalid_json(tmp_path: Path) -> None:
    path = tmp_path / "valid-paths.json"
    path.write_text("not json", encoding="utf-8")

    assert PathRegistry(path).list().paths == []


def test_path_registry_removes_valid_path(tmp_path: Path) -> None:
    registry = PathRegistry(tmp_path / "valid-paths.json")

    registry.record(
        path="/home/ejanton/personal/projects/finance-suite",
        normalized_path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )
    result = registry.remove(
        path="/home/ejanton/personal/projects/finance-suite",
        vault_root="/home/ejanton/personal/projects/finance-suite/ai_docs",
    )

    assert result.paths == []
    assert json.loads((tmp_path / "valid-paths.json").read_text(encoding="utf-8"))["paths"] == []


def test_paths_endpoint_removes_valid_path(tmp_path: Path) -> None:
    project = tmp_path / "project"
    (project / "ai_docs").mkdir(parents=True)
    (project / "ai_docs" / "note.md").write_text("# Note\n", encoding="utf-8")

    previous_registry = main.path_registry
    main.path_registry = PathRegistry(tmp_path / "valid-paths.json")
    try:
        client = TestClient(main.app)
        scan_response = client.post("/api/scan", json={"path": str(project)})
        paths_response = client.get("/api/paths")
        entry = paths_response.json()["paths"][0]
        delete_response = client.delete("/api/paths", params={"path": entry["path"], "vault_root": entry["vault_root"]})

        assert scan_response.status_code == 200
        assert paths_response.status_code == 200
        assert delete_response.status_code == 200
        assert delete_response.json()["paths"] == []
    finally:
        main.path_registry = previous_registry


def test_scan_endpoint_persists_ai_docs_preference(tmp_path: Path) -> None:
    project = tmp_path / "project"
    (project / "ai_docs").mkdir(parents=True)
    (project / "ai_docs" / "note.md").write_text("# AI docs\n", encoding="utf-8")
    (project / "README.md").write_text("# Project docs\n", encoding="utf-8")

    previous_registry = main.path_registry
    main.path_registry = PathRegistry(tmp_path / "valid-paths.json")
    try:
        client = TestClient(main.app)
        scan_response = client.post("/api/scan", json={"path": str(project), "prefer_ai_docs": False})
        paths_response = client.get("/api/paths")

        assert scan_response.status_code == 200
        assert scan_response.json()["root"] == str(project)
        assert paths_response.json()["paths"][0]["prefer_ai_docs"] is False
    finally:
        main.path_registry = previous_registry


def test_open_folder_endpoint_launches_folder_opener(tmp_path: Path, monkeypatch) -> None:
    project = tmp_path / "project"
    project.mkdir()
    calls: list[list[str]] = []

    def fake_which(name: str) -> str | None:
        return "/mnt/c/Windows/explorer.exe" if name == "explorer.exe" else None

    def fake_popen(command: list[str], **_kwargs):
        calls.append(command)

        class Process:
            pass

        return Process()

    monkeypatch.setattr(folder_opener.shutil, "which", fake_which)
    monkeypatch.setattr(folder_opener.subprocess, "Popen", fake_popen)

    client = TestClient(main.app)
    response = client.post("/api/folders/open", json={"path": str(project)})

    assert response.status_code == 200
    assert response.json() == {"path": str(project.resolve()), "opener": "explorer.exe"}
    assert calls == [["/mnt/c/Windows/explorer.exe", str(project.resolve())]]


def test_open_folder_endpoint_uses_parent_for_file(tmp_path: Path, monkeypatch) -> None:
    document = tmp_path / "project" / "note.md"
    document.parent.mkdir()
    document.write_text("# Note\n", encoding="utf-8")
    calls: list[list[str]] = []

    monkeypatch.setattr(folder_opener.shutil, "which", lambda name: "/mnt/c/Windows/explorer.exe" if name == "explorer.exe" else None)
    monkeypatch.setattr(folder_opener.subprocess, "Popen", lambda command, **_kwargs: calls.append(command))

    client = TestClient(main.app)
    response = client.post("/api/folders/open", json={"path": str(document)})

    assert response.status_code == 200
    assert response.json()["path"] == str(document.parent.resolve())
    assert calls == [["/mnt/c/Windows/explorer.exe", str(document.parent.resolve())]]


def test_open_folder_endpoint_rejects_missing_path(tmp_path: Path) -> None:
    client = TestClient(main.app)
    response = client.post("/api/folders/open", json={"path": str(tmp_path / "missing")})

    assert response.status_code == 400
    assert "Path does not exist" in response.json()["detail"]


def test_powershell_picker_command_embeds_start_path_in_script(tmp_path: Path, monkeypatch) -> None:
    project = tmp_path / "project"
    project.mkdir()
    windows_path = r"\\wsl.localhost\Ubuntu\home\ejanton\personal\project's docs"

    monkeypatch.setattr(folder_picker.shutil, "which", lambda name: "powershell.exe" if name == "powershell.exe" else None)
    monkeypatch.setattr(folder_picker, "windows_explorer_path", lambda _path: windows_path)

    result = folder_picker.powershell_picker_command(project)

    assert result is not None
    picker, command = result
    assert picker == "powershell"
    assert command[:4] == ["powershell.exe", "-NoProfile", "-STA", "-EncodedCommand"]
    assert len(command) == 5
    decoded = base64.b64decode(command[4]).decode("utf-16-le")
    assert f"$DwStartPath = {folder_picker.powershell_string(windows_path)};" in decoded


def test_powershell_picker_command_does_not_pass_start_path_as_command_arg(tmp_path: Path, monkeypatch) -> None:
    project = tmp_path / "project"
    project.mkdir()
    windows_path = r"\\wsl.localhost\Ubuntu\home\ejanton\personal\projects\finance-suite\ai_docs"

    monkeypatch.setattr(folder_picker.shutil, "which", lambda name: "powershell.exe" if name == "powershell.exe" else None)
    monkeypatch.setattr(folder_picker, "windows_explorer_path", lambda _path: windows_path)

    _picker, command = folder_picker.powershell_picker_command(project) or ("", [])

    # The start path lives inside the encoded script payload, never as a bare arg.
    assert command[-1] != windows_path
    decoded = base64.b64decode(command[4]).decode("utf-16-le")
    assert windows_path in decoded


def test_open_file_endpoint_uses_configured_editor_for_vault_file(tmp_path: Path, monkeypatch) -> None:
    project = tmp_path / "project"
    document = project / "ai_docs" / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n", encoding="utf-8")
    calls: list[list[str]] = []

    monkeypatch.setenv("DOCS_WORKBENCH_FILE_EDITOR", "editor --goto {path}")
    monkeypatch.setattr(file_opener.subprocess, "Popen", lambda command, **_kwargs: calls.append(command))

    client = TestClient(main.app)
    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    response = client.post("/api/files/open", params={"vault_id": vault_id}, json={"path": "reads/note.md"})

    assert response.status_code == 200
    assert response.json() == {"path": str(document.resolve()), "opener": "editor"}
    assert calls == [["editor", "--goto", str(document.resolve())]]


def test_open_file_endpoint_rejects_traversal(tmp_path: Path) -> None:
    project = tmp_path / "project"
    document = project / "ai_docs" / "reads" / "note.md"
    outside = project / "outside.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n", encoding="utf-8")
    outside.write_text("# Outside\n", encoding="utf-8")

    client = TestClient(main.app)
    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    response = client.post("/api/files/open", params={"vault_id": vault_id}, json={"path": "../outside.md"})

    assert response.status_code == 400
    assert "outside the active docs root" in response.json()["detail"]


def test_fingerprint_endpoint_changes_when_file_metadata_changes(tmp_path: Path) -> None:
    project = tmp_path / "project"
    document = project / "ai_docs" / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n", encoding="utf-8")

    client = TestClient(main.app)
    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    first = client.get("/api/fingerprint", params={"vault_id": vault_id}).json()

    document.write_text("# Changed\n\nMore text\n", encoding="utf-8")
    status = document.stat()
    os.utime(document, ns=(status.st_atime_ns, status.st_mtime_ns + 1_000_000_000))
    second = client.get("/api/fingerprint", params={"vault_id": vault_id}).json()

    assert first["fingerprint"] != second["fingerprint"]
    assert first["files"][0]["path"] == "reads/note.md"
    assert second["files"][0]["path"] == "reads/note.md"


def test_fingerprint_endpoint_includes_reader_sidecars(tmp_path: Path) -> None:
    project = tmp_path / "project"
    root = project / "ai_docs"
    document = root / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n", encoding="utf-8")

    first = main.reader_resource_fingerprint(str(root))

    memory_sidecar = root / ".airead" / "memory" / "reads" / "note.md.chat.md"
    memory_sidecar.parent.mkdir(parents=True)
    memory_sidecar.write_text("---\ndoc: reads/note.md\n---\n", encoding="utf-8")
    second = main.reader_resource_fingerprint(str(root))

    assert first != second
    assert "reads/note.md" in {path for path, _, _ in second}
    assert ".airead/memory/reads/note.md.chat.md" in {path for path, _, _ in second}


def test_reader_resource_endpoints_emit_server_timing(tmp_path: Path) -> None:
    from fastapi import Response

    project = tmp_path / "project"
    root = project / "ai_docs"
    document = root / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n\nText.\n", encoding="utf-8")

    from apps.api.docs_workbench_api.vault_tokens import vault_from_id, vault_id_for

    vault = vault_from_id(vault_id_for(root))
    endpoints = [
        (main.read, "read"),
        (main.annotations, "annotations"),
        (main.bookmarks, "bookmarks"),
        (main.ai_memory, "ai_memory"),
    ]

    for endpoint, timing_name in endpoints:
        response = Response()
        endpoint(vault=vault, response=response, path="reads/note.md")
        assert response.headers["server-timing"].startswith(f"{timing_name};dur=")


def test_reader_resource_endpoints_emit_etag_and_honor_if_none_match(tmp_path: Path) -> None:
    from fastapi import Response
    from starlette.responses import Response as StarletteResponse

    project = tmp_path / "project"
    root = project / "ai_docs"
    document = root / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n\nText.\n", encoding="utf-8")

    from apps.api.docs_workbench_api.vault_tokens import vault_from_id, vault_id_for

    vault = vault_from_id(vault_id_for(root))
    endpoints = [
        main.read,
        main.annotations,
        main.bookmarks,
        main.ai_memory,
    ]

    for endpoint in endpoints:
        first_response = Response()
        endpoint(vault=vault, response=first_response, path="reads/note.md")
        etag = first_response.headers["etag"]
        assert etag.startswith('"reader-')
        assert first_response.headers["cache-control"] == main.READER_CACHE_CONTROL

        second_response = Response()
        result = endpoint(vault=vault, response=second_response, path="reads/note.md", if_none_match=etag)
        assert isinstance(result, StarletteResponse)
        assert result.status_code == 304
        assert result.headers["etag"] == etag
        assert result.headers["cache-control"] == main.READER_CACHE_CONTROL
        assert result.headers["server-timing"]


def test_read_etag_changes_when_source_file_changes(tmp_path: Path) -> None:
    from fastapi import Response

    project = tmp_path / "project"
    root = project / "ai_docs"
    document = root / "reads" / "note.md"
    document.parent.mkdir(parents=True)
    document.write_text("# Note\n\nText.\n", encoding="utf-8")

    from apps.api.docs_workbench_api.vault_tokens import vault_from_id, vault_id_for

    vault = vault_from_id(vault_id_for(root))
    first_response = Response()
    main.read(vault=vault, response=first_response, path="reads/note.md")

    document.write_text("# Changed\n\nMore text.\n", encoding="utf-8")
    status = document.stat()
    os.utime(document, ns=(status.st_atime_ns, status.st_mtime_ns + 1_000_000_000))

    second_response = Response()
    main.read(vault=vault, response=second_response, path="reads/note.md")

    assert first_response.headers["etag"] != second_response.headers["etag"]


def test_pick_folder_endpoint_returns_selected_path(tmp_path: Path, monkeypatch) -> None:
    project = tmp_path / "project"
    project.mkdir()
    calls: list[str | None] = []

    def fake_pick_folder(start_path: str | None = None) -> FolderPickCommandResult:
        calls.append(start_path)
        return FolderPickCommandResult(path=str(project), picker="test-picker")

    monkeypatch.setattr(main, "pick_folder", fake_pick_folder)

    result = main.folder_pick(FolderPickRequest(start_path=str(tmp_path)))

    assert result.path == str(project)
    assert result.picker == "test-picker"
    assert calls == [str(tmp_path)]


def test_pick_folder_endpoint_reports_cancelled(monkeypatch) -> None:
    def fake_pick_folder(_start_path: str | None = None) -> FolderPickCommandResult:
        raise FolderPickCancelled("Folder selection was cancelled")

    monkeypatch.setattr(main, "pick_folder", fake_pick_folder)

    with pytest.raises(HTTPException) as exc_info:
        main.folder_pick(FolderPickRequest())

    assert exc_info.value.status_code == 409
    assert exc_info.value.detail == "Folder selection was cancelled"
