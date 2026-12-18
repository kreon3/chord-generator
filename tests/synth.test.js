// Tests for the guitar synth (Karplus-Strong plucked strings) in app/static/index.html.
// Run with: node --test tests/synth.test.js   (make test runs it via tests/test_theory.py)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
const a = html.indexOf('// ---------- Guitar synth');
const b = html.indexOf('// ---------- End guitar synth');
assert.ok(a !== -1 && b > a, 'guitar synth markers not found in index.html');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(a, b) + '\nthis.api = { pluckSamples, TONES, STRUM_PATTERNS, planStrum, planArpeggio, roomImpulse };', ctx);
const { pluckSamples, TONES, STRUM_PATTERNS, planStrum, planArpeggio, roomImpulse } = ctx.api;

const SR = 44100;
const GUITAR = [82.41, 110, 146.83, 196, 246.94, 329.63, 440, 659.26];

// Pitch from the autocorrelation peak near the expected period, refined by parabolic interpolation
function measuredPitch(y, rate, expectFreq) {
    const from = Math.floor(SR * 0.05), len = Math.floor(SR * 0.2);
    const seg = y.subarray(from, from + len);
    const guess = SR / (expectFreq / rate);
    const ac = lag => { let s = 0; for (let i = 0; i + lag < seg.length; i++) s += seg[i] * seg[i + lag]; return s; };
    let best = 0, bestLag = 0;
    for (let lag = Math.floor(guess * 0.9); lag <= Math.ceil(guess * 1.1); lag++) {
        const v = ac(lag);
        if (v > best) { best = v; bestLag = lag; }
    }
    const l = ac(bestLag - 1), c = best, r = ac(bestLag + 1);
    const shift = (l - r) / (2 * (l - 2 * c + r));
    return (SR / (bestLag + shift)) * rate;
}
const rms = (y, s, e) => { let t = 0; for (let i = s; i < e; i++) t += y[i] * y[i]; return Math.sqrt(t / (e - s)); };

test('all five tones exist', () => {
    assert.deepEqual(Object.keys(TONES).sort(), ['acoustic', 'clean', 'muted', 'nylon', 'overdrive']);
});

for (const [name, tone] of Object.entries(TONES)) {
    test(`${name}: every guitar pitch is in tune, finite and within range`, () => {
        for (const f of GUITAR) {
            const { samples, rate } = pluckSamples(SR, f, tone, 0.6, 3);
            let peak = 0;
            for (const v of samples) { assert.ok(Number.isFinite(v), `${name} ${f}Hz: not finite`); peak = Math.max(peak, Math.abs(v)); }
            assert.ok(peak <= 1.0001 && peak > 0.5, `${name} ${f}Hz: peak ${peak}`);
            if (tone.t60 >= 1) {
                const got = measuredPitch(samples, rate, f);
                const cents = 1200 * Math.log2(got / f);
                assert.ok(Math.abs(cents) < 5, `${name} ${f}Hz measured ${got.toFixed(2)}Hz (${cents.toFixed(1)} cents off)`);
            }
        }
    });

    test(`${name}: rings for about its T60, then fades`, () => {
        const f = 196;
        const { samples } = pluckSamples(SR, f, tone, tone.t60 * 1.1, 5);
        const start = rms(samples, 0, Math.floor(SR * 0.02));
        const at = Math.floor(SR * tone.t60);
        const end = rms(samples, at - Math.floor(SR * 0.02), at);
        const dB = 20 * Math.log10(end / start);
        assert.ok(dB < -40, `${name}: only ${dB.toFixed(0)} dB down at T60`);
        if (tone.t60 >= 1) {
            const mid = Math.floor(SR * 0.5);
            assert.ok(rms(samples, mid - 900, mid) / start > 0.05, `${name}: dies too fast for sustained practice`);
        }
    });
}

test('nylon is warmer than steel, and palm-muted is far shorter than both', () => {
    const highRatio = tone => { // energy of the sample-to-sample difference = how much treble
        const { samples } = pluckSamples(SR, 196, tone, 0.5, 9);
        let d = 0, s = 0;
        for (let i = 1 + Math.floor(SR * 0.05); i < samples.length; i++) { d += (samples[i] - samples[i - 1]) ** 2; s += samples[i] ** 2; }
        return d / s;
    };
    assert.ok(highRatio(TONES.nylon) < highRatio(TONES.acoustic) * 0.8, 'nylon should be darker than steel');
    assert.ok(TONES.muted.t60 < TONES.acoustic.t60 / 5 && TONES.muted.t60 < TONES.nylon.t60 / 5);
});

test('same seed gives the same pluck (cacheable); different seed differs', () => {
    const x = pluckSamples(SR, 110, TONES.acoustic, 0.1, 42).samples;
    const y = pluckSamples(SR, 110, TONES.acoustic, 0.1, 42).samples;
    const z = pluckSamples(SR, 110, TONES.acoustic, 0.1, 43).samples;
    assert.deepEqual([...x.slice(0, 500)], [...y.slice(0, 500)]);
    assert.notDeepEqual([...x.slice(0, 500)], [...z.slice(0, 500)]);
});

