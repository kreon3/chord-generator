# Working on this project

A guitar chord progression trainer. The app is one page (`app/static/index.html`) that runs in
the browser; `app/server.py` (Python standard library only) serves it. See README.md for how it works.

## Workflow: branches and pull requests

- Never commit or push directly to `main`.
- For each change, create a new branch from the latest `main` with a short descriptive name,
  such as `add-seventh-chords` or `fix-tab-tooltip`.
- Commit there, push the branch, and open a pull request into `main` that says what changed,
  why, and how it was tested.
- The owner reviews and merges pull requests. Don't merge them yourself.
- Keep each pull request to one change, so it's easy to review.

## Before opening a pull request

- Run `make test`. All tests must pass. Add or update tests for any behaviour you change.
  The chord theory tests need Node (`node --test`); without it they are skipped, so install
  Node before changing anything in the theory engine.
- Update README.md when you add a feature or change how something is used.

## Deploying

- Never run `make push`, `make setup-test-server` or `make server-*` without asking the owner
  first, even for a temporary test server. Deploying is the owner's decision.
- GitHub Pages serves the repo root; the root `index.html` only redirects to `app/static/`.

## Code

- Server: standard library only. Don't add pip dependencies without asking.
- Page: plain HTML/CSS/JS in `app/static/index.html`, no build step. The only outside script is
  SheetJS from cdnjs (Excel export); if you add another, also allow it in `CSP` in `app/server.py`.
- Music theory lives between the `Music theory engine` and `End music theory engine` markers in
  `index.html`; `tests/theory.test.js` loads that block, so keep the markers.
- Set `textContent`/`innerText`, not `innerHTML`, for anything that isn't a fixed string.

## Development stats bar

`app/static/dev-stats.json` feeds the "Built with Claude" bar at the bottom of the app.
With every pull request, update it with the current session's measured usage (requests and
the four token counts, from the `explain-usage` skill's data): update this session's entry,
or add a new entry at the start of a new session. Never estimate or invent the numbers; if
the measured usage isn't available, leave the file unchanged and say so in the PR.
