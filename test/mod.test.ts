import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'fs';
const { patch, PATCHES } = require('../mod/patches.cjs');
(globalThis as any).window = globalThis;
(globalThis as any).addEventListener ??= () => {};
await import('../mod/nb.js');
await import('../mod/ride.js');
await import('../mod/cam.js');
await import('../mod/wear.js');
await import('../mod/figure.js');
await import('../mod/green.js');
await import('../mod/presets.js');
await import('../mod/replay.js');
const NB = (globalThis as any).NB,
  hosts = require('../mod/hosts.cjs'),
  k = (x: number) => x / 3.6;
test('anchor missing or doubled stops the build', () => {
  const p = [{ area: 'view', why: 'x', find: 'ab', put: 'c' }];
  expect(() => patch('zz', p)).toThrow();
  expect(() => patch('abab', p)).toThrow();
  expect(patch('ab$&', p)).toBe('c$&');
});
test('fov starts at 100 km/h', () => {
  NB.S.power = 1;
  expect(NB.fovAt(k(100))).toBe(0);
  expect(NB.fovAt(k(60))).toBe(0);
});
test('fov full at 300 km/h', () => {
  NB.S.power = 1;
  expect(NB.fovAt(k(300))).toBeCloseTo(12);
  expect(NB.fovAt(k(400))).toBeCloseTo(12);
});
test('neutral at 0 %', () => {
  NB.S.power = 0;
  for (let v = 0; v < 120; v += 7) {
    expect(NB.fovAt(v)).toBe(0);
    expect(NB.blur(v)).toBe(1);
    expect(NB.blurCap(v)).toBe(2);
    expect(NB.edgeAt(v)).toBe(0.13);
    expect(NB.wind(v)).toBe(1);
    for (const a of [0, 1, 2]) expect(Math.abs(NB.shake(3.3, v, a))).toBe(0);
  }
  NB.S.power = 1;
});
test('ride cam: off changes nothing, on fades in, every slider has its part', () => {
  const rd = NB.rd,
    all = () => [
      rd.fov(),
      rd.up(),
      rd.back(),
      rd.look(),
      rd.lean(),
      rd.deep(),
      rd.blur(k(200)),
      Math.abs(rd.shake(1.234, k(200), 0)),
      rd.lens.value,
      rd.maxV.value - 0.13,
    ];
  NB.G = { nbRide: false };
  rd.tick(1);
  expect(all().every(x => Math.abs(x) < 1e-9)).toBe(true);
  NB.G.nbRide = true;
  rd.tick(0.1);
  const some = all();
  rd.tick(1);
  all().forEach((x, i) => expect(x).toBeGreaterThan(some[i]));
  NB.G = { nbRide: true, nbRdLean: 0, nbRdDeep: 0, nbRdBlur: 0, nbRdLens: 0, nbRdShake: 0 };
  rd.tick(1);
  expect(
    [rd.lean(), rd.deep(), rd.blur(60), rd.lens.value, rd.shake(1.234, 60, 1), rd.fov()].every(x => Math.abs(x) < 1e-9),
  ).toBe(true);
  NB.G.nbRdLean = 'x';
  expect(rd.lean()).toBeCloseTo(0.24);
  NB.G = { nbRide: false };
  rd.tick(1);
  NB.G = {};
  const list: any[] = [],
    sets: any = { dusk: {}, night: {} };
  NB.looks(list, sets);
  expect(list.length).toBe(7);
  for (const [n] of list) {
    expect(NB.lookNotes[n]).toBeTruthy();
    expect(sets.dusk[n].sat.length + sets.night[n].sat.length).toBe(6);
  }
});
test('each effect has its own slider', () => {
  const all = () => [NB.fovAt(k(300)), NB.blur(k(300)), NB.edgeAt(k(300)), NB.wind(k(300)), Math.abs(NB.shake(3.3, k(300), 0))],
    base = all();
  ['view', 'blur', 'edge', 'wind', 'shake'].forEach((n, i) => {
    NB.S = { power: 1, [n]: 0 };
    all().forEach((x, j) => (j == i ? expect(x).toBeLessThan(base[j]) : expect(x).toBeCloseTo(base[j])));
  });
  NB.S = { power: 1, from: 200, full: 250 };
  expect(NB.fovAt(k(200))).toBe(0);
  expect(NB.fovAt(k(250))).toBeCloseTo(12);
  NB.S = { power: 1, from: 200, full: 150 };
  expect(NB.fovAt(k(199))).toBe(0);
  expect(NB.fovAt(k(210))).toBeCloseTo(12);
  NB.S = { power: 1.5, view: 2, edge: 2, wind: 2 };
  expect(NB.fovAt(k(300))).toBe(30);
  expect(NB.edgeAt(k(300))).toBe(1);
  expect(NB.wind(k(300))).toBe(5.5);
  NB.S = { power: 1 };
});
test('song buttons: chosen, swapped, fixed ones refused', () => {
  NB.G = { nbNext: 5, nbPrev: 4, nbPlay: 3 };
  const got: string[] = [];
  NB.files = { next: () => got.push('next'), prev: () => got.push('prev'), play: () => got.push('play') };
  for (const n of [5, 4, 3, 15, 14]) expect(NB.pad(n)).toBe(true);
  expect(got).toEqual(['next', 'prev', 'play', 'next', 'prev']);
  expect(NB.pad(2)).toBe(false);
  expect(NB.setPad('nbNext', 0)).toContain('fixed job');
  expect(NB.G.nbNext).toBe(5);
  expect(NB.setPad('nbNext', 4)).toContain('swapped');
  expect(NB.G).toEqual({ nbNext: 4, nbPrev: 5, nbPlay: 3 });
  expect(NB.setPad('nbPlay', 15)).toBe('');
  expect(NB.songOf(15)).toBe('play');
  expect(NB.songOf(3)).toBeNull();
});
test('hosts: SoundCloud and its login only', () => {
  for (const u of [
    'https://soundcloud.com/discover',
    'https://secure.soundcloud.com/x',
    'https://accounts.google.com/o',
    'https://accounts.google.de/x',
  ])
    expect(hosts.page(u)).toBe(true);
  for (const u of [
    '',
    'http://soundcloud.com/a',
    'https://soundcloud.com.evil.de/',
    'https://evilsoundcloud.com/',
    'https://accounts.google.evil.de/',
    'about:blank',
    'https://soundcloud.com@evil.de/',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'app://game/index.html',
    'https://soundcloud.com:99/',
  ])
    expect(hosts.page(u)).toBe(false);
  expect(hosts.popup('about:blank')).toBe(true);
  expect(hosts.popup('https://evil.de/')).toBe(false);
  expect(hosts.cover('https://i1.sndcdn.com/a.jpg')).toBe('https://i1.sndcdn.com/a.jpg');
  expect(hosts.cover('https://sndcdn.com.evil.de/a.jpg')).toBeNull();
});
test('ads: ads and trackers are blocked, music and login are not', () => {
  const ad = require('../mod/ads.cjs').load(require('fs').readFileSync(import.meta.dir + '/../mod/ads.txt', 'utf8')),
    r = (url: string, resourceType: string, referrer = 'https://soundcloud.com/') => ad({ url, resourceType, referrer });
  for (const [u, t] of [
    ['https://api-v2.soundcloud.com/audio-ads?x=1', 'xhr'],
    ['https://securepubads.g.doubleclick.net/tag/js/gpt.js', 'script'],
    ['https://www.google-analytics.com/analytics.js', 'script'],
    ['https://telemetry.soundcloud.com/x', 'xhr'],
  ])
    expect([u, r(u, t)]).toEqual([u, true]);
  for (const [u, t] of [
    ['https://api-v2.soundcloud.com/search?q=a', 'xhr'],
    ['https://api-v2.soundcloud.com/media/soundcloud:tracks:1/x/stream/hls', 'xhr'],
    ['https://cf-hls-media.sndcdn.com/media/0/1/a.128.mp3', 'xhr'],
    ['https://i1.sndcdn.com/artworks-a-t500x500.jpg', 'image'],
    ['https://a-v2.sndcdn.com/assets/0-abc.js', 'script'],
    ['https://secure.soundcloud.com/web-auth', 'subFrame'],
    ['https://api-auth.soundcloud.com/oauth/authorize', 'xhr'],
    ['https://dwt.soundcloud.com/js', 'xhr'],
    ['https://accounts.google.com/gsi/client', 'script'],
  ])
    expect([u, r(u, t)]).toEqual([u, false]);
  expect(r('https://www.google-analytics.com/analytics.js', 'script', 'https://accounts.google.com/')).toBe(false);
});
test('name: Better Nachtbahn wherever a player reads it', () => {
  const at = import.meta.dir + '/../',
    old = /NACHTBAHN Mod|nachtbahn-mod/;
  for (const f of [
    'README.md',
    'install.ps1',
    'uninstall.ps1',
    'mod/main.cjs',
    'mod/nb.js',
    'mod/mp.js',
    'mod/sky.js',
    'mod/wear.js',
    'mod/green.js',
    'mod/package.json',
  ])
    for (const l of readFileSync(at + f, 'utf8').split('\n')) if (old.test(l)) expect(l).toContain('$was = ');
  expect(readFileSync(at + 'README.md', 'utf8')).toContain('Johotherealsudo/better-nachtbahn/main/install.ps1');
  NB.version = '1';
  for (const x of ['Better Nachtbahn', 'MotatoDev', 'EasyList']) expect(NB.credits()).toContain(x);
});
test('English only', () => {
  for (const f of [
    'nb.js',
    'phone.js',
    'tablet.js',
    'browser.js',
    'browse.cjs',
    'music.js',
    'site.cjs',
    'main.cjs',
    'hosts.cjs',
    'patches.cjs',
    'bridge.cjs',
    'sky.js',
    'wear.js',
    'green.js',
    'mp.js',
    'signal.cjs',
  ])
    expect(require('fs').readFileSync(import.meta.dir + '/../mod/' + f, 'utf8')).not.toMatch(/[äöüßÄÖÜ]|Zur|lädt| ist | nicht /);
});
test('physics and traffic stay untouched outside multiplayer', () => {
  // the short name of the ride changes with every game version, so it is read from the place that hands it to the mod
  const link = PATCHES.find((p: any) => p.put.includes('NB.mp.game=')).put,
    ride = /NB\.mp\.game=\{[^}]*?\bX:(\w+),/.exec(link)![1];
  for (const p of PATCHES) {
    if (p.area == 'multiplayer') continue;
    expect(['view', 'sound', 'phone', 'menu']).toContain(p.area);
    // that place may set it: only multiplayer and the replay call jump and warp
    if (p.put != link) expect(p.put).not.toMatch(new RegExp(`\\b${ride}\\.\\w+\\s*[-+*/]?=(?!=)`));
  }
});

