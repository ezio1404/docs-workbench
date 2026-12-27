"""ASGI entry for the built app: the API and the built web page on one port.

`docs_workbench_api.main:app` stays API-only; dev, the desktop shell and the tests
use it. `./docs-workbench.sh` and the Docker image run this module instead.
"""

from __future__ import annotations

from pathlib import Path

from .main import app as api_app
from .web_dist import mount_web_dist

WEB_DIST = Path(__file__).resolve().parents[2] / "web" / "dist"

app = mount_web_dist(api_app, WEB_DIST)
