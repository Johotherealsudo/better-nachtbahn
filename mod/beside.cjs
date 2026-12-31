// The music beside the modded game: a small program of its own, with internet, a window for SoundCloud (F8) and an ear for the Spotify app.
// Nothing of it can be reached from the modded window but three buttons. It ends when the game does.
const { app, BrowserWindow, net: web_ } = require('electron'),
  net = require('net'),
  hosts = require('./hosts.cjs'),
  site = require('./site.cjs'),
  web = require('./web.cjs'),
  S = require('./song.cjs'),
  arg = n => process.argv.find(a => a.startsWith(`--nb-${n}=`))?.slice(n.length + 6) || '';
const pipe = arg('pipe'),
  dir = arg('dir');
if (!pipe.startsWith('\\\\.\\pipe\\nbplus-') || !dir) return app.exit(1);
app.setPath('userData', dir); // the login of the normal game counts here too: the two never run at the same time
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
let sock = null,
  win = null,
  sent = '',
  sentCover = '',
  cover = { from: '', data: '' };
const songs = { sc: null, sp: null };
let from = 'sc';
const put = x => sock?.write(JSON.stringify(x) + '\n');
// the one that began to play last is shown
const heard = (who, x) => {
  const was = songs[who];
  songs[who] = S.song(x);
  if (songs[who] && !songs[who].paused && (!was || was.paused || !songs[from])) from = who;
  if (!songs[from]) from = songs.sc ? 'sc' : 'sp';
  const s = songs[from],
    pic = s?.cover || '',
    key = JSON.stringify(s && { ...s, cover: 0 });
  if (key == sent && pic == sentCover) return;
  put({ song: s && { ...s, cover: pic == sentCover ? undefined : pic } });
  sent = key;
  if (s) sentCover = pic;
};
const spotify = require('./spotify.cjs')(x => heard('sp', x));
const run = async code => {
  if (!code || !win || win.isDestroyed()) return null;
  try {
    return await win.webContents.executeJavaScript(code, true);
  } catch {
    return null;
  }
};
async function picture(u) {
  try {
    const r = await web_.fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(10000) }),
      type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < 3e6 && cover.from == u) cover.data = `data:${type};base64,${b.toString('base64')}`;
  } catch {}
}
async function read() {
  const x = await run(site.PLAYER);
  if (!x) return;
  const u = hosts.cover(String(x.cover || '').replace(/-(?:t\d+x\d+|large|crop|small|badge)(\.\w+)$/, '-t500x500$1')) || '';
  if (u != cover.from) {
    cover = { from: u, data: '' };
    if (u) picture(u);
  }
  heard('sc', { ...x, cover: cover.data });
}
const back = () => {
  win?.hide();
  put({ back: true });
};
let over = false;
function show() {
  if (win && !win.isDestroyed()) {
    if (win.isVisible()) return back();
  } else {
    win = new BrowserWindow({
      width: 1280,
      height: 860,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#111111',
      title: 'Music, F8 goes back to the game',
      webPreferences: { session: web.session(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.removeMenu();
    win.on('page-title-updated', e => e.preventDefault());
    win.on('close', e => {
      if (over) return;
      e.preventDefault(); // the music plays on
      back();
    });
    web.guard(win.webContents);
    web.firstVisit(win.webContents);
    win.webContents.on('before-input-event', (e, i) => {
      if (i.type != 'keyDown' || i.code != 'F8') return;
      e.preventDefault();
      back();
    });
    win.loadURL('https://soundcloud.com/discover').catch(() => {});
    setInterval(read, 1000);
  }
  win.setAlwaysOnTop(true); // over the game, which may fill the screen
  win.show();
  win.focus();
}
const end = () => {
  if (over) return;
  over = true;
  spotify.stop();
  win?.webContents.setAudioMuted(true);
  // a fresh login is written down before the end, but the normal game may be waiting
  const kept = app.isReady() ? web.session().cookies.flushStore() : Promise.resolve();
  Promise.race([kept.catch(() => {}), new Promise(r => setTimeout(r, 800))]).then(() => app.exit(0));
};
app.on('window-all-closed', () => {});
app.whenReady().then(() => {
  sock = net.connect(pipe);
  sock.setEncoding('utf8');
  sock.on('close', end);
  sock.on('error', end);
  sock.on(
    'data',
    S.lines(x => {
      if (x.show) return show();
      const n = S.button(x.press);
      if (!n) return;
      if (from == 'sp') spotify.tell(n == 'play' && songs.sp && !songs.sp.paused ? 'pause' : n);
      else run(site.press(n)).then(() => setTimeout(read, 250));
    }),
  );
  // only for somebody who has the Spotify app
  app.getApplicationInfoForProtocol('spotify://').then(
    () => spotify.start(),
    () => {},
  );
});
