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
    '\nthis.api = { getKeyInfo, pluckSamples, TONES, fftMagnitudes, analyzeChord, mergeResults };', ctx);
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
