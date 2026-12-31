// Runs in the modded game, outside of its page. The game locks that whole program away from the internet, so music needs a program of its own beside it.
// The two talk over a pipe on this PC with a secret name. Out of the page come three buttons and the place of the bike, into the page go the checked song and the places of friends: see door.cjs, song.cjs and room.js.
const { app, ipcMain, session } = require('electron'),
  { spawn } = require('child_process'),
  { randomBytes } = require('crypto'),
  net = require('net'),
  path = require('path'),
  S = require('./song.cjs'),
  { place: spot, list } = require('./room.js');
let moved = 0,
  win = null,
  sock = null,
  kid = null,
  song = null,
  words = S.words(null),
  wanted = false, // F8 before the music part was there
  riding = false, // with friends
  pressed = 0,
  opened = 0;
const pipe = '\\\\.\\pipe\\nbplus-' + randomBytes(16).toString('hex'),
  put = x => sock?.write(JSON.stringify(x) + '\n'),
  mine = e => win && !win.isDestroyed() && e.senderFrame && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith('app://game/modded.html'),
  // where the game is on the screen: the music lies exactly over it
  place = () => win.getContentBounds(),
  tell = x => {
    if (win && !win.isDestroyed()) win.webContents.send('nbp:song', x);
  };
const read = () => {
  if (win && !win.isDestroyed()) win.webContents.send('nbp:words', words);
};
const server = net.createServer(c => {
  if (sock) return c.destroy();
  sock = c;
  c.setEncoding('utf8');
  if (wanted) put({ show: true, at: place() });
  wanted = false;
  c.on('error', () => {});
  c.on('close', () => {
    sock = song = null;
    words = S.words(null);
    read();
    riding = false;
    tell(null);
    if (win && !win.isDestroyed()) win.webContents.send('nbp:friends', null);
  });
  c.on(
    'data',
    S.lines(x => {
      if (x.back) return win?.focus();
      if ('friends' in x) {
        riding = !!x.friends;
        if (win && !win.isDestroyed()) win.webContents.send('nbp:friends', x.friends && list(x.friends));
        return;
      }
      if ('words' in x) {
        words = S.words(x.words);
        return read();
      }
      if ('song' in x) {
        const s = S.song(x.song);
        song = s && { ...s, cover: s.cover ?? song?.cover ?? '' };
        tell(s);
      }
    }),
  );
});
const show = x => {
  start();
  if (sock) put({ ...x, at: place() });
  else wanted = true;
};
const start = () => {
  if (kid) return;
  kid = spawn(process.execPath, ['--nb-beside', '--nb-pipe=' + pipe, '--nb-dir=' + app.getPath('userData')], { stdio: 'ignore' });
  const gone = () => (kid = null);
  kid.on('error', gone);
  kid.on('exit', gone);
};
ipcMain.on('nbp:ask', e => {
  if (!mine(e)) return;
  tell(song);
  read();
});
ipcMain.on('nbp:press', (e, n) => {
  if (!mine(e) || !S.button(n) || Date.now() - pressed < 200) return;
  pressed = Date.now();
  put({ press: n });
});
// a mod may open the window, but only over the game the player looks at, not again and again, and the first clicks in there do not count
ipcMain.on('nbp:open', (e, key) => {
  if (!mine(e) || !win.isFocused() || Date.now() - opened < 1500) return;
  opened = Date.now();
  show({ open: S.fkey(key) });
});
// where the bike is, for the friends; nothing leaves while nobody rides along
ipcMain.on('nbp:me', (e, x) => {
  if (!riding || !mine(e) || Date.now() - moved < 30) return;
  const at = spot(x);
  if (!at) return;
  moved = Date.now();
  put({ me: at });
});
app.on('browser-window-created', (_, w) => {
  if (win) return;
  win = w;
  for (const e of ['move', 'resize', 'enter-full-screen', 'leave-full-screen']) w.on(e, () => put({ at: place() }));
  for (const e of ['focus', 'blur']) w.on(e, () => put({ game: e == 'focus' }));
  // heard before the page, so no mod can take F8 away
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type != 'keyDown' || i.code != 'F8') return;
    e.preventDefault();
    show({ show: true });
  });
});
app.whenReady().then(() => {
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'door.cjs') });
  server.on('error', () => {});
  server.listen(pipe, start);
});
