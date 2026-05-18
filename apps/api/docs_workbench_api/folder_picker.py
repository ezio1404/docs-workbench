from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import os
import shutil
import subprocess
import sys

from .folder_opener import windows_explorer_path
from .vault import VaultError, normalize_input_path


PICKER_TIMEOUT_SECONDS = 300


@dataclass(frozen=True)
class FolderPickCommandResult:
    path: str
    picker: str


class FolderPickCancelled(VaultError):
    """Raised when the native folder picker closes without a selection."""


def resolve_picker_start(input_path: str | Path | None) -> Path | None:
    if input_path is None:
        return None
    clean = str(input_path).strip()
    if not clean:
        return None
    try:
        path = Path(normalize_input_path(clean)).expanduser()
        if path.is_file():
            path = path.parent
        if path.is_dir():
            return path.resolve()
    except (OSError, ValueError):
        return None
    return None


def normalize_selected_folder(selected_path: str) -> Path:
    clean = selected_path.strip().strip("\0").strip()
    if not clean:
        raise FolderPickCancelled("Folder selection was cancelled")
    path = Path(normalize_input_path(clean)).expanduser()
    if not path.exists():
        raise VaultError(f"Selected path does not exist: {path}")
    if not path.is_dir():
        raise VaultError(f"Selected path is not a folder: {path}")
    return path.resolve()


def powershell_string(value: str) -> str:
    escaped = value.replace("'", "''")
    return f"'{escaped}'"


def powershell_picker_command(start_path: Path | None) -> tuple[str, list[str]] | None:
    powershell = shutil.which("powershell.exe") or (shutil.which("powershell") if os.name == "nt" else None)
    if not powershell:
        return None

    start = windows_explorer_path(start_path) if start_path else ""
    selected_path_line = f"$dialog.SelectedPath = {powershell_string(start)}; " if start else ""
    script = (
        "Add-Type -AssemblyName System.Windows.Forms; "
        "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog; "
        "$dialog.Description = 'Select docs folder'; "
        "$dialog.ShowNewFolderButton = $false; "
        f"{selected_path_line}"
        "$result = $dialog.ShowDialog(); "
        "if ($result -eq [System.Windows.Forms.DialogResult]::OK) { "
        "[Console]::Out.WriteLine($dialog.SelectedPath); "
        "}"
    )
    return "powershell", [powershell, "-NoProfile", "-STA", "-Command", script]


def osascript_picker_command(_start_path: Path | None) -> tuple[str, list[str]] | None:
    osascript = shutil.which("osascript")
    if sys.platform != "darwin" or not osascript:
        return None
    script = 'POSIX path of (choose folder with prompt "Select docs folder")'
    return "osascript", [osascript, "-e", script]


def zenity_picker_command(start_path: Path | None) -> tuple[str, list[str]] | None:
    zenity = shutil.which("zenity")
    if os.name == "nt" or not zenity:
        return None
    command = [zenity, "--file-selection", "--directory", "--title=Select docs folder"]
    if start_path:
        command.append(f"--filename={start_path.as_posix().rstrip('/')}/")
    return "zenity", command


def kdialog_picker_command(start_path: Path | None) -> tuple[str, list[str]] | None:
    kdialog = shutil.which("kdialog")
    if os.name == "nt" or not kdialog:
        return None
    command = [kdialog, "--getexistingdirectory"]
    if start_path:
        command.append(start_path.as_posix())
    return "kdialog", command


def picker_commands(start_path: Path | None) -> list[tuple[str, list[str]]]:
    commands = [
        powershell_picker_command(start_path),
        osascript_picker_command(start_path),
        zenity_picker_command(start_path),
        kdialog_picker_command(start_path),
    ]
    return [command for command in commands if command is not None]


def run_picker_command(picker: str, command: list[str]) -> FolderPickCommandResult:
    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            check=False,
            text=True,
            timeout=PICKER_TIMEOUT_SECONDS,
        )
    except subprocess.TimeoutExpired as exc:
        raise VaultError(f"Folder picker timed out: {picker}") from exc
    except OSError as exc:
        raise VaultError(f"Folder picker could not start: {picker}") from exc

    stdout = completed.stdout.strip()
    stderr = completed.stderr.strip()
    if completed.returncode != 0:
        if not stdout and not stderr:
            raise FolderPickCancelled("Folder selection was cancelled")
        detail = stderr or stdout or f"exit code {completed.returncode}"
        raise VaultError(f"Folder picker failed ({picker}): {detail}")
    if not stdout:
        raise FolderPickCancelled("Folder selection was cancelled")

    selected_path = stdout.splitlines()[-1]
    return FolderPickCommandResult(path=str(normalize_selected_folder(selected_path)), picker=picker)


def pick_folder(start_path: str | Path | None = None) -> FolderPickCommandResult:
    resolved_start = resolve_picker_start(start_path)
    commands = picker_commands(resolved_start)
    if not commands:
        raise VaultError("No supported folder picker found on this system")

    errors: list[str] = []
    for picker, command in commands:
        try:
            return run_picker_command(picker, command)
        except FolderPickCancelled:
            raise
        except VaultError as exc:
            errors.append(str(exc))

    raise VaultError("; ".join(errors) or "No supported folder picker found on this system")
