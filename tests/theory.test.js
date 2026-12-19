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
        '\nthis.api = { getKeyInfo, MAJOR_KEYS, MINOR_KEYS, QUALITY_INTERVALS, parsePc, chordDiagramModel, generateProgression, TRANSITIONS };',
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

// ---------- chord box diagram layout ----------
const plain = x => JSON.parse(JSON.stringify(x)); // copy out of the vm realm for deepEqual
const chordIn = (key, name) => E.getKeyInfo(key).chords.find(c => c.name === name);
const model = c => plain(E.chordDiagramModel(c.frets, c.rootPc));

test('diagram: open C has no barre, open/muted markers and root dots', () => {
    const c = chordIn('C', 'C');
    const m = model(c);
    assert.equal(m.startFret, 1);
    assert.equal(m.showNut, true);
    assert.equal(m.barre, null);
    assert.deepEqual(m.top, ['x', null, null, 'o', null, 'o']);
    assert.deepEqual(m.dots, [
        { string: 1, row: 3, root: true },
        { string: 2, row: 2, root: false },
        { string: 4, row: 1, root: true }
    ]);
    assert.deepEqual(plain(c.stringNotes), [null, 'C', 'E', 'G', 'C', 'E']);
});

test('diagram: F is a full barre at the nut', () => {
    const m = model(chordIn('C', 'F'));
    assert.deepEqual(m.barre, { fret: 1, row: 1, from: 0, to: 5 });
    assert.deepEqual(m.dots.map(d => [d.string, d.row]), [[1, 3], [2, 3], [3, 2]]);
});

test('diagram: Bm barres the A to high e strings at fret 2', () => {
    const m = model(chordIn('D', 'Bm'));
    assert.equal(m.startFret, 1);
    assert.deepEqual(m.barre, { fret: 2, row: 2, from: 1, to: 5 });
    assert.equal(m.top[0], 'x');
});

test('diagram: chords up the neck start at their fret, without a nut', () => {
    const c = chordIn('Bb', 'Eb');
    assert.deepEqual(plain(c.frets), [null, 6, 8, 8, 8, 6]);
    const m = model(c);
    assert.equal(m.startFret, 6);
    assert.equal(m.showNut, false);
    assert.deepEqual(m.barre, { fret: 6, row: 1, from: 1, to: 5 });
    assert.deepEqual(plain(c.stringNotes), [null, 'Eb', 'Bb', 'Eb', 'G', 'Bb']);
});

for (const key of ALL_KEYS) {
    test(`${key}: every chord diagram fits the box and shows every fretted note`, () => {
        for (const c of E.getKeyInfo(key).chords) {
            const m = E.chordDiagramModel(c.frets, c.rootPc);
            const where = `${c.name} in ${key}`;
            for (const d of m.dots) assert.ok(d.row >= 1 && d.row <= m.rows, `${where}: dot off the box`);
            if (m.barre) assert.ok(m.barre.row >= 1 && m.barre.row <= m.rows, `${where}: barre off the box`);
            c.frets.forEach((f, s) => {
                if (f === null || f === 0) return;
                const onBarre = m.barre && f === m.barre.fret && s >= m.barre.from && s <= m.barre.to;
                const dot = m.dots.some(d => d.string === s);
                assert.ok(onBarre !== dot, `${where}: string ${s} should be exactly one of barre/dot`);
            });
            assert.ok(m.rootStrings.some(Boolean), `${where}: root not on any string`);
            c.stringNotes.forEach((n, s) => {
                assert.equal(n === null, c.frets[s] === null, `${where}: note name mismatch on string ${s}`);
                if (n) assert.equal(E.parsePc(n), (([40, 45, 50, 55, 59, 64][s] + c.frets[s]) % 12), `${where}: wrong note name`);
            });
        }
    });
}

// ---------- progression generator ----------
function seededRng(seed) { // small deterministic PRNG so failures are reproducible
    let x = seed >>> 0;
    return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32; };
}

test('transition tables are 7x7 with no chord moving to itself', () => {
    for (const mode of ['major', 'minor']) {
        const t = E.TRANSITIONS[mode];
        assert.equal(t.length, 7);
        t.forEach((row, i) => {
            assert.equal(row.length, 7);
            assert.equal(row[i], 0, `${mode} degree ${i} repeats itself`);
            assert.ok(row.some(w => w > 0), `${mode} degree ${i} has nowhere to go`);
        });
    }
});

