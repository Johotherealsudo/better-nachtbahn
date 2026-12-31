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
// the entry that is this very recording: name, artist and length fit, or the words or times would be wrong
function best(list, title, dur, who) {
  const want = plain(title),
    names = new Set(plain(who).split(' ').filter(w => w.length > 1));
  const fit = (Array.isArray(list) ? list : [])
    .filter(x => typeof x?.syncedLyrics == 'string' && x.syncedLyrics.length < 60000)
    .filter(x => !names.size || plain(x.artistName).split(' ').some(w => names.has(w)))
    .map(x => ({ x, name: plain(tidy(x.trackName)), off: Math.abs((+x.duration || 0) - dur) }))
    .filter(({ name, off }) => name && off <= 4 && (` ${want} `.includes(` ${name} `) || ` ${name} `.includes(` ${want} `)))
    .map(f => {
      const exact = wordTimes(f.x.lyricsfile);
      return { ...f, exact, text: exact || f.x.syncedLyrics, at: begins(exact || f.x.syncedLyrics) };
    });
  // Players have sent these times, and some are wrong. The ones that most others agree with are taken, best with a time for every word.
  for (const a of fit) a.votes = fit.reduce((n, b) => n + (a == b || same(a.at, b.at) ? (b.off < 1.5 ? 2 : 1) : 0), 0);
  const most = Math.max(0, ...fit.map(f => f.votes));
  return fit.sort((a, b) => (b.exact && b.votes >= most / 2) - (a.exact && a.votes >= most / 2) || b.votes - a.votes || a.off - b.off)[0]?.text || '';
}
module.exports = net => {
  const known = new Map();
  const get = async words => {
    const r = await net.fetch(HOST + 'search?' + new URLSearchParams(words), { credentials: 'omit', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Error('status ' + r.status);
    const t = await r.text();
    if (t.length > 3e6) throw Error('size');
    return JSON.parse(t);
  };
  // {text} the lines with times, {none} there are none, {failed} no answer
  return async (title, artist, dur) => {
    title = String(title || '').slice(0, 200);
    artist = String(artist || '').slice(0, 200);
    dur = +dur || 0;
    if (!title || !(dur > 0)) return { none: true };
    const key = JSON.stringify([title, artist, Math.round(dur)]);
    if (known.has(key)) return known.get(key);
    try {
      let text = '';
      for (const [by, name] of asks(title, artist)) {
        const who = `${by} ${artist}`;
        text = best(await get({ track_name: name, ...(by && { artist_name: by }) }), name, dur, who) || best(await get({ q: `${by} ${name}`.trim() }), name, dur, who);
        if (text) break;
      }
      const out = text ? { text } : { none: true };
      if (known.size > 60) known.clear();
      known.set(key, out);
      return out;
    } catch {
      return { failed: true };
    }
  };
};
Object.assign(module.exports, { tidy, asks, best, wordTimes, same });
