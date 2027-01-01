// "Listen along": finds out on this PC when the words of a song are sung. The text comes from LRCLIB (lyrics.cjs), a small speech model hears the song that is
// playing on SoundCloud's page or in the Spotify app, and follow.cjs lays the one on the other. Nothing that was heard is kept or leaves this PC, only the times found are noted.
// A song without any words online is written down by the better models while it plays, for the next time. The player picks the model (ears.cjs).
const { BrowserWindow, session } = require('electron'),
  crypto = require('crypto'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  site = require('./site.cjs'),
  { LEVELS } = require('./ears.cjs'),
  { Readable } = require('stream'),
  { clean, follow, words, retime, learn, ahead, write, LATE } = require('./follow.cjs');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
const WINDOW = 12, // seconds the model hears at once
  EVERY = 4000,
  IDLE = 60000;
// the language of a text, told by its letters and its small words
function tongue(text) {
  const t = ' ' + String(text).replace(/[[<][^\]>]*[\]>]/g, ' ').toLowerCase().replace(/[^\p{L}']+/gu, ' ') + ' ',
    has = r => (t.match(r) || []).length;
  if (has(/[\u3040-\u30ff]/g) > 10) return 'ja';
  if (has(/[\uac00-\ud7af]/g) > 10) return 'ko';
  if (has(/[\u4e00-\u9fff]/g) > 10) return 'zh';
  if (has(/[\u0600-\u06ff]/g) > 10) return 'ar';
  if (has(/[\u0400-\u04ff]/g) > 10) return has(/[іїєґ]/g) > 5 ? 'uk' : 'ru';
  const small = {
    en: 'the you and my me it in to of your we on',
    de: 'ich und du der die das nicht ist ein mich wir mit',
    es: 'que de la el no yo tu en mi es los por',
    fr: 'je de la le et les pas tu est que un dans',
    it: 'che di non il la mi e un ti sono per è',
    pt: 'que não eu de você o a é um meu com pra',
    nl: 'ik je het een niet van de dat en mijn is wat',
    pl: 'nie się to w na jest mnie jak co ja że z',
    tr: 'bir ben bu sen ne beni gibi var yok için seni da',
  };
  let best = ['en', 0];
  for (const [l, w] of Object.entries(small)) {
    const n = w.split(' ').reduce((a, x) => a + t.split(` ${x} `).length - 1, 0);
    if (n > best[1]) best = [l, n];
  }
  return best[0];
}
// net: the internet, dir: where the files lie, ask: lyrics.cjs, sound: runs a line of code in SoundCloud's page, tell: {title, artist, state, text, ear}
// far: the sound of the Spotify app (hear.cjs)
// a song left early keeps what was written down after so many seconds
const EARLY = 30;
module.exports = ({ net, dir, ask, sound, tell, far = require('./hear.cjs')() }) => {
  const home = path.join(dir, 'nb-listen'),
    note = path.join(home, 'songs.json'),
    choice = path.join(home, 'model.json');
  let level = LEVELS[1];
  try {
    level = LEVELS.find(l => l.id == JSON.parse(fs.readFileSync(choice, 'utf8')).id) || level;
  } catch {}
  let on = false,
    loading = null,
    ear = '', // '', 'loading 40 %', 'failed', 'ready', 'gpu': the graphics card cannot run it
    win = null,
    awake = null,
    now = null, // the song
    timer = null,
    busy = false,
    row = [], // pieces of sound that wait for the model
    took = 0, // ms for the last window
    used = 0, // when it was needed last
    rest = 0, // on a slow PC it pauses twice as long as it took

    noted = null,
    last = '',
    sentText = '';
  // small corrections are not worth a new text
  const moved = (a, b) => {
    const t = x => [...x.matchAll(/^\[(\d+):([\d.]+)\]/gm)].map(m => +m[1] * 60 + +m[2]),
      A = t(a),
      B = t(b);
    return A.length != B.length || A.some((x, i) => Math.abs(x - B[i]) > 0.2);
  };
  const say = () => {
    if (!now) return;
    if (sentText && now.text && !moved(sentText, now.text)) now.text = sentText;
    sentText = now.text;
    const x = { title: now.title, artist: now.artist, state: now.state, text: now.text, ear: on ? ear : '', heard: !!now.found },
      k = JSON.stringify(x);
    if (k != last) tell(x);
    last = k;
  };
  const tellEar = s => {
    ear = s;
    if (now) say();
    else tell(null);
  };
  // ---- files ----
  const whole = ([f, , size]) => {
    try {
      return fs.statSync(path.join(home, f)).size == size;
    } catch {
      return false;
    }
  };
  async function load(l) {
    let done = 0;
    const ALL = l.files.reduce((n, f) => n + f[2], 0);
    for (const f of l.files) {
      if (whole(f)) {
        done += f[2];
        continue;
      }
      const to = path.join(home, f[0]),
        part = to + '.part',
        r = await net.fetch(f[1], { credentials: 'omit' });
      if (!r.ok || !r.body) throw Error('status ' + r.status);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      const h = crypto.createHash('sha256'),
        out = fs.openSync(part, 'w');
      let n = 0;
      try {
        for await (const b of r.body) {
          n += b.length;
          if (n > f[2] || !on || level != l) throw Error(n > f[2] ? 'size' : 'off');
          h.update(b);
          fs.writeSync(out, b);
          const s = `loading ${Math.floor((100 * (done + n)) / ALL)} %`;
          if (s != ear) tellEar(s);
        }
      } finally {
        fs.closeSync(out);
      }
      if (n != f[2] || h.digest('hex') != f[3]) throw Error('another file');
      fs.renameSync(part, to);
      done += n;
    }
  }
  // loads what is missing for the chosen model
  function fetchAll() {
    const l = level;
    if (l.files.every(whole)) return tellEar('ready');
    if (loading == l) return;
    loading = l;
    tellEar('loading 0 %');
    const end = s => {
      if (loading == l) loading = null;
      if (on && level == l) tellEar(s);
    };
    load(l).then(
      () => end('ready'),
      () => end('failed'),
    );
  }
  // ---- the model ----
  function open() {
    const ses = session.fromPartition('nb-ears'); // in memory
    if (!ses.protocol.isProtocolHandled('https'))
      ses.protocol.handle('https', q => {
        const u = new URL(q.url),
          p = u.pathname.slice(1),
          own = p == 'ears.html' || p == 'ears.js';
        if (u.host != 'ears.invalid' || !(own || LEVELS.some(l => l.files.some(f => f[0] == p)))) return new Response(null, { status: 404 });
        const from = path.join(own ? __dirname : home, p);
        // in pieces: some are hundreds of megabytes, and the game waits for nobody
        return new Response(own ? fs.readFileSync(from) : Readable.toWeb(fs.createReadStream(from, { highWaterMark: 1 << 20 })), {
          headers: {
            'content-length': String(fs.statSync(from).size),
            'content-type': TYPE[path.extname(p)],
            'cross-origin-opener-policy': 'same-origin',
            'cross-origin-embedder-policy': 'require-corp',
            'content-security-policy': "default-src 'self' blob:; script-src 'self' blob: 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:",
          },
        });
      });
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(https:\/\/ears\.invalid\/|blob:|devtools:)/.test(d.url) }));
    ses.setPermissionRequestHandler((_, __, cb) => cb(false));
    win = new BrowserWindow({ show: false, width: 300, height: 200, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('render-process-gone', shut);
    win.on('closed', () => (win = awake = null));
    awake = win
      .loadURL('https://ears.invalid/ears.html' + (level.gpu ? '?gpu' : ''))
      .then(() => win.webContents.executeJavaScript(`window.ready('${level.set}')`))
      .then(x => {
        // the game comes first
        try {
          os.setPriority(win.webContents.getOSProcessId(), os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {}
        return x;
      });
    return awake;
  }
  function shut() {
    const w = win;
    win = awake = null;
    if (w && !w.isDestroyed()) w.destroy();
  }
  // ---- what was found out about songs ----
  const notes = () => {
    if (noted) return noted;
    try {
      noted = JSON.parse(fs.readFileSync(note, 'utf8'));
    } catch {}
    return (noted = noted && typeof noted == 'object' && !Array.isArray(noted) ? noted : {});
  };
  // the words the player pasted, by song
  const mine = path.join(home, 'words.json');
  let pasted = null;
  const given = () => {
    if (pasted) return pasted;
    try {
      pasted = JSON.parse(fs.readFileSync(mine, 'utf8'));
    } catch {}
    return (pasted = pasted && typeof pasted == 'object' && !Array.isArray(pasted) ? pasted : {});
  };
  const store = (file, x) => {
    try {
      fs.mkdirSync(home, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(x));
      return true;
    } catch {
      return false;
    }
  };
  // what the model wrote down of a whole song already holds the times for the right words
  const known = (text, old, dur) => (old?.rank && old.to > dur * 0.85 ? learn(text, [{ from: 0, to: old.to, words: words(old.text).map(w => [w.w, w.t + LATE]) }]) : '');
  const fine = n => Array.isArray(n?.segs) && n.segs.length < 60 && n.segs.every(s => s && s.at >= 0 && s.rate > 0.3 && s.rate < 3 && (s.b === null || Number.isFinite(s.b)));
  function keep(s, segs) {
    const all = notes(),
      old = all[s.key];
    // words written down by a better model, or further into the song, are not replaced
    if (s.written && old?.rank && (old.rank > level.rank || (old.rank == level.rank && old.to > s.done))) return;
    delete all[s.key];
    all[s.key] = s.written ? { text: s.written, to: Math.round(s.done), rank: level.rank } : s.learned ? { text: s.learned, to: Math.round(s.to) } : { segs, to: Math.round(s.to), ...(s.picked != null && { pick: s.picked }) };
    for (const k of Object.keys(all).slice(0, -300)) delete all[k];
    store(note, all);
  }
  // ---- a song ----
  // one of several songs with this name is the one that is heard
  function pick(s, t, old) {
    Object.assign(s, { base: t.base, follow: t.follow, picked: t.base.length, tries: null, language: tongue(t.base) });
    if (!old) return;
    s.found = old.segs;
    s.full = old.to > s.dur * 0.85;
    s.text = retime(s.base, s.found);
    s.state = s.text ? 'there' : 'remix';
  }
  async function begin(s) {
    const own = given()[s.key],
      r = own ? { none: true, plain: own } : await ask(s.title, s.artist, s.dur);
    if (now != s) return;
    const base = r.text || r.base,
      old = notes()[s.key];
    Object.assign(s, { base, own: !!r.text, plain: r.plain });
    // written down by the model the last time
    if (!base && !r.plain && !r.failed && typeof old?.text == 'string') {
      Object.assign(s, { text: old.text, had: old.to, state: 'there', write: level.writes && (old.rank < level.rank || old.to < s.dur * 0.85) });
      return say();
    }
    if (!base && r.guesses && !r.plain) {
      s.tries = r.guesses.map(g => ({ base: g.base, hits: 0, follow: follow(words(g.base), { rate: g.rate, sure: g.sure }) }));
      const was = s.tries.find(t => t.base.length == old?.pick);
      if (was && fine(old)) pick(s, was, old);
      else s.state = 'remix';
      return say();
    }
    if (!base) {
      // the right words are known by now, and their times were already heard
      const text = r.plain && known(r.plain, old, s.dur);
      if (text) {
        keep(Object.assign(s, { learned: text, text, state: 'there', full: true, to: s.dur }));
        return say();
      }
      // a text only the model wrote is shown until the real one, found by now, has its times
      if (r.plain && typeof old?.text == 'string') Object.assign(s, { text: old.text, state: 'there', full: !old.rank });
      else if (!r.failed && !r.plain && on && level.writes) Object.assign(s, { write: true, state: 'write' });
      else Object.assign(s, { state: r.failed ? 'failed' : r.plain ? 'learn' : 'none' });
      if (r.failed) setTimeout(() => now == s && begin(s), 30000);
      return say();
    }
    s.language = tongue(base);
    s.follow = follow(words(base), { rate: r.rate || 1, sure: s.own || r.sure, own: s.own });
    if (fine(old)) {
      s.found = old.segs;
      s.full = old.to > s.dur * 0.85;
    }
    s.text = s.found ? retime(base, s.found) : s.own ? base : r.sure ? retime(base, s.follow.segs) : '';
    s.state = s.text ? 'there' : 'remix';
    say();
  }
  // every word of these counts: the song has no words yet, or nobody knows which song it is
  const everyWord = s => !s.follow && !!(s.plain || s.tries || s.write);
  async function step() {
    const s = now,
      need = s && !s.paused && !s.full && (s.follow || everyWord(s));
    // nothing to hear for a minute: the model gives its memory back
    if (need || busy) used = Date.now();
    else if (win && Date.now() - used > IDLE) shut();
    if (!on || ear != 'ready' || !need) return;
    if (everyWord(s)) return grab(s);
    if (s.calm > 4 && (s.skip = !s.skip)) return; // it fits for a while: half as often
    if (busy || Date.now() < rest) return;
    busy = true;
    try {
      await (awake || open());
      const x = await source(s).listen(WINDOW);
      if (now != s || !good(s, x)) return;
      if (s.to == null) s.first = x.from;
      // a jump of the player. Between two looks it is silent for up to 20 s when all fits
      s.gap ||= s.to != null && x.from > s.to + 20;
      s.to = x.to;
      const heard = await hearWords(s, x);
      if (now == s && heard) along(s, x, heard);
    } catch (e) {
      fell(e);
    } finally {
      busy = false;
    }
  }
  const source = s => (s.from == 'sp' ? far : { listen: n => sound(site.listen(n)) }),
    good = (s, x) => x && x.to - x.from > 6 && x.loud > 0.004 && !(x.to <= s.to + 1),
    fell = e => {
      global.__earErr = String(e).slice(0, 300);
      shut();
      if (/no graphics card for it/.test(e)) tellEar('gpu');
    };
  // the words of one piece of sound, with their times in the song
  async function hearWords(s, x) {
    const began = Date.now(),
      wave = JSON.stringify(String(x.sound).replace(/[^A-Za-z0-9+/=]/g, ''));
    // nobody knows yet which song it is: the language is asked for until three answers agree
    if ((s.write || s.tries) && !s.sureOf) {
      s.votes ??= {};
      const say = await win.webContents.executeJavaScript(`window.tongue(${wave})`);
      if (/^[a-z]{2,3}$/.test(say)) s.votes[say] = (s.votes[say] || 0) + 1;
      const [best] = Object.entries(s.votes).sort((a, b) => b[1] - a[1]);
      if (best) s.language = best[0];
      s.sureOf = best?.[1] >= 3;
    }
    const got = await win.webContents.executeJavaScript(`window.hear(${wave},'${s.language || tongue(s.plain || s.tries?.[0].base || '')}')`);
    took = Date.now() - began;
    rest = took > 1000 ? Date.now() + Math.min(20000, took * 2) : 0;
    return Array.isArray(got) && got.filter(w => typeof w?.[0] == 'string' && Number.isFinite(w[1])).map(([w, t]) => [w, x.from + t]);
  }
  // Takes the sound piece by piece without a hole and puts it in a row. The model works through it at its own speed, on a busy graphics card even after the song is over
  async function grab(s) {
    if (s.from == 'sc' && (await soon(s))) return chew();
    if (now != s || !everyWord(s)) return;
    const least = level.win || WINDOW,
      place = s.pos + (Date.now() - s.posAt) / 1000, // in the song, now
      since = s.to != null && place > s.to ? place - s.to : 0;
    // words that are told ahead are better the more often it listens, if the model keeps up
    const quick = s.plain && !row.length && took < 3000 ? 3.5 : 99;
    if (s.grabs || (s.to != null && since < Math.min(quick, level.step || 8) && !(s.dur - place < 7 && since > 3))) return;
    s.grabs = true;
    try {
      const x = await source(s).listen(Math.min(28, Math.max(least, Math.ceil(since + 3))));
      if (now != s || !everyWord(s) || !good(s, x)) return;
      if (s.to == null) s.first = x.from;
      s.hole ||= s.to != null && x.from > s.to + 2;
      s.to = x.to;
      if (row.length < 14) row.push([s, x]);
      else s.hole = true;
    } finally {
      s.grabs = false;
    }
    await chew();
  }
  // SoundCloud's player has the next seconds already: they are heard before they are sung, one piece after the other. false: it has none, so what is playing is listened to
  async function soon(s) {
    if (s.grabs) return true;
    if (s.to != null && !s.early) return false; // it began the other way
    s.grabs = true;
    try {
      const place = s.pos + (Date.now() - s.posAt) / 1000,
        WIDE = Math.min(28, Math.max(20, level.win || 0)),
        // a piece begins a little inside the one before, so that no word is cut. After a jump of the player it goes on where that is
        from = s.to == null || place > s.to + 3 ? Math.max(0, place - 4) : Math.max(0, s.to - 9),
        x = row.length > 2 ? null : await sound(site.ahead(from, WIDE, s.dur));
      if (now != s || !everyWord(s)) return true;
      if (!x?.early) return !!s.early;
      if (x.to - x.from < 6 || (s.to != null && x.to < Math.min(s.to + 5, s.dur - 1)) || x.to <= (s.to ?? -1) + 0.5) return s.early = true;
      if (s.to == null) s.first = x.from;
      s.hole ||= s.to != null && x.from > s.to + 2;
      Object.assign(s, { early: true, to: x.to });
      if (x.loud > 0.004) row.push([s, { ...x, sound: x.pcm }]);
      return true;
    } finally {
      s.grabs = false;
    }
  }
  async function chew() {
    if (busy) return;
    busy = true;
    try {
      while (row.length && on && ear == 'ready') {
        const [s, x] = row.shift();
        if (!everyWord(s) || s.full) continue;
        // of a song that is over only what will be noted is worth the work
        if (now != s && !((s.write ? s.to > Math.min(EARLY, s.dur * 0.5) : s.plain && s.to > s.dur * 0.85) && !s.hole && s.first < 15)) continue;
        await (awake || open());
        const heard = await hearWords(s, x);
        if (!heard) continue;
        (s.all ??= []).push({ from: x.from, to: x.to, words: heard, language: s.language });
        s.done = x.to;
        if (s.tries) choose(s, x, heard);
        else if (s.write) down(s);
        else if (x.to > s.dur * 0.85 && !s.hole && s.first < 15 && (s.learned = learn(s.plain, s.all))) {
          keep(s);
          ready(s, s.learned);
        }
        if (now == s && s.plain && !s.tries && !s.write) live(s);
      }
    } catch (e) {
      row.length = 0;
      fell(e);
    } finally {
      busy = false;
    }
  }
  // the words are known but not when they are sung: from what was heard so far the next lines are told ahead
  function live(s) {
    const text = ahead(s.plain, s.all, s.done, s.dur);
    if (!text) return;
    Object.assign(s, { text, state: 'there', live: true });
    say();
  }
  // which of several songs with this name is it?
  function choose(s, x, heard) {
    for (const t of s.tries) t.hits += t.follow.hear(x.from, x.to, heard);
    // the one most words were heard of; some entries hold only a part of the song, so the longer one wins a draw
    const count = t => t.follow.segs.reduce((n, g) => n + (g.hits?.length || 0), 0),
      [a, b] = [...s.tries].sort((p, q) => q.hits - p.hits || count(q) - count(p) || q.base.length - p.base.length);
    if (a.hits >= 2 && (a.hits > (b?.hits || 0) || a.hits >= 3)) {
      pick(s, a);
      s.hits = a.hits;
      s.found = a.follow.segs.map(({ at, rate, b }) => ({ at, rate, b }));
      s.text = retime(s.base, s.found);
      s.state = 'there';
    } else if (!a.hits && x.to > (level.writes ? Math.min(50, s.dur * 0.35) : Math.min(100, s.dur * 0.6))) {
      // another song with the same name
      s.tries = null;
      if (level.writes) s.write = true;
      else s.full = true;
      s.state = level.writes ? 'write' : 'none';
    } else return;
    if (now == s) say();
  }
  // the song is already played again when its text is ready: here it is
  function ready(s, text) {
    if (!now || now == s || now.key != s.key || (now.text && !s.learned)) return;
    Object.assign(now, { text, state: 'there', full: !!s.learned });
    say();
  }
  // a song without words online: what was heard so far becomes its text
  function down(s) {
    // heard ahead: what it says comes in time for this play already
    if (s.early && now == s && !(s.done < s.had)) {
      const soon = write(s.all.filter(a => a.language == s.language), 3);
      if (soon) {
        Object.assign(s, { text: soon, state: 'there' });
        say();
      }
    }
    if (s.done < Math.min(EARLY, s.dur * 0.5) || s.hole || s.first >= 15) return;
    const text = write(s.all.filter(a => a.language == s.language)),
      end = s.done > s.dur - 8;
    if (text) {
      s.written = text;
      keep(s);
      ready(s, text);
    }
    if (end) {
      s.full = true;
      if (!text && !s.text) s.state = 'none';
      if (now == s) say();
    }
  }
  // the times of known words
  function along(s, x, heard) {
    const ok = s.follow.hear(x.from, x.to, heard),
      segs = s.follow.segs;
    s.hits = (s.hits || 0) + ok;
    s.calm = ok && segs.length == s.pieces ? (s.calm || 0) + 1 : 0;
    s.pieces = segs.length;
    // the times of the song itself are right as a rule, and are moved only when they are clearly off
    const off = s.own && segs.length == 1 && Math.abs(segs[0].b) < 1;
    const unsure = s.own && s.hits < 5;
    if (!off && !unsure && s.hits) {
      s.found = segs.map(({ at, rate, b }) => ({ at, rate, b }));
      s.text = retime(s.base, s.found);
      s.state = 'there';
      say();
      if (!s.gap && s.first < 15 && x.to > s.dur * 0.4) keep(s, s.follow.whole());
    } else if (s.own && s.hits > 5 && off) s.full = true; // checked, it fits
  }
  return {
    // the switch of the player
    on: v => {
      if (on == !!v) return;
      on = !!v;
      if (!on) {
        clearInterval(timer);
        timer = null;
        shut();
        row.length = 0;
        sound(site.deaf);
        far.song(null);
        return tellEar('');
      }
      timer = setInterval(step, EVERY);
      fetchAll();
    },
    again: () => on && ear == 'failed' && fetchAll(),
    // the models for the page where the player picks one
    models: () => ({
      on,
      ear: on ? ear : '',
      list: LEVELS.map(l => ({
        id: l.id,
        name: l.name,
        for: l.for,
        mb: Math.round(l.files.reduce((n, f) => n + f[2], 0) / 1e6),
        gpu: !!l.gpu,
        there: l.files.every(whole),
        picked: l == level,
      })),
    }),
    use: id => {
      const l = LEVELS.find(l => l.id == id);
      if (!l || l == level) return;
      level = l;
      try {
        fs.mkdirSync(home, { recursive: true });
        fs.writeFileSync(choice, JSON.stringify({ id }));
      } catch {}
      shut();
      rest = row.length = 0;
      now = null; // the song begins anew with it
      if (on) fetchAll();
      else tell(null);
    },
    // takes the files of a model away again, what the others need stays
    drop: id => {
      const l = LEVELS.find(l => l.id == id);
      if (!l || (l == level && on)) return;
      if (l == level) shut();
      for (const [f] of l.files) if (f.startsWith(`model/${l.set}/`)) fs.rmSync(path.join(home, f), { force: true });
    },
    // once a second: {title, artist, dur, paused, from: 'sc' or 'sp'}, or null
    song: x => {
      const key = x && x.dur > 0 ? JSON.stringify([x.title, x.artist, Math.round(x.dur)]) : '';
      // the same song from its start again (repeat, or a click on "back"): it begins anew, with what was found the last time
      const anew = key && now?.key == key && x.pos < 12 && now.pos > x.pos + 8;
      if (key != (now?.key || '') || anew) {
        last = sentText = '';
        now = key ? { key, title: x.title, artist: x.artist, dur: x.dur, state: 'asking', text: '' } : null;
        if (!now) return tell(null);
        say();
        now.begun = begin(now);
      }
      if (now) Object.assign(now, { paused: !!x.paused, from: x.from, pos: +x.pos || 0, posAt: Date.now() });
      far.song(on && x?.from == 'sp' && !now?.full ? x : null);
    },
    // the words the player found for the song that plays. Empty: back to what is known without them
    give: text => {
      if (!now) return false;
      const all = given(),
        t = clean(text);
      if (text && t.split(/\s+/).length < 12) return false;
      const old = notes()[now.key];
      // times found for other words are of no use any more, what the model itself wrote down is
      if (old && !old.rank) {
        delete notes()[now.key];
        store(note, notes());
      }
      delete all[now.key];
      if (t) all[now.key] = t;
      for (const k of Object.keys(all).slice(0, -300)) delete all[k];
      now = null; // the song begins anew with them
      return store(mine, all);
    },
    its: () => now && { title: now.title, artist: now.artist, state: now.state, text: given()[now.key] || '' },
    step,
    isOn: () => on,
    ear: () => (on ? ear : ''),
    // the words for any song
    get: async (title, artist, dur) => {
      const key = JSON.stringify([title, artist, Math.round(dur)]);
      if (now?.key == key) {
        const s = now;
        await s.begun;
        return { text: s.text, state: s.state, ear };
      }
      const r = await ask(title, artist, dur);
      if (r.text) return { text: r.text, state: 'there' };
      if (r.guesses) return { state: 'remix' };
      if (!r.base) return { state: r.failed ? 'failed' : r.plain ? 'learn' : 'none' };
      return r.sure ? { text: retime(r.base, follow(words(r.base), { rate: r.rate, sure: true }).segs), state: 'there' } : { state: 'remix' };
    },
    close: () => {
      clearInterval(timer);
      far.song(null);
      shut();
    },
    at: () => now && {
      state: now.state, ear, to: now.to, hits: now.hits, found: now.found, language: now.language, looks: now.all?.length, row: row.length, done: now.done, hole: now.hole, first: now.first, level: level.id, far: far.at?.(),
      took,
      full: now.full,
    },
  };
};
Object.assign(module.exports, { tongue, LEVELS });