for (const mode of ['major', 'minor']) {
    for (const includeDim of [true, false]) {
        test(`common progressions (${mode}, dim ${includeDim ? 'on' : 'off'}) start home and follow allowed moves`, () => {
            const dim = mode === 'major' ? 6 : 1;
            const rng = seededRng(42);
            for (let n = 0; n < 2000; n++) {
                const len = 2 + (n % 7);
                const seq = [...E.generateProgression(mode, len, { style: 'common', includeDim, rng })];
                assert.equal(seq.length, len);
                assert.equal(seq[0], 0, 'starts on the home chord');
                for (let i = 1; i < seq.length; i++) {
                    assert.notEqual(seq[i], seq[i - 1], 'same chord twice in a row');
                    assert.ok(E.TRANSITIONS[mode][seq[i - 1]][seq[i]] > 0, `unlikely move ${seq[i - 1]}->${seq[i]}`);
                }
                if (!includeDim) assert.ok(!seq.includes(dim), 'dim chord appeared with dim off');
            }
        });
    }
}

test('common style produces the classic moves often', () => {
    const rng = seededRng(7);
    let fiveToOne = 0, fives = 0;
    for (let n = 0; n < 3000; n++) {
        const seq = E.generateProgression('major', 4, { rng });
        for (let i = 1; i < seq.length; i++) if (seq[i - 1] === 4) { fives++; if (seq[i] === 0) fiveToOne++; }
    }
    assert.ok(fiveToOne / fives > 0.4, `V -> I only ${(100 * fiveToOne / fives).toFixed(0)}% of the time`);
});

test('random style still uses every allowed chord', () => {
    const rng = seededRng(3);
    const seen = new Set();
    for (let n = 0; n < 500; n++) E.generateProgression('minor', 4, { style: 'random', includeDim: false, rng }).forEach(d => seen.add(d));
    assert.deepEqual([...seen].sort(), [0, 2, 3, 4, 5, 6]);
});

// ---------- per-string frequencies ----------
test('string frequencies: open C chord is C3 E3 G3 C4 E4', () => {
    const c = chordIn('C', 'C');
    const hz = plain(c.stringFreqs).map(f => f === null ? null : Math.round(f * 100) / 100);
    assert.deepEqual(hz, [null, 130.81, 164.81, 196, 261.63, 329.63]);
});

for (const key of ALL_KEYS) {
    test(`${key}: string frequencies match the frets and the audio`, () => {
        for (const c of E.getKeyInfo(key).chords) {
            c.frets.forEach((f, s) => {
                if (f === null) return assert.equal(c.stringFreqs[s], null);
                const want = 440 * 2 ** (([40, 45, 50, 55, 59, 64][s] + f - 69) / 12);
                assert.ok(Math.abs(c.stringFreqs[s] - want) < 1e-9, `${c.name} string ${s}`);
                assert.ok(c.stringFreqs[s] >= 82 && c.stringFreqs[s] <= 660, `${c.name} out of guitar range`);
            });
            assert.deepEqual([...c.stringFreqs.filter(f => f !== null)], [...c.freqs], `${c.name}: what you see is what you hear`);
        }
    });
}

// ---------- public-domain songs ----------
const SONGS_API = (() => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const c = {};
    vm.createContext(c);
    vm.runInContext(html.slice(html.indexOf(START), html.indexOf(END)) + '\nthis.api = { PD_SONGS, PD_CUTOFF_YEAR, getKeyInfo, MAJOR_KEYS };', c);
    return JSON.parse(JSON.stringify({ songs: c.api.PD_SONGS, cutoff: c.api.PD_CUTOFF_YEAR, majors: c.api.MAJOR_KEYS }));
})();

test('public-domain songs are all old enough, well-formed and unique', () => {
    const { songs, cutoff, majors } = SONGS_API;
    assert.ok(songs.length >= 8);
    assert.equal(cutoff, 1930, 'US public domain line for 2026: published 95+ years ago');
    assert.equal(new Set(songs.map(s => s.id)).size, songs.length);
    for (const song of songs) {
        assert.ok(song.year <= cutoff, `${song.title} (${song.year}) may still be under copyright`);
        assert.ok(majors.includes(song.key), `${song.title}: start key ${song.key}`);
        assert.ok(song.title && song.by);
        assert.ok(song.rows.length >= 2);
        for (const row of song.rows) {
            assert.equal(row.length, 4, `${song.title}: four bars per row`);
            row.forEach(d => assert.ok(Number.isInteger(d) && d >= 0 && d <= 6, `${song.title}: bad degree ${d}`));
        }
        assert.equal(song.rows[0][0], 0, `${song.title} should start on the home chord`);
        assert.equal(song.rows.at(-1).at(-1), 0, `${song.title} should end on the home chord`);
        assert.ok(!song.rows.flat().includes(6), `${song.title}: no diminished chords in these arrangements`);
        assert.ok(Array.isArray(song.sections) && song.sections.length === song.rows.length, `${song.title}: one section label (or '') per line`);
        assert.ok(song.sections[0], `${song.title}: the first line should name its section`);
    }
});

