#!/usr/bin/env pwsh
#Requires -Version 5.1
# Native-Windows twin of ./docs-workbench-desktop (the bash launcher for WSL/Linux).
# Builds the page when its source changed, then runs Electron, which spawns the
# FastAPI backend (via uv) and gates the window on /api/health. With --dev the page
# comes from a Vite dev server (live reload) that this script starts and stops.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# Run from the repo root (where this script lives), mirroring the bash launcher.
# $PSScriptRoot is set when run as a .ps1; when compiled to an .exe (ps2exe) it is
# empty, so fall back to the running executable's own folder.
$RootDir = $PSScriptRoot
if (-not $RootDir) { $RootDir = Split-Path -Parent ([System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName) }
Set-Location $RootDir

$pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
if (-not $pnpm) {
  Write-Error 'pnpm is required for the desktop shell (page build + Electron). Install pnpm, then rerun this launcher.'
  exit 1
}

$uv = Get-Command uv -ErrorAction SilentlyContinue
if (-not $uv) {
  Write-Error 'uv is required: the Electron main process spawns the FastAPI backend with uv. Install uv, then rerun this launcher.'
  exit 1
}

# Our own flags; everything else passes straight through to Electron.
$Install = $args -contains '--install'
$Dev = $args -contains '--dev'
$PassArgs = @($args | Where-Object { $_ -notin '--install', '--dev' })
if ($Install) {
  & $uv.Source sync
  & $pnpm.Source install
}

Write-Host 'Docs Workbench desktop shell (Electron around the web + API pair)'

if (-not $Dev) {
  # Same rule as build_web in docs-workbench.sh: build only when the source is newer.
  $WebDir = Join-Path $RootDir 'apps/web'
  $Built = Get-Item (Join-Path $WebDir 'dist/index.html') -ErrorAction SilentlyContinue
  $Sources = @(Get-ChildItem (Join-Path $WebDir 'src') -Recurse -File) +
    @('index.html', 'package.json', 'vite.config.ts' | ForEach-Object { Get-Item (Join-Path $WebDir $_) })
  if (-not $Built -or ($Sources | Where-Object { $_.LastWriteTime -gt $Built.LastWriteTime } | Select-Object -First 1)) {
    Write-Host 'Building the page...'
    # Without VITE_API_BASE_URL the page calls /api on its own origin.
    Remove-Item Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue
    & $pnpm.Source --dir $WebDir run build
    if ($LASTEXITCODE -ne 0) { Write-Error 'The page did not build; see the output above.'; exit 1 }
  }
  Remove-Item Env:DW_DEV_SERVER_URL -ErrorAction SilentlyContinue
  & $pnpm.Source --filter '@docs-workbench/desktop' exec electron . @PassArgs
  exit $LASTEXITCODE
}

if (-not $env:WEB_HOST) { $env:WEB_HOST = '127.0.0.1' }
if (-not $env:WEB_PORT) { $env:WEB_PORT = '5173' }

# The renderer is served by the Vite dev server; the shell loads it via this URL
# and talks to the API port the main process injects. The shell spawns its own
# uvicorn on a free port, so it never collides with a separate backend on 8787.
if (-not $env:DW_DEV_SERVER_URL) {
  $env:DW_DEV_SERVER_URL = "http://$($env:WEB_HOST):$($env:WEB_PORT)"
}

$WebLog = Join-Path $env:TEMP 'dw-web-dev.log'
$WebErr = Join-Path $env:TEMP 'dw-web-dev.err.log'

Write-Host "Renderer dev server: $($env:DW_DEV_SERVER_URL) (log: $WebLog)"
Write-Host 'The shell spawns the API on a free port and gates the window on /api/health.'

# Start the Vite dev server in the background; kill its process tree when the shell exits.
$web = Start-Process -FilePath $pnpm.Source `
  -ArgumentList '--filter', '@docs-workbench/web', 'dev' `
  -RedirectStandardOutput $WebLog `
  -RedirectStandardError $WebErr `
  -NoNewWindow -PassThru

try {
  # Extra args (e.g. extra Electron flags) pass straight through to Electron.
  & $pnpm.Source --filter '@docs-workbench/desktop' exec electron . @PassArgs
}
finally {
  if ($web -and -not $web.HasExited) {
    # /T kills the whole tree so the node/vite child does not survive the launcher.
    taskkill /PID $web.Id /T /F *> $null
  }
}
