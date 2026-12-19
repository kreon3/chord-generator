// Tests for the listening analysis (which chord notes were heard) in app/static/index.html,
// using guitar strums synthesized with the app's own plucked-string model.
// Run with: node --test tests/listen.test.js   (make test runs it via tests/test_theory.py)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
const slice = (start, end) => {
    const a = html.indexOf(start), b = html.indexOf(end);
    assert.ok(a !== -1 && b > a, `markers not found: ${start}`);
    return html.slice(a, b);
};
const ctx = {};
vm.createContext(ctx);
vm.runInContext(
    slice('// ---------- Music theory engine', '// ---------- End music theory engine') +
    slice('// ---------- Guitar synth', '// ---------- End guitar synth') +
    slice('// ---------- Listening analysis', '// ---------- End listening analysis') +
    '\nthis.api = { getKeyInfo, pluckSamples, TONES, fftMagnitudes, analyzeChord, mergeResults, detectPitch, tunerReading, medianFreq, TUNER_STRINGS };', ctx);
const E = ctx.api;

const SR = 48000, FFT = 16384, BIN = SR / FFT;
const STRING_MIDI = [40, 45, 50, 55, 59, 64];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; }; }

// Strum the given frequencies (low to high, 15 ms apart) and return 0.8 s of audio
function strum(freqs, { tone = 'acoustic', noise = 0, seed = 1 } = {}) {
    const len = Math.floor(SR * 0.8), out = new Float32Array(len);
    freqs.forEach((f, i) => {
        const { samples, rate } = E.pluckSamples(SR, f, E.TONES[tone], 1, seed * 31 + i);
        const off = Math.floor(i * 0.015 * SR);
        for (let n = 0; n + off < len; n++) {
            const x = n * rate, k = Math.floor(x), t = x - k;
            if (k + 1 >= samples.length) break;
            out[n + off] += (samples[k] * (1 - t) + samples[k + 1] * t) * 0.25;
        }
    });
    const r = rng(seed + 99);
    for (let n = 0; n < len; n++) out[n] += noise * (r() * 2 - 1);
    return out;
}
// What the app does: look at the sound shortly after the strum
const spectrum = audio => E.fftMagnitudes(audio.subarray(Math.floor(0.15 * SR)), FFT);
const expectedFor = chord => chord.frets
    .map((f, s) => f === null ? null : { string: s, name: chord.stringNotes[s], freq: hz(STRING_MIDI[s] + f) })
    .filter(Boolean);

const C = E.getKeyInfo('C').chords[0]; // open C: x32010 -> C3 E3 G3 C4 E4

test('a cleanly strummed C chord: every note heard, no wrong notes', () => {
    const exp = expectedFor(C);
    const r = E.analyzeChord(spectrum(strum(exp.map(e => e.freq))), BIN, exp);
    assert.equal(r.heardAnything, true);
    assert.deepEqual([...r.notes.map(n => n.heard)], [true, true, true, true, true], JSON.stringify(r.notes.map(n => [n.name, n.snr.toFixed(1)])));
    assert.deepEqual([...r.extras], []);
    assert.equal(r.score, 100);
});

test('a muted/missed string is reported missing', () => {
    const exp = expectedFor(C);
    const played = exp.filter(e => e.string !== 3); // G string (G3) not sounding
    const r = E.analyzeChord(spectrum(strum(played.map(e => e.freq))), BIN, exp);
    const g = r.notes.find(n => n.string === 3);
    assert.equal(g.heard, false, `G3 snr ${g.snr.toFixed(1)}`);
    assert.ok(r.notes.filter(n => n.string !== 3).every(n => n.heard));
    assert.equal(r.score, 80);
});

test('a wrong fret is reported as missing plus a wrong note', () => {
    const exp = expectedFor(C);
    const played = exp.map(e => e.string === 3 ? hz(56) : e.freq); // G# instead of G on the G string
    const r = E.analyzeChord(spectrum(strum(played)), BIN, exp);
    assert.equal(r.notes.find(n => n.string === 3).heard, false);
    assert.deepEqual([...r.extras], ['G#'], 'one mistake, reported once');
    assert.ok(r.score < 80);
});

