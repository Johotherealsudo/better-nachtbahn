// "Listen along": finds out on this PC when the words of a song are sung. The text comes from LRCLIB (lyrics.cjs), a small speech model hears the song that is
// playing on SoundCloud's page, and follow.cjs lays the one on the other. Nothing that was heard is kept or leaves this PC, only the times found are noted.
// The model is loaded once, when the player switches it on. Every file has to be exactly the one this version was tested with.
const { BrowserWindow, session } = require('electron'),
  crypto = require('crypto'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  site = require('./site.cjs'),
  { follow, words, retime, learn } = require('./follow.cjs');
const HF = 'https://huggingface.co/onnx-community/whisper-base_timestamped/resolve/608c49e61301901684bc36cac8f74b95ff6b5a8e/',
  NPM = 'https://cdn.jsdelivr.net/npm/',
  FILES = [
    ['transformers.js', NPM + '@huggingface/transformers@4.4.0/dist/transformers.web.min.js', 528524, '7e3daf9b01dc987c4470fb3809d1553601a20c55b1c555dca0640f1dccd42fd1'],
    ['ort.js', NPM + 'onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs', 77024, '51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd'],
    ['ort.wasm', NPM + 'onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm', 14848852, '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'],
    ['model/whisper/config.json', HF + 'config.json', 2243, 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b'],
    ['model/whisper/generation_config.json', HF + 'generation_config.json', 3832, '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0'],
    ['model/whisper/preprocessor_config.json', HF + 'preprocessor_config.json', 339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
    ['model/whisper/tokenizer.json', HF + 'tokenizer.json', 2480466, '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
    ['model/whisper/tokenizer_config.json', HF + 'tokenizer_config.json', 282682, '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573'],
    ['model/whisper/onnx/encoder_model_quantized.onnx', HF + 'onnx/encoder_model_quantized.onnx', 23159167, '2714484ebe1bae7c1646e8eadb768bb9d415cf11763466d21f23039a29c62e6f'],
    ['model/whisper/onnx/decoder_model_merged_quantized.onnx', HF + 'onnx/decoder_model_merged_quantized.onnx', 53712708, 'cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db'],
  ],
  ALL = FILES.reduce((n, f) => n + f[2], 0),
  TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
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
module.exports = ({ net, dir, ask, sound, tell }) => {
  const home = path.join(dir, 'nb-listen'),
    note = path.join(home, 'songs.json');
  let on = false,
    loading = null,
    ear = '', // '', 'loading 40 %', 'failed', 'ready'
    win = null,
    awake = null,
    now = null, // the song
    timer = null,
    busy = false,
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
  async function load() {
    let done = 0;
    for (const f of FILES) {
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
          if (n > f[2] || !on) throw Error(on ? 'size' : 'off');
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
  // ---- the model ----
  function open() {
    const ses = session.fromPartition('nb-ears'); // in memory
    if (!ses.protocol.isProtocolHandled('https'))
      ses.protocol.handle('https', q => {
        const u = new URL(q.url),
          p = u.pathname.slice(1),
          own = p == 'ears.html' || p == 'ears.js';
        if (u.host != 'ears.invalid' || !(own || FILES.some(f => f[0] == p))) return new Response(null, { status: 404 });
        return new Response(fs.readFileSync(path.join(own ? __dirname : home, p)), {
          headers: {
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
      .loadURL('https://ears.invalid/ears.html')
      .then(() => win.webContents.executeJavaScript('window.ready()'))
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
  const fine = n => Array.isArray(n?.segs) && n.segs.length < 60 && n.segs.every(s => s && s.at >= 0 && s.rate > 0.3 && s.rate < 3 && (s.b === null || Number.isFinite(s.b)));
  function keep(s, segs) {
    const all = notes();
    delete all[s.key];
    all[s.key] = s.learned ? { text: s.learned, to: Math.round(s.to) } : { segs, to: Math.round(s.to), ...(s.picked != null && { pick: s.picked }) };
    for (const k of Object.keys(all).slice(0, -300)) delete all[k];
    try {
      fs.mkdirSync(home, { recursive: true });
      fs.writeFileSync(note, JSON.stringify(all));
    } catch {}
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
    const r = await ask(s.title, s.artist, s.dur);
    if (now != s) return;
    const base = r.text || r.base,
      old = notes()[s.key];
    Object.assign(s, { base, own: !!r.text, plain: r.plain });
    if (!base && r.guesses && !r.plain) {
      s.tries = r.guesses.map(g => ({ base: g.base, hits: 0, follow: follow(words(g.base), { rate: g.rate, sure: g.sure }) }));
      const was = s.tries.find(t => t.base.length == old?.pick);
      if (was && fine(old)) pick(s, was, old);
      else s.state = 'remix';
      return say();
    }
    if (!base) {
      if (r.plain && typeof old?.text == 'string') Object.assign(s, { text: old.text, state: 'there', full: true });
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
  async function step() {
    const s = now,
      need = s && !s.paused && s.from == 'sc' && !s.full && (s.follow || s.plain || s.tries);
    // nothing to hear for a minute: the model gives its memory back
    if (need) used = Date.now();
    else if (win && !busy && Date.now() - used > IDLE) shut();
    if (now?.calm > 4 && (now.skip = !now.skip)) return; // it fits for a while: half as often
    if (!on || busy || Date.now() < rest || ear != 'ready' || !s || s.paused || s.from != 'sc' || s.full || !(s.follow || s.plain || s.tries)) return;
    busy = true;
    try {
      await (awake || open());
      const x = await sound(site.listen(WINDOW));
      if (now != s || !x || !(x.to - x.from > 6) || !(x.loud > 0.004) || x.to <= s.to + 1) return;
      const began = Date.now();
      const got = await win.webContents.executeJavaScript(`window.hear(${JSON.stringify(String(x.sound).replace(/[^A-Za-z0-9+/=]/g, ''))},'${s.language || tongue(s.plain || s.tries[0].base)}')`);
      took = Date.now() - began;
      rest = took > 1000 ? Date.now() + Math.min(20000, took * 2) : 0;
      if (now != s || !Array.isArray(got)) return;
      const heard = got.filter(w => typeof w?.[0] == 'string' && Number.isFinite(w[1])).map(([w, t]) => [w, x.from + t]);
      // heard from the start on? Only then the times count for the whole song
      if (s.to == null) s.first = x.from;
      // a jump of the player. Between two looks it is silent for up to 20 s when all fits, for words without times every second counts
      s.gap ||= s.to != null && x.from > s.to + (s.plain && !s.follow && !s.tries ? 4 : 20);
      s.to = x.to;
      if (s.tries) {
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
          say();
        } else if (!a.hits && x.to > Math.min(100, s.dur * 0.6)) {
          s.full = true;
          s.state = 'none';
          say();
        }
        return;
      }
      if (s.plain && !s.follow) {
        (s.all ??= []).push({ from: x.from, to: x.to, words: heard });
        if (x.to > s.dur * 0.9 && !s.gap && s.first < 15) {
          const text = learn(s.plain, s.all);
          if (text) {
            s.learned = text;
            keep(s);
          }
        }
        return;
      }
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
    } catch (e) {
      global.__earErr = String(e).slice(0, 300);
      shut();
    } finally {
      busy = false;
    }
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
        sound(site.deaf);
        return tellEar('');
      }
      timer = setInterval(step, EVERY);
      tellEar(FILES.every(whole) ? 'ready' : 'loading 0 %');
      if (ear == 'ready') return;
      loading ??= load().then(
        () => on && tellEar('ready'),
        () => on && tellEar('failed'),
      );
      loading.finally(() => (loading = null));
    },
    again: () => {
      if (on && ear == 'failed' && !loading) loading = load().then(() => on && tellEar('ready'), () => on && tellEar('failed')).finally(() => (loading = null));
    },
    // once a second: {title, artist, dur, paused, from: 'sc' or 'sp'}, or null
    song: x => {
      const key = x && x.dur > 0 ? JSON.stringify([x.title, x.artist, Math.round(x.dur)]) : '';
      if (key != (now?.key || '')) {
        last = sentText = '';
        now = key ? { key, title: x.title, artist: x.artist, dur: x.dur, state: 'asking', text: '' } : null;
        if (!now) return tell(null);
        say();
        now.begun = begin(now);
      }
      if (now) Object.assign(now, { paused: !!x.paused, from: x.from });
    },
    step,
    isOn: () => on,
    ear: () => (on ? ear : ''),
    // the words for any song, also one of the Spotify app, which is not listened to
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
      shut();
    },
    at: () => now && { state: now.state, ear, to: now.to, hits: now.hits, found: now.found, took, full: now.full },
  };
};
Object.assign(module.exports, { tongue, FILES });
