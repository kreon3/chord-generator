// Unit tests for the music theory engine embedded in index.html.
// Run with: node --test tests/theory.test.js   (make test runs it via tests/test_theory.py)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const START = '// ---------- Music theory engine';
const END = '// ---------- End music theory engine';

function loadEngine() {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const a = html.indexOf(START);
    const b = html.indexOf(END);
    assert.ok(a !== -1 && b > a, 'theory engine markers not found in index.html');
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(
        html.slice(a, b) +
        '\nthis.api = { getKeyInfo, MAJOR_KEYS, MINOR_KEYS, QUALITY_INTERVALS, parsePc };',
        ctx
    );
    return ctx.api;
}

const E = loadEngine();
const ALL_KEYS = [...E.MAJOR_KEYS, ...E.MINOR_KEYS.map(k => k + 'm')];
const freqToPc = f => ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12;

test('offers 12 major and 12 minor keys', () => {
    assert.equal(E.MAJOR_KEYS.length, 12);
    assert.equal(E.MINOR_KEYS.length, 12);
    assert.equal(new Set(E.MAJOR_KEYS.map(E.parsePc)).size, 12);
    assert.equal(new Set(E.MINOR_KEYS.map(E.parsePc)).size, 12);
});

for (const key of ALL_KEYS) {
    test(`${key}: every voicing plays exactly the chord tones`, () => {
        const info = E.getKeyInfo(key);
        assert.equal(info.chords.length, 7);
        for (const chord of info.chords) {
            const root = chord.name.replace(/(m|dim)$/, '');
            const rootPc = E.parsePc(root);
            const want = new Set(E.QUALITY_INTERVALS[chord.quality].map(i => (rootPc + i) % 12));
            const got = new Set(chord.freqs.map(freqToPc));
            assert.deepEqual([...got].sort(), [...want].sort(), `${chord.name} in ${key}`);
            assert.ok(chord.freqs.length >= 3, `${chord.name} needs at least 3 strings`);
        }
    });

    test(`${key}: spelled with each letter once and playable frets`, () => {
        const info = E.getKeyInfo(key);
        assert.equal(new Set(info.chords.map(c => c.name[0])).size, 7);
        for (const chord of info.chords) {
            const frets = chord.tab.match(/\d+/g).map(Number);
            assert.ok(Math.max(...frets) <= 14, `${chord.name} too high up the neck`);
            assert.equal(chord.tab.split('\n').length, 6);
        }
    });
}

test('known chords match standard shapes and names', () => {
    const c = E.getKeyInfo('C').chords;
    assert.deepEqual([...c.map(x => x.name)], ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    assert.deepEqual([...c.map(x => x.label)], ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    const bm = E.getKeyInfo('G').chords[2];
    assert.equal(bm.name, 'Bm');
    assert.equal(bm.tab, 'e |--2--|\nB |--3--|\nG |--4--|\nD |--4--|\nA |--2--|\nE |--x--|');
    assert.deepEqual([...E.getKeyInfo('Am').chords.map(x => x.label)], ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']);
    assert.equal(E.getKeyInfo('F#').chords[6].name, 'E#dim');
});
