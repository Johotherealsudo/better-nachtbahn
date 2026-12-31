// The music beside the modded game: a small program of its own, with internet, a window for SoundCloud (F8) and an ear for the Spotify app.
// Nothing of it can be reached from the modded window but three buttons. It ends when the game does.
const { app, BrowserWindow, WebContentsView, net: web_ } = require('electron'),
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
  view = null,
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
  if (!code || !view || view.webContents.isDestroyed()) return null;
  try {
    return await view.webContents.executeJavaScript(code, true);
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
// The music page lies over the game like a page of the game: no frame, same place, same size, a bar on top. Only the picture of it is in the game, the program is not.
const BAR = 56,
  BACK = 'https://back.invalid/',
  HEAD =
    'data:text/html;charset=utf-8,' +
    encodeURIComponent(
      `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><style>body{margin:0;height:${BAR}px;display:flex;align-items:center;justify-content:space-between;padding:0 24px;background:#090c10;color:#fff;font:600 22px "Segoe UI",sans-serif;box-sizing:border-box;user-select:none}a{padding:8px 18px;border-radius:4px;background:#1f2831;color:#fff;font-size:17px;text-decoration:none}a:hover,a:focus{background:#2f3b47;outline:none}</style>Music<a href="${BACK}" draggable="false">Return to game (F8)</a>`,
    );
let at = { x: 100, y: 100, width: 1280, height: 800 },
  game = true, // the game has the focus
  low = null,
  over = false;
const lay = () => {
  if (!win || win.isDestroyed()) return;
  win.setBounds(at);
  view.setBounds({ x: 0, y: BAR, width: at.width, height: Math.max(0, at.height - BAR) });
};
const place = b => {
  const n = ['x', 'y', 'width', 'height'].map(k => Math.round(b?.[k]));
  if (n.every(Number.isFinite) && n[2] > 200 && n[3] > 200) at = { x: n[0], y: n[1], width: n[2], height: n[3] };
  lay();
};
const back = () => {
  win?.hide();
  put({ back: true });
};
const f8 = c =>
  c.on('before-input-event', (e, i) => {
    if (i.type != 'keyDown' || i.code != 'F8') return;
    e.preventDefault();
    back();
  });
function open() {
  win = new BrowserWindow({
    ...at,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: false,
    show: false,
    backgroundColor: '#090c10',
    title: 'Music',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => {
    e.preventDefault();
    if (e.url == BACK) back();
  });
  win.loadURL(HEAD);
  view = new WebContentsView({
    webPreferences: { session: web.session(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  view.setBackgroundColor('#121212');
  win.contentView.addChildView(view);
  const c = view.webContents;
  web.guard(c);
  web.firstVisit(c);
  f8(c);
  f8(win.webContents);
  win.on('close', e => {
    if (over) return;
    e.preventDefault(); // the music plays on
    back();
  });
  win.on('focus', raise);
  win.on('blur', lower);
  c.on('did-create-window', w => w.setAlwaysOnTop(true, 'screen-saver')); // the login of Google and others
  c.loadURL('https://soundcloud.com/discover').catch(() => {});
  setInterval(read, 1000);
}
// The game may fill the screen, so the music has to lie above everything while one of the two is in use. For another program it steps back.
function raise() {
  clearTimeout(low);
  win.setAlwaysOnTop(true, 'screen-saver');
}
function lower() {
  clearTimeout(low);
  low = setTimeout(() => {
    if (win.isVisible() && !win.isFocused() && !game) win.setAlwaysOnTop(false);
  }, 400);
}
const watch = on => {
  game = on;
  if (!win?.isVisible()) return;
  if (!on) return lower();
  raise();
  win.focus();
  view.webContents.focus();
};
function show() {
  if (!win) open();
  else if (win.isVisible()) return back();
  lay();
  raise();
  win.show();
  win.moveTop();
  win.focus();
  view.webContents.focus();
}
const end = () => {
  if (over) return;
  over = true;
  spotify.stop();
  view?.webContents.setAudioMuted(true);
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
      if (x.at) place(x.at);
      if ('game' in x) return watch(!!x.game);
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
