// The sound of the Spotify app for "Listen along": hear.ps1 gives the sound of that one program, this keeps the last seconds of it in memory with their place in the song.
const { spawn } = require('child_process'),
  path = require('path');
const R = 16000,
  KEEP = 30;
module.exports = () => {
  let child = null,
    falls = 0,
    wait = 0,
    song = null, // {key, off}: off is the place in the song minus the time of day, in seconds
    offs = [],
    parts = []; // {end: time of day in seconds, x: samples}
  const stop = () => {
    const c = child;
    child = song = null;
    parts = [];
    offs = [];
    c?.stdin.end(); // it ends when its input does
  };
  const take = line => {
    const m = /^(\d{13}) ([A-Za-z0-9+/=]+)$/.exec(line);
    if (!m || !song) return;
    const b = Buffer.from(m[2], 'base64');
    parts.push({ end: +m[1] / 1000, x: new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1))) });
    while (parts.length > KEEP * 2) parts.shift();
  };
  const start = () => {
    if (child || process.platform != 'win32' || Date.now() < wait) return;
    let rest = '';
    const c = (child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'hear.ps1')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }));
    c.stdout.setEncoding('latin1');
    c.stdout.on('data', d => {
      if (c != child) return;
      const l = (rest + d).split('\n');
      rest = l.pop().slice(-60000);
      l.forEach(x => take(x.trim()));
    });
    c.stdin.on('error', () => {});
    const gone = () => {
      if (c != child) return;
      child = null;
      wait = Date.now() + Math.min(60000, 5000 * 2 ** falls++); // no Spotify, or a Windows that cannot do it
    };
    c.on('error', gone);
    c.on('exit', gone);
  };
  return {
    take,
    // what the app plays now, about once a second; null when it is not to be heard
    song: (x, now = Date.now() / 1000) => {
      if (!x) return child || song ? stop() : undefined;
      const key = x.title + '|' + x.artist + '|' + x.dur,
        off = x.pos - now;
      if (x.paused || key != song?.key || Math.abs(off - song.off) > 1.5) {
        parts = [];
        offs = [];
      }
      if (x.paused) return void (song = { key, off });
      offs.push(off);
      if (offs.length > 15) offs.shift();
      song = { key, off: [...offs].sort((a, b) => a - b)[offs.length >> 1] };
      start();
    },
    // the last seconds, as site.cjs gives them for SoundCloud
    listen: seconds => {
      if (!song) return null;
      const l = [];
      let n = 0;
      for (let i = parts.length - 1; i >= 0 && n < seconds * R; i--) {
        // a hole in it: only what comes after counts
        if (l.length && l[0].end - l[0].x.length / R - parts[i].end > 0.4) break;
        l.unshift(parts[i]);
        n += parts[i].x.length;
      }
      if (n < R * 6) return null;
      let big = 0,
        sum = 0;
      for (const p of l) for (const v of p.x) (sum += v * v), (big = Math.max(big, Math.abs(v)));
      const to = l.at(-1).end + song.off,
        from = to - n / R;
      if (big < 20) return { from: 0, to: 0, loud: 0, sound: '' };
      const o = new Int16Array(n);
      let at = 0;
      for (const p of l) for (const v of p.x) o[at++] = (v / big) * 32000;
      return { from: Math.max(0, from), to, loud: Math.sqrt(sum / n) / big, sound: Buffer.from(o.buffer).toString('base64') };
    },
    stop,
    at: () => ({ child: !!child, parts: parts.length, off: song?.off }),
  };
};