test('silence and faint hiss count as nothing heard', () => {
    const exp = expectedFor(C);
    assert.equal(E.analyzeChord(new Float32Array(FFT / 2), BIN, exp).heardAnything, false);
    const hiss = strum([], { noise: 0.001 });
    assert.equal(E.analyzeChord(spectrum(hiss), BIN, exp).heardAnything, false);
});

test('background noise does not break detection', () => {
    const exp = expectedFor(C);
    const r = E.analyzeChord(spectrum(strum(exp.map(e => e.freq), { noise: 0.01, seed: 5 })), BIN, exp);
    assert.ok(r.notes.every(n => n.heard), JSON.stringify(r.notes.map(n => [n.name, n.snr.toFixed(1)])));
    assert.deepEqual([...r.extras], []);
});

for (const key of ['C', 'G', 'E', 'Bb', 'Am', 'F#m']) {
    for (const tone of ['acoustic', 'nylon']) {
        test(`${key} (${tone}): every chord played correctly scores 100 with no false wrong notes`, () => {
            for (const chord of E.getKeyInfo(key).chords) {
                const exp = expectedFor(chord);
                const r = E.analyzeChord(spectrum(strum(exp.map(e => e.freq), { tone, seed: chord.name.length })), BIN, exp);
                const missed = [...r.notes.filter(n => !n.heard).map(n => `${n.name}(${n.snr.toFixed(1)})`)];
                assert.deepEqual(missed, [], `${chord.name}: missed ${missed}`);
                assert.deepEqual([...r.extras], [], `${chord.name}: false wrong notes ${r.extras}`);
            }
        });
    }
}

// ---------- combining moments over a chord ----------
test('a noisy strum attack does not wipe out notes heard in other moments', () => {
    const exp = expectedFor(C);
    const audio = strum(exp.map(e => e.freq), { seed: 3 });
    const clean = E.analyzeChord(spectrum(audio), BIN, exp);
    const burst = new Float32Array(FFT);   // broadband click
    const rr = rng(7); for (let i = 0; i < FFT; i++) burst[i] = (rr() * 2 - 1) * 0.5 * Math.exp(-i / 300);
    const attack = E.analyzeChord(E.fftMagnitudes(burst, FFT), BIN, exp);
    const merged = E.mergeResults([attack, clean, clean], exp);
    assert.ok(merged.notes.every(n => n.heard));
    assert.equal(merged.score, 100);
});

test('a one-off stray peak is not a wrong note, a repeated one is', () => {
    const exp = expectedFor(C);
    const good = E.analyzeChord(spectrum(strum(exp.map(e => e.freq))), BIN, exp);
    const wrong = E.analyzeChord(spectrum(strum(exp.map(e => e.string === 3 ? hz(56) : e.freq))), BIN, exp);
    assert.deepEqual([...E.mergeResults([good, good, good, good, good, good, good, wrong], exp).extras], []);
    assert.deepEqual([...E.mergeResults([wrong, wrong, wrong, good], exp).extras], ['G#']);
});

test('nothing heard in any moment means nothing heard', () => {
    const exp = expectedFor(C);
    const silent = E.analyzeChord(new Float32Array(FFT / 2), BIN, exp);
    const m = E.mergeResults([silent, silent], exp);
    assert.equal(m.heardAnything, false);
    assert.equal(m.score, 0);
    assert.equal(E.mergeResults([], exp).heardAnything, false);
});


