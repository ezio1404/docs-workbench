from __future__ import annotations

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api.web_dist import mount_web_dist


def built_app(dist: Path) -> TestClient:
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app</html>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    app = FastAPI()

    @app.get("/api/ping")
    def ping() -> dict[str, bool]:
        return {"ok": True}

    return TestClient(mount_web_dist(app, dist))


def test_pages_and_assets_are_served_next_to_the_api(tmp_path: Path) -> None:
    client = built_app(tmp_path / "dist")

    assert client.get("/api/ping").json() == {"ok": True}
    assert client.get("/assets/app.js").text == "console.log(1)"
    for page in ("/", "/reader", "/board/some-id"):
        response = client.get(page)
        assert response.text == "<html>app</html>"
        assert response.headers["cache-control"] == "no-cache"


def test_unknown_api_paths_and_missing_files_stay_404(tmp_path: Path) -> None:
    client = built_app(tmp_path / "dist")

    unknown_api = client.get("/api/nope")
    assert unknown_api.status_code == 404
    assert unknown_api.json() == {"detail": "Not Found"}
    assert client.get("/assets/missing.js").status_code == 404


def test_missing_build_fails_loudly(tmp_path: Path) -> None:
    with pytest.raises(RuntimeError, match="No built web app"):
        mount_web_dist(FastAPI(), tmp_path / "dist")
