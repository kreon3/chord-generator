# Working on this project

**This is a prototype: development speed matters more than ceremony.**

A guitar chord progression trainer. The app is one page (`app/static/index.html`) that runs in
the browser; `app/server.py` (Python standard library only) serves it. See README.md for how it works.

## Workflow: branches and pull requests

- Never commit or push directly to `main`.
- For each change, create a new branch from the latest `main` with a short descriptive name,
  such as `add-seventh-chords` or `fix-tab-tooltip`.
- Commit there, push the branch, and open a pull request into `main` that says what changed,
  why, and how it was tested.
- Keep each pull request to one change, so it's easy to review.
- Merge a pull request only when the owner asks, e.g. by clicking its merge button.
  Merge into `main` with a merge commit, then delete the branch.

## Every pull request: preview + buttons

After opening (or updating) a pull request:

1. **Deploy a preview** of the PR's `app/static/index.html` as a private hosted page (a
   claude.ai artifact), one per PR, updated on each push. Add a thin banner naming the PR,
   branch and commit, and a `claude:search` meta tag. Note in the banner that downloads
   don't work in previews. Skip this only if the PR doesn't change the app (say so).
2. **Post the preview link** for evaluation.
3. **Show two buttons**: one to view the pull request on GitHub, and one single-click button
   that asks Claude to merge it.

## Before opening a pull request

- Run `make test`. All tests must pass. Add or update tests for any behaviour you change.
  The chord theory tests need Node (`node --test`); without it they are skipped, so install
  Node before changing anything in the theory engine.
- Update README.md when you add a feature or change how something is used.

## Deploying

- PR previews (above) are deployed without asking.
- The `make push` test server runs on the owner's machine: don't run `make push`,
  `make setup-test-server` or `make server-*` without asking.
- GitHub Pages serves the repo root; the root `index.html` only redirects to `app/static/`.

## Code

- Server: standard library only. Don't add pip dependencies without asking.
- Page: plain HTML/CSS/JS in `app/static/index.html`, no build step. The only outside script is
  SheetJS from cdnjs (Excel export); if you add another, also allow it in `CSP` in `app/server.py`.
- Music theory lives between the `Music theory engine` and `End music theory engine` markers in
  `index.html`; `tests/theory.test.js` loads that block, so keep the markers. The same goes for
  the `Guitar synth` / `End guitar synth` block (`tests/synth.test.js`) and the
  `Listening analysis` / `End listening analysis` block (`tests/listen.test.js`).
- Set `textContent`/`innerText`, not `innerHTML`, for anything that isn't a fixed string.

## Development stats bar

`app/static/dev-stats.json` feeds the "Built with Claude" bar at the bottom of the app and, in
dev mode (previews and local servers, not github.io), its hover chart of usage by request,
hour and day. With every pull request:

- Get the current session's measured usage (requests and the four token counts) from the
  `explain-usage` skill's data. Never estimate or invent numbers; if it isn't available,
  leave the file unchanged and say so in the PR.
- Append a snapshot to this session's `snapshots` (or start a new session entry, with its real
  `started` time, in a new session): `time` is the real current time from
  `TZ=America/Denver date -Iseconds`, never a guess; `label` names the change, e.g.
  "Usage chart (#11)"; `requests` and `tokens` are the running totals.
- Set the session's `requests`, `tokens` and `updated` to the latest snapshot.
  `tests/test_dev_stats.py` checks all of this.
