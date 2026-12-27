"""Serve the built web app (`apps/web/dist`) from the API, so one port serves both."""

from __future__ import annotations

from pathlib import Path, PurePath

from fastapi import FastAPI
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

API_ROOT = "api"
INDEX_FILE = "index.html"
HTML_MEDIA_TYPE = "text/html"


def is_page_path(path: str) -> bool:
    """True for a client-side route such as `reader`; false for API paths and missing files."""
    parts = PurePath(path).parts
    return parts[:1] != (API_ROOT,) and not PurePath(path).suffix


class SpaStaticFiles(StaticFiles):
    """Static files where an unknown page path returns the app's `index.html`."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or not is_page_path(path):
                raise
            response = await super().get_response(INDEX_FILE, scope)
        if response.media_type == HTML_MEDIA_TYPE:
            # The page names its scripts by content hash, so a cached page from before
            # a rebuild would ask for files that no longer exist.
            response.headers["Cache-Control"] = "no-cache"
        return response


def mount_web_dist(app: FastAPI, dist: Path) -> FastAPI:
    """Mount the built web app at `/`. Call it last: routes added earlier take priority."""
    if not (dist / INDEX_FILE).is_file():
        raise RuntimeError(f"No built web app at {dist}. Build it: pnpm --dir apps/web run build")
    app.mount("/", SpaStaticFiles(directory=dist, html=True), name="web")
    return app
