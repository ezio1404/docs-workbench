#!/usr/bin/env bash
# Run the built docs-workbench → http://localhost:8788 (API and page on one port). Two modes, same data.
#   ./docs-workbench.sh lite      app on your machine (recommended): fast restarts, folder picker, all tools
#   ./docs-workbench.sh full      app in Docker (built image, runs as you with your home folder mounted)
#   ./docs-workbench.sh stop      stop the app (either mode)
#   ./docs-workbench.sh restart   restart the running mode with your latest code
#   ./docs-workbench.sh status    which mode is running
#   ./docs-workbench.sh logs      follow the app log (Ctrl+C stops following, not the app)
#   ./docs-workbench.sh build     only build the page, if its source changed (the desktop launcher uses this)
# Changing docs-workbench itself? Use ./docs-workbench-run (live reload on :5173); it can run next to this.
# Nothing here deletes data: your documents stay where they are, app state is in ~/.local/share/docs-workbench.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
[[ -f .env ]] && { set -a; source .env; set +a; }  # optional: DW_PORT, DW_API_EXTRAS (docker compose reads it too)
export DW_UID="$(id -u)" DW_GID="$(id -g)" DW_PORT="${DW_PORT:-8788}"
# For the container: Windows programs on the WSL PATH (powershell.exe, explorer.exe, code) cannot run there.
# Without them the folder dialog and "open in editor" say they are unavailable instead of failing with a WSL error.
export DW_PATH; DW_PATH=$(tr ':' '\n' <<<"$PATH" | grep -v '^/mnt/' | paste -sd: -)
URL="http://localhost:${DW_PORT}"
STATE_DIR=.docs-workbench  # ignored by git
PID_FILE=$STATE_DIR/lite.pid
LOG_FILE=$STATE_DIR/lite.log
API_DIR=apps/api
WEB_DIR=apps/web
READY_TIMEOUT_SECONDS=120

lite_running() { [[ -f $PID_FILE ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; }
full_running() { [[ -n $(docker compose ps -q --status running app 2>/dev/null) ]]; }
mode() { if lite_running; then echo lite; elif full_running; then echo full; else echo none; fi; }

need() { command -v "$1" >/dev/null || { echo "Missing $1: $2"; exit 1; }; }

compose_up() {  # docker compose up with a readable hint for the Docker Desktop port glitch
  local out
  if ! out=$(docker compose "$@" 2>&1); then
    echo "$out" | tail -15
    grep -q "ports are not available" <<<"$out" &&
      echo "Docker Desktop couldn't open a port: restart Docker Desktop (or 'wsl --shutdown' in Windows) and retry."
    exit 1
  fi
}

wait_ready() {
  printf 'Waiting for %s ' "$URL"
  for _ in $(seq "$READY_TIMEOUT_SECONDS"); do
    curl -sf "$URL/api/health" >/dev/null && { printf '\nReady (%s): %s\n' "$1" "$URL"; return 0; }
    printf '.'; sleep 1
  done
  printf '\nNot ready after %s s. See: ./docs-workbench.sh logs\n' "$READY_TIMEOUT_SECONDS"; return 1
}

guard_free() {
  local running; running=$(mode)
  [[ $running == none ]] || { echo "Already running in $running mode. Use ./docs-workbench.sh restart, or stop first."; exit 1; }
  if ss -ltn 2>/dev/null | grep -q ":${DW_PORT} "; then
    echo "Port ${DW_PORT} is taken by something else. Stop it, or pick another: DW_PORT=8789 ./docs-workbench.sh lite"; exit 1
  fi
}

install() {  # first run only
  need uv "https://docs.astral.sh/uv/"
  need pnpm "https://pnpm.io/installation"
  echo "First run: installing…"
  # --extra dev: a bare `uv sync` removes pytest from an existing venv.
  [[ -x $API_DIR/.venv/bin/python ]] || (cd $API_DIR && UV_CACHE_DIR=../../.uv-cache uv sync --extra dev)
  [[ -d $WEB_DIR/node_modules ]] || pnpm install
}

build_web() {  # only when the page's source is newer than the built page
  local built=$WEB_DIR/dist/index.html
  if [[ -f $built ]]; then
    [[ -n $(find $WEB_DIR/src $WEB_DIR/index.html $WEB_DIR/package.json $WEB_DIR/vite.config.ts -newer $built -print -quit) ]] || return 0
  fi
  echo "Building the page…"
  # Without VITE_API_BASE_URL the page calls /api on its own origin, which is what one port needs.
  env -u VITE_API_BASE_URL pnpm --dir $WEB_DIR run --silent build >"$STATE_DIR/build.log" 2>&1 ||
    { tail -20 "$STATE_DIR/build.log"; echo "The page didn't build; see: pnpm --dir $WEB_DIR run build"; exit 1; }
}

start_lite() {
  guard_free
  mkdir -p $STATE_DIR
  [[ -x $API_DIR/.venv/bin/python && -d $WEB_DIR/node_modules ]] || install
  build_web
  (cd $API_DIR && exec nohup .venv/bin/python -m uvicorn docs_workbench_api.web_app:app \
    --host 127.0.0.1 --port "$DW_PORT") >"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"
  wait_ready lite
}

start_full() {
  guard_free
  need docker "install Docker, or use ./docs-workbench.sh lite"
  echo "Building the image (extras: ${DW_API_EXTRAS-docling}; the first build with docling downloads several GB)…"
  compose_up up -d --build
  wait_ready full
}

stop_app() {
  if lite_running; then
    local pid; pid=$(cat "$PID_FILE")
    kill "$pid"
    for _ in $(seq 50); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done  # its port must be free for the next start
    rm -f "$PID_FILE"; echo "Stopped (lite)."
  elif full_running; then
    docker compose stop app; echo "Stopped (full)."
  else
    echo "The app isn't running."
  fi
}

restart() {
  case $(mode) in
    lite) mkdir -p $STATE_DIR; build_web  # build first: if it fails, the app keeps running
          stop_app; start_lite ;;
    full) stop_app; start_full ;;
    none) echo "Nothing running. Start with ./docs-workbench.sh lite (or full)."; exit 1 ;;
  esac
}

case "${1:-}" in
  lite) start_lite ;;
  full) start_full ;;
  stop) stop_app ;;
  restart) restart ;;
  status) echo "App: $(mode)"; docker compose ps 2>/dev/null || true ;;
  logs)
    case $(mode) in
      lite) tail -f "$LOG_FILE" ;;
      full) docker compose logs -f app ;;
      none) echo "Nothing running."; [[ -f $LOG_FILE ]] && tail -20 "$LOG_FILE" ;;
    esac ;;
  build) mkdir -p $STATE_DIR; build_web ;;
  *) sed -n '2,11p' "$0"; exit 2 ;;
esac