test('every public-domain song can be played in every key', () => {
    for (const song of SONGS_API.songs) {
        for (const key of [...E.MAJOR_KEYS, ...E.MINOR_KEYS.map(k => k + 'm')]) {
            const chords = E.getKeyInfo(key).chords;
            song.rows.flat().forEach(d => assert.ok(chords[d] && chords[d].freqs.length >= 3));
        }
    }
});

// ---------- arpeggio patterns ----------
const ARP = (() => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const c = {};
    vm.createContext(c);
    vm.runInContext(html.slice(html.indexOf(START), html.indexOf(END)) + '\nthis.api = { ARPEGGIO_PATTERNS, arpeggioStrings, PD_SONGS, getKeyInfo };', c);
    return c.api;
})();

test('arpeggio patterns: one bar of 4 or 8 steps using B, A and strings 1-3', () => {
    for (const [id, p] of Object.entries(ARP.ARPEGGIO_PATTERNS)) {
        assert.ok([4, 8].includes(p.steps.length), id);
        assert.equal(p.steps[0], 'B', `${id} starts on the bass`);
        p.steps.forEach(t => assert.ok(['B', 'A', 1, 2, 3].includes(t), `${id}: ${t}`));
        assert.ok(p.name && p.tip);
    }
});

test('open C, Travis picking: bass C, alternate E, treble from the right strings', () => {
    const c = ARP.getKeyInfo('C').chords[0]; // x32010
    const strings = [...ARP.arpeggioStrings(c.frets, 'travis')];
    assert.deepEqual(strings, [1, 3, 2, 4, 1, 5, 2, 4]);
    assert.deepEqual(strings.map(s => c.stringNotes[s]), ['C', 'G', 'E', 'C', 'C', 'E', 'E', 'C']);
});

test('every song chord in every key: each step lands on a played string, bass is the lowest', () => {
    const keys = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Am', 'Em'];
    for (const song of ARP.PD_SONGS) {
        for (const key of keys) {
            for (const d of new Set(song.rows.flat())) {
                const chord = ARP.getKeyInfo(key).chords[d];
                const lowest = chord.frets.findIndex(f => f !== null);
                for (const id of Object.keys(ARP.ARPEGGIO_PATTERNS)) {
                    const strings = ARP.arpeggioStrings(chord.frets, id);
                    strings.forEach(s => assert.notEqual(chord.frets[s], null, `${chord.name} ${id}: muted string ${s}`));
                    assert.equal(strings[0], lowest, `${chord.name} ${id}: bass on the lowest string`);
                }
            }
        }
    }
});

test('a muted treble string falls back to the next playable string down', () => {
    const bdim = ARP.getKeyInfo('C').chords[6]; // x2343x: high e muted
    const strings = [...ARP.arpeggioStrings(bdim.frets, 'simple')]; // B 3 2 1
    assert.deepEqual(strings, [1, 3, 4, 4]);
});

// ---- Reference recordings for public-domain songs ----
const REC = (() => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const c = {};
    vm.createContext(c);
    vm.runInContext(html.slice(html.indexOf(START), html.indexOf(END)) + '\nthis.api = { PD_SONGS, recordingInfo, RECORDING_LICENSES };', c);
    return c.api;
})();

test('every song states whether it has a reference recording', () => {
    for (const song of REC.PD_SONGS) {
        assert.ok('recording' in song, `${song.id} has no recording field (use null when there is none)`);
    }
    assert.equal(REC.PD_SONGS.filter(s => s.recording).length, REC.PD_SONGS.length, 'every song has a recording');
});

