// Better Nachtbahn, the browser on the phone at the handlebar, page side: its page in the music window, and its picture for the phone. The web page itself lives in browse.cjs.
(() => {
  const NB = window.NB,
    api = window.nbmod,
    KEY = 'F9';
  if (typeof document === 'undefined') return;
  const cv = document.createElement('canvas'),
    g = cv.getContext('2d', { alpha: false });
  cv.width = 1024;
  cv.height = NB.H;
  cv.tabIndex = 0;
  cv.id = 'nbweb';
  cv.setAttribute('aria-label', 'The web page. Click it to type in it, Esc leaves it.');
  let now = { url: '' },
    on = false, // on the phone instead of map and song
    watched = false,
    ui = null,
    note = '',
    moved = null;
  const ask = (what, more) => api?.web?.({ do: what, ...more }),
    send = m => api?.webIn?.(m),
    seen = () => NB.musicOpen() && cv.isConnected;
  const W = (NB.web = {
    canvas: cv,
    KEY,
    shown: () => on && !!now.url,
    resize() {
      cv.height = NB.H;
      cv.style.aspectRatio = 1024 / NB.H;
      ask('size', { high: NB.H });
    },
    // words or an address
    go(text, where) {
      note = '';
      if (!now.url) on = true;
      now = { ...now, url: now.url || '…', busy: true };
      ask('go', { text, where });
      tell();
      NB.paint();
    },
    toggle() {
      if (!now.url) return NB.webOpen?.();
      on = !on;
      NB.paint();
      tell();
      look();
    },
    // a key pressed while the web page has the focus; true when it was meant for it
    key(e) {
      if (e.code == KEY) {
        e.preventDefault();
        if (!e.repeat && now.url) W.toggle();
        return true;
      }
      if (document.activeElement !== cv) return false;
      e.preventDefault();
      if (e.code == 'Escape') {
        ui?.show.focus();
        return true;
      }
      if (e.ctrlKey && !e.altKey) {
        const what = { KeyV: 'paste', KeyC: 'copy', KeyA: 'selectAll' }[e.code];
        if (what) send({ type: 'edit', what });
      } else if (!e.metaKey && e.key != 'Dead') send({ type: 'key', key: e.key, shift: e.shiftKey });
      return true;
    },
    // the page "Browser" of the music window
    page(list, el, btn) {
      if (ui && list.contains(cv)) return tell();
      const row = (...l) => {
        const r = el('div', 'webrow');
        r.append(...l);
        return r;
      };
      ui = {
        title: el('p', 'webtitle'),
        back: btn('plain', '‹ Page back', () => ask('back')),
        full: btn('plain', '', () => ask('full').then(ok => ok === false && say('There is no video on this page.'))),
        show: btn('solid', '', W.toggle),
        end: btn('plain', 'Close the page', () => ask('stop')),
        empty: el('div', 'note', 'Type words above to search YouTube, or an address such as wikipedia.org.'),
      };
      list.replaceChildren(
        el('h2', '', 'Browser on the phone'),
        row(
          btn('plain', 'YouTube', () => W.go('')),
          btn('plain', 'Search the web', () => W.go('https://duckduckgo.com/')),
          ui.back,
          btn('plain', 'Reload', () => ask('again')),
          ui.full,
          ui.show,
          ui.end,
        ),
        ui.title,
        ui.empty,
        cv,
        el('p', 'about', `${KEY} switches the phone between this page and the map while you ride. The volume slider below counts for the page, too. Signing in to Google may be refused here, and films with copy protection do not play.`),
        btn('plain', 'Forget all cookies and logins of this browser', () => ask('forget').then(() => say('Forgotten.'))),
      );
      tell();
      look();
    },
  });
  const say = t => {
    note = t;
    tell();
  };
  function tell() {
    if (!ui) return;
    const there = !!now.url;
    ui.empty.hidden = there;
    cv.hidden = !there;
    for (const k of ['back', 'full', 'show', 'end']) ui[k].hidden = !there;
    ui.back.disabled = !now.back;
    ui.full.textContent = now.full ? 'Leave full screen' : 'Video full screen';
    ui.show.textContent = on ? `Show the map again (${KEY})` : `Show on the phone (${KEY})`;
    ui.title.textContent = note || (now.busy ? 'Loading… ' : '') + (now.title || now.url || '');
  }
  // pictures are only asked for while somebody can see them
  function look() {
    const want = !!now.url && (seen() || on);
    if (want !== watched) ask('watch', { on: (watched = want) });
  }
  // as large as fits without scrolling
  const fit = () => {
    const l = cv.parentElement;
    if (!seen() || !cv.offsetWidth) return;
    const r = cv.getBoundingClientRect(),
      room = (l.getBoundingClientRect().bottom - r.y - l.scrollTop - 10) * (cv.offsetWidth / r.width);
    cv.style.maxWidth = Math.round(Math.max(420, (room * 1024) / cv.height)) + 'px';
  };
  setInterval(() => {
    look();
    fit();
  }, 300);
  api?.onWeb?.(x => {
    if (x.plays) {
      NB.hush();
      if (NB.now && !NB.now.paused) NB.song('play'); // one of the two
      return;
    }
    const was = now.url;
    now = x;
    if (x.error) note = x.error;
    else if (x.busy) note = '';
    if (!x.url && was) {
      on = false;
      watched = false;
      g.fillRect(0, 0, cv.width, cv.height);
      NB.paint();
    }
    tell();
  });
  api?.onWebPic?.(async (b, w, h) => {
    try {
      const f = new VideoFrame(b, { format: 'BGRX', codedWidth: w, codedHeight: h, timestamp: 0 });
      g.drawImage(f, 0, 0, cv.width, cv.height);
      f.close();
      if (W.shown()) NB.paint();
    } finally {
      api.webGot();
    }
  });
  // mouse
  const at = e => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.x) / r.width) * 1024, y: ((e.clientY - r.y) / r.height) * cv.height };
  };
  cv.onpointerdown = e => {
    if (e.button) return;
    cv.focus({ preventScroll: true });
    cv.setPointerCapture(e.pointerId);
    send({ type: 'mouseDown', ...at(e), n: e.detail || 1 });
  };
  cv.onpointerup = e => e.button || send({ type: 'mouseUp', ...at(e), n: e.detail || 1 });
  cv.onpointermove = e => {
    if (!moved) requestAnimationFrame(() => (send({ type: 'mouseMove', ...moved }), (moved = null)));
    moved = at(e);
  };
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    send({ type: 'mouseWheel', ...at(e), dy: -e.deltaY });
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.code != KEY || e.repeat || NB.mp?.page) return;
    e.preventDefault();
    if (!NB.musicOpen()) W.toggle();
  }, true);
})();
