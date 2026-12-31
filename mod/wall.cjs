// Runs in the modded game, outside of its page. The game locks that whole program away from the internet, so music needs a program of its own beside it.
// The two talk over a pipe on this PC with a secret name. Out of the page come three buttons, into the page goes the checked song: see door.cjs and song.cjs.
const { app, ipcMain, session } = require('electron'),
  { spawn } = require('child_process'),
  { randomBytes } = require('crypto'),
  net = require('net'),
  path = require('path'),
  S = require('./song.cjs');
let win = null,
  sock = null,
  kid = null,
  song = null,
  wanted = false, // F8 before the music part was there
  pressed = 0;
const pipe = '\\\\.\\pipe\\nbplus-' + randomBytes(16).toString('hex'),
  put = x => sock?.write(JSON.stringify(x) + '\n'),
  mine = e => win && !win.isDestroyed() && e.senderFrame && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith('app://game/modded.html'),
  // where the game is on the screen: the music lies exactly over it
  place = () => win.getContentBounds(),
  tell = x => {
    if (win && !win.isDestroyed()) win.webContents.send('nbp:song', x);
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
    tell(null);
  });
  c.on(
    'data',
    S.lines(x => {
      if (x.back) return win?.focus();
      if ('song' in x) {
        const s = S.song(x.song);
        song = s && { ...s, cover: s.cover ?? song?.cover ?? '' };
        tell(s);
      }
    }),
  );
});
const start = () => {
  if (kid) return;
  kid = spawn(process.execPath, ['--nb-beside', '--nb-pipe=' + pipe, '--nb-dir=' + app.getPath('userData')], { stdio: 'ignore' });
  const gone = () => (kid = null);
  kid.on('error', gone);
  kid.on('exit', gone);
};
ipcMain.on('nbp:ask', e => {
  if (mine(e)) tell(song);
});
ipcMain.on('nbp:press', (e, n) => {
  if (!mine(e) || !S.button(n) || Date.now() - pressed < 200) return;
  pressed = Date.now();
  put({ press: n });
});
app.on('browser-window-created', (_, w) => {
  if (win) return;
  win = w;
  for (const e of ['move', 'resize', 'enter-full-screen', 'leave-full-screen']) w.on(e, () => put({ at: place() }));
  for (const e of ['focus', 'blur']) w.on(e, () => put({ game: e == 'focus' }));
  // heard before the page, so no mod can open or close the music window
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type != 'keyDown' || i.code != 'F8') return;
    e.preventDefault();
    start();
    if (sock) put({ show: true, at: place() });
    else wanted = true;
  });
});
app.whenReady().then(() => {
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'door.cjs') });
  server.on('error', () => {});
  server.listen(pipe, start);
});
