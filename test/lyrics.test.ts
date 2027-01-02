import { expect, test } from 'bun:test';
(globalThis as any).window = globalThis;
(globalThis as any).addEventListener ??= () => {};
await import('../mod/nb.js');
await import('../mod/lyrics.js');
const L = (globalThis as any).NB.lyr,
  words = require('../mod/lyrics.cjs');
test('lyrics: lines with times, also repeated ones and times inside a line', () => {
  expect(L.parse('[ar:x]\nno time\n[01:02.50] Two  words\n[00:05.00][00:09.00]again')).toEqual([
    { t: 5, text: 'again' },
    { t: 9, text: 'again' },
    { t: 62.5, text: 'Two words' },
  ]);
  expect(L.parse('[00:01.00] <00:01.00> one <00:01.80> two')[0]).toEqual({ t: 1, text: 'one two', words: [{ t: 1, w: 'one' }, { t: 1.8, w: 'two' }] });
  expect(L.parse('[00:01.00]<00:01.00>one <00:01.80>two <00:02.500>')[0].end).toBe(2.5);
  for (const bad of [undefined, null, '', 5, {}]) expect(L.parse(bad)).toEqual([]);
});
test('lyrics: pieces keep the order, all words and at most six per line', () => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen',
    p = L.pieces(L.parse('[00:01.00]' + text + '\n[00:06.00]next line\n[00:20.00]\n[00:22.00]last'));
  const first = p.filter((x: any) => x.line == 0);
  expect(first.length).toBeLessThanOrEqual(6);
  expect(first.map((x: any) => x.text).join(' ')).toBe(text);
  for (let i = 1; i < p.length; i++) expect(p[i].t).toBeGreaterThan(p[i - 1].t);
  expect(first.at(-1).t).toBeLessThan(6);
  // a short line before a long pause is sung at its own speed and goes before the pause ends
  const next = p.filter((x: any) => x.line == 1);
  expect(next.at(-1).t).toBeLessThan(8);
  expect(next[0].end).toBeLessThan(10);
});
test('lyrics: the title of an upload becomes name and song', () => {
  expect(words.asks('Name - Song (prod. by X) [Official Video]', 'uploader')[0]).toEqual(['Name', 'Song']);
  expect(words.asks('One, Two - Song (feat. Three) [Label Release]', 'uploader')[0]).toEqual(['One', 'Song']);
  expect(words.asks('Song', 'Name')).toEqual([['Name', 'Song']]);
  expect(words.tidy('Song (Remix)')).toBe('Song (Remix)');
});
test('lyrics: only the same recording counts', () => {
  const x = (trackName: string, duration: number, syncedLyrics: any = '[00:01.00]a') => ({ trackName, duration, syncedLyrics });
  expect(words.best([x('Song', 200)], 'Song', 201)).toBe('[00:01.00]a');
  expect(words.best([x('Song', 240)], 'Song', 201)).toBe('');
  expect(words.best([x('Other', 200)], 'Song', 200)).toBe('');
  expect(words.best([x('Song', 200, null)], 'Song', 200)).toBe('');
  expect(words.best([x('Song', 203, 'far'), x('Song', 200, 'near')], 'Song', 200)).toBe('near');
  const by = [{ ...x('Song', 200), artistName: 'Somebody' }];
  expect(words.best(by, 'Song', 200, 'Name')).toBe('');
  expect(words.best(by, 'Song', 200, 'somebody uploader')).toBe('[00:01.00]a');
  for (const bad of [null, {}, [null], [{}]]) expect(words.best(bad, 'Song', 200)).toBe('');
});
test('lyrics: one question per song, a failed one may be asked again', async () => {
  let asked = 0,
    fail = true;
  const net = { fetch: async (u: string) => (asked++, expect(new URL(u).host).toBe('lrclib.net'), { ok: !fail, text: async () => JSON.stringify([{ trackName: 'Song', artistName: 'Name', duration: 100, syncedLyrics: '[00:01.00]a' }]) }) },
    ask = words(net);
  expect(await ask('Song', 'Name', 100)).toEqual({ failed: true });
  fail = false;
  expect(await ask('Song', 'Name', 100)).toEqual({ text: '[00:01.00]a' });
  const n = asked;
  await ask('Song', 'Name', 100);
  expect(asked).toBe(n);
  expect(await ask('', 'Name', 100)).toEqual({ none: true });
  expect(await ask('Song', 'Name', 0)).toEqual({ none: true });
});
const YAML = (words = true, shift = 0) =>
  `version: '1.0'\nmetadata:\n  title: x\nlines:\n` +
  [1000, 4000, 8000].map(s => `- text: 'it''s so far'\n  start_ms: ${s + shift}\n  end_ms: ${s + shift + 2000}\n` + (words ? `  words:\n  - text: 'it''s '\n    start_ms: ${s + shift}\n  - text: 'so '\n    start_ms: ${s + shift + 400}\n  - text: far\n    start_ms: ${s + shift + 1100}\n` : '')).join('') +
  'plain: |-\n  - text: no\n';
