#!/usr/bin/env bash
# Controls the test server process.
# Usage: testserver.sh DIR {start|stop|restart|status|logs}
set -euo pipefail

DIR="${1:?usage: testserver.sh DIR start/stop/restart/status/logs}"
CMD="${2:-status}"
PIDFILE="$DIR/server.pid"
LOGFILE="$DIR/logs/server.log"

set -a; [ -f "$DIR/server.env" ] && . "$DIR/server.env"; set +a
PORT="${PORT:-8081}"

running() { [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }

start() {
  if running; then echo "Test server already running (pid $(cat "$PIDFILE"))"; return; fi
  [ -e "$DIR/current" ] || { echo "Nothing deployed yet - run: make push"; exit 1; }
  cd "$DIR/current"
  nohup python3 app/server.py >>"$LOGFILE" 2>&1 </dev/null &
  echo $! > "$PIDFILE"
  # wait for the health check
  for _ in $(seq 1 25); do
    if python3 -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:$PORT/health', timeout=1)" 2>/dev/null; then
      echo "Test server running at http://localhost:$PORT (pid $(cat "$PIDFILE"))"; return
    fi
    sleep 0.2
  done
  echo "Test server did not start - last log lines:"; tail -n 20 "$LOGFILE"; exit 1
}

stop() {
  if running; then
    kill "$(cat "$PIDFILE")"
    for _ in $(seq 1 25); do running || break; sleep 0.2; done
    echo "Test server stopped"
  else
    echo "Test server not running"
  fi
  rm -f "$PIDFILE"
}

case "$CMD" in
  start)   start ;;
  stop)    stop ;;
  restart) stop >/dev/null; start ;;
  status)  if running; then echo "Running at http://localhost:$PORT (pid $(cat "$PIDFILE")), release: $(readlink "$DIR/current")"; else echo "Not running"; fi ;;
  logs)    tail -n 50 "$LOGFILE" ;;
  *)       echo "unknown command: $CMD"; exit 1 ;;
esac
