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
// the entry that is this very recording: name, artist and length fit, or the words or times would be wrong
function best(list, title, dur, who) {
  const want = plain(title),
    names = new Set(plain(who).split(' ').filter(w => w.length > 1));
  return (
    (Array.isArray(list) ? list : [])
      .filter(x => typeof x?.syncedLyrics == 'string' && x.syncedLyrics.length < 60000)
      .filter(x => !names.size || plain(x.artistName).split(' ').some(w => names.has(w)))
      .map(x => ({ x, name: plain(tidy(x.trackName)), off: Math.abs((+x.duration || 0) - dur) }))
      .filter(({ name, off }) => name && off <= 4 && (` ${want} `.includes(` ${name} `) || ` ${name} `.includes(` ${want} `)))
      .sort((a, b) => a.off - b.off)[0]?.x.syncedLyrics || ''
  );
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
Object.assign(module.exports, { tidy, asks, best });
