from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import os
import shlex
import shutil
import subprocess
import sys

from .folder_opener import windows_explorer_path
from .vault import VaultError


@dataclass(frozen=True)
class FileOpenCommandResult:
    path: str
    opener: str


def configured_editor_command(path: Path) -> list[str] | None:
    configured = os.getenv("DOCS_WORKBENCH_FILE_EDITOR", "").strip()
    if not configured:
        return None
    command = shlex.split(configured)
    if not command:
        return None
    path_value = str(path)
    return [part.replace("{path}", path_value) for part in command] if any("{path}" in part for part in command) else [*command, path_value]


def file_open_command(path: Path) -> list[str]:
    configured = configured_editor_command(path)
    if configured:
        return configured

    for command_name in ("code", "codium"):
        command = shutil.which(command_name)
        if command:
            return [command, str(path)]

    if os.name == "nt":
        return ["cmd", "/c", "start", "", str(path)]

    explorer = shutil.which("explorer.exe")
    if explorer:
        return [explorer, windows_explorer_path(path)]

    if sys.platform == "darwin":
        return ["open", str(path)]

    xdg_open = shutil.which("xdg-open")
    if xdg_open:
        return [xdg_open, str(path)]

    raise VaultError("No supported file opener found on this system")


def open_file(path: Path) -> FileOpenCommandResult:
    if not path.exists() or not path.is_file():
        raise VaultError(f"File not found: {path}")
    resolved = path.resolve()
    command = file_open_command(resolved)
    subprocess.Popen(
        command,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
    )
    return FileOpenCommandResult(path=str(resolved), opener=Path(command[0]).name)
