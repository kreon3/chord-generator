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
vm.runInContext(html.slice(a, b) + '\nthis.api = { pluckSamples, TONES };', ctx);
const { pluckSamples, TONES } = ctx.api;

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
