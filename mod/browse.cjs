// The browser for the phone at the handlebar, desktop side. One web page lives in a window that is never shown. Its pictures go to the game's page,
// which lays them on the phone. The page gets no door to the game or the PC: no preload, no permissions, no downloads, a store of its own.
const WIDE = 1024,
  HIGH = 462, // the glass of the phone
  TALL = 682; // and of the tablet
const START = 'https://www.youtube.com/';
// what the player typed: an address, or words to look for
const target = (text, where) => {
  const t = String(text || '').trim().slice(0, 2000);
  if (!t) return '';
  const words = (where == 'web' ? 'https://duckduckgo.com/?q=' : 'https://www.youtube.com/results?search_query=') + encodeURIComponent(t);
  if (/\s/.test(t)) return words;
  const typed = /^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : /^([^/:?#@]+\.[a-z]{2,})(:\d+)?([/?#]|$)/i.test(t) ? 'https://' + t : '';
  return typed && allowed(typed) ? new URL(typed).href : words;
};
function allowed(u) {
  try {
    return /^https?:$/.test(new URL(u).protocol);
  } catch {
    return false;
  }
}
// what the game's page may send on to the web page: mouse, wheel and keys, nothing else
const input = (m, high = HIGH) => {
  const at = (v, max) => Math.max(0, Math.min(max - 1, Math.round(+v || 0))),
    p = { x: at(m?.x, WIDE), y: at(m?.y, high) };
  if (m?.type == 'mouseMove') return [{ type: 'mouseMove', ...p }];
  if (m?.type == 'mouseDown' || m?.type == 'mouseUp')
    return [{ type: m.type, ...p, button: 'left', clickCount: Math.max(1, Math.min(3, m.n | 0)) }];
  if (m?.type == 'mouseWheel') return [{ type: 'mouseWheel', ...p, deltaX: 0, deltaY: Math.max(-600, Math.min(600, +m.dy || 0)), canScroll: true }];
  if (m?.type != 'key' || typeof m.key != 'string') return [];
  const modifiers = m.shift ? ['shift'] : [];
  if ([...m.key].length == 1) {
    const keyCode = m.key == ' ' ? 'Space' : m.key;
    return [{ type: 'keyDown', keyCode, modifiers }, { type: 'char', keyCode: m.key, modifiers }, { type: 'keyUp', keyCode, modifiers }];
  }
  const keyCode = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Return', Backspace: 'Backspace', Delete: 'Delete', Tab: 'Tab', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown' }[m.key];
  if (!keyCode) return [];
  const l = [{ type: 'keyDown', keyCode, modifiers }, { type: 'keyUp', keyCode, modifiers }];
  if (keyCode == 'Return') l.splice(1, 0, { type: 'char', keyCode: '\r', modifiers });
  return l;
};
// the largest film of the page fills the glass, or goes back
const FULL = `(()=>{if(document.fullscreenElement){document.exitFullscreen();return true}
const v=[...document.querySelectorAll('video')].map(v=>[v,v.getBoundingClientRect()]).filter(x=>x[1].width>80).sort((a,b)=>b[1].width*b[1].height-a[1].width*a[1].height)[0]?.[0];
if(!v)return false;const p=v.closest('#movie_player')||v;return p.requestFullscreen().then(()=>true,()=>false)})()`;
const PLAY = `(()=>{const l=[...document.querySelectorAll('video,audio')],on=l.find(v=>!v.paused);if(on){l.forEach(v=>v.pause());return true}const v=l.sort((a,b)=>b.clientWidth-a.clientWidth)[0];if(!v)return false;v.play();return true})()`;

exports.target = target;
exports.allowed = allowed;
exports.input = input;
exports.install = ({ BrowserWindow, session, ipcMain, isGame, loud }) => {
  let win = null,
    to = null, // the game's page
    watched = false,
    free = true, // the last picture has arrived
    next = null,
    vol = 1,
    high = HIGH,
    pressed = 0,
    full = false;
  const c = () => (win && !win.isDestroyed() ? win.webContents : null);
  const tell = x => to && !to.isDestroyed() && to.send('nb:web', x);
  const state = (more = {}) => {
    const w = c();
    tell(w ? { url: w.getURL() || '…', title: w.getTitle().slice(0, 200), busy: w.isLoadingMainFrame(), back: w.navigationHistory.canGoBack(), full, ...more } : { url: '' });
  };
  const hear = () => {
    const w = c();
    if (!w) return;
    w.setAudioMuted(vol <= 0);
    w.executeJavaScript(loud(vol)).catch(() => {});
  };
  function give() {
    if (!next || !free || !to || to.isDestroyed()) return;
    const i = next;
    next = null;
    free = false;
    const { width, height } = i.getSize();
    to.send('nb:web-pic', i.toBitmap(), width, height);
  }
  const store = () => {
    const s = session.fromPartition('persist:nb-phone');
    s.setPermissionRequestHandler((_, what, cb) => cb(what == 'fullscreen'));
    s.setPermissionCheckHandler((_, what) => what == 'fullscreen');
    if (!s.nbShut) {
      s.nbShut = true;
      s.on('will-download', e => e.preventDefault());
    }
    return s;
  };
  function start() {
    win = new BrowserWindow({
      show: false,
      width: WIDE,
      height: high,
      useContentSize: true,
      frame: false,
      skipTaskbar: true,
      webPreferences: {
        offscreen: true,
        session: store(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
        disableDialogs: true,
        disableHtmlFullscreenWindowResize: true,
        backgroundThrottling: false,
        spellcheck: false,
      },
    });
    const w = win.webContents,
      mine = win;
    w.setFrameRate(30);
    w.on('paint', (_, __, image) => {
      if (image.isEmpty()) return;
      next = image;
      give();
    });
    // a link for a new tab opens here, when the player has just pressed something. Windows that open by themselves do not
    w.setWindowOpenHandler(({ url, disposition }) => {
      if (/tab$/.test(disposition) && allowed(url) && Date.now() - pressed < 1500) setImmediate(() => c()?.loadURL(url).catch(() => {}));
      return { action: 'deny' };
    });
    const stay = (e, url) => {
      if (!allowed(e.url || url)) e.preventDefault();
    };
    w.on('will-navigate', stay);
    w.on('will-redirect', stay);
    w.on('will-prevent-unload', e => e.preventDefault()); // "leave this page?" is answered with yes
    w.on('dom-ready', hear);
    w.on('media-started-playing', () => {
      hear();
      tell({ plays: true });
    });
    for (const n of ['did-start-loading', 'did-stop-loading', 'page-title-updated', 'did-navigate', 'did-navigate-in-page']) w.on(n, () => state());
    w.on('enter-html-full-screen', () => state({ full: (full = true) }));
    w.on('leave-html-full-screen', () => state({ full: (full = false) }));
    w.on('did-fail-load', (_, code, __, ___, main) => main && code != -3 && state({ error: 'This page cannot be reached.' }));
    w.on('render-process-gone', () => stop('The page crashed. Open it again.'));
    mine.on('closed', () => {
      if (win === mine) win = null;
    });
    watch(watched);
  }
  function stop(error) {
    const w = win;
    win = next = null;
    free = true;
    full = false;
    if (w && !w.isDestroyed()) w.destroy();
    tell({ url: '', ...(error ? { error } : {}) });
  }
  function watch(on) {
    watched = on;
    const w = c();
    if (!w) return;
    if (on) {
      free = true;
      w.startPainting();
      w.invalidate();
    } else w.stopPainting();
  }
  ipcMain.on('nb:web-got', e => {
    if (!isGame(e)) return;
    free = true;
    give();
  });
  ipcMain.on('nb:web-in', (e, m) => {
    const w = c();
    if (!isGame(e) || !w) return;
    if (m?.type == 'mouseDown' || m?.type == 'key') {
      pressed = Date.now();
      w.focus();
    }
    if (m?.type == 'edit') {
      pressed = Date.now();
      if (['paste', 'copy', 'selectAll'].includes(m.what)) w[m.what]();
      return;
    }
    for (const x of input(m, high)) w.sendInputEvent(x);
  });
  ipcMain.handle('nb:web', async (e, m) => {
    if (!isGame(e) || !m) return null;
    if (to !== e.sender) {
      to = e.sender;
      const owner = BrowserWindow.fromWebContents(to);
      owner?.once('closed', () => stop()); // otherwise the program would live on without a window
      to.on('did-navigate', () => stop());
    }
    if (m.do == 'size') {
      high = m.high == TALL ? TALL : HIGH;
      if (c()) win.setContentSize(WIDE, high);
      return;
    }
    if (m.do == 'go') {
      const url = m.text ? target(m.text, m.where) : START;
      if (!c()) start();
      c().loadURL(url).catch(() => {});
      return true;
    }
    if (m.do == 'watch') return watch(m.on === true);
    if (m.do == 'stop') return stop();
    if (m.do == 'forget') {
      stop();
      await store().clearStorageData();
      await store().clearCache();
      return true;
    }
    const w = c();
    if (!w) return null;
    if (m.do == 'back') return w.navigationHistory.canGoBack() && (w.navigationHistory.goBack(), true);
    if (m.do == 'again') return w.reload();
    if (m.do == 'full') return w.executeJavaScript(FULL, true).catch(() => false);
    if (m.do == 'play') return w.executeJavaScript(PLAY, true).catch(() => false);
    return null;
  });
  return {
    vol: k => {
      vol = k;
      hear();
    },
    stop,
  };
};
