// The words of a song with their times, from the free public service LRCLIB. Asked only while "Lyrics on the road" is on. It gets title, artist and length of the song, nothing else.
const HOST = 'https://lrclib.net/api/';
const plain = s =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
// "Name - Song (prod. X) [Official Video]" becomes "Name - Song"
const tidy = s =>
  String(s || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[([{][^)\]}]*\b(prod|official|video|audio|lyrics?|visuali[sz]er|feat|ft|hd|hq|4k|premiere|free|out now)\b[^)\]}]*[)\]}]/gi, ' ')
    .replace(/\s(prod(\.|uced)? by|prod\.|feat\.?|ft\.)\s.*$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// A remix, a faster or a slower version is sung with the words of the song it was made from. {name} is the title of that one, kind: fast, slow, mix or '' (the song itself)
const FAST = /\b(sped|speed(ed)?)[\s-]*up\b|\bnightcore\b|\bfast(er)?\b/i,
  SLOW = /\bslow(ed|er)?\b|\bdaycore\b/i,
  MIX = /\b(re-?mix(ed)?|bootleg|flip|mash-?up|edit|rework|refix|vip|hardstyle|hardtekk?|techno|phonk|drill|jersey club|drum (&|and|n) bass|dnb|reverb|bass ?boosted|8d|tik ?tok|mix|version|cover|live|acoustic|extended)\b/i;
function origin(title) {
  const t = tidy(title),
    all = String(title || ''), // also what stands in [brackets]
    kind = FAST.test(all) ? 'fast' : SLOW.test(all) ? 'slow' : MIX.test(all) ? 'mix' : '',
    odd = s => FAST.test(s) || SLOW.test(s) || MIX.test(s);
  if (!kind) return { name: t, kind };
  let name = t
    .replace(/[([{]([^)\]}]*)[)\]}]?/g, (all, s) => (odd(s) ? ' ' : all))
    .split(/\s+[-–—|~]\s+/)
    .filter((p, i) => !i || !odd(p))
    .join(' - ');
  // without brackets: what stands at the end, "Song sped up", "Song slowed + reverb"
  name = name.replace(/[\s,]+((ultra|super|slightly|perfectly)\s+)?((sped|speed(ed)?)[\s-]*up|nightcore|slow(ed|er)?|daycore|re-?mix|reverb|hardstyle|bass ?boosted|tik ?tok|version|\+|&|and|\s)+$/i, '');
  return { name: name.replace(/\s+/g, ' ').trim(), kind };
}
// what to ask for: SoundCloud names the uploader as artist, and the real one often stands in the title
function asks(title, artist) {
  const t = tidy(title),
    parts = t.split(/\s+[-–—|]\s+/),
    out = [[tidy(artist), t]];
  if (parts.length > 1) out.unshift([parts[0].split(/\s*(?:,|&|\+|\sx\s)\s*/i)[0], parts.slice(1).join(' ')]);
  return out.filter(([, b]) => b);
}
// "lyricsfile" is a small YAML text with a time for every word. Only its times and words are read, line by line, and written as
// [01:02.500]<01:02.500>one <01:02.900>two <01:03.400>
const mark = ms => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`;
const scalar = s => {
  s = s.trim();
  if (s[0] == "'") s = s.slice(1, s.length > 1 && s.endsWith("'") ? -1 : undefined).replaceAll("''", "'");
  else if (s[0] == '"')
    try {
      s = JSON.parse(s);
    } catch {
      return '';
    }
  return String(s).replace(/[<>[\]\r\n]/g, '').trim();
};
function wordTimes(file) {
  const out = [];
  let line = null,
    word = null;
  const body = String(file || '').split(/^lines:[ \t]*$/m)[1];
  if (!body || file.length > 400000) return '';
  for (const l of body.split('\n')) {
    if (/^[a-z_]+:/.test(l)) break; // the next chapter
    const m = /^( *)(- )?(text|start_ms|end_ms): ?(.*)$/.exec(l);
    if (!m) continue;
    const deep = m[1].length + (m[2] ? 2 : 0) > 2,
      n = Number(m[4]);
    if (m[2] && !deep) out.push((line = { words: [], word: (word = null) }));
    if (!line) continue;
    if (m[2] && deep) line.words.push((word = {}));
    const to = deep ? word : line;
    if (!to) continue;
    if (m[3] == 'text') to.text = scalar(m[4]);
    else if (n >= 0 && n < 36e5) to[m[3]] = n;
  }
  if (!out.some(l => l.words.length > 1)) return '';
  return out
    .filter(l => l.start_ms >= 0)
    .map(l => {
      const w = l.words.filter(x => x.text && x.start_ms >= 0),
        fine = w.length && w.map(x => x.text).join(' ') == (l.text || '').replace(/\s+/g, ' ') && w.every((x, i) => !i || x.start_ms >= w[i - 1].start_ms);
      if (!fine) return `[${mark(l.start_ms)}]${l.text || ''}`;
      return `[${mark(l.start_ms)}]${w.map(x => `<${mark(x.start_ms)}>${x.text} `).join('')}${l.end_ms > w.at(-1).start_ms ? `<${mark(l.end_ms)}>` : ''}`;
    })
    .join('\n');
}
// where the lines with words begin, in seconds
const begins = text => [...text.matchAll(/^\[(\d+):(\d+(?:\.\d+)?)\](?=\s*\S)/gm)].map(m => +m[1] * 60 + +m[2]);
// do two entries tell the same times? The usual distance from a line to the nearest one of the other
function same(a, b) {
  if (!a.length || !b.length) return false;
  let j = 0;
  const d = a
    .map(t => {
      while (j + 1 < b.length && Math.abs(b[j + 1] - t) <= Math.abs(b[j] - t)) j++;
      return b[j] - t;
    })
    .sort((x, y) => x - y);
  return Math.abs(d[d.length >> 1]) < 0.3 && d[Math.floor(d.length * 0.8)] - d[Math.floor(d.length * 0.2)] < 0.8;
}
// the same artist? "Yung Palo" is "Yungpalo" for others, so it is also compared without the gaps
const joined = s => plain(s).replaceAll(' ', '');
function sameArtist(who) {
  const names = new Set(plain(who.join(' ')).split(' ').filter(w => w.length > 1)),
    whole = who.map(joined).filter(w => w.length > 3);
  return artist => {
    if (!names.size) return true;
    if (plain(artist).split(' ').some(w => names.has(w))) return true;
    return String(artist || '').split(/[,;&]|\s+(?:feat\.?|ft\.?|x)\s+/i).some(a => whole.includes(joined(a)));
  };
}
// the entry that is this very recording: name, artist and length fit, or the words or times would be wrong
function best(list, title, dur, who, any = false) {
  const want = plain(title),
    his = sameArtist([].concat(who));
  const fit = (Array.isArray(list) ? list : [])
    .filter(x => typeof x?.syncedLyrics == 'string' && x.syncedLyrics.length < 60000)
    .filter(x => his(x.artistName))
    .map(x => ({ x, name: plain(tidy(x.trackName)), off: Math.abs((+x.duration || 0) - dur) }))
    .filter(({ name, off }) => name && (any || off <= 4) && (` ${want} `.includes(` ${name} `) || ` ${name} `.includes(` ${want} `)))
    .map(f => {
      const exact = wordTimes(f.x.lyricsfile);
      const text = exact || f.x.syncedLyrics;
      return { ...f, exact, text, at: begins(text) };
    });
  // Players have sent these times, and some are wrong. The ones that most others agree with are taken, best with a time for every word.
  for (const a of fit) a.votes = fit.reduce((n, b) => n + (a == b || same(a.at, b.at) ? (any || b.off < 1.5 ? 2 : 1) : 0), 0);
  const most = Math.max(0, ...fit.map(f => f.votes));
  fit.sort((a, b) => (b.exact && b.votes >= most / 2) - (a.exact && a.votes >= most / 2) || b.votes - a.votes || a.off - b.off);
  const first = fit[0];
  if (!any || !first) return first?.text || '';
  // the length of the original is the one most of those with the same times have
  const long = fit.filter(f => f == first || same(first.at, f.at)).map(f => +f.x.duration || 0).filter(Boolean).sort((x, y) => x - y);
  return { text: first.text, dur: long[long.length >> 1] || 0, name: first.name };
}
// The words without times. Another length does no harm: the model hears where each word is sung, and a wrong text is noticed there
function bare(list, title, dur, who) {
  const want = plain(title),
    his = sameArtist([].concat(who)),
    off = x => Math.abs((+x.duration || 0) - dur);
  return (
    (Array.isArray(list) ? list : [])
      .filter(x => {
        const name = plain(tidy(x?.trackName));
        if (typeof x?.plainLyrics != 'string' || x.plainLyrics.length < 80 || x.plainLyrics.length > 20000 || !name || !his(x.artistName)) return false;
        return off(x) <= 4 ? ` ${want} `.includes(` ${name} `) || ` ${name} `.includes(` ${want} `) : want == name;
      })
      .sort((x, y) => off(x) - off(y))[0]?.plainLyrics || ''
  );
}
const GAP = 120; // ms between two questions
module.exports = (net, dir) => {
  const known = new Map(),
    amll = require('./amll.cjs')(net, dir, plain),
    mux = require('./mux.cjs')(net);
  // the second source, which must never keep the first one from answering
  const second = async (title, artist) => {
    for (const [by, name] of asks(title, artist)) {
      const x = await amll(name, `${by} ${artist}`).catch(() => null);
      if (x) return x;
    }
    return null;
  };
  // the third one, for a song of this name by this artist only
  const third = async (title, artist, dur) => {
    for (const [by, name] of asks(title, artist)) {
      const x = await mux(name, by, dur).catch(() => null);
      if (x && plain(tidy(x.title)) == plain(name) && sameArtist([by, artist])(x.artist)) return { ...x, off: Math.abs(x.dur - dur) };
    }
    return null;
  };
  // The service is free and answers no more when it is asked too quickly (somebody skips through songs): one question after the other, and a second try after a pause
  let line = Promise.resolve();
  const get = words => {
    const mine = line.then(() => load(HOST + 'search?' + new URLSearchParams(words)));
    line = mine.catch(() => {}).then(() => new Promise(r => setTimeout(r, GAP)));
    return mine;
  };
  const load = async (u, again = true) => {
    const r = await net.fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(12000) });
    if (again && (r.status == 429 || r.status >= 500)) {
      await new Promise(f => setTimeout(f, Math.min(10, Math.max(2, +r.headers?.get('retry-after') || 0)) * 1000));
      return load(u, false);
    }
    if (!r.ok) throw Error('status ' + r.status);
    const t = await r.text();
    if (t.length > 3e6) throw Error('size');
    return JSON.parse(t);
  };
  // the song a remix was made from: {base} its text with its own times. rate: seconds of this song for one of the original, sure: the whole song, only faster or slower
  const older = async (title, artist, dur) => {
    const o = origin(title),
      speed = (long, name) => {
        // the song itself, only some seconds longer or shorter than the entry (a cut end, another album): shown at once, and moved when it is heard elsewhere
        if (!o.kind && name == plain(o.name) && Math.abs(dur - long) <= Math.max(12, dur * 0.1)) return { rate: 1, sure: true };
        const r = dur / long,
          sure = (o.kind == 'fast' && r > 0.6 && r < 0.97) || (o.kind == 'slow' && r > 1.03 && r < 1.7);
        return { rate: sure ? r : 1, sure };
      };
    for (const [by, name] of asks(o.name, artist)) {
      const f = best(await get({ q: `${by} ${name}`.trim() }), name, dur, [by, artist], true);
      if (!f || !f.dur) continue;
      return { base: f.text, ...speed(f.dur, f.name) };
    }
    // The uploader is not the artist and nobody names one: songs of exactly this name by others. Which one it is can only be heard (listen.cjs)
    const name = asks(o.name, '').at(-1)?.[1] || '',
      want = plain(name);
    if (want.length < 4) return null;
    const by = new Map();
    for (const x of await get({ track_name: name })) {
      if (plain(origin(x?.trackName).name) != want) continue;
      const a = plain(x.artistName);
      by.set(a, [...(by.get(a) || []), x]);
    }
    const guesses = [...by.values()]
      .sort((a, b) => b.length - a.length)
      .map(l => best(l, name, dur, '', true))
      .filter(f => f && f.dur)
      .slice(0, 3)
      .map(f => ({ base: f.text, ...speed(f.dur) }));
    return guesses.length ? { guesses } : null;
  };
  // {text} the lines with times, {base, rate, sure} those of the original, {none} there are none (plain: only the words, without times), {failed} no answer
  return async (title, artist, dur) => {
    title = String(title || '').slice(0, 200);
    artist = String(artist || '').slice(0, 200);
    dur = +dur || 0;
    if (!title || !(dur > 0)) return { none: true };
    const key = JSON.stringify([title, artist, Math.round(dur)]);
    if (known.has(key)) return known.get(key);
    try {
      let text = '',
        raw = '';
      for (const [by, name] of asks(title, artist)) {
        const who = [by, artist],
          one = by.replace(/\s+/g, '');
        // the last two are for an artist whose name is written with or without a gap elsewhere
        for (const q of [
          { track_name: name, ...(by && { artist_name: by }) },
          { q: `${by} ${name}`.trim() },
          ...(one != by ? [{ track_name: name, artist_name: one }] : []),
          ...(by ? [{ track_name: name }] : []),
        ]) {
          const list = await get(q);
          text = best(list, name, dur, who);
          if (text) break;
          raw ||= bare(list, name, dur, who);
        }
        if (text) break;
      }
      // Timed by hand for every word: better than lines only, as long as both tell the same times. Alone it counts when the length fits
      if (!text.includes('<')) {
        const x = await second(title, artist);
        if (x && (text ? same(begins(text), begins(x.text)) : x.dur > 0 && dur - x.dur > -2 && dur - x.dur < 30)) text = x.text;
      }
      const more = text || origin(title).kind ? null : await third(title, artist, dur);
      if (more?.text && more.off <= 4) text = more.text;
      raw ||= more?.plain || '';
      let base = text ? null : more?.text && more.off <= Math.max(12, dur * 0.1) ? { base: more.text, rate: 1, sure: true } : await older(title, artist, dur);
      if (!text && (!base || base.guesses)) {
        const x = origin(title).kind && (await second(origin(title).name, artist));
        if (x) base = { base: x.text, rate: 1, sure: false };
      }
      const out = text ? { text } : base || { none: true, ...(raw && { plain: raw }) };
      if (known.size > 60) known.clear();
      known.set(key, out);
      return out;
    } catch {
      return { failed: true };
    }
  };
};
Object.assign(module.exports, { tidy, origin, asks, best, wordTimes, same });
