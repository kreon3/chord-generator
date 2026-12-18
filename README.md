# Chord Generator

A guitar chord progression trainer that runs entirely in the browser.

**Live app:** https://kreon3.github.io/chord-generator/

## What it does

- **Random progressions in any key.** Pick from all 12 major keys and 12 (natural) minor keys. Progressions are shown as Roman numerals, with chord names if you want them (e.g. `I (C) ⋮ vi (Am) ⋮ IV (F) ⋮ V (G)`).
- **Diminished chords optional.** Toggle *Include dim (°)* to allow vii° in major keys or ii° in minor keys.
- **Guitar tabs.** Hover a chord to see how to play it. The *Current Chord* panel follows along during playback. Common chords use open shapes; the rest use movable barre shapes.
- **Playback.** Plays each chord for one 4/4 bar at your chosen tempo, with a metronome click and a strummed electric-guitar sound. The audio plays the same notes shown in the tab. Click anywhere on a row or chord to jump there.
- **Infinite loop mode.** Keeps generating new rows as you play, so you can practice changing chords without repeating yourself.
- **Duplicate detection.** Rows that repeat an earlier progression are highlighted.
- **Ratings.** Rate rows from 1 to 5 stars. Ratings are saved in your browser (localStorage) and can be downloaded as Excel (`.xlsx`) or plain text.

## Running locally

There's no build step. Open `index.html` in a browser, or use the Makefile (needs `python3`, `node` 18+ and `curl`):

| Command | What it does |
| --- | --- |
| `make serve` | Runs a local test server at http://127.0.0.1:8000 (change with `PORT=9000`; use `HOST=0.0.0.0` to reach it from other devices on your network, like a phone) |
| `make open` | Opens that address in your browser |
| `make test` | Unit tests: every chord in all 24 keys has the right notes, spelling and a playable shape |
| `make smoke` | Starts a temporary server, checks the app is served correctly, then stops it |
| `make check` | Runs `test` and `smoke`. Run this before pushing |

Excel export loads [SheetJS](https://sheetjs.com/) from a CDN, so it needs an internet connection. If it can't load, export falls back to a text file.

## Submitting ratings to a server (optional)

The *Submit Weekly Ratings* button is hidden until you set an endpoint. To use it, set `RATINGS_ENDPOINT` near the top of the `<script>` in `index.html`:

```js
const RATINGS_ENDPOINT = 'https://example.com/chord-ratings';
```

The app sends a `POST` with this JSON body:

```json
{
  "exportedAt": "2026-12-18T16:00:00.000Z",
  "weekLabel": "2026-W51",
  "progressions": [
    { "key": "C", "degrees": "I - vi - IV - V", "rating": 5 }
  ]
}
```

If the server responds with a success code, saved ratings are cleared. If the request fails, the ratings are kept and downloaded as a text file instead.

## License

See [LICENSE](LICENSE).
