// Mod presets: one choice in Settings, Graphics sets the light, plants, sky, speed feel and ride cam together. The game's own Preset (how much
// the graphics card has to do), clothes, sound and keys stay as they are. Changing one of the values by hand leads to "My own", which is remembered.
(() => {
  const NB = window.NB;
  const BASE = {
    nbReal: 'real',
    nbGreen: 'original',
    nbSky: 'original',
    speedFeel: 1,
    sfAdv: false,
    nbRide: false,
    nbRdLean: 1,
    nbRdDeep: 1,
    nbRdBlur: 1,
    nbRdLens: 1,
    nbRdShake: 1,
    shake: 1,
  };
  const P = {
    standard: ['Better Nachtbahn', 'The mod as it comes: real light and a fast ride under the sky of the game.', {}],
    original: ['Original game', 'Looks and rides like the game without the mod.', { nbReal: 'original', speedFeel: 0 }],
    smooth: ['Smooth', 'The fast ride without the extra light and plants, for the most frames per second.', { nbReal: 'original' }],
    realistic: ['Realistic', 'A clear day, real light, more plants and a calm camera.', { nbGreen: 'more', nbSky: 'clear', speedFeel: 0.8, shake: 0.8 }],
    cinema: ['Cinema', 'Golden evening sun, the strongest light and thick forest. For strong graphics cards.', { nbReal: 'extreme', nbGreen: 'dense', nbSky: 'golden', speedFeel: 0.9, shake: 0.6 }],
    action: ['Action cam', 'The ride cam on the tank as in the videos, under a sunrise.', { nbGreen: 'more', nbSky: 'sunrise', nbRide: true, nbRdLens: 1.2, speedFeel: 1.2 }],
    rush: ['Full speed', 'Everything that makes you feel fast turned far up.', { nbReal: 'extreme', speedFeel: 1.5, nbRide: true, nbRdBlur: 1.5, nbRdShake: 1.3, nbRdLean: 1.3 }],
  };
  const KEYS = Object.keys(BASE),
    of = id => ({ ...BASE, ...P[id][2] }),
    take = () => Object.fromEntries(KEYS.map(k => [k, NB.G[k]])),
    now = () => Object.keys(P).find(id => KEYS.every(k => of(id)[k] === NB.G[k])) || 'own';
  // ---- a preset as a text to send to a friend: only the values below, each one checked, never anything else from the settings ----
  const PICK = {
      nbReal: ['original', 'real', 'extreme'],
      nbGreen: ['original', 'more', 'dense', 'jungle'],
    },
    TOP = { speedFeel: 1.5, shake: 1 };
  const code = () => {
    const x = take();
    if (x.nbSky == 'custom') x.nbSky = 'original'; // the picture of an own sky stays on this PC
    return 'NBP1.' + btoa(JSON.stringify(x)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const read = text => {
    const m = /^NBP1\.([A-Za-z0-9_-]{8,900})$/.exec(String(text).trim());
    if (!m) return null;
    try {
      const x = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))),
        out = {};
      for (const k of KEYS) {
        const v = x[k];
        if (typeof v != typeof BASE[k]) return null;
        if (typeof v == 'number' && !(v >= 0 && v <= (TOP[k] ?? 2))) return null;
        if (typeof v == 'string' && !(PICK[k] || NB.skies.map(s => s[0]).filter(s => s != 'custom')).includes(v)) return null;
        out[k] = v;
      }
      return out;
    } catch {
      return null;
    }
  };
  let said = {};
  const say = (k, text) => {
    said = { [k]: text };
    NB.upPanel?.sync();
    setTimeout(() => {
      said = {};
      NB.upPanel?.sync();
    }, 4000);
  };
  NB.presets = {
    now,
    code,
    read,
    // the values of a code become "My own"
    take(text, changed) {
      const x = read(text);
      if (!x) return false;
      NB.G.nbOwn = x;
      const diff = KEYS.filter(k => NB.G[k] !== x[k]);
      Object.assign(NB.G, x);
      NB.save();
      for (const k of diff) changed(k);
      return true;
    },
    share: changed => [
      {
        k: 'nbCopy',
        t: 'act',
        n: 'Copy my preset',
        v: () => said.nbCopy || 'Copy',
        d: () => 'Puts the mod preset that is on now on the clipboard as a short text. Send it to a friend. A sky picture of your own is not part of it.',
        f: async () => say('nbCopy', (await window.nbmod?.code(code())) ? 'Copied' : 'Did not work'),
      },
      {
        k: 'nbPaste',
        t: 'act',
        n: 'Use a copied preset',
        v: () => said.nbPaste || 'Paste',
        d: () => 'Copy the text a friend sent you (it begins with NBP1), then press this. It becomes “My own” and takes the place of your own mix.',
        f: async () => say('nbPaste', NB.presets.take((await window.nbmod?.code()) || '', changed) ? 'Done' : 'No preset copied'),
      },
    ],
    // changed: the game's own way to make a new value count
    use(id, changed) {
      const g = NB.G;
      if (now() == 'own') g.nbOwn = take();
      const to = id == 'own' ? g.nbOwn : P[id] && of(id);
      if (!to) return;
      const diff = KEYS.filter(k => k in to && typeof to[k] == typeof BASE[k] && g[k] !== to[k]);
      for (const k of diff) g[k] = to[k];
      NB.save();
      for (const k of diff) changed(k);
    },
    row: () => ({
      k: 'nbPre',
      t: 'pick',
      n: 'Mod preset',
      o: () => [...Object.entries(P).map(([id, [n]]) => [id, n]), ...(now() == 'own' || NB.G.nbOwn ? [['own', 'My own']] : [])],
      d: id => (P[id] ? P[id][1] : 'Your own mix. Changing one of the options by hand leads here, and it is kept when you try a preset.'),
    }),
  };
})();
