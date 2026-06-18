from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import base64
import os
import shutil
import subprocess
import sys

from .folder_opener import windows_explorer_path
from .vault import VaultError, normalize_input_path


PICKER_TIMEOUT_SECONDS = 300

# Shared modern-folder-dialog script, also consumed by the Electron shell.
PICK_FOLDER_SCRIPT = Path(__file__).with_name("pick_folder.ps1")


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


def encode_powershell_command(script: str) -> str:
    """Base64-UTF-16LE so a multi-line script with quotes survives the
    WSL -> Windows argv boundary intact (the -Command quoting trap)."""
    return base64.b64encode(script.encode("utf-16-le")).decode("ascii")


def powershell_picker_command(start_path: Path | None) -> tuple[str, list[str]] | None:
    powershell = shutil.which("powershell.exe") or (shutil.which("powershell") if os.name == "nt" else None)
    if not powershell:
        return None

    try:
        body = PICK_FOLDER_SCRIPT.read_text(encoding="utf-8")
    except OSError:
        return None

    # The start path is embedded in the script payload (never a bare CLI arg), so
    # paths with spaces/quotes can't break argument parsing.
    start = windows_explorer_path(start_path) if start_path else ""
    preamble = f"$DwStartPath = {powershell_string(start)};\n"
    encoded = encode_powershell_command(preamble + body)
    return "powershell", [powershell, "-NoProfile", "-STA", "-EncodedCommand", encoded]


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
    # PowerShell first so WSL (and Windows) get the modern Windows Explorer
    # dialog: powershell.exe is only reachable via WSL interop or on Windows, so
    # it self-gates — on real Linux it returns None and we fall through to the
    # native GTK chooser (zenity/kdialog); macOS uses osascript. Each builder
    # returns None when it doesn't apply to this host.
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
