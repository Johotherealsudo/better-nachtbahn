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
  for (const bad of [undefined, null, '', 5, {}]) expect(L.parse(bad)).toEqual([]);
});
test('lyrics: pieces keep the order, all words and at most six per line', () => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen',
    p = L.pieces(L.parse('[00:01.00]' + text + '\n[00:06.00]next line\n[00:20.00]\n[00:22.00]last'));
  const first = p.filter((x: any) => x.line == 0);
  expect(first.length).toBeLessThanOrEqual(6);
  expect(first.map((x: any) => x.text).join(' ')).toBe(text.toUpperCase());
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