await import('../mod/phone.js');
await import('../mod/music.js');
const site = require('../mod/site.cjs');
test("the phone's looks: unknown values fall back, colours come from the cover", () => {
  NB.G = { nbPhLay: 'toString', nbPhCol: 'x' };
  expect(NB.look()).toEqual({ layout: 'cover', colour: 'auto', back: 'blur', time: true });
  NB.G = { nbPhLay: 'map', nbPhCol: 'pink', nbPhBack: 'light', nbPhTime: false };
  expect(NB.look()).toEqual({ layout: 'map', colour: 'pink', back: 'light', time: false });
  expect(NB.lively([60, 60, 60, 255, 200, 200, 200, 255])).toBe('#ffffff');
  const c = NB.lively([10, 10, 60, 255, 20, 20, 20, 255]);
  expect(parseInt(c.slice(5), 16)).toBeGreaterThan(parseInt(c.slice(1, 3), 16));
  expect(NB.time(83)).toBe('1:23');
  expect(NB.time(3725)).toBe('1:02:05');
  expect(NB.time(NaN)).toBe('0:00');
});
test('the code field of the Friends page lets every key through', () => {
  const s = readFileSync(new URL('../mod/friends.js', import.meta.url), 'utf8');
  // an on… handler that gives back false swallows the key, so a key handler has braces
  expect(s).toContain("$('join').onkeydown");
  expect(s).not.toMatch(/\.onkey\w+ = \w+ => [^{]/);
});
test('the website is only asked for its own addresses and known buttons', () => {
  for (const p of [
    '/discover',
    '/you/likes',
    '/search/sounds?q=night%20drive',
    '/a-b/sets/c_d',
    '/discover/sets/track-stations:293',
    '/search/sounds?q=a&filter.created_at=last_week',
  ])
    expect(site.path(p)).toBe(p);
  for (const p of ['//evil.com', 'https://evil.com', '/a b', "/x'+alert(1)", '/\\evil.com', '', null, 5, '/' + 'a'.repeat(500)])
    expect(site.path(p)).toBeNull();
  for (const x of ['like', 'repost', 'follow', 'queue', 'playlist', 'station']) new Function(site.act('1];alert(1)', x));
  expect(site.act("1'];alert(1)", 'like')).toContain('id=0,');
  for (const x of ['toString', 'x', 'constructor']) {
    expect(site.act(1, x)).toBeNull();
    expect(site.queue(1, x)).toBeNull();
  }
  for (const c of [
    site.QUEUE,
    site.queueOff,
    site.said(2),
    site.queue(1, 'remove'),
    site.queue(1, 'play'),
    site.queue(0, 'clear'),
  ])
    new Function(c);
  expect(site.press('next')).toContain('playControls__next');
  for (const x of ['toString', 'x', 'constructor']) expect(site.press(x)).toBeNull();
  expect(site.play('1];alert(1)')).toContain('nbi="0"');
  // a song SoundCloud keeps shut is left alone, and its window over the page is closed again
  for (const x of [site.play(1), site.playTop]) expect(x).toContain("if(__nbs.shut(find()))return 'locked'");
  expect(site.play(1)).toContain("return shown?'locked':false");
  for (const x of ['plus:S.plus(e)', "S.shut(q('.playButton',e))", "S.shut(q('.playButton',h))"]) expect(site.LIST).toContain(x);
  expect(site.seek('x)')).toContain('*0,');
  for (const c of [
    site.PLAYER,
    site.LIST,
    site.go('/a'),
    site.more,
    site.play(3),
    site.playTop,
    site.press('like'),
    site.seek(0.5),
    site.login,
  ])
    new Function(c);
});

test("artist and song pages are told apart from lists and SoundCloud's own pages", () => {
  const A = [
      ['', ''],
      ['', '/tracks'],
      ['', '/sets'],
    ],
    S = [
      ['', ''],
      ['', '/recommended'],
      ['', '/sets'],
    ],
    n = (p: string) => NB.near(p, A, S)?.root;
  expect(n('/forss')).toBe('/forss');
  expect(n('/forss/tracks')).toBe('/forss');
  expect(n('/forss/flickermood')).toBe('/forss/flickermood');
  expect(n('/forss/flickermood/recommended')).toBe('/forss/flickermood');
  expect(NB.near('/forss/sets', A, S).tabs).toBe(A);
  expect(NB.near('/forss/flickermood/sets', A, S).tabs).toBe(S);
  for (const p of [
    '/forss/sets/soulhack',
    '/discover',
    '/discover/sets/x',
    '/you/likes',
    '/search?q=a',
    '/search/sounds?q=a',
    '/charts/top',
    'queue',
    'look',
  ])
    expect(n(p)).toBeUndefined();
});

await import('../mod/mp.js');
const mp = NB.mp,
  S = require('../mod/signal.cjs');
test('nothing changes while not connected', () => {
  const X = { s: 0, u: 0, v: 50, thr: 1, brk: 0 },
    l = [X];
  expect(mp.push(X, 0.1)).toBe(0);
  expect(mp.hold()).toBe(false);
  expect(mp.near(l)).toBe(l);
  expect(mp.anchor({}, X)).toBe(X);
  expect(mp.show(0)).toBeFalsy();
  expect(mp.key('horn')).toBe(false);
  expect(NB.pad(12)).toBe(false);
});
test('another rider is carried on to now and refuses nonsense', () => {
  const r = new mp.Rider(2, 'a');
  expect(r.hear([100, 5, 50, 0, 0, 1], 100, 1000)).toBe(true);
  r.tick(1000);
  expect(r.s).toBeCloseTo(105);
  for (let t = 1016; t <= 1200; t += 16) r.tick(t);
  expect(r.s).toBeCloseTo(100 + 50 * 0.292, 0);
  for (const x of [
    null,
    'x',
    [1],
    [NaN, 0, 0, 0, 0, 1],
    [1e9, 0, 0, 0, 0, 1],
    [1, 0, 999, 0, 0, 1],
    [1, 0, '5', 0, 0, 1],
    [1, 0, 5, 0, 0, 99],
  ])
    expect(r.hear(x, 0, 1200)).toBe(false);
  expect(r.hear([90, 5, 50, 0, 0, 1], 900, 1200)).toBe(false);
  r.tick(9000);
  expect(r.on).toBe(false);
});
test('slipstream only close behind', () => {
  const me = { s: 0, u: 5, v: 50 },
    at = (s: number, u = 5, v = 50) => mp.draft(me, [{ on: true, s, u, v }]);
  expect(at(8)).toBeGreaterThan(1);
  expect(at(25)).toBeLessThan(at(8));
  for (const x of [at(40), at(-8), at(1), at(8, 8), at(8, 5, 5)]) expect(x).toBe(0);
});
test('names and numbers for people', () => {
  expect(mp.clean(' \u202eab\u0000c '.padEnd(60, 'x')).length).toBeLessThanOrEqual(16);
  expect(mp.clean('\u202e')).toBe('Rider');
  expect(mp.clock(59999)).toBe('1:00.00');
  expect(mp.clock(83450)).toBe('1:23.45');
  expect(mp.gap(3)).toBe('beside you');
  expect(mp.gap(-1500)).toBe('−1.5 km');
  expect(mp.gap(122)).toBe('+120 m');
});
test('the hello between two PCs is readable only with the code', () => {
  const c = S.newCode(),
    k = S.keyOf(c);
  expect(S.readCode(c.toLowerCase().slice(0, 4) + '-' + c.slice(4))).toBe(c);
  for (const x of ['', 'ABC', 'ABCDEFG0', 'ABCDEFGHJ', null]) expect(S.readCode(x)).toBeNull();
  const m = S.seal(k, { sdp: 'secret' });
  expect(S.unseal(k, m)).toEqual({ sdp: 'secret' });
  expect(S.unseal(S.keyOf('AAAABBBB'), m)).toBeNull();
  expect(S.unseal(k, 'zz')).toBeNull();
  expect(S.topicOf(k).length).toBe(20);
  expect(S.topicOf(k)).not.toContain(c);
});
test('the sound comes back after the bike is moved', () => {
  const p = PATCHES.map((x: any) => JSON.stringify(x)).find(x => x.includes('warp:')) as string;
  const w = p.slice(p.indexOf('warp:'));
  // the short names change with every version of the game, so only their places count
  const off = w.search(/\{[\w$]+\(\),Object\.assign\([XZ]/),
    on = w.search(/[\w$]+\.do\(`open`,1/);
  expect(off).toBeGreaterThan(0);
  expect(on).toBeGreaterThan(off);
});
test('a computer rider overtakes, never drives through a car and keeps to the bends', () => {
  for (const lv of Object.values(mp.LEVEL) as any[])
    for (let seed = 0; seed < 12; seed++) {
      const cars = Array.from({ length: 40 }, (_, i) => ({
          on: true,
          s: 150 + i * (45 + seed * 5),
          u: 1.875 + 3.75 * ((i * 7 + seed) % 2),
          v: 30 - (i % 2) * 5,
          vu: 0,
          hl: i % 5 ? 2.3 : 8,
          hw: i % 5 ? 0.92 : 1.25,
        })),
        b = new mp.Bot(2, 'a', 'harz');
      b.put(0, 5.6, 0);
      let hits = 0,
        top = 0;
      for (let i = 0; i < 120 * 40; i++) {
        b.step(1 / 120, lv.top, lv, cars, [], { lanes: () => 2, bend: () => 0 });
        for (const c of cars) {
          c.s += c.v / 120;
          if (Math.abs(c.s - b.s) < c.hl + 1 && Math.abs(c.u - b.u) < c.hw + 0.3) hits++;
        }
        top = Math.max(top, b.v);
        expect(b.u).toBeGreaterThan(0.5);
        expect(b.u).toBeLessThan(7);
      }
      expect(hits).toBe(0);
      expect(b.s).toBeGreaterThan(40 * 29);
      expect(top).toBeGreaterThan(40);
    }
  const b = new mp.Bot(2, 'a', 'harz');
  b.put(0, 1.9, 60);
  for (let i = 0; i < 600; i++) b.step(1 / 120, 70, mp.LEVEL.Normal, [], [], { lanes: () => 2, bend: () => 0.004 });
  expect(b.v).toBeLessThan(48);
});
test('computer riders keep off each other and do not finish as one block', () => {
  const spread: number[] = [];
  for (let run = 0; run < 12; run++) {
    const cars = Array.from({ length: 50 }, (_, i) => ({
        on: true,
        s: 200 + i * 60,
        u: 1.875 + 3.75 * ((i * 7 + run) % 2),
        v: 27,
        vu: 0,
        hl: 2.3,
        hw: 0.92,
      })),
      l = [2, 3, 4].map((id, i) => {
        const b = new mp.Bot(id, 'a', 'harz');
        b.put(0, 3 + i * 1.6, 0);
        return b;
      }),
      end: number[] = [];
    let hits = 0,
      touch = 0;
    for (let i = 0; i < 120 * 90 && end.filter(x => x).length < 3; i++) {
      l.forEach((b, j) => {
        b.step(
          1 / 120,
          63 * b.skill,
          mp.LEVEL.Normal,
          cars,
          l.filter(x => x !== b),
          { lanes: (s: number) => (s < 900 ? 3 : 2), bend: () => 0 },
        );
        if (b.s > 3000) end[j] ||= i / 120;
        for (const c of cars) if (Math.abs(c.s - b.s) < c.hl + 1 && Math.abs(c.u - b.u) < c.hw + 0.3) hits++;
        for (const o of l) if (o !== b && Math.abs(o.s - b.s) < 1.9 && Math.abs(o.u - b.u) < 0.6) touch++;
      });
      for (const c of cars) c.s += c.v / 120;
    }
    if (process.env.SHOW) console.log(run, hits, touch, end.map(x => x.toFixed(2)).join(' '));
    expect(hits).toBe(0);
    expect(touch).toBe(0);
    spread.push(Math.max(...end) - Math.min(...end));
  }
  expect(spread.sort((a, b) => a - b)[6]).toBeGreaterThan(0.35); // the usual ride, seconds between first and last
});

test("Spotify: the helper's lines become news, anything else is dropped", () => {
  const { news } = require('../mod/spotify.cjs'),
    s = { song: null, cover: '' };
  expect(news('nonsense', s)).toBe(null);
  expect(news('{"art":"/9j/AAAA"}', s)).toBe(null);
  expect(
    news('{"title":"A","artist":"B","paused":false,"pos":3,"dur":9,"shuffle":true,"repeat":"one","canShuffle":true}', s),
  ).toEqual({
    title: 'A',
    artist: 'B',
    paused: false,
    pos: 3,
    dur: 9,
    shuffle: true,
    repeat: 'one',
    off: ['repeat'],
    cover: 'data:image/jpeg;base64,/9j/AAAA',
  });
  expect(news('{"art":"<script>"}', s).cover).toBe('');
  expect(news('{"none":true}', s)).toEqual({ none: true, title: '' });
});
test('the update button compares versions as numbers and takes nothing but versions', () => {
  const { newer } = require('../mod/update.cjs');
  expect(newer('2.10.0', '2.9.9')).toBe(true);
  expect(newer('2.6.0', '2.6.0')).toBe(false);
  expect(newer('2.5.9', '2.6.0')).toBe(false);
  for (const x of ['', '3', '3.0', 'v3.0.0', '3.0.0;x', null, undefined]) expect(newer(x, '2.6.0')).toBe(false);
});
test("the update runs the installer of the mod's own page and nothing else", async () => {
  const s = await Bun.file(import.meta.dir + '/../mod/update.cjs').text();
  expect(s.match(/https?:\/\/[^\s'`]+/g)).toEqual(['https://raw.githubusercontent.com/Johotherealsudo/better-nachtbahn/main']);
});
test('the mod says which game version it needs', async () => {
  const p = await Bun.file(import.meta.dir + '/../mod/package.json').json();
  expect(p.nachtbahn).toMatch(/^\d+\.\d+\.\d+$/);
});
test('the bend is the one of the picture, so the game finds the speed it hides', () => {
  const rd = NB.rd;
  NB.G = { nbRide: false };
  rd.tick(1);
  expect(rd.bend(0.7, 16 / 9)).toBeCloseTo(1);
  NB.G = { nbRide: true, nbRdLens: 2 };
  rd.tick(1);
  expect(rd.bend(1.31640625, 16 / 9)).toBeCloseTo(1, 2);
  expect(rd.bend(0, 16 / 9)).toBeLessThan(0.8);
  NB.G = { nbRide: false };
  rd.tick(1);
  NB.G = {};
});
test('a new sky makes the light on cars again, and nothing keeps the pink of the first one', () => {
  const { PATCHES } = require('../mod/patches.cjs'),
    put = (s: string) => PATCHES.find((p: any) => p.find.includes(s)).put;
  const light = PATCHES.find((p: any) => /new [\w$]+\(e\)\.fromScene/.test(p.find)).put;
  expect(light).toContain('NB.skyLight=');
  expect(light).toContain('_allocateTarget=()=>nbT');
  expect(light.startsWith('return')).toBe(false);
  expect(light).toContain('return nbT.texture');
  expect(put('#define WRM 1.')).toContain('nbO<.5?min(c,m)');
  for (const s of ['vec3(2.3,1.9,1.5)', 'vec3 up=min(']) expect(put(s)).toContain('nbCap(');
  const sky = require('fs').readFileSync(import.meta.dir + '/../mod/sky.js', 'utf8');
  expect(sky).toContain('NB.skyLight?.()');
  expect(sky).toContain('own0 ? [1, 1, 1]');
});
// the rule of the game's Discord: nothing compiled, nothing scrambled
test('every file of the mod is readable text', () => {
  const fs = require('fs'),
    dir = import.meta.dir + '/../mod/';
  // the only pictures: the snow of Hokkaido and its card in the menu
  const PICTURES = ['hokkaido.jpg', 'hokkaido-card.jpg'];
  for (const f of PICTURES) expect([...fs.readFileSync(dir + f).subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  for (const f of fs.readdirSync(dir).filter((f: string) => !f.startsWith('.') && !PICTURES.includes(f))) {
    expect(f).toMatch(/\.(js|cjs|json|ps1|txt|html)$/);
    const bytes = fs.readFileSync(dir + f);
    expect([f, bytes.includes(0)]).toEqual([f, false]);
    if (/js$/.test(f) && f != 'patches.cjs') {
      const lines = bytes.toString('utf8').split('\n');
      expect([f, lines.filter((l: string) => l.length > 240 && !/['"`]|\/\//.test(l)).length]).toEqual([f, 0]);
    }
  }
});

test('a mod that does not fit still offers its update', async () => {
  const misfit = require('../mod/misfit.cjs');
  const run = async (states: any[], clicks: number[], go = 'loading', first = 'idle', made = '1.7.0') => {
    const said: string[] = [];
    let went = 0;
    const up = { get: () => ({ state: first }), look: async () => states.shift(), go: async () => (went++, { state: go }) },
      dialog = { showMessageBox: async (w: any, x: any) => (expect(w).toBe('window'), said.push(x.message), { response: clicks.shift() ?? x.cancelId }) };
    return [await misfit({ dialog, up, game: '1.7.0', made, why: 'x', host: async () => 'window' }), went, said];
  };
  const fits = { state: 'found', next: '3.0.0', needs: '1.7.0' };
  expect((await run([fits], [0])).slice(0, 2)).toEqual(['updating', 1]);
  expect((await run([], [1])).slice(0, 2)).toEqual(['without', 0]);
  // newer, but made for the game before: it would not fit either, so nothing is installed
  expect((await run([{ ...fits, needs: '1.6.1' }], [0, 0])).slice(0, 2)).toEqual(['none yet', 0]);
  expect((await run([{ state: 'none' }], [0, 0])).slice(0, 2)).toEqual(['none yet', 0]);
  expect((await run([{ state: 'game', needs: '1.9.0' }], [0, 0])).slice(0, 2)).toEqual(['game first', 0]);
  const again = await run([{ state: 'failed' }, fits], [0, 0]);
  expect(again.slice(0, 2)).toEqual(['updating', 1]);
  expect((again[2] as string[])[1]).toBe('No answer from GitHub.');
  expect((await run([fits], [0, 1], 'broken')).slice(0, 2)).toEqual(['without', 1]);
  // the game is the old one: no update of the mod could help
  const old = await run([], [0], 'loading', 'idle', '1.7.1');
  expect(old.slice(0, 2)).toEqual(['game first', 0]);
  expect(old[2]).toEqual(['The mod needs NACHTBAHN 1.7.1. This is 1.7.0.']);
  expect(((await run([], [1], 'loading', 'broken'))[2] as string[])[0]).toContain('could not be updated');
});
test('clothing: outfits travel as nine safe digits and dress only jacket, gloves and trousers', () => {
  const W = NB.wear,
    was = NB.G;
  NB.G = { nbFit: 'original' };
  expect(W.code()).toBe('');
  NB.G = { nbFit: 'racing' };
  expect(W.code()).toMatch(/^[0-9a-f]{9}$/);
  NB.G = { nbFit: 'own', nbWJ: 'own', nbWJH: '#00ff00', nbWG: 'white', nbWT: 'nonsense' };
  expect(W.code().slice(0, 3)).toBe('0f0');
  NB.G = { nbFit: 'own', nbWJ: 'own', nbWJH: 'url(x)' };
  expect(W.worn().nbWJ).toEqual([0.08, 0.0815, 0.086]);
  for (const bad of [undefined, 5, '', 'c11', 'zzzzzzzzz', '0123456789', {}]) expect(W.check(bad)).toBe('');
  // two points of the bike, then jacket, gloves, trousers, boots, helmet
  const array = new Float32Array(7 * 3).fill(0.25),
    g: any = { attributes: { color: { array, count: 7 } }, userData: { nbRider: { from: 2, part: new Uint8Array([0, 1, 2, 3, 4]) } } },
    row = i => [...array.slice(i * 3, i * 3 + 3)];
  W.body(g, 'f000f000f');
  expect([row(2), row(3), row(4)]).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  for (const i of [0, 1, 5, 6]) expect(row(i)).toEqual([0.25, 0.25, 0.25]);
  W.body(g, '');
  expect([...array].every(x => x == 0.25)).toBe(true);
});
test('nothing the game has itself since 1.7: weather volume, hidden speed, own picture on the sleeves', async () => {
  const { PATCHES } = require('../mod/patches.cjs'),
    all = PATCHES.map((p: any) => p.put).join('\n') + (await Promise.all(['ride', 'wear'].map(n => Bun.file(import.meta.dir + '/../mod/' + n + '.js').text()))).join('\n');
  expect(all).not.toMatch(/nbVeil|nbWPic|v\.rain|g\.rain/);
});
test('the window for mods of strangers gets a song with its words, three buttons and the places of friends, nothing else', async () => {
  const S = require('../mod/song.cjs'),
    read = (n: string) => Bun.file(import.meta.dir + '/../mod/' + n).text(),
    main = await read('main.cjs'),
    at = main.indexOf("if (process.argv.includes('--modded'))"),
    branch = main.slice(at, main.indexOf('return;', at));
  expect(at).toBeGreaterThan(0);
  expect(at).toBeLessThan(main.indexOf('ipcMain.'));
  expect(branch.match(/require\('\.\/[^']+'\)/g)).toEqual(["require('./wall.cjs')"]);
  const door = await read('door.cjs');
  expect(door.match(/i\.(send|on|invoke)\('[^']+'/g)).toEqual(["i.on('nbp:song'", "i.send('nbp:ask'", "i.on('nbp:words'", "i.send('nbp:ask'", "i.on('nbp:friends'", "i.send('nbp:me'", "i.send('nbp:open'", "i.send('nbp:press'"]);
  expect((await read('wall.cjs')).match(/ipcMain\.\w+\('[^']+'/g)).toEqual(["ipcMain.on('nbp:ask'", "ipcMain.on('nbp:press'", "ipcMain.on('nbp:open'", "ipcMain.on('nbp:me'"]);
  expect(['next', 'prev', 'play'].map(S.button)).toEqual(['next', 'prev', 'play']);
  for (const bad of ['', 'like', 'https://x.y', 5, null, {}, ['next']]) expect(S.button(bad)).toBe(null);
  // no address, no login, no other field gets through
  expect(S.song({ title: 'A', artist: 'B', href: '/me/likes', user: 'me', pos: 3, dur: 'x', cover: 'https://i1.sndcdn.com/a.jpg' })).toEqual({ title: 'A', artist: 'B', paused: false, pos: 3, dur: 0, cover: '' });
  expect(S.song({ title: 'A' })).not.toHaveProperty('cover');
  expect(S.song({ title: 'x'.repeat(900), cover: 'data:image/png;base64,AAAA' })).toMatchObject({ title: 'x'.repeat(200), cover: 'data:image/png;base64,AAAA' });
  expect(S.song({ title: 'A', cover: 'data:image/svg+xml;base64,AAAA' }).cover).toBe('');
  for (const bad of [null, 'x', {}, { title: '' }]) expect(S.song(bad)).toBe(null);
  const got: any[] = [],
    f = S.lines((x: any) => got.push(x));
  f('{"a":1}\n{"b"');
  f(':2}\nnot json\n{"c":3}\n');
  expect(got).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
});

// ---- a ride with friends in the modded game (room.js) ----
import { Room, list, place } from '../mod/room.js';
const ride = () => {
  let t = 1000;
  const now = () => t,
    host = new Room('Ann', true, () => {}, now),
    join = (name: string, change = (x: any) => x) => {
      const said: string[] = [],
        g: any = new Room(name, false, (k: string, w: string) => said.push(k + (w ? ': ' + w : '')), now),
        a: any = { rtt: 0, close() { host.lost(a); g.lost(b); } },
        b: any = { rtt: 0, close: () => a.close() },
        copy = (x: any) => JSON.parse(JSON.stringify(x));
      a.say = (x: any) => g.hear(b, copy(x), false);
      a.fast = (x: any) => g.hear(b, copy(x), true);
      b.say = (x: any) => host.hear(a, change(copy(x)), false);
      b.fast = (x: any) => host.hear(a, copy(x), true);
      g.hello(b);
      return { g, a, b, said };
    };
  return { host, join, later: (ms: number) => (t += ms) };
};
test('friends: four ride together, the fifth is told why not', () => {
  const { host, join } = ride(),
    [b, c, d, e] = ['Ben', 'Cem', 'Dia', 'Eve'].map(n => join(n));
  expect([b.g.id, c.g.id, d.g.id, e.g.id]).toEqual([2, 3, 4, 0]);
  expect(e.said[0]).toContain('full');
  host.me = [100, 2, 30, 0, 0, 1];
  b.g.me = [120, 5, 31, 0, 0.1, 1];
  b.g.send();
  host.send();
  expect(c.g.news().map((r: any) => [r[0], r[1], r[2]?.[0]])).toEqual([[1, 'Ann', 100], [2, 'Ben', 120], [4, 'Dia', undefined]]);
  b.a.close();
  expect(host.riders.map((r: any) => r.name)).toEqual(['Cem', 'Dia']);
  expect(c.g.riders.map((r: any) => r.name)).toEqual(['Ann', 'Dia']);
  expect(join('Fay').g.id).toBe(2);
});
test('friends: a player of the normal game is told where to go', () => {
  const { host, join } = ride(),
    x = join('Old', m => ({ ...m, v: 1 }));
  expect(x.said[0]).toContain('Start modded');
  expect(host.riders.length).toBe(0);
});
test('friends: a wheelie travels beside the six numbers that older versions take', () => {
  const { host, join } = ride(),
    b = join('Ben'),
    c = join('Cem'),
    sent: any[] = [],
    fast = b.b.fast;
  b.b.fast = (x: any) => (sent.push(x), fast(x));
  host.me = [100, 2, 30, 0, 0, 1];
  b.g.me = [120, 5, 31, 0, 0.1, 1, 0.5];
  b.g.send();
  host.send();
  expect(sent[0].m.length).toBe(6);
  expect(host.news()[0][2]).toEqual([120, 5, 31, 0, 0.1, 1, 0.5]);
  expect(c.g.news().map((r: any) => r[2]?.[6])).toEqual([undefined, 0.5]);
  host.hear(b.a, { m: [1, 0, 9, 0, 0, 1], w: 99 }, true);
  expect(host.news()[0][2].length).toBe(6);
});
test('friends: nonsense never gets through', () => {
  for (const x of [null, [], [1, 2, 3], [NaN, 0, 0, 0, 0, 1], ['1', 0, 0, 0, 0, 1], [1, 0, 900, 0, 0, 1], [1, 0, 9, 0, 0, 1, 7], { length: 6 }]) expect(place(x)).toBe(null);
  expect(list('x')).toEqual([]);
  expect(list([[9, 'a'], [2, 'a\u202e<b>'.repeat(20), [1], -1], null, [3], [4]])).toEqual([[2, 'a<b>a<b>a<b>a<b>', null, 60000]]);
  const { host, join } = ride(),
    b = join('Ben');
  for (const m of [null, 5, 'x', [], { m: 'x' }, { r: 1 }]) for (const q of [true, false]) { host.hear(b.a, m as any, q); b.g.hear(b.b, m as any, q); }
  expect(host.news()).toEqual([[2, 'Ben', null, 60000]]);
});
test('replay: slow motion at a close pass and at a crash, never two within four seconds', () => {
  const looks = [{ hl: 2.4, hw: 0.95 }],
    at = (t: number, d: number, side: number, down = false, v = 60) => ({ t, u: 5.6, v, down, looks, cars: [1, 0, d, 5.6 + side, 25, 0, 0, 0] });
  const film = [at(0, 90, 1.8), at(10, 0, 1.8), at(12, 0, 2), at(20, 0, 4), at(30, 0, 1.8, false, 27), at(40, 50, 1.8), at(41, 50, 1.8, true), at(42, 50, 1.8, true)];
  const marks = NB.replay.highlights(film);
  expect(marks.map((m: any) => m.t)).toEqual([10, 41]); // not the wide pass, not the one without a difference in speed
  expect(marks[1].crash).toBe(true);
  expect(NB.replay.auto(10, marks)).toBeCloseTo(0.25);
  expect(NB.replay.auto(20, marks)).toBe(1);
  // a pass of a car on the other side counts with both speeds
  const far = { ...film[1], v: 30, cars: [1001, 0, 0, 7.4, 25, 0, 0, 0] };
  expect(NB.replay.highlights([film[0], far]).length).toBe(1);
});
test('preset codes: there and back, and nothing else gets in', () => {
  const was = [NB.G, NB.skies, NB.save];
  Object.assign(NB, { G: { nbFit: 'x', nbVol: 0.4 }, skies: [['original'], ['golden'], ['clear'], ['custom']], save() {} });
  NB.presets.use('original', () => {});
  NB.presets.use('cinema', () => {});
  const code = NB.presets.code(),
    make = (x: any) => 'NBP1.' + btoa(JSON.stringify({ ...NB.presets.read(code), ...x })).replace(/=+$/, '');
  NB.presets.use('original', () => {});
  const told: string[] = [];
  expect(NB.presets.take(' ' + code + '\n', (k: string) => told.push(k))).toBe(true);
  expect(NB.presets.now()).toBe('cinema');
  expect(told).toContain('nbSky');
  for (const bad of ['', 'hello', 'NBP1.%%%', 'NBP1.abcdefghijkl', make({ speedFeel: 99 }), make({ speedFeel: null }), make({ speedFeel: '1' }), make({ nbSky: 'custom' }), make({ nbReal: '<b>' }), make({ nbRide: 1 })])
    expect(NB.presets.take(bad, () => {})).toBe(false);
  expect(NB.presets.take(make({ nbFit: 'evil', nbVol: 9 }), () => {})).toBe(true);
  expect([NB.G.nbFit, NB.G.nbVol]).toEqual(['x', 0.4]);
  NB.G.nbSky = 'custom'; // the own picture stays on this PC
  expect(NB.presets.read(NB.presets.code()).nbSky).toBe('original');
  [NB.G, NB.skies, NB.save] = was;
});
test('riders from outside: the model is whole, sits on the bike, and faces point outwards', () => {
  class A {
    constructor(public array: any, public itemSize: number) {}
    getX = (i: number) => this.array[i * this.itemSize];
    getY = (i: number) => this.array[i * this.itemSize + 1];
    getZ = (i: number) => this.array[i * this.itemSize + 2];
    get count() {
      return this.array.length / this.itemSize;
    }
  }
  const at: any = { position: new A(new Float32Array([0, 1, 0]), 3), normal: new A(new Float32Array(3), 3), color: new A(new Float32Array([0.0105, 0.0165, 0.0285]), 3), aMat: new A(new Float32Array([0.2, 0.1, 0, 0.8]), 4), aEm: new A(new Float32Array(1), 1) },
    geo: any = { attributes: at, index: new A(new Uint16Array([0, 0, 0]), 1), userData: {}, setAttribute: (k: string, a: any) => (at[k] = a), setIndex: (a: any) => (geo.index = a) };
  NB.figure(geo);
  const n = at.position.count,
    ix = geo.index.array,
    p = at.position.array;
  for (const [k, w] of [['normal', 3], ['color', 3], ['aMat', 4], ['aEm', 1]] as any) expect(at[k].array.length).toBe(n * w);
  expect(at.color.array[0]).toBeCloseTo(0.0105, 5);
  expect(at.aMat.array[2]).toBeCloseTo(0.6, 5);
  expect(ix.length % 3).toBe(0);
  expect(ix.every((i: number) => i < n)).toBe(true);
  for (const [k, lo, hi] of [[0, -0.5, 0.5], [1, 0.3, 1.45], [2, -0.6, 0.75]]) for (let i = 1; i < n; i++) if (p[i * 3 + k] < lo || p[i * 3 + k] > hi) throw Error('a point outside: ' + k + ' ' + p[i * 3 + k]);
  let good = 0;
  for (let t = 3; t < ix.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(q => ix[t + q] * 3),
      e = [0, 1, 2].map(k => p[b + k] - p[a + k]),
      f = [0, 1, 2].map(k => p[c + k] - p[a + k]),
      m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      o = at.normal.array;
    if (m[0] * o[a] + m[1] * o[a + 1] + m[2] * o[a + 2] > 0) good++;
  }
  expect(good / (ix.length / 3 - 1)).toBeGreaterThan(0.95);
  // the model and the patches that leave out the round limbs belong together
  expect(PATCHES.filter((p: any) => /^riders from outside/.test(p.why)).length).toBe(4);
});
test('camera: off changes nothing, every camera is complete, night turns it up', () => {
  const G = NB.G;
  NB.G = { nbCam: 'off' };
  NB.cam.tick(1080);
  expect(NB.cam.v.value[18]).toBe(0);
  expect([NB.cam.bend(), NB.cam.fov(), Math.abs(NB.cam.sway(3, 60, 1))]).toEqual([0, 0, 0]);
  for (const id of Object.keys(NB.cam.C)) {
    NB.G = { nbCam: id };
    NB.cam.tick(1080);
    const v = NB.cam.v.value;
    expect(v[18]).toBe(1);
    expect([...v].every(Number.isFinite)).toBe(true);
    for (let t = 0; t < 50; t += 0.7) for (const a of [0, 1, 2]) expect(Math.abs(NB.cam.sway(t, 90, a))).toBeLessThan(0.012);
  }
  const mp = NB.mp, day = NB.cam.v.value[0];
  NB.mp = { game: { time: () => 'night' } };
  NB.cam.tick(1080);
  expect(NB.cam.v.value[0]).toBeGreaterThan(day);
  NB.mp = mp;
  NB.G = G;
});
test('whole presets: camera and picture go with them, old codes still work', () => {
  const was = [NB.G, NB.skies, NB.save];
  NB.skies = [['original'], ['clear'], ['overcast'], ['custom']];
  NB.save = () => {};
  NB.G = { fov: 77 };
  NB.presets.use('body', () => {});
  expect([NB.presets.now(), NB.G.nbCam, NB.G.fov]).toEqual(['body', 'body', 84]);
  const code = NB.presets.code(), x = NB.presets.read(code), make = (o: any) => 'NBP1.' + btoa(JSON.stringify(o)).replace(/=+$/, '');
  expect(x).toEqual(Object.fromEntries(Object.keys(x).map(k => [k, NB.G[k]])));
  expect(code.length).toBeLessThan(900);
  const { nbCam, nbSkyN, fov, blur, look, grain, toneDusk, toneDuskK, toneNight, toneNightK, ...old } = x;
  expect(NB.presets.read(make(old)).nbCam).toBe('off');
  for (const bad of [{ nbCam: 'evil' }, { fov: 20 }, { fov: 170 }, { toneNight: 'x' }]) expect(NB.presets.read(make({ ...x, ...bad }))).toBe(null);
  [NB.G, NB.skies, NB.save] = was;
});
test('the lyrics on the phone: which line stands in front', () => {
  const sheet = [
    { t: 1, end: 3, words: [] },
    { t: 4, end: 6, words: [] },
    { t: 20, end: 22, words: [] },
  ];
  expect([0, 1, 3.5, 3.9, 6.5, 7.5, 19, 21, 99].map(p => NB.lineAt(sheet, p))).toEqual([0, 0, 0, 1, 1, 2, 2, 2, 2]);
});