test('lyrics: the time of every word is read and used', () => {
  const text = words.wordTimes(YAML());
  expect(text.split('\n')[0]).toBe("[00:01.000]<00:01.000>it's <00:01.400>so <00:02.100>far <00:03.000>");
  const l = L.parse(text);
  expect(l.length).toBe(3);
  expect(l[1].words.map((x: any) => x.t)).toEqual([4, 4.4, 5.1]);
  const p = L.pieces(l);
  expect(p[0].words.map((x: any) => x.t)).toEqual([1, 1.4]);
  expect(p[1]).toMatchObject({ t: 2.1, text: 'far' });
  expect(words.wordTimes(YAML(false))).toBe('');
  for (const bad of [null, '', 'lines:\n- text: [\n', 'x', 7]) expect(words.wordTimes(bad)).toBe('');
  expect(words.wordTimes(YAML().replace('so ', '<script>[x]'))).not.toContain('script>');
});
test('lyrics: of several entries the one most agree with is taken, best with word times', () => {
  const lrc = (s: number) => [1, 4, 8].map(t => `[00:0${t + s}.00]it's so far`).join('\n'),
    x = (s: number, more = {}) => ({ trackName: 'Song', duration: 200, syncedLyrics: lrc(s), ...more });
  expect(words.best([x(1), x(0), x(0)], 'Song', 200)).toBe(lrc(0));
  expect(words.best([x(0), x(0), x(0, { lyricsfile: YAML() })], 'Song', 200)).toContain('<00:01.400>');
  // word times that stand alone against the others are not believed
  expect(words.best([x(0), x(0), x(0), x(1, { lyricsfile: YAML(true, 1000) })], 'Song', 200)).toBe(lrc(0));
});
test('lyrics: every look, movement and place has a name and its settings row', () => {
  expect(Object.keys(L.LOOK).length).toBeGreaterThanOrEqual(12);
  for (const x of Object.values(L.LOOK) as any[]) for (const c of ['top', 'low', 'edge', 'fresh']) expect(x[c].length).toBe(3);
  expect(L.rows().map((r: any) => r.k)).toEqual(['nbLyr', 'nbLyrE', 'nbLyrC', 'nbLyrN', 'nbLyrF', 'nbLyrK', 'nbLyrB', 'nbLyrM', 'nbLyrP', 'nbLyrD', 'nbLyrS', 'nbLyrT']);
});
test('Spotify: the position is exact and the way of the message is added', () => {
  const { news } = require('../mod/spotify.cjs');
  const y = news(JSON.stringify({ title: 'a', artist: 'b', pos: 10.25, dur: 100, paused: false, at: Date.now() - 500 }), {});
  expect(y.pos).toBeGreaterThan(10.7);
  expect(y.pos).toBeLessThan(10.9);
  expect(news(JSON.stringify({ title: 'a', pos: 10.25, paused: true, at: Date.now() - 500 }), {}).pos).toBe(10.25);
});
test('the words that go into the modded window are checked', () => {
  const S = require('../mod/song.cjs');
  expect(S.words({ title: 'a', artist: 'b', text: '[00:01.00]x', state: 'there', more: 1 })).toEqual({ title: 'a', artist: 'b', state: 'there', text: '[00:01.00]x' });
  expect(S.words({ title: 'a', text: 5, state: 'evil' })).toEqual({ title: 'a', artist: '', state: 'off', text: '' });
  expect(S.words(null)).toEqual({ title: '', artist: '', state: 'off', text: '' });
});
test('only an F key can close the F8 window besides F8', () => {
  const S = require('../mod/song.cjs');
  expect(['F9', 'F12', 'KeyW', 'F13', '', null, {}, 'F1x'].map(S.fkey)).toEqual(['F9', 'F12', 'F8', 'F8', 'F8', 'F8', 'F8', 'F8']);
});
test('the second source: syllables become words, translations and voices behind are left out', () => {
  const { parse } = require('../mod/amll.cjs');
  const p = '<tt><body dur="01:10.500"><div><p begin="00:05.000" end="00:07.000"><span begin="00:05.000" end="00:05.400">he</span><span begin="00:05.400" end="00:05.900">llo</span> <span begin="6.000" end="6.500">rock &amp; roll</span><span ttm:role="x-bg"><span begin="00:06.600" end="00:06.900">(behind)</span></span><span ttm:role="x-translation" xml:lang="de">nein</span></p></div></body></tt>';
  expect(parse(p)).toEqual({ text: '[00:05.000]<00:05.000>hello <00:06.000>rock & roll <00:06.500>', dur: 70.5 });
  for (const bad of ['', null, '<p >x</p>', '<p begin="1">']) expect(parse(bad).text).toBe('');
});
test('the second source is taken when the first has no words or only lines, never against its times', async () => {
  const at = [5, 15, 25, 35, 45, 55],
    ttml = '<body dur="1:30">' + at.map(t => `<p begin="${t}" end="${t + 2}"><span begin="${t}" end="${t + 1}">hand</span></p>`).join('') + '</body>',
    index = JSON.stringify({ metadata: [['musicName', ['Song']], ['artists', ['Name']]], rawLyricFile: 'a-1.ttml' }),
    ask = (lrc: any, down = false) =>
      words({
        fetch: async (u: string) => {
          const h = new URL(u);
          if (h.host == 'lrclib.net') return { ok: true, text: async () => JSON.stringify(lrc ? [{ trackName: 'Song', artistName: 'Name', duration: 100, syncedLyrics: lrc }] : []) };
          expect(h.host).toBe('raw.githubusercontent.com');
          if (down) throw Error('down');
          return { ok: true, text: async () => (u.endsWith('.jsonl') ? index : ttml) };
        },
      }),
    lines = (off: number) => at.map(t => `[00:${String(t + off).padStart(2, '0')}.00]line`).join('\n');
  expect((await ask('')('Song', 'Name', 100)).text).toContain('hand');
  expect((await ask(lines(0))('Song', 'Name', 100)).text).toContain('hand');
  expect((await ask(lines(4))('Song', 'Name', 100)).text).toContain('line');
  expect((await ask(lines(0), true)('Song', 'Name', 100)).text).toContain('line');
  expect(await ask('')('Song', 'Somebody', 100)).toEqual({ none: true });
  expect(await ask('')('Song', 'Name', 200)).toEqual({ none: true });
}, 20000);
test('lyrics: better times while a song plays neither repeat a line nor lose one', () => {
  const song = (b: number[]) => L.pieces(L.parse(b.map((t, i) => `[00:${t.toFixed(2).padStart(5, '0')}]line number ${i} here`).join('\n'))),
    old = song([10, 14, 18, 22]),
    at = old.findIndex((x: any) => x.line == 2); // line 1 was just shown
  // it was told too early: it must not come again
  let n = song([10, 16, 20, 24]);
  expect(n[L.goOn(old, at, n, 15, 0.12)].line).toBe(2);
  // the next one is already being sung: it comes at once
  n = song([10, 13, 15.5, 20]);
  expect(n[L.goOn(old, at, n, 16, 0.12)].line).toBe(2);
  // nothing was shown yet, or everything
  expect(L.goOn([], 0, n, 12, 0.12)).toBe(n.findIndex((x: any) => x.line == 1));
  expect(L.goOn(old, old.length, n, 40, 0.12)).toBe(n.length);
});
