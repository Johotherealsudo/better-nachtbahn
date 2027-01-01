// A third source for the words: LRCMux, a free public service for apps that looks at Deezer, KuGou and YouTube Music. Asked only for a song the other two do not have.
// It gets title, artist and length of the song, and the name of this mod, as it asks for. 45 questions an hour are allowed; when it says no, it is left alone for a while.
const URL_ = 'https://api.lrcmux.dev/get?',
  ME = 'better-nachtbahn (https://github.com/Johotherealsudo/better-nachtbahn)';
const mark = ms => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`,
  tame = s => String(s || '').replace(/[<>[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim(),
  time = n => typeof n == 'number' && n >= 0 && n < 36e5;
// its answer -> {text} lines with times, a time for every word where there is one, or {plain} the words alone
function read(j) {
  const lines = (Array.isArray(j?.lines) ? j.lines : []).slice(0, 2000).filter(l => tame(l?.text));
  if (lines.length < 3 || j.meta?.instrumental) return null;
  if (!lines.every(l => time(l.start))) return { plain: lines.map(l => tame(l.text)).join('\n') };
  const text = lines
    .map(l => {
      const w = (Array.isArray(l.words) ? l.words : []).filter(x => tame(x?.text) && time(x.start));
      if (w.length < 2 || w.some((x, i) => i && x.start < w[i - 1].start)) return `[${mark(l.start)}]${tame(l.text)}`;
      const end = w.at(-1).end;
      return `[${mark(l.start)}]${w.map(x => `<${mark(x.start)}>${tame(x.text)} `).join('')}${time(end) ? `<${mark(end)}>` : ''}`;
    })
    .join('\n');
  return { text };
}
module.exports = net => {
  let quiet = 0;
  return async (title, artist, dur) => {
    if (!title || !artist || Date.now() < quiet) return null;
    const r = await net.fetch(URL_ + new URLSearchParams({ artist, title, duration: String(Math.round(dur)), format: 'json' }), {
      credentials: 'omit',
      headers: { 'User-Agent': ME },
      signal: AbortSignal.timeout(9000),
    });
    if (r.status == 429 || r.status >= 500) quiet = Date.now() + Math.min(3600, Math.max(60, +r.headers?.get('retry-after') || 0)) * 1000;
    if (!r.ok) return null;
    const t = await r.text();
    if (t.length > 2e6) return null;
    const j = JSON.parse(t),
      x = read(j);
    return x && { ...x, title: String(j.track?.title || ''), artist: String(j.track?.artist || ''), dur: +j.track?.duration || 0 };
  };
};
Object.assign(module.exports, { read });