test('recording links are valid Wikimedia Commons upload paths (hash matches the file name)', () => {
    const crypto = require('node:crypto');
    for (const song of REC.PD_SONGS.filter(s => s.recording)) {
        const m = song.recording.path.match(/^([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/);
        assert.ok(m, `${song.id}: path looks wrong: ${song.recording.path}`);
        const md5 = crypto.createHash('md5').update(m[3], 'utf8').digest('hex');
        assert.equal(m[1], md5[0], `${song.id}: first hash directory`);
        assert.equal(m[2], md5.slice(0, 2), `${song.id}: second hash directory`);
        assert.match(m[3], /\.(ogg|oga|mp3|opus)$/, `${song.id}: audio file type`);
    }
});

test('every recording is public domain and credited', () => {
    for (const song of REC.PD_SONGS.filter(s => s.recording)) {
        assert.ok(['gov', 'old', 'self'].includes(song.recording.license), `${song.id}: license must be gov, old or self`);
        assert.ok(song.recording.performer && song.recording.performer.length > 3, `${song.id}: performer credit`);
        const info = REC.recordingInfo(song);
        assert.ok(info.url.startsWith('https://upload.wikimedia.org/wikipedia/commons/'));
        assert.equal(info.page, 'https://commons.wikimedia.org/wiki/File:' + song.recording.path.split('/').pop());
        assert.ok(/public domain/i.test(info.license));
    }
    assert.equal(REC.recordingInfo({ recording: null }), null);
});

// ---- Each song's usual tempo and play style ----
test('every song starts on a known play style and a playable tempo', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const block = (s, e) => html.slice(html.indexOf(s), html.indexOf(e));
    const c = {};
    vm.createContext(c);
    vm.runInContext(block(START, END) + block('// ---------- Guitar synth', '// ---------- End guitar synth') +
        '\nthis.api = { PD_SONGS, ARPEGGIO_PATTERNS, STRUM_PATTERNS };', c);
    const { PD_SONGS, ARPEGGIO_PATTERNS, STRUM_PATTERNS } = c.api;
    for (const song of PD_SONGS) {
        assert.ok(ARPEGGIO_PATTERNS[song.style] || STRUM_PATTERNS[song.style], `${song.id}: unknown style ${song.style}`);
        assert.ok(Number.isInteger(song.bpm) && song.bpm >= 60 && song.bpm <= 160, `${song.id}: tempo ${song.bpm}`);
        assert.ok(!('arpeggio' in song), `${song.id}: use style, not arpeggio`);
    }
    assert.ok(new Set(PD_SONGS.map(s => s.style)).size >= 4, 'songs use a variety of styles');
});

// ---- Fretboard and bar timeline (layouts) ----
const LAY = (() => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'static', 'index.html'), 'utf8');
    const c = {};
    vm.createContext(c);
    vm.runInContext(html.slice(html.indexOf(START), html.indexOf(END)) + '\nthis.api = { getKeyInfo, fretboardModel, timelineBars };', c);
    return JSON.parse(JSON.stringify({ ok: true })) && c.api;
})();
const plainJ = x => JSON.parse(JSON.stringify(x));

test('chords know their three tones, spelled by the key', () => {
    const g = LAY.getKeyInfo('G').chords;
    assert.deepEqual(plainJ(g[0].tones).map(t => t.name), ['G', 'B', 'D']);
    assert.deepEqual(plainJ(g[1].tones).map(t => t.name), ['A', 'C', 'E']);       // Am
    assert.deepEqual(plainJ(g[6].tones).map(t => t.name), ['F#', 'A', 'C']);      // F#dim
    assert.deepEqual(plainJ(LAY.getKeyInfo('F').chords[3].tones).map(t => t.name), ['Bb', 'D', 'F']);
});

test('fretboard: every chord tone on the neck, with the taught shape marked', () => {
    const G = LAY.getKeyInfo('G').chords[0];                                    // 3 2 0 0 0 3
    const fb = plainJ(LAY.fretboardModel(G, 12));
    assert.ok(fb.every(n => [7, 11, 2].includes(n.pc)));
    const shape = fb.filter(n => n.inShape).map(n => `${n.string}:${n.fret}:${n.name}`);
    assert.deepEqual(shape, ['0:3:G', '1:2:B', '2:0:D', '3:0:G', '4:0:B', '5:3:G']);
    assert.ok(fb.find(n => n.string === 0 && n.fret === 3).isRoot);
    assert.ok(!fb.find(n => n.string === 1 && n.fret === 2).isRoot);
    // each string has the chord's notes at least 3 times in 12 frets
    for (let s = 0; s < 6; s++) assert.ok(fb.filter(n => n.string === s).length >= 3);
    // every played string of every chord in every key lands on a marked shape note
    for (const key of ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Am', 'Em', 'F#m', 'C#m']) {
        LAY.getKeyInfo(key).chords.forEach(ch => {
            const m = plainJ(LAY.fretboardModel(ch, 15));
            ch.frets.forEach((f, s) => { if (f !== null && f <= 15) assert.ok(m.some(n => n.string === s && n.fret === f && n.inShape), `${key} ${ch.name} string ${s}`); });
        });
    }
});

test('timeline: one entry per bar with sections where lines start', () => {
    const chords = LAY.getKeyInfo('G').chords;
    const bars = plainJ(LAY.timelineBars([[0, 0, 4, 0], [3, 0, 4, 0]], chords, ['Verse', 'Chorus']));
    assert.equal(bars.length, 8);
    assert.deepEqual(bars.map(b => b.name).join(' '), 'G G D G C G D G');
    assert.deepEqual(bars.map(b => b.section), ['Verse', '', '', '', 'Chorus', '', '', '']);
    assert.deepEqual([bars[5].row, bars[5].pos, bars[5].bar], [1, 1, 6]);
    assert.equal(bars[2].label, 'V');
});
