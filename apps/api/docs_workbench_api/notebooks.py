"""P-g Notebook — named bundle of source paths (D12 spine, v1 = sources only).

Stored in one JSON sidecar at <vault>/.airead/notebooks.json (recents.py idiom).
Notes/chats/saved-searches are deferred additive fields, same forward-compat
philosophy as the Citation schema.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

from .models import Notebook
from .vault import AIREAD_DIR, Vault, VaultError

NOTEBOOK_SCHEMA = "airead.notebooks.v1"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _notebooks_path(vault: Vault) -> Path:
    return vault.root / AIREAD_DIR / "notebooks.json"


def _load(vault: Vault) -> list[Notebook]:
    path = _notebooks_path(vault)
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("notebooks"), list):
            return [Notebook.model_validate(n) for n in data["notebooks"]]
    except (json.JSONDecodeError, OSError, ValueError):
        pass
    return []


def _save(vault: Vault, notebooks: list[Notebook]) -> None:
    path = _notebooks_path(vault)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schema": NOTEBOOK_SCHEMA,
        "notebooks": [n.model_dump() for n in notebooks],
    }
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _clean_paths(paths: list[str]) -> list[str]:
    seen: list[str] = []
    for raw in paths:
        p = raw.strip().strip("/")
        if not p or p.startswith("..") or "\\" in p:
            raise VaultError(f"Invalid notebook path: {raw!r}")
        if p not in seen:
            seen.append(p)
    if not seen:
        raise VaultError("A notebook needs at least one source path")
    return seen


def list_notebooks(vault: Vault) -> list[Notebook]:
    return _load(vault)


def create_notebook(vault: Vault, name: str, paths: list[str]) -> Notebook:
    name = name.strip()
    if not name:
        raise VaultError("Notebook name must not be empty")
    now = _now()
    notebook = Notebook(
        id=uuid.uuid4().hex[:12],
        name=name,
        paths=_clean_paths(paths),
        created_at=now,
        updated_at=now,
    )
    notebooks = _load(vault)
    notebooks.append(notebook)
    _save(vault, notebooks)
    return notebook


def update_notebook(
    vault: Vault,
    notebook_id: str,
    name: str | None = None,
    paths: list[str] | None = None,
) -> Notebook:
    notebooks = _load(vault)
    for i, notebook in enumerate(notebooks):
        if notebook.id != notebook_id:
            continue
        if name is not None:
            name = name.strip()
            if not name:
                raise VaultError("Notebook name must not be empty")
            notebook.name = name
        if paths is not None:
            notebook.paths = _clean_paths(paths)
        notebook.updated_at = _now()
        notebooks[i] = notebook
        _save(vault, notebooks)
        return notebook
    raise VaultError(f"Notebook not found: {notebook_id}")


def delete_notebook(vault: Vault, notebook_id: str) -> None:
    notebooks = _load(vault)
    remaining = [n for n in notebooks if n.id != notebook_id]
    if len(remaining) == len(notebooks):
        raise VaultError(f"Notebook not found: {notebook_id}")
    _save(vault, remaining)
