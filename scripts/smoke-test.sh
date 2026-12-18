#!/usr/bin/env bash
# Start a throwaway test server, check the app is served correctly, then shut it down.
# Usage: scripts/smoke-test.sh [port]
set -euo pipefail

PORT="${1:-8765}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="http://127.0.0.1:${PORT}/"
LOG="$(mktemp)"

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT" >"$LOG" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -f "$LOG"' EXIT

# Wait up to ~5s for the server to come up
for _ in $(seq 1 50); do
    if curl -fs -o /dev/null "$URL"; then break; fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "FAIL: server exited early"; cat "$LOG"; exit 1
    fi
    sleep 0.1
done

fail() { echo "FAIL: $*"; exit 1; }

status=$(curl -s -o /dev/null -w '%{http_code}' "$URL") || fail "could not connect to $URL"
[ "$status" = "200" ] || fail "GET / returned HTTP $status"

body=$(curl -fs "$URL")
grep -q '<title>Roman Numeral Chord Generator</title>' <<<"$body" || fail "page title missing"
grep -q 'id="keyInput"' <<<"$body" || fail "key selector missing"
grep -q 'Music theory engine' <<<"$body" || fail "theory engine missing"

readme=$(curl -s -o /dev/null -w '%{http_code}' "${URL}README.md")
[ "$readme" = "200" ] || fail "README.md returned HTTP $readme"

echo "OK: test server on port $PORT served the app correctly"
