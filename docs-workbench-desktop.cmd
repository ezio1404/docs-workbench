@echo off
rem Double-clickable Windows wrapper for the PowerShell launcher next to it.
rem -ExecutionPolicy Bypass avoids the unsigned-script prompt; %* forwards extra args.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0docs-workbench-desktop.ps1" %*
