import { expect, mock, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
// the window of the model, without a model: it answers with what the test lets it hear
let slow = 0;
let heard: any[] = [],
  asked: string[] = [];
const sounds_ = new Map<any, any[]>();
class Win {
  webContents = { on() {}, setWindowOpenHandler() {}, getOSProcessId: () => process.pid, executeJavaScript: async (c: string) => (asked.push(c), c.includes('window.ready') ? 'ok' : c.includes('window.tongue') ? 'de' : c.includes('window.hear') ? (slow && (await Bun.sleep(slow)), sounds_.get(/"(\w+)"/.exec(c)?.[1]) || heard) : heard) };
  // what each piece of sound holds, by its name
  on() {}
  loadURL = async () => {};
  isDestroyed = () => false;
  destroy() {}
}
const ses = { protocol: { isProtocolHandled: () => true, handle() {} }, webRequest: { onBeforeRequest() {} }, setPermissionRequestHandler() {} };
mock.module('electron', () => ({ BrowserWindow: Win, session: { fromPartition: () => ses } }));
const F = require('../mod/follow.cjs'),
  X = require('../mod/lyrics.cjs'),
  make = require('../mod/listen.cjs');
// 30 lines of four words that are all different, a line every 5 s
const word = (n: number) => {
    let x = n * 7919 + 13,
      w = '';
    for (let k = 0; k < 4; k++) {
      x = (x * 48271) % 2147483647;
      w += 'bdfgklmnprstvz'[x % 14] + 'aeiou'[(x >> 8) % 5];
    }
    return w;
  },
  lines = Array.from({ length: 30 }, (_, i) => ({ t: 10 + i * 5, w: [0, 1, 2, 3].map(j => word(i * 4 + j)) })),
  stamp = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`,
  text = lines.map(l => `[${stamp(l.t)}]` + l.w.map((w, j) => `<${stamp(l.t + j)}>${w}`).join(' ')).join('\n'),
  sung = lines.flatMap(l => l.w.map((w, j) => ({ w, t: l.t + j }))),
  window_ = (to: number, at: (t: number) => number) => sung.map(x => [x.w, at(x.t) + F.LATE] as [string, number]).filter(x => x[1] > to - 12 && x[1] < to),
  play = (f: any, at: (t: number) => number, end: number) => {
    for (let to = 12; to < end; to += 4) f.hear(to - 12, to, window_(to, at));
  },
  first = (t: string) => t.split('\n').map(l => /^\[(\d+):([\d.]+)\]/.exec(l)!).map(m => +m[1] * 60 + +m[2]);
test('listening: a faster and a slower version are followed, also when nobody says how fast', () => {
  for (const [rate, known] of [[0.8, 1], [1.2, 1], [0.8, 0.82], [1.15, 1.17]]) {
    const f = F.follow(F.words(text), { rate: known, sure: known != 1 });
    play(f, t => t * rate + 1, 160 * rate);
    const got = first(F.retime(text, f.whole()));
    expect(got.length).toBe(30);
    got.forEach((t, i) => expect(Math.abs(t - (lines[i].t * rate + 1))).toBeLessThan(0.5));
  }
});
test('listening: music put in the middle moves only what comes after it', () => {
  const at = (t: number) => (t < 80 ? t : t + 25),
    f = F.follow(F.words(text), {});
  play(f, at, 190);
  const got = first(F.retime(text, f.whole()));
  const right = lines.filter(l => got.some(t => Math.abs(t - at(l.t)) < 0.6)).length;
  expect(right).toBeGreaterThanOrEqual(28);
});
test('listening: other words change nothing', () => {
  const f = F.follow(F.words(text), {});
  for (let to = 12; to < 90; to += 4) expect(f.hear(to - 12, to, [['something', to - 9], ['quite', to - 8], ['different', to - 7], ['here', to - 6]])).toBe(false);
});
test('listening: words without times get them from what was heard, and only when most was found', () => {
  const bare = lines.map(l => l.w.join(' ')).join('\n'),
    all = [];
  for (let to = 12; to < 172; to += 4) all.push({ from: to - 12, to, words: window_(to, t => t) });
  const got = first(F.learn(bare, all));
  expect(got.length).toBe(30);
  got.forEach((t, i) => expect(Math.abs(t - lines[i].t)).toBeLessThan(0.5));
  expect(F.learn(bare, all.slice(0, 8))).toBe('');
});
test('a remix is asked for under the name of its song', () => {
  for (const [t, name, kind] of [
    ['Song (sped up)', 'Song', 'fast'],
    ['Name - Song - Sped Up', 'Name - Song', 'fast'],
    ['Song slowed + reverb', 'Song', 'slow'],
    ['Name - Song (Somebody Remix)', 'Name - Song', 'mix'],
    ['Name - Song [Hardstyle]', 'Name - Song', 'mix'],
    ['Song', 'Song', ''],
  ])
    expect(X.origin(t)).toEqual({ name, kind });
});
const ready = () => {
  const dir = mkdtempSync(join(tmpdir(), 'nb-ears-'));
  for (const [f, , size] of make.LEVELS.flatMap((l: any) => l.files)) {
    const p = join(dir, 'nb-listen', f);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, '');
    require('fs').truncateSync(p, size);
  }
  return dir;
};
const song = { title: 'Song (sped up)', artist: 'x', dur: 130, paused: false, from: 'sc' };
const run = async (dir: string, answer: any, at: (t: number) => number, end: number, s: any = song, stride = (to: number) => 4) => {
  let to = 12,
    sounds = 0;
  const said: any[] = [],
    l = make({ net: {}, dir, ask: async () => answer, tell: (x: any) => x && said.push(x), sound: async (c: string) => (c.includes('sound') ? (sounds++, { from: to - 12, to, loud: 0.2, sound: 'AAAA' }) : null) });
  l.on(true);
  l.song(s);
  await Bun.sleep(5);
  for (; to < end; to += stride(to)) {
    l.song({ ...s, pos: to });
    heard = window_(to, at).map(([w, t]) => [w, t - (to - 12)]); // the model counts from the start of its window
    await l.step();
    await l.step(); // every second one is left out when it fits for a while
  }
  const r = { said, at: l.at(), sounds };
  l.on(false);
  l.close();
  if ((globalThis as any).__earErr) throw Error((globalThis as any).__earErr);
  return r;
};
test('listening: a remix is found out once and is right from the first second the next time', async () => {
  const dir = ready(),
    at = (t: number) => t * 0.8 + 2,
    a = await run(dir, { base: text, rate: 1, sure: false }, at, 130);
  expect(a.said.find(x => x.state == 'remix')).toBeTruthy();
  const b = await run(dir, { base: text, rate: 1, sure: false }, at, 12),
    t = b.said.at(-1);
  expect(t.state).toBe('there');
  expect(b.sounds).toBe(0);
  first(t.text).forEach((x, i) => expect(Math.abs(x - at(lines[i].t))).toBeLessThan(0.5));
  // no words of the song and no sound are noted
  const note = readFileSync(join(dir, 'nb-listen', 'songs.json'), 'utf8');
  expect(note.includes(lines[3].w[0])).toBe(false);
});
test('listening: the pauses between two looks do not keep the times from being noted, a jump of the player does', async () => {
  for (const [far, kept] of [[16, true], [60, false]] as [number, boolean][]) {
    const dir = ready();
    await run(dir, { base: text, rate: 1, sure: false }, t => t * 0.8 + 2, 130, song, to => (to > 40 ? far : 4));
    expect(require('fs').existsSync(join(dir, 'nb-listen', 'songs.json'))).toBe(kept);
  }
});
test('listening: of several songs with one name the one that is heard is taken', async () => {
  const other = text.replace(/>[a-z]+/g, '>other'),
    r = await run(ready(), { guesses: [{ base: other, rate: 1 }, { base: text, rate: 1 }] }, t => t, 60);
  expect(r.said.at(-1).state).toBe('there');
  expect(r.said.at(-1).text.includes(lines[0].w[0])).toBe(true);
});
test('listening: right times stay as they are, clearly wrong ones are moved', async () => {
  const good = await run(ready(), { text }, t => t + 0.5, 70);
  expect(good.said.every(x => !x.text || x.text == text)).toBe(true);
  expect(good.at.full).toBe(true);
  const bad = await run(ready(), { text }, t => t + 4, 70);
  expect(Math.abs(first(bad.said.at(-1).text)[0] - 14)).toBeLessThan(0.5);
});
test('listening: switched off, or with the Spotify app, no sound of SoundCloud is asked for', async () => {
  const r = await run(ready(), { text }, t => t, 40, { ...song, from: 'sp' });
  expect(r.sounds).toBe(0);
  let sounds = 0;
  const l = make({ net: {}, dir: ready(), ask: async () => ({ text }), tell() {}, sound: async () => sounds++ });
  l.song(song);
  await Bun.sleep(2);
  await l.step();
  expect(sounds).toBe(0);
  l.close();
});
test('listening: the model gives its memory back when there is nothing to hear', async () => {
  let closed = 0;
  const was = Win.prototype.destroy,
    clock = Date.now;
  Win.prototype.destroy = () => void closed++;
  let to = 12;
  const l = make({ net: {}, dir: ready(), ask: async () => ({ text }), tell() {}, sound: async () => ({ from: to - 12, to, loud: 0.2, sound: 'AAAA' }) });
  l.on(true);
  l.song(song);
  await Bun.sleep(5);
  heard = [];
  await l.step();
  l.song({ ...song, paused: true });
  await l.step();
  expect(closed).toBe(0);
  Date.now = () => clock() + 61000;
  await l.step();
  Date.now = clock;
  expect(closed).toBe(1);
  l.close();
  Win.prototype.destroy = was;
});
test('listening: a file that is not the tested one is thrown away', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nb-ears-')),
    net = { fetch: async () => new Response(new Uint8Array(528524)) },
    l = make({ net, dir, ask: async () => ({}), tell() {}, sound: async () => null });
  l.on(true);
  for (let i = 0; i < 100 && l.ear() != 'failed'; i++) await Bun.sleep(10);
  expect(l.ear()).toBe('failed');
  expect(require('fs').existsSync(join(dir, 'nb-listen', 'transformers.js'))).toBe(false);
  l.close();
});
// a song without words online, played from its start; the model hears everything
const sing = async (dir: string, answer: any, end = 168, id = 'strong', from = 'sc', after: any = null) => {
  const s = { title: 'Nowhere', artist: 'x', dur: 170, paused: false, from },
    said: any[] = [],
    asks: number[] = [],
    hears = (n: number, to: number) => {
      const from = Math.max(0, to - n);
      asks.push(n);
      const name = 'A' + sounds_.size;
      sounds_.set(name, sung.map(x => [x.w, x.t + F.LATE - from]).filter(x => (x[1] as number) > 0 && (x[1] as number) < to - from));
      return { from, to, loud: 0.2, sound: name };
    };
  let to = 0;
  const l = make({
    net: {},
    dir,
    ask: async () => answer,
    tell: (x: any) => x && said.push(x),
    sound: async (c: string) => (c.includes('sound') ? hears(+/,(\d+)\*R\)/.exec(c)![1], to) : null),
    far: { song() {}, listen: (n: number) => hears(n, to) },
  });
  l.use(id);
  l.on(true);
  for (to = 8; to <= end; to += 4) {
    l.song({ ...s, pos: to });
    await Bun.sleep(1);
    after ? void l.step() : await l.step();
  }
  const at = l.at();
  if (after) {
    await Bun.sleep(5);
    l.song(after);
    await Bun.sleep(600);
  }
  l.close();
  if ((globalThis as any).__earErr) throw Error((globalThis as any).__earErr);
  return { said, at, asks };
};
test('listening: a song without words online is written down by the better models and has them the next time', async () => {
  for (const [id, from] of [['strong', 'sc'], ['max', 'sc'], ['strong', 'sp']]) {
    const dir = ready(),
      a = await sing(dir, { none: true }, 168, id, from);
    expect(a.said.some(x => x.state == 'write')).toBe(true);
    expect(a.at.hole).toBeFalsy();
    const b = await sing(dir, { none: true }, 8, id, from),
      x = b.said.at(-1);
    expect(x.state).toBe('there');
    const got = F.words(x.text);
    expect(got.length).toBeGreaterThan(sung.length * 0.95);
    for (const g of got) expect(sung.some(k => F.plain(k.w) == F.plain(g.w) && Math.abs(k.t - g.t) < 0.1)).toBe(true);
  }
});
test('listening: a slow model finishes a song that is already over, and nothing is lost', async () => {
  const dir = ready();
  slow = 25;
  await sing(dir, { none: true }, 168, 'max', 'sc', { title: 'Next', artist: 'y', dur: 90, paused: false, from: 'sc', pos: 1 });
  slow = 0;
  const x = (await sing(dir, { none: true }, 8, 'max')).said.at(-1);
  expect(x.state).toBe('there');
  expect(F.words(x.text).length).toBeGreaterThan(sung.length * 0.95);
});
test('listening: another song with the same name is not taken, its words are written down instead', async () => {
  const other = text.replace(/>[a-z]+/g, '>other'),
    dir = ready();
  await sing(dir, { guesses: [{ base: other, rate: 1 }] });
  const x = (await sing(dir, { guesses: [{ base: other, rate: 1 }] }, 8)).said.at(-1);
  expect(x.state).toBe('there');
  expect(x.text).toContain(lines[3].w[0]);
});
test('listening: the small models write nothing down, and a song heard only in part is not noted', async () => {
  expect((await sing(ready(), { none: true }, 168, 'normal')).said.at(-1).state).toBe('none');
  const dir = ready();
  await sing(dir, { none: true }, 20);
  expect(require('fs').existsSync(join(dir, 'nb-listen', 'songs.json'))).toBe(false);
});
test('writing down: a model that lost its way, and what it says about music without words, are left out', () => {
  const w = (s: string, t: number) => s.split(' ').map((x, i) => [x, t + i * 0.4]),
    real = Array.from({ length: 24 }, (_, i) => word(i)).join(' ');
  const t = F.write([{ from: 0, to: 12, words: w(real, 1) }, { from: 12, to: 24, words: w(Array(20).fill('la').join(' '), 13) }, { from: 24, to: 36, words: w('Thank you for watching', 26) }]);
  expect(t).toContain(word(3));
  expect(t).not.toContain('watching');
  expect(t.split('la<').length + (t.match(/>la\b/g) || []).length).toBeLessThan(12);
  expect(F.write([{ from: 0, to: 12, words: w('only a few words', 1) }])).toBe('');
});
test('the models: picked, kept and taken away again, without touching what the others need', () => {
  const dir = ready(),
    mk = () => make({ net: {}, dir, ask: async () => ({}), tell() {}, sound: async () => null }),
    l = mk();
  expect(l.models().list.map((x: any) => x.picked)).toEqual([false, true, false, false]);
  l.use('max');
  l.use('nonsense');
  expect(mk().models().list[3].picked).toBe(true);
  l.drop('light');
  expect(l.models().list.map((x: any) => x.there)).toEqual([false, true, true, true]);
  for (const x of make.LEVELS) for (const [, url, size, hash] of x.files) {
    expect(url).toMatch(/^https:\/\/(huggingface\.co\/onnx-community\/[\w.-]+\/resolve\/[0-9a-f]{40}|cdn\.jsdelivr\.net\/npm\/[@\w/.-]+@\d)/);
    expect(size).toBeGreaterThan(100);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  }
});
test('the Spotify app: the sound gets its place in the song, a pause or a jump begins anew', () => {
  const h = require('../mod/hear.cjs')(),
    piece = (ms: number, v = 900) => h.take(ms + ' ' + Buffer.from(new Int16Array(8000).fill(v).buffer).toString('base64')),
    T = 1700000000,
    s = { title: 'a', artist: 'b', dur: 200, paused: false };
  for (let i = 0; i < 20; i++) {
    if (i % 2 == 0) h.song({ ...s, pos: 50 + i / 2 }, T + i / 2);
    piece((T + (i + 1) / 2) * 1000);
  }
  let x = h.listen(8);
  expect(Math.abs(x.to - 60)).toBeLessThan(0.01);
  expect(Math.abs(x.from - 52)).toBeLessThan(0.01);
  expect(Buffer.from(x.sound, 'base64').length).toBe(8 * 32000);
  h.take('nonsense');
  h.song({ ...s, pos: 120 }, T + 10);
  expect(h.listen(8)).toBe(null);
  for (let i = 20; i < 40; i++) piece((T + (i + 1) / 2) * 1000, 0);
  expect(h.listen(8).loud).toBe(0);
  h.song({ ...s, pos: 130, paused: true }, T + 20);
  expect(h.listen(8)).toBe(null);
  h.song(null);
  expect(h.at().child).toBe(false);
});
test('words without times: every word gets the time it is heard at, unheard ones lie between their neighbours', () => {
  const L = Array.from({ length: 10 }, (_, n) => Array.from({ length: 5 }, (_, i) => word(n * 5 + i))),
    at = (n: number, i: number) => 10 + n * 4 + i * 0.5,
    all = [0, 1].map(k => ({
      from: k * 25,
      to: k * 25 + 30,
      // every seventh word and the whole sixth line are not heard
      words: L.flatMap((l, n) => l.map((w, i) => [w, at(n, i) + F.LATE, n * 5 + i] as any)).filter(([, t, x]) => t >= k * 25 && t < k * 25 + 30 && x % 7 != 3 && (x / 5 | 0) != 5).map(([w, t]) => [w, t]),
    })),
    got = F.words(F.learn(L.map(l => l.join(' ')).join('\n'), all));
  expect(got.length).toBe(50);
  got.forEach((g: any, x: number) => {
    const n = (x / 5) | 0;
    expect(F.plain(g.w)).toBe(F.plain(L[n][x % 5]));
    if (n != 5) expect(Math.abs(g.t - at(n, x % 5))).toBeLessThan(0.15);
    else expect(g.t > at(4, 4) && g.t < at(6, 0)).toBe(true);
    if (x) expect(g.t).toBeGreaterThanOrEqual(got[x - 1].t);
  });
  expect(F.learn(L.map(l => l.map(() => 'different').join(' ')).join('\n'), all)).toBe('');
});
test('the search: an artist written with or without a gap, and words of another length only without times', async () => {
  const lrc = Array.from({ length: 20 }, (_, i) => `[00:${10 + i}.00]line number ${i} of it`).join('\n'),
    bare = 'these are the words of it, one after the other, '.repeat(4),
    mk = (list: any[]) =>
      require('../mod/lyrics.cjs')(
        {
          fetch: async (u: string) => {
            const q = new URL(u).searchParams,
              by = q.get('artist_name')?.toLowerCase();
            const body = u.includes('lrclib') ? list.filter(x => !by || x.artistName.toLowerCase() == by).filter(x => !q.get('q') || (x.artistName + ' ' + x.trackName).toLowerCase() == q.get('q')!.toLowerCase()) : '';
            return { ok: true, status: 200, text: async () => (body ? JSON.stringify(body) : '') };
          },
        },
        mkdtempSync(join(tmpdir(), 'nb-'))
      );
  const one = { artistName: 'Mononame', trackName: 'Red Car', duration: 165, syncedLyrics: lrc, plainLyrics: bare },
    two = { ...one, artistName: 'Mono Name' };
  expect((await mk([one])('Red Car', 'Mono Name', 165)).text).toBe(lrc);
  expect((await mk([two])('Red Car', 'Mononame', 165)).text).toBe(lrc);
  // some seconds shorter on Spotify: shown at once. Much shorter, or a remix, is not
  const cut = await mk([one])('Red Car', 'Mononame', 160);
  expect([cut.base, cut.rate, cut.sure]).toEqual([lrc, 1, true]);
  expect((await mk([one])('Red Car', 'Mononame', 100)).sure).toBeFalsy();
  expect((await mk([one])('Red Car (Remix)', 'Mononame', 160)).sure).toBeFalsy();
  expect((await mk([{ ...one, artistName: 'Somebody' }])('Red Car', 'Mono Name', 165)).text).toBeUndefined();
  expect((await mk([{ ...one, duration: 120, syncedLyrics: null }])('Red Car', 'Mono Name', 165)).plain).toBe(bare);
});
test('listening: the same song started again has the words that were written down, also when it was left early', async () => {
  for (const end of [168, 60]) {
    const said: any[] = [],
      s = { title: 'Again', artist: 'x', dur: 170, paused: false, from: 'sc' };
    let to = 0;
    const l = make({
      net: {},
      dir: ready(),
      ask: async () => ({ none: true }),
      tell: (x: any) => x && said.push(x),
      sound: async (c: string) => {
        const n = +(/,(\d+)\*R\)/.exec(c)?.[1] || 0),
          from = Math.max(0, to - n),
          name = 'A' + sounds_.size;
        if (!n) return null;
        sounds_.set(name, sung.map(x => [x.w, x.t + F.LATE - from]).filter(x => (x[1] as number) > 0 && (x[1] as number) < to - from));
        return { from, to, loud: 0.2, sound: name };
      },
    });
    l.use('strong');
    l.on(true);
    for (to = 8; to <= end; to += 4) {
      l.song({ ...s, pos: to });
      await Bun.sleep(1);
      await l.step();
    }
    expect(said.at(-1).text).toBe('');
    l.song({ ...s, pos: 0.5 });
    await Bun.sleep(5);
    expect(said.at(-1).state).toBe('there');
    expect(F.words(said.at(-1).text).length).toBeGreaterThan(sung.filter(x => x.t < end - 20).length * 0.9);
    l.close();
  }
});
test('words the player pasted: cleaned, laid on what was written down, and forgotten again', async () => {
  const dir = ready(),
    bare = lines.map(l => l.w.join(' ')).join('\n'),
    page = '12 Contributors\nNowhere Lyrics\n[Verse 1]\n' + bare + '\nYou might also like\n5Embed';
  expect(F.clean(page)).toBe(bare);
  await sing(dir, { none: true });
  const said: any[] = [],
    s = { title: 'Nowhere', artist: 'x', dur: 170, paused: false, from: 'sc', pos: 1 },
    l = make({ net: {}, dir, ask: async () => ({ none: true }), tell: (x: any) => x && said.push(x), sound: async () => null });
  l.use('strong');
  l.on(true);
  expect(l.give(page)).toBe(false);
  l.song(s);
  expect(l.give('too short')).toBe(false);
  expect(l.give(page)).toBe(true);
  l.song(s);
  await Bun.sleep(5);
  const got = F.words(said.at(-1).text);
  expect(said.at(-1).state).toBe('there');
  expect(got.length).toBe(sung.length);
  got.forEach((g: any, i: number) => expect(Math.abs(g.t - sung[i].t)).toBeLessThan(0.5));
  expect(l.its().text).toBe(bare);
  l.give('');
  l.song(s);
  await Bun.sleep(5);
  expect(l.its().text).toBe('');
  l.close();
});
test('words without times: a song that starts again at once still gets them from a slow model', async () => {
  const dir = ready(),
    bare = lines.map(l => l.w.join(' ')).join('\n'),
    said = (await (async () => {
      slow = 25;
      const r = await sing(dir, { none: true, plain: bare }, 168, 'max', 'sc', { title: 'Nowhere', artist: 'x', dur: 170, paused: false, from: 'sc', pos: 0.5 });
      slow = 0;
      return r;
    })()).said;
  expect(said.at(-1).state).toBe('there');
  expect(F.words(said.at(-1).text).length).toBeGreaterThan(sung.length * 0.95);
});
test('the third source: asked only when the others have nothing, and only the right song counts', async () => {
  const words = (n: number) => Array.from({ length: 4 }, (_, i) => ({ text: 'w' + n + i, start: n * 3000 + i * 500, end: n * 3000 + i * 500 + 400 })),
    answer = (x: any = {}) => ({ track: { title: 'Red Car', artist: 'Mononame', duration: 165, ...x }, meta: { level: 'word' }, lines: Array.from({ length: 9 }, (_, n) => ({ text: words(n).map(w => w.text).join(' '), start: n * 3000, words: words(n) })) });
  let asked = 0;
  const mk = (body: any, status = 200, has: any[] = []) =>
    require('../mod/lyrics.cjs')(
      {
        fetch: async (u: string) => {
          if (u.includes('lrcmux')) return asked++, { ok: status == 200, status, headers: new Headers(), text: async () => JSON.stringify(body) };
          return { ok: true, status: 200, text: async () => (u.includes('lrclib') ? JSON.stringify(has) : '') };
        },
      },
      mkdtempSync(join(tmpdir(), 'nb-'))
    );
  const one = await mk(answer())('Red Car', 'Mononame', 165);
  expect(F.words(one.text).length).toBe(36);
  expect(F.words(one.text)[5].t).toBeCloseTo(3.5, 2);
  expect((await mk(answer({ duration: 172 }))('Red Car', 'Mononame', 165)).sure).toBe(true);
  expect((await mk(answer({ artist: 'Somebody' }))('Red Car', 'Mononame', 165)).text).toBeUndefined();
  expect((await mk(answer({ title: 'Blue Car' }))('Red Car', 'Mononame', 165)).text).toBeUndefined();
  const bare = answer();
  bare.lines.forEach((l: any) => (delete l.start, (l.words = null)));
  expect((await mk(bare)('Red Car', 'Mononame', 165)).plain.split('\n').length).toBe(9);
  asked = 0;
  const busy = mk({}, 429);
  await busy('Red Car', 'Mononame', 165);
  expect((await busy('Blue Car', 'Mononame', 165)).none).toBe(true);
  expect(asked).toBe(1);
  asked = 0;
  const lrc = Array.from({ length: 20 }, (_, i) => `[00:${10 + i}.00]line number ${i} of it`).join('\n');
  await mk(answer(), 200, [{ artistName: 'Mononame', trackName: 'Red Car', duration: 165, syncedLyrics: lrc }])('Red Car', 'Mononame', 165);
  expect(asked).toBe(0);
});
test('words without times: the next lines are told ahead while the song plays for the first time', () => {
  const own = (i: number) => String.fromCharCode(97 + i).repeat(3), // no two lines sound alike
    line = (i: number) => `n${i} under ${own(i)}ing lights ${own(i)}ow`,
    text = Array.from({ length: 20 }, (_, i) => (i == 8 ? '\n' : '') + line(i)).join('\n'),
    start = (i: number) => 10 + i * 4 + (i > 7 ? 9 : 0),
    sung = (from: number, to: number) => ({ from, to, words: Array.from({ length: 20 }, (_, i) => line(i).split(' ').map((w, k) => [w, start(i) + k * 0.5 + F.LATE])).flat().filter((w: any) => w[1] > from && w[1] < to) }),
    told = (to: number) => new Map(F.ahead(text, [sung(0, 12), sung(Math.max(0, to - 20), to)], to, 130).split('\n').filter(Boolean).map((l: string) => [+/>n(\d+)/.exec(l)![1], +l.slice(1, 3) * 60 + +l.slice(4, 10)]));
  const a = told(23);
  for (const i of [0, 1, 2, 3, 4, 5]) expect(Math.abs((a.get(i) as number) - start(i))).toBeLessThan(0.4);
  // in a long pause no line is claimed
  expect(told(50).has(8)).toBe(false);
  // after it goes on
  const b = told(62);
  for (const i of [9, 10, 11]) expect(Math.abs((b.get(i) as number) - start(i))).toBeLessThan(0.4);
  expect(F.ahead(text, [{ from: 0, to: 20, words: [['something', 3], ['else', 4]] }], 20)).toBe('');
});
test('SoundCloud: what the player has loaded is heard ahead, so a song nobody has words for has them in the first play', async () => {
  const said: any[] = [],
    s = { title: 'Ahead', artist: 'x', dur: 170, paused: false, from: 'sc' };
  let pos = 0,
    live = 0;
  const l = make({
    net: {},
    dir: ready(),
    ask: async () => ({ none: true }),
    tell: (x: any) => x && said.push([pos, x]),
    sound: async (c: string) => {
      if (!c.includes('early:true')) return live++, null;
      const from = Math.max(0, +/>([\d.]+)\+\.5/.exec(c)![1]),
        to = Math.min(170, Math.floor(pos / 10) * 10 + 20, from + 28),
        name = 'E' + sounds_.size;
      if (to <= from) return null;
      sounds_.set(name, sung.map(x => [x.w, x.t + F.LATE - from]).filter(x => (x[1] as number) > 0 && (x[1] as number) < to - from));
      return { early: true, from, to, loud: 0.2, pcm: name };
    },
  });
  l.use('strong');
  l.on(true);
  for (pos = 0.5; pos < 168; pos += 4) {
    l.song({ ...s, pos });
    await Bun.sleep(1);
    await l.step();
  }
  // every word after the first seconds was told before it was sung, at its right time
  let good = 0;
  const late = sung.filter(k => k.t > 12 && k.t < 160);
  for (const k of late) good += +said.filter(([at]) => at <= k.t).slice(-1).some(([, x]) => F.words(x.text).some((w: any) => F.plain(w.w) == F.plain(k.w) && Math.abs(w.t - k.t) < 0.1));
  expect(good / late.length).toBeGreaterThan(0.95);
  expect(l.at().hole).toBeFalsy();
  expect(live).toBe(0);
  l.close();
});
