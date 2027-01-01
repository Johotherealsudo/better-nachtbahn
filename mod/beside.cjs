// Music and friends beside the modded game: a small program of its own, with internet, a page over the game (F8) and an ear for the Spotify app.
// The modded window reaches three buttons of it and tells where the bike is, nothing else. It ends when the game does.
const { app, BrowserWindow, WebContentsView, clipboard, ipcMain, protocol, session, net: web_ } = require('electron'),
  fs = require('fs'),
  net = require('net'),
  path = require('path'),
  hosts = require('./hosts.cjs'),
  site = require('./site.cjs'),
  web = require('./web.cjs'),
  S = require('./song.cjs'),
  { place: spot, list } = require('./room.js'),
  arg = n => process.argv.find(a => a.startsWith(`--nb-${n}=`))?.slice(n.length + 6) || '';
const pipe = arg('pipe'),
  dir = arg('dir');
if (!pipe.startsWith('\\\\.\\pipe\\nbplus-') || !dir) return app.exit(1);
app.setPath('userData', dir); // the login of the normal game counts here too: the two never run at the same time
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// the page's own address: these four files and nothing else
const FILES = { '/beside.html': 'text/html', '/room.js': 'text/javascript', '/friends.js': 'text/javascript', '/words.js': 'text/javascript' };
protocol.registerSchemesAsPrivileged([{ scheme: 'beside', privileges: { standard: true, secure: true } }]);
let sock = null,
  win = null,
  view = null,
  sent = '',
  sentCover = '',
  cover = { from: '', data: '' };
const songs = { sc: null, sp: null };
let from = 'sc';
const put = x => sock?.write(JSON.stringify(x) + '\n');
// ---- lyrics: only while the player has switched them on in this window (F8, Lyrics), never at the wish of a mod ----
const note = path.join(dir, 'nb-lyrics.json');
let lyrics = false,
  ear = false, // "listen along", switched on in the same place
  words = null; // {title, artist, state, text, ear} of the song now
try {
  const n = JSON.parse(fs.readFileSync(note, 'utf8'));
  lyrics = n.on === true;
  ear = n.ear === true;
} catch {}
const tellWords = x => {
  words = x;
  put({ words: x });
  if (win && !win.isDestroyed()) win.webContents.send('bs:lyr', { on: lyrics, hears: ear, ear: x?.ear || listen.ear(), state: x?.state || '', title: x?.title || '' });
};
const save = () => {
  try {
    fs.writeFileSync(note, JSON.stringify({ on: lyrics, ear }));
  } catch {}
};
const listen = require('./listen.cjs')({ net: web_, dir, ask: require('./lyrics.cjs')(web_, dir), sound: c => run(c), tell: x => tellWords(x) });
const sing = s => listen.song(lyrics && s && s.dur > 0 ? { ...s, from } : null);
// the one that began to play last is shown
const heard = (who, x) => {
  const was = songs[who];
  songs[who] = S.song(x);
  if (songs[who] && !songs[who].paused && (!was || was.paused || !songs[from])) from = who;
  if (!songs[from]) from = songs.sc ? 'sc' : 'sp';
  // the shown one rests while the other still plays
  const other = from == 'sc' ? 'sp' : 'sc';
  if (songs[from]?.paused && songs[other] && !songs[other].paused) from = other;
  const s = songs[from];
  sing(s);
  const pic = s?.cover || '',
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
// Lies over the game like a page of the game: no frame, same place, same size. beside.html is the bar and the page for friends, SoundCloud covers it under the bar.
const BAR = 56;
let at = { x: 100, y: 100, width: 1280, height: 800 },
  game = true, // the game has the focus
  low = null,
  tab = 'music',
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
let closer = 'F8';
const f8 = c =>
  c.on('before-input-event', (e, i) => {
    if (i.type != 'keyDown' || (i.code != 'F8' && i.code != closer)) return;
    e.preventDefault();
    back();
  });
function open() {
  const own = session.fromPartition('persist:nb-beside');
  own.setPermissionRequestHandler((_, __, f) => f(false));
  own.protocol.handle('beside', r => {
    const f = new URL(r.url).pathname;
    if (!Object.hasOwn(FILES, f)) return new Response('', { status: 404 });
    return new Response(fs.readFileSync(path.join(__dirname, f)), { headers: { 'content-type': FILES[f] + '; charset=utf-8' } });
  });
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
    title: 'Better Nachtbahn',
    webPreferences: {
      session: own,
      preload: path.join(__dirname, 'beside-door.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // friends go on seeing you while the page is shut
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadURL('beside://page/beside.html');
  win.webContents.on('did-finish-load', () => {
    turn(tab);
    tellWords(words);
  });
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
  listen.on(lyrics && ear);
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
const hold = () => (tab == 'music' ? view : win).webContents.focus();
// music or friends
function turn(t) {
  tab = t;
  view.setVisible(t == 'music');
  win.webContents.send('bs:tab', t);
  if (win.isVisible()) hold();
}
const fromPage = e => !!win && !win.isDestroyed() && e.senderFrame === win.webContents.mainFrame;
ipcMain.on('bs:back', e => fromPage(e) && back());
ipcMain.on('bs:tab', (e, t) => fromPage(e) && ['music', 'friends', 'lyrics'].includes(t) && turn(t));
ipcMain.on('bs:lyr', (e, on) => {
  if (!fromPage(e)) return;
  lyrics = on === true;
  save();
  listen.on(lyrics && ear);
  sing(songs[from]);
  tellWords(words);
});
ipcMain.on('bs:ear', (e, on) => {
  if (!fromPage(e)) return;
  ear = on === true;
  save();
  listen.on(lyrics && ear);
  tellWords(words);
});
ipcMain.handle('bs:ears', (e, m) => {
  if (!fromPage(e)) return null;
  if (m?.do == 'use') listen.use(m.id);
  if (m?.do == 'drop') listen.drop(m.id);
  return listen.models();
});
ipcMain.on('bs:news', (e, l) => fromPage(e) && put({ friends: l && list(l) }));
require('./signal.cjs').install(
  ipcMain,
  fromPage,
  (c, d) => win?.webContents.send(c, d),
  t => clipboard.writeText(t),
);
const watch = on => {
  game = on;
  if (!win?.isVisible()) return;
  if (!on) return lower();
  raise();
  win.focus();
  hold();
};
function show() {
  if (!win) open();
  else if (win.isVisible()) return back();
  lay();
  raise();
  win.show();
  win.moveTop();
  win.focus();
  hold();
}
// opened by a mod: never closed by it, and a click meant for the game does not land in here
function soft(key) {
  closer = S.fkey(key);
  if (win?.isVisible()) return;
  show();
  win.setIgnoreMouseEvents(true);
  setTimeout(() => win && !win.isDestroyed() && win.setIgnoreMouseEvents(false), 500);
}
const end = () => {
  if (over) return;
  over = true;
  spotify.stop();
  listen.close();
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
      if (x.me) return win?.webContents.send('bs:me', spot(x.me));
      if (x.show) return show();
      if (x.open) return soft(x.open);
      const n = S.button(x.press);
      if (!n) return;
      if (from == 'sp') spotify.tell(n == 'play' && songs.sp && !songs.sp.paused ? 'pause' : n);
      else run(site.press(n)).then(() => setTimeout(read, 250));
    }),
  );
  // always, as in the normal game: Windows does not name an app for spotify:// on every PC that has one
  spotify.start();
});