// ---- Tuner ----
// A single plucked string through the app's own synth, a little after the attack (like a ringing string)
function pluckWindow(freq, toneId = 'acoustic', startSec = 0.25, n = 4096, seed = 3) {
    // the synth makes a nearby pitch plus a playback rate; resample like the browser does
    const { samples, rate } = E.pluckSamples(SR, freq, E.TONES[toneId], 1.4, seed);
    const start = Math.floor(startSec * SR);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const pos = (start + i) * rate, k = Math.floor(pos), fr = pos - k;
        out[i] = (samples[k] || 0) * (1 - fr) + (samples[k + 1] || 0) * fr;
    }
    return out;
}
const cents = (a, b) => 1200 * Math.log2(a / b);

test('tuner: finds every open string within 2 cents, including when it is out of tune', () => {
    for (const toneId of ['acoustic', 'nylon', 'clean']) {
        for (const midi of STRING_MIDI) {
            for (const off of [-35, -8, 0, 12, 40]) {
                const f = hz(midi + off / 100);
                const r = E.detectPitch(pluckWindow(f, toneId), SR);
                assert.ok(r, `${toneId} midi ${midi} ${off}c: nothing detected`);
                assert.ok(Math.abs(cents(r.freq, f)) < 2, `${toneId} midi ${midi} ${off}c: got ${r.freq.toFixed(2)} for ${f.toFixed(2)}`);
                assert.ok(r.clarity > 0.8);
            }
        }
    }
});

test('tuner: no octave mistakes on the low strings, and later in the ring', () => {
    for (const midi of [40, 45, 50]) {
        for (const t of [0.1, 0.5, 0.9]) {
            const f = hz(midi);
            const r = E.detectPitch(pluckWindow(f, 'acoustic', t), SR);
            assert.ok(r && Math.abs(cents(r.freq, f)) < 3, `midi ${midi} at ${t}s: ${r && r.freq}`);
        }
    }
});

test('tuner: silence and noise give no reading', () => {
    assert.equal(E.detectPitch(new Float32Array(4096), SR), null);
    const r = rng(9), noise = Float32Array.from({ length: 4096 }, () => (r() * 2 - 1) * 0.3);
    assert.equal(E.detectPitch(noise, SR), null);
    const quiet = pluckWindow(hz(45)).map(v => v * 0.0005);
    assert.equal(E.detectPitch(quiet, SR), null);
});

test('tuner reading: nearest string, cents sharp or flat, and a picked string', () => {
    const a = E.tunerReading(hz(45 + 0.12));                 // A string 12 cents sharp
    assert.equal(a.note, 'A'); assert.equal(a.octave, 2); assert.equal(a.string, 1);
    assert.equal(a.stringCents, 12); assert.equal(a.cents, 12);
    assert.ok(Math.abs(a.targetFreq - 110) < 1e-9);
    const b = E.tunerReading(hz(59 - 0.3));                  // B string 30 cents flat
    assert.equal(b.string, 4); assert.equal(b.stringCents, -30);
    const low = E.tunerReading(hz(38));                      // D2: two semitones under low E
    assert.equal(low.string, 0); assert.equal(low.stringCents, -200); assert.equal(low.note, 'D');
    const picked = E.tunerReading(hz(43), 1);                // G2, but the player picked the A string
    assert.equal(picked.string, 1); assert.equal(picked.stringCents, -200);
    assert.equal(E.tunerReading(hz(64)).note, 'E');
    assert.equal(E.tunerReading(hz(64)).octave, 4);
    assert.deepEqual([...E.TUNER_STRINGS].map(s => s.midi), STRING_MIDI);
});

test('tuner: median smoothing ignores one stray reading', () => {
    assert.equal(E.medianFreq([110, 110.2, 220, 109.9, 110.1]), 110.1);
    assert.equal(E.medianFreq([]), null);
});

