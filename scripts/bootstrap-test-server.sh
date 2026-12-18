#!/usr/bin/env bash
# Creates a test server in DIR (runs on the machine that will host it).
#
#   DIR/repo.git      bare git repo you push to
#   DIR/releases/     one folder per deploy (last 5 kept)
#   DIR/current       symlink to the live release
#   DIR/logs/         server.log and deploy.log
#   DIR/server.env    port/host settings for the test server
#
# Usage: bootstrap-test-server.sh DIR [PORT]
set -euo pipefail

DIR="${1:?usage: bootstrap-test-server.sh DIR [PORT]}"
PORT="${2:-8081}"
mkdir -p "$DIR"
DIR="$(cd "$DIR" && pwd)"
mkdir -p "$DIR/releases" "$DIR/logs"

if [ ! -d "$DIR/repo.git" ]; then
  git init --bare --quiet --initial-branch=main "$DIR/repo.git" 2>/dev/null \
    || { git init --bare --quiet "$DIR/repo.git"; git --git-dir="$DIR/repo.git" symbolic-ref HEAD refs/heads/main; }
fi

if [ ! -f "$DIR/server.env" ]; then
  cat > "$DIR/server.env" <<EOF
# Settings for the test server. Edit, then run: make server-restart
HOST=0.0.0.0
PORT=$PORT
APP_ENV=test
EOF
  chmod 600 "$DIR/server.env"
fi

cat > "$DIR/repo.git/hooks/post-receive" <<'HOOK'
#!/usr/bin/env bash
# Deploys every push to "main": check out a new release, run the tests,
# and only if they pass switch "current" to it and restart the server.
set -uo pipefail
unset GIT_DIR
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
LOG="$DIR/logs/deploy.log"

while read -r old new ref; do
  [ "$ref" = "refs/heads/main" ] || { echo "test-server: ignoring $ref (only main is deployed)"; continue; }
  [ "$new" = "0000000000000000000000000000000000000000" ] && continue

  REL="$DIR/releases/$(date +%Y%m%d-%H%M%S)-${new:0:7}"
  echo "test-server: deploying ${new:0:7} -> $REL"
  mkdir -p "$REL"
  git --git-dir="$DIR/repo.git" --work-tree="$REL" checkout -f "$new" -- . 2>>"$LOG"

  echo "test-server: running tests..."
  if ! (cd "$REL" && python3 -m unittest discover -s tests >>"$LOG" 2>&1); then
    echo "test-server: TESTS FAILED - deploy cancelled, the previous version is still running."
    tail -n 15 "$LOG"
    rm -rf "$REL"
    exit 1
  fi

  ln -sfn "$REL" "$DIR/current.tmp" && mv -fT "$DIR/current.tmp" "$DIR/current" 2>/dev/null \
    || { rm -f "$DIR/current"; mv "$DIR/current.tmp" "$DIR/current"; }
  "$DIR/current/scripts/testserver.sh" "$DIR" restart

  # keep the five newest releases
  releases=("$DIR"/releases/*/)
  for ((i = 0; i < ${#releases[@]} - 5; i++)); do rm -rf "${releases[$i]}"; done
  echo "$(date '+%F %T') deployed ${new:0:7}" >> "$LOG"
done
HOOK
chmod +x "$DIR/repo.git/hooks/post-receive"

echo "Test server ready in $DIR (port $PORT)"