// ---- Strum patterns, human feel and room sound ----
// Open C: x 3 2 0 1 0 -> strings 1..5 played (0 = low E muted)
const C_FREQS = [null, 130.81, 164.81, 196, 261.63, 329.63];
const BAR = 2; // seconds (120 BPM)
const plain = x => JSON.parse(JSON.stringify(x));

test('strum patterns are one bar of eighth notes using known strokes', () => {
    for (const [id, p] of Object.entries(STRUM_PATTERNS)) {
        assert.equal(p.steps.length, 8, id);
        assert.match(p.steps, /^[DUBAC-]+$/, id);
        assert.ok(p.name && p.tip, id);
    }
});

test('folk strum: downstrokes hit every string low to high, upstrokes the top four high to low', () => {
    const ev = plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 3, 0.015));
    const step = BAR / 8;
    const byHit = new Map();
    ev.forEach(e => { const i = Math.round(e.start / step - 0.2); (byHit.get(i) || byHit.set(i, []).get(i)).push(e); });
    assert.deepEqual([...byHit.keys()].sort((a, b) => a - b), [0, 2, 3, 5, 6, 7]);
    for (const i of [0, 2, 6]) assert.deepEqual(byHit.get(i).map(e => e.string), [1, 2, 3, 4, 5], `down at ${i}`);
    for (const i of [3, 5, 7]) assert.deepEqual(byHit.get(i).map(e => e.string), [5, 4, 3, 2], `up at ${i}`);
    const avg = i => byHit.get(i).reduce((t, e) => t + e.gain, 0) / byHit.get(i).length;
    assert.ok(avg(3) < avg(2) && avg(7) < avg(6), 'upstrokes are softer than downstrokes');
    assert.ok(avg(0) > avg(6), 'beat 1 is the strongest');
});

test('a string rings until it is struck again, or to the end of the bar', () => {
    const ev = plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 9, 0.015));
    for (const s of [1, 2, 3, 4, 5]) {
        const mine = ev.filter(e => e.string === s);
        for (let k = 0; k < mine.length; k++) {
            assert.equal(mine[k].end, k + 1 < mine.length ? mine[k + 1].start : BAR);
            assert.ok(mine[k].end > mine[k].start);
        }
    }
});

test('timing stays within ±10 ms of the grid, with the downbeat on time; same seed, same bar', () => {
    const step = BAR / 8;
    for (let seed = 1; seed < 30; seed++) {
        const ev = plain(planStrum(C_FREQS, 'D-D-D-D-', BAR, seed, 0));
        ev.forEach(e => {
            const i = Math.round(e.start / step);
            assert.ok(Math.abs(e.start - i * step) <= 0.0101, `seed ${seed}: ${e.start}`);
            if (i === 0) assert.ok(e.start >= 0 && e.start <= 0.005);
            assert.ok(e.gain > 0 && e.gain <= 0.75 && e.bright > 0 && e.bright <= 1);
        });
    }
    assert.deepEqual(plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 5)), plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 5)));
    assert.notDeepEqual(plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 5)), plain(planStrum(C_FREQS, 'D-DU-UDU', BAR, 6)));
});

test('boom-chuck: bass on 1, alternate bass on 3, top strings on 2 and 4', () => {
    const ev = plain(planStrum(C_FREQS, 'B-C-A-C-', BAR, 2, 0.01));
    const at = beat => ev.filter(e => Math.abs(e.start - beat * BAR / 4) < 0.06).map(e => e.string);
    assert.deepEqual(at(0), [1]);
    assert.deepEqual(at(2), [2]);
    assert.deepEqual(at(1), [2, 3, 4, 5]);
    assert.deepEqual(at(3), [2, 3, 4, 5]);
});

test('arpeggio plan picks one string per step and never a muted one', () => {
    const ev = plain(planArpeggio(C_FREQS, [1, 3, 2, 4, 1, 5, 2, 4], BAR, 4));
    assert.equal(ev.length, 8);
    assert.deepEqual(ev.map(e => e.string), [1, 3, 2, 4, 1, 5, 2, 4]);
    ev.forEach(e => assert.ok(e.freq));
});

test('room sound: two channels that start after a short pre-delay and die away', () => {
    const [l, r] = [...roomImpulse(SR, 1.3)];
    assert.equal(l.length, Math.floor(SR * 1.3));
    assert.equal(rms(l, 0, Math.floor(SR * 0.01)), 0, 'pre-delay is silent');
    const early = rms(l, Math.floor(SR * 0.02), Math.floor(SR * 0.12));
    const late = rms(l, Math.floor(SR * 1.1), Math.floor(SR * 1.2));
    assert.ok(late < early / 100, 'decays by more than 40 dB');
    assert.notDeepEqual(Array.from(l.slice(1000, 1100)), Array.from(r.slice(1000, 1100)), 'left and right differ');
});