// ---- Coaching tips and practice history ----
const TP = (() => {
    const c = {};
    vm.createContext(c);
    vm.runInContext(html.slice(html.indexOf('// ---------- Listening analysis'), html.indexOf('// ---------- End listening analysis')) +
        '\nthis.api = { listenTips, addPracticeEntry, summarizePractice };', c);
    return c.api;
})();
const TG = { name: 'G', frets: [3, 2, 0, 0, 0, 3] };
const TC = { name: 'C', frets: [null, 3, 2, 0, 1, 0] };
const TF = { name: 'F', frets: [1, 3, 3, 2, 1, 1] };
const notesOf = (ch, names, missing = []) => ch.frets.map((f, s) => f === null ? null : { string: s, name: names[s], heard: !missing.includes(s) }).filter(Boolean);
const tipsFor = (ch, names, missing, extras = []) => [...TP.listenTips({ heardAnything: true, notes: notesOf(ch, names, missing), extras }, ch)];

test('tips: a clean chord gets none; silence asks to check the input', () => {
    assert.deepEqual(tipsFor(TG, ['G', 'B', 'D', 'G', 'B', 'G'], []), []);
    const t = [...TP.listenTips({ heardAnything: false, notes: [], extras: [] }, TG)];
    assert.equal(t.length, 1); assert.match(t[0], /input level/);
});

test('tips: an open string muted by a finger, and a fretted note not pressed', () => {
    const open = tipsFor(TG, ['G', 'B', 'D', 'G', 'B', 'G'], [4]);
    assert.match(open[0], /open ② B string didn't ring: arch your fingers/);
    const pressed = tipsFor(TC, [null, 'C', 'E', 'G', 'C', 'E'], [4]);
    assert.match(pressed[0], /② B \(fret 1, C\) didn't ring clearly/);
});

test('tips: a barre that does not hold, a missing bass, a muted string hit, and wrong notes', () => {
    assert.match(tipsFor(TF, ['F', 'C', 'F', 'A', 'C', 'F'], [4])[0], /barre at fret 1/);
    const bass = tipsFor(TC, [null, 'C', 'E', 'G', 'C', 'E'], [1]);
    assert.ok(bass.some(t => /bass note C is missing: start the strum on ⑤ A/.test(t)));
    const muted = tipsFor(TC, [null, 'C', 'E', 'G', 'C', 'E'], [], ['E']);   // E also in the chord: not a muted-string hit
    assert.ok(!muted.some(t => /You hit/.test(t)));
    const D = { name: 'D', frets: [null, null, 0, 2, 3, 2] };
    const hit = tipsFor(D, [null, null, 'D', 'A', 'D', 'F#'], [], ['E']);
    assert.match(hit[0], /You hit the ⑥ low E string, which isn't in D: start the strum on ④ D/);
    const wrong = tipsFor(TG, ['G', 'B', 'D', 'G', 'B', 'G'], [], ['C#']);
    assert.match(wrong[0], /Wrong note C#/);
    assert.ok(tipsFor(TG, ['G', 'B', 'D', 'G', 'B', 'G'], [0, 1, 2, 3, 4])[0].includes('Most strings'));
    // never more than two
    assert.ok(tipsFor(TC, [null, 'C', 'E', 'G', 'C', 'E'], [1, 4], ['C#', 'E']).length <= 2);
});

test('practice history: newest first, capped, summarized per song with a trend', () => {
    let list = [];
    list = [...TP.addPracticeEntry(list, { t: 1, title: 'Oh! Susanna', avg: 70 })];
    list = [...TP.addPracticeEntry(list, { t: 2, title: 'C major progression', avg: 60 })];
    list = [...TP.addPracticeEntry(list, { t: 3, title: 'Oh! Susanna', avg: 85 })];
    assert.deepEqual(list.map(e => e.t), [3, 2, 1]);
    const sum = JSON.parse(JSON.stringify(TP.summarizePractice(list)));
    const su = sum.find(s => s.title === 'Oh! Susanna');
    assert.deepEqual([su.sessions, su.best, su.latest, su.previous, su.trend], [2, 85, 85, 70, 1]);
    assert.equal(sum.find(s => s.title === 'C major progression').trend, 0);
    let big = [];
    for (let i = 0; i < 250; i++) big = TP.addPracticeEntry(big, { t: i, title: 'x', avg: 50 }, 200);
    assert.equal(big.length, 200); assert.equal(big[0].t, 249);
});
