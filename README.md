# Chord Generator

A guitar chord progression trainer that runs entirely in the browser.

**Live app:** https://kreon3.github.io/chord-generator/

## What it does

- **Progressions in any key.** Pick from all 12 major keys and 12 (natural) minor keys. Progressions are shown as Roman numerals, with chord names if you want them (e.g. `I (C) ⋮ vi (Am) ⋮ IV (F) ⋮ V (G)`). *Style: Common moves* (default) starts on the home chord and follows chord changes found in real songs, such as V → I, ii → V and vi → IV, and never repeats a chord back to back. *Fully random* allows any chord in any order.
- **Two views: Chord progressions and Songs.** Tabs at the top switch between them (bookmarkable as `#progressions` and `#songs`); each keeps its own key and chords while you're on the other. Playback, Display, Sound, Listen and the Current Chord panel are shared.
- **Songs view: public-domain songs.** Pick a song: Oh! Susanna (1848), When the Saints Go Marching In (1896), Swing Low, Sweet Chariot (1872), Red River Valley (1896), Auld Lang Syne (1788), Ode to Joy (1824), Twinkle, Twinkle, Little Star (1806) and Jingle Bells (chorus, 1857). The chart sits right under the picker as numbered lines of four bars, with section names (Verse, Chorus…). Each is a simplified chord chart written for this app (one chord per 4-beat bar, chords only, no lyrics), starting in a guitar-friendly key; change *Key* to transpose. Playback repeats the song from the top; star ratings and the infinite loop belong to the progressions view. Only songs published in 1930 or earlier are included, so they're in the US public domain; other countries' rules differ. Songs in 3/4 time (e.g. Amazing Grace) aren't included yet because each chord plays for four beats.
- **Play styles: strum patterns and arpeggios.** *Play style* (in Playback, for both views) chooses how each bar is played. Strums: *Strum once per bar* (↓), *Quarter-note strum* (↓ ↓ ↓ ↓), *Folk strum* (↓ · ↓↑ · ↑↓↑, the default) and *Boom-chuck* (bass note on 1 and 3, a short strum of the top strings on 2 and 4). Arpeggios: *Simple arpeggio* (B 3 2 1), *Folk arpeggio* (B 3 2 1 2 3 2 3) and *Travis picking* (B 3 A 2 B 1 A 2), where B is the bass (the chord's lowest string), A the alternate bass (next string up) and 1–3 the treble strings (1 = high e). Each view remembers its own style and tempo. Each song starts in the style and tempo it's usually played with: Oh! Susanna boom-chuck at 116 BPM, When the Saints quarter-note strum at 108, Swing Low folk arpeggio at 72, Red River Valley Travis picking at 92, Auld Lang Syne folk arpeggio at 76, Ode to Joy simple arpeggio at 100, Twinkle simple arpeggio at 92, Jingle Bells folk strum at 126. The song card names the usual style and tempo if you change them. The Current Chord panel shows the pattern for the chord: strokes for strums, and for arpeggios the exact string and note to pick for each step (e.g. ⑤C · ③G · ④E · ②C …, where ① is high e). The song card shows the pattern against the beats (1 & 2 & …).
- **Played, not programmed.** Playback follows the pattern stroke by stroke: downstrokes sweep low to high, upstrokes catch only the top strings, high to low, more lightly, beat 1 is the strongest, and each string rings until it's struck again. Every stroke lands a few milliseconds early or late and a little louder or softer, as a real player's would, and softer strokes are darker. The guitar sits in a small room (a light reverb), and the steel-string and clean tones are warmer.
- **Picking indicator** (*Picking* in Display, Songs tab, on by default): while a song plays, the current step lights up on the song card's pattern strip and in the Current Chord panel, and the string to play is highlighted on the chord diagram.
- **Reference recordings for songs.** Set *Sound* on the Songs tab to *Recording* and Play (or the player under the picker) plays a real public-domain performance of the song, streamed from Wikimedia Commons: U.S. Navy and Air Force band recordings (US government works) for Oh! Susanna, When the Saints Go Marching In, Auld Lang Syne, Ode to Joy and Jingle Bells; the National Park Service's Netherlands Carillon for Twinkle; the Fisk Jubilee Singers' 1915–1920 recording of Swing Low, Sweet Chariot (public domain as a pre-1924 US recording); and a two-violin Red River Valley its performer released into the public domain. Each recording is credited with a link to its Commons page. They're for hearing how the song goes: they play at their own key and tempo, so they don't follow the chart. *App guitar* goes back to the synthesized guitar that follows the chart. Needs an internet connection; the server's CSP allows media only from `upload.wikimedia.org`.
- **Diminished chords optional.** Toggle *Include dim (°)* to allow vii° in major keys or ii° in minor keys.
- **Chord diagrams.** The *Current Chord* panel shows a traditional chord box (finger dots, barres, open ○ and muted × strings, root notes in blue, note names under each string) next to the chord written as tab. It follows along during playback, and hovering any chord shows a small diagram. Common chords use open shapes; the rest use movable barre shapes. Turn off *Diagram* (Display) to hide the panel, for example to practice from memory. The setting is remembered.
- **String frequencies.** Turn on *Hz* (Display) to add each string's frequency in Hz under the chord diagram, rounded to whole numbers. Hover a number for two decimals. These are exactly the pitches the app plays (standard tuning, A4 = 440 Hz), so you can see octaves line up, such as C at 131 and 262 Hz. Off by default; the setting is remembered.
- **Listen and score (beta).** Turn on *Listen to my guitar*, press Play and strum along. For each chord, the app checks which of its notes actually rang out: in the chord diagram each note turns green ✓ or red ✗, a line shows what's missing or any wrong note (e.g. "missing G · wrong note G#"), each chord in the list gets a score badge (green 90%+, amber 60–89%, red below), and a running session accuracy is shown. While paused, it checks whichever chord you've selected, so you can work on one shape.
  - **Inputs:** any microphone, or a guitar cable/interface. A **Rocksmith Real Tone Cable** shows up as a USB audio input and is picked automatically when plugged in. The app turns off the browser's echo cancellation, noise suppression and auto-volume, which would otherwise cut out guitar notes.
  - **While listening** the app's own guitar is muted and the metronome becomes an unpitched tick, so neither is mistaken for your playing. With a microphone, headphones help.
  - **Demo input:** the app strums by itself and sometimes makes a mistake (a missed string or a wrong fret), to show how scoring works without a guitar.
  - **Where it works:** the microphone needs a secure page: `make dev` on localhost, or the live GitHub Pages site. PR previews block the microphone, so use the Demo input there.
  - **Limits:** it scores which notes sounded, not timing or tone. A note doubled an octave higher (like the two Es in a C chord) can be confirmed by the lower string's overtone, so a missed upper string isn't always caught.
- **Playback.** Plays each chord for one 4/4 bar at your chosen tempo, with a metronome click and a strummed guitar. The guitar is a plucked-string model (Karplus–Strong), so each string has a natural attack, overtones and decay, and strings stop ringing at the next chord as if you lifted your fingers. *Tone* offers *Acoustic (steel string)*, *Classical (nylon)*, *Electric clean*, *Electric overdrive* and *Palm-muted (rhythm)*, each with its own body or amp sound and strum speed; your choice is remembered. The audio plays the same notes shown in the tab. Click anywhere on a row or chord to jump there. While a chord plays, the Current Chord panel shows the *Next* chord so you can get ready for the change. Keyboard: <kbd>Space</kbd> play/pause, <kbd>G</kbd> new chords.
- **Infinite loop mode.** Keeps generating new rows as you play, so you can practice changing chords without repeating yourself.
- **Duplicate detection.** Rows that repeat an earlier progression are marked "Same as row N".
- **Coaching tips while you listen.** After each chord is scored, the Current Chord panel shows up to two tips that say what went wrong and how to fix it, for example "The open ② B string didn't ring: arch your fingers so they don't touch it", "The barre at fret 1 isn't holding every string…", "You hit the ⑥ low E string, which isn't in D: start the strum on ④ D", or a wrong-note warning.
- **Practice history.** Every listening session of 4 or more chords is saved in this browser (never sent anywhere): when, the song or key, your average, how many chords, and the chords to work on (under 90%). The Listen section shows, per song or key, how many sessions, your best and your latest score with ▲/▼ against the session before, plus your latest sessions. *Clear* deletes it.
- **Tuner (optional).** Turn on *Tuner* in the settings bar's Sound group to open a tuner for standard tuning (E A D G B E). Pluck one open string: it shows the note, how many cents sharp or flat it is on a needle (green within ±5 cents), the frequency, and which way to turn the peg ("12 cents sharp: tune ⑤ A down"). It picks the nearest string automatically; click a string button to hear its reference pitch and tune to that string only, which helps when a string is way off. *Auto* goes back to the nearest string, and strings you've tuned get a ✓. It uses the same input as Listen and score: a microphone, a Rocksmith Real Tone Cable (picked automatically) or *Demo*, which plucks slightly out-of-tune strings. Pitch is found with the McLeod autocorrelation method on the raw waveform, accurate to about 2 cents. The microphone is used only while the tuner (or Listen) is on.
- **Layouts.** The *Layout* menu (Display, in the settings bar) rearranges the whole app; every layout has the same features and settings, and your choice is remembered in this browser (or set one with `?layout=studio` in the address). *Classic* is the original arrangement.
  - **Practice studio**: a dark, practice-room layout. The transport bar stays at the top while you scroll; under it, a **bar timeline** shows every bar of the song (or of the progressions so far) with section names, lights up the bar that's playing and fades the ones you've played; click a bar to jump there. The **stage** shows the current chord big, its numeral, the strum or picking pattern, what's next, and the chord box and tab on a light card. The **fretboard** under it shows every place on the first 12 frets where the chord's notes are: the taught shape filled in, the root ringed, the same notes elsewhere dimmed, and the string being picked lights up. Song or progression controls, listening and the chart sit to the right and below. On a phone everything stacks, and the fretboard scrolls sideways.
  - **Songbook**: a light, paper lead-sheet layout. Songs are listed down the left (title, composer, tempo, style, chords; click to open). The chart is written like a lead sheet: a chord box for every chord in it (click one to see and hear it), then four bars a line with bar lines, the chord name and numeral above each bar and the strum or picking pattern written inside it. The bar that's playing is highlighted and played bars fade. The current chord, tuner and listening sit on the right, and the player floats at the bottom: Play, tempo and play style, with *More* for the display and sound settings. On narrower screens the song list becomes a row of cards.
  - **Mobile coach**: a phone-first, one-column layout with tabs along the bottom. *Play* has the bar timeline, a big chord card (chord, numeral, what's next, the chord box and tab, and the pattern as chips that light up as you play), the player and the chart. *Songs* (*Chords* in the Chord progressions view) has the song cards or the progression settings and the song card. *Listen* has listening and saved progressions. *Tuner* is the tuner: it starts when you open the tab and stops when you leave. *Settings* has the display and sound settings, including Layout. On a computer it shows as a phone-width column.
- **Compact settings bar at the top.** Playback (Play, tempo, play style, infinite loop), Display (*Names*, *Diagram*, *Hz*, *Picking*) and Sound (metronome *Click*, *Guitar*, tone) share one compact bar under the tabs, taking about a fifth of a laptop screen, so the song or progression controls and the chart sit higher. Hover a switch for what it does.
- **Works on computers and phones.** Controls are grouped into the settings bar, then Progression or Song, then Listen. Outside the compact settings bar every field, switch and button is at least 44px tall (34px inside it), number boxes have − / + buttons, dropdowns use a consistent style, and keyboard users get a visible focus ring. On phones the controls stack into one column and the chord rows wrap, with larger rating stars.
- **Ratings.** Rate rows from 1 to 5 stars. Ratings are saved in your browser (localStorage) and can be downloaded as Excel (`.xlsx`) or plain text.
- **Development stats.** A bar along the bottom shows how much Claude usage went into building the app: effective tokens, requests and sessions, read from `app/static/dev-stats.json` and updated with each pull request. In dev mode (PR previews and `make dev`, not the public GitHub Pages site), hover the bar, or tap it on a phone, for a chart of usage by request, by hour or by day, newest at the top. Usage is measured once per change, so the hour and day views spread each change evenly over the time it took. × hides the bar to a small "Dev stats" button.

## Project layout

```
app/server.py         small web server (Python standard library only)
app/static/index.html the app: one page of HTML, CSS and JavaScript
tests/                test suite (python3 -m unittest); chord theory tests run in Node
scripts/              test server setup, deploy and control
index.html            redirect used by GitHub Pages
```

## Everyday commands

Run `make` to list them. You need `python3`. `node` 18+ is optional but recommended: without it the chord theory tests are skipped.

| Command | What it does |
| --- | --- |
| `make dev` | Runs the app locally at http://localhost:8001 (port 8001 so it can run alongside your other webapp on 8000; change with `PORT=9000 make dev`) |
| `make test` | Runs the test suite: the server, plus every chord in all 24 keys |

## Test server

The test server works the same way as in the other webapp. It's a folder holding a git repo you push to. Each push to it runs the tests, and if they pass, deploys the new version and restarts the app. If the tests fail, the previous version keeps running.

| Command | What it does |
| --- | --- |
| `make setup-test-server` | One-time setup. Creates it in `~/chord-generator-test-server` and adds a git remote called `test`. For another machine: `make setup-test-server TARGET=user@host:/srv/chord-generator-test` |
| `make push` | Runs the tests, then pushes your committed code to the test server, which deploys it |
| `make server-status` | Is it running, and which release? |
| `make server-logs` | Last 50 lines of the server log |
| `make server-start` / `server-stop` / `server-restart` | Control the server process |

The test server runs on port 8081 (your other webapp's uses 8080). To change that, or anything else, edit `server.env` in the test server folder, then run `make server-restart`.

Excel export loads [SheetJS](https://sheetjs.com/) from a CDN, so it needs an internet connection. If it can't load, export falls back to a text file.

## Submitting ratings to a server (optional)

The *Submit Weekly Ratings* button is hidden until you set an endpoint. To use it, set `RATINGS_ENDPOINT` near the top of the `<script>` in `app/static/index.html`:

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
