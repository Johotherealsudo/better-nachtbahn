import { expect, mock, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
// the window of the model, without a model: it answers with what the test lets it hear
let heard: any[] = [],
  asked: string[] = [];
class Win {
  webContents = { on() {}, setWindowOpenHandler() {}, getOSProcessId: () => process.pid, executeJavaScript: async (c: string) => (asked.push(c), c.includes('ready') ? 'ok' : heard) };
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
  for (const [f, , size] of make.FILES) {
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
test('listening: switched off, or with the Spotify app, no sound is asked for', async () => {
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
