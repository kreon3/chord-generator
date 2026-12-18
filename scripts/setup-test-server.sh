#!/usr/bin/env bash
# One-time setup: creates the test server and adds a git remote called "test".
#
#   scripts/setup-test-server.sh                      # local test server in ~/chord-generator-test-server
#   scripts/setup-test-server.sh /some/other/folder   # local, custom folder
#   scripts/setup-test-server.sh user@host:/srv/chord-generator-test   # remote machine over SSH
#
# Optional: PORT=9000 scripts/setup-test-server.sh   (default 8081, so it can run beside the
# other webapp's test server on 8080)
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-$HOME/chord-generator-test-server}"
PORT="${PORT:-8081}"

if [[ "$TARGET" == *:* ]]; then
  HOST="${TARGET%%:*}"; DIR="${TARGET#*:}"
  echo "Setting up remote test server on $HOST in $DIR ..."
  ssh "$HOST" "bash -s -- '$DIR' '$PORT'" < scripts/bootstrap-test-server.sh
  REMOTE_URL="$HOST:$DIR/repo.git"
else
  HOST=""; mkdir -p "$TARGET"; DIR="$(cd "$TARGET" && pwd)"
  bash scripts/bootstrap-test-server.sh "$DIR" "$PORT"
  REMOTE_URL="$DIR/repo.git"
fi

if git remote get-url test >/dev/null 2>&1; then
  git remote set-url test "$REMOTE_URL"
else
  git remote add test "$REMOTE_URL"
fi

# Remember where the server lives so "make server-status" etc. can find it.
printf 'TEST_HOST=%s\nTEST_DIR=%s\n' "$HOST" "$DIR" > .testserver

echo
echo "Done. Git remote 'test' -> $REMOTE_URL"
echo "Deploy with:  make push"
