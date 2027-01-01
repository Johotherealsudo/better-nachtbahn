// A second source for the words: the free AMLL TTML database on GitHub (CC0), a few thousand songs timed by hand, word for word.
// Its list of songs is loaded as a whole and kept for a week, so the search itself happens on this PC. Only the file of a song that is in it is asked for.
const fs = require('fs'),
  path = require('path');
const DB = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main/',
  WEEK = 7 * 864e5;
const sec = s => String(s || '').replace(/s$/, '').split(':').reduce((a, b) => a * 60 + +b, 0),
  mark = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`,
  NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" },
  letters = s => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, h, d, n) => (n ? NAMED[n] ?? all : String.fromCodePoint(Math.min(0x10ffff, h ? parseInt(h, 16) : +d))));
// the file as lines with a time for every word, {text, dur}. Translations and the voices behind are left out
function parse(file) {
  const t = String(file || '');
  if (t.length > 1e6) return { text: '', dur: 0 };
  const out = [];
  for (const [, body] of t.matchAll(/<p [^>]*>([\s\S]*?)<\/p>/g)) {
    const words = [];
    let role = 0, // how deep inside a part that is left out
      at = null,
      gap = true;
    for (const [, tag, text] of body.matchAll(/(<[^>]+>)|([^<]+)/g)) {
      if (tag) {
        if (tag.startsWith('</')) role ? role-- : (at = null);
        else if (tag.endsWith('/>')) continue;
        else if (role || /ttm:role=/.test(tag)) role++;
        else at = { t: sec(/begin="([^"]+)"/.exec(tag)?.[1]), end: sec(/end="([^"]+)"/.exec(tag)?.[1]) };
        continue;
      }
      if (role) continue;
      const s = letters(text).replace(/[<>[\]\s]+/g, ' ');
      if (!at || !s.trim()) {
        gap ||= /\s/.test(s);
        continue;
      }
      // syllables without a space between them are one word
      if (gap || s[0] == ' ' || !words.length) words.push({ t: at.t, w: s.trim(), end: at.end });
      else Object.assign(words.at(-1), { w: words.at(-1).w + s.trim(), end: at.end });
      gap = s.endsWith(' ');
    }
    if (words.length && words.every(w => w.t >= 0)) out.push({ t: words[0].t, l: `[${mark(words[0].t)}]` + words.map(w => `<${mark(w.t)}>${w.w}`).join(' ') + ` <${mark(words.at(-1).end)}>` });
  }
  return {
    text: out
      .sort((a, b) => a.t - b.t)
      .map(x => x.l)
      .join('\n'),
    dur: sec(/<body[^>]* dur="([^"]+)"/.exec(t)?.[1]),
  };
}
// net: the internet, dir: where the list is kept, plain: how names are compared
module.exports = (net, dir, plain) => {
  const note = dir && path.join(dir, 'nb-amll.json');
  let songs = null,
    asked = 0;
  const get = async (f, most) => {
    const r = await net.fetch(DB + f, { credentials: 'omit', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Error('status ' + r.status);
    const t = await r.text();
    if (t.length > most) throw Error('size');
    return t;
  };
  const list = async () => {
    if (songs) return songs;
    try {
      const k = JSON.parse(fs.readFileSync(note, 'utf8'));
      if (Array.isArray(k.songs) && Math.abs(Date.now() - k.at) < WEEK) return (songs = k.songs);
    } catch {}
    if (Date.now() - asked < 600000) return []; // not reached: again in ten minutes
    asked = Date.now();
    const all = (await get('metadata/raw-lyrics-index.jsonl', 2e7))
      .split('\n')
      .filter(Boolean)
      .flatMap(l => {
        try {
          const x = JSON.parse(l),
            m = Object.fromEntries(x.metadata);
          return /^[\w-]+\.ttml$/.test(x.rawLyricFile) ? [[m.musicName.map(plain), plain(m.artists.join(' ')), x.rawLyricFile]] : [];
        } catch {
          return [];
        }
      });
    if (all.length) songs = all;
    try {
      if (note && songs) fs.writeFileSync(note, JSON.stringify({ at: Date.now(), songs }));
    } catch {}
    return all;
  };
  // the song of exactly this name by one of these artists, or null. The newest entry counts
  return async (title, who) => {
    const want = plain(title),
      names = plain(who).split(' ').filter(w => w.length > 2);
    if (!want || !names.length) return null;
    const hit = (await list()).findLast(([n, by]) => n.includes(want) && by.split(' ').some(w => names.includes(w)));
    if (!hit) return null;
    const x = parse(await get('raw-lyrics/' + hit[2], 1e6));
    return x.text ? x : null;
  };
};
module.exports.parse = parse;
