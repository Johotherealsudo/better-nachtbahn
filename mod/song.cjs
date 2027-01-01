// What may pass from the music part to the modded window: one song, made anew from checked values. Anything else is left out.
const text = x => String(x || '').slice(0, 200),
  number = x => (Number.isFinite(+x) ? Math.min(864000, Math.max(0, +x)) : 0),
  PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
exports.song = x => {
  if (!x || typeof x != 'object' || !x.title) return null;
  const s = { title: text(x.title), artist: text(x.artist), paused: !!x.paused, pos: number(x.pos), dur: number(x.dur) };
  // a picture is large and travels only when it changes; a song without the word "cover" keeps the last one
  if (x.cover !== undefined) s.cover = typeof x.cover == 'string' && x.cover.length < 4.2e6 && PICTURE.test(x.cover) ? x.cover : '';
  return s;
};
// the words of the song with their times: only text goes in, and only while the player has switched lyrics on (F8, Lyrics)
exports.words = x => ({
  title: text(x?.title),
  artist: text(x?.artist),
  state: ['asking', 'there', 'none', 'failed', 'remix', 'learn', 'write'].includes(x?.state) ? x.state : 'off',
  text: typeof x?.text == 'string' ? x.text.slice(0, 120000) : '',
});
// an F key that closes the window again; other keys are for typing in there
exports.fkey = k => (/^F([1-9]|1[0-2])$/.test(k) ? k : 'F8');
exports.button = n => (['next', 'prev', 'play'].includes(n) ? n : null);
// one JSON word per line, in pieces as the pipe delivers them
exports.lines = tell => {
  let rest = '';
  return d => {
    rest += d;
    if (rest.length > 9e6) rest = '';
    for (let i; (i = rest.indexOf('\n')) >= 0; ) {
      const l = rest.slice(0, i);
      rest = rest.slice(i + 1);
      try {
        tell(JSON.parse(l));
      } catch {}
    }
  };
};
