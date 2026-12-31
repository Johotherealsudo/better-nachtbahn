// What SoundCloud's website may do, wherever this mod shows it: stay on its own pages, no permissions, no downloads, no ads.
const { session } = require('electron'),
  fs = require('fs'),
  path = require('path'),
  hosts = require('./hosts.cjs');
let isAd = null;
exports.guard = function guard(c) {
  c.setWindowOpenHandler(({ url }) =>
    hosts.popup(url)
      ? {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 720,
            autoHideMenuBar: true,
            fullscreen: false,
            webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
          },
        }
      : { action: 'deny' },
  );
  c.on('will-navigate', e => {
    if (!hosts.page(e.url)) e.preventDefault();
  });
  c.on('will-redirect', e => {
    if (e.isMainFrame && !hosts.page(e.url)) e.preventDefault();
  });
  c.on('did-create-window', w => guard(w.webContents));
};
// the cookie question of the first visit; the page plays only after it was loaded once more
exports.firstVisit = c => {
  let asked = false;
  c.on('did-finish-load', async () => {
    if (asked || !c.getURL().startsWith('https://soundcloud.com/')) return;
    asked = true;
    const no = await c.executeJavaScript(require('./site.cjs').refuse).catch(() => false);
    if (no && !c.isDestroyed()) c.reload();
  });
};
exports.session = () => {
  const ses = session.fromPartition('persist:soundcloud'); // on disk, so the login stays
  if (isAd) return ses;
  isAd = require('./ads.cjs').load(fs.readFileSync(path.join(__dirname, 'ads.txt'), 'utf8'));
  ses.setPermissionRequestHandler((_, __, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', e => e.preventDefault());
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: isAd(d) }));
  return ses;
};
