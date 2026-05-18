from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import os
import shutil
import subprocess
import sys

from .vault import VaultError, normalize_input_path


@dataclass(frozen=True)
class FolderOpenCommandResult:
    path: str
    opener: str


def resolve_folder_target(input_path: str | Path) -> Path:
    path = Path(normalize_input_path(input_path)).expanduser()
    if not path.exists():
        raise VaultError(f"Path does not exist: {path}")
    if path.is_file():
        path = path.parent
    if not path.is_dir():
        raise VaultError(f"Path is not a folder: {path}")
    return path.resolve()


def windows_explorer_path(path: Path) -> str:
    wslpath = shutil.which("wslpath")
    if not wslpath:
        return str(path)

    try:
        completed = subprocess.run(
            [wslpath, "-w", str(path)],
            capture_output=True,
            check=False,
            text=True,
            timeout=2,
        )
    except (OSError, subprocess.SubprocessError):
        return str(path)
    converted = completed.stdout.strip()
    return converted if completed.returncode == 0 and converted else str(path)


def folder_open_command(path: Path) -> list[str]:
    if os.name == "nt":
        return ["explorer", str(path)]

    explorer = shutil.which("explorer.exe")
    if explorer:
        return [explorer, windows_explorer_path(path)]

    if sys.platform == "darwin":
        return ["open", str(path)]

    xdg_open = shutil.which("xdg-open")
    if xdg_open:
        return [xdg_open, str(path)]

    raise VaultError("No supported folder opener found on this system")


def open_folder(input_path: str | Path) -> FolderOpenCommandResult:
    path = resolve_folder_target(input_path)
    command = folder_open_command(path)
    subprocess.Popen(
        command,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
    )
    return FolderOpenCommandResult(path=str(path), opener=Path(command[0]).name)
