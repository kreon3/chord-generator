#!/usr/bin/env bash
# Pushes your committed code to the test server.
# Runs the tests locally first, warns about uncommitted changes,
# then pushes the current branch to "main" on the test server, which deploys it.
set -euo pipefail
cd "$(dirname "$0")/.."

git remote get-url test >/dev/null 2>&1 || { echo "No test server yet - run: make setup-test-server"; exit 1; }

if [ -n "$(git status --porcelain)" ]; then
  echo "Note: you have uncommitted changes. Only committed code is pushed."
  echo "      (commit with:  git add -A && git commit -m \"message\")"
  echo
fi

echo "Running tests locally..."
python3 -m unittest discover -s tests
echo

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
echo "Pushing '$BRANCH' to the test server..."
git push ${FORCE:+--force} test "HEAD:refs/heads/main"
