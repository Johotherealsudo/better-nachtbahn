// Lyrics on the road: the words of the song stand as glowing letters over the road, in time with the music. New words are bright, older ones take
// their colour, and when a line is over its letters burst and the bike rides through them. Drawn after the motion blur, so they stay readable.
(() => {
  const NB = window.NB;
  const STYLE = {
    gothic: { name: 'Gothic', font: 'NBGothic', weight: '', top: [1, 0.05, 0.1], low: [0.1, 0.16, 1], edge: [0.9, 0.86, 1], fresh: [1, 0.93, 0.8] },
    neon: { name: 'Neon', font: 'Bahnschrift,"DIN Alternate","Segoe UI",sans-serif', weight: '700 ', top: [0.05, 0.85, 1], low: [1, 0.08, 0.75], edge: [0.8, 0.9, 1], fresh: [1, 1, 1] },
    white: { name: 'White', font: 'Bahnschrift,"DIN Alternate","Segoe UI",sans-serif', weight: '700 ', top: [0.02, 0.02, 0.024], low: [0.006, 0.006, 0.008], edge: [1, 1, 1], fresh: [1, 1, 1] },
  };
  // ---- text and times ----
  // "[01:02.50] words" becomes {t, text}; times inside a line, where there are any, stay with their words
  const clock = (m, s) => +m * 60 + +s;
  function parse(text) {
    const out = [];
    for (const l of String(text || '').split('\n')) {
      const heads = [...l.matchAll(/\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g)];
      if (!heads.length) continue;
      const rest = l.replace(/\[[^\]]*\]/g, ' '),
        words = [...rest.matchAll(/<(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)>\s*([^<]*)/g)].map(m => ({ t: clock(m[1], m[2]), w: m[3].trim() })).filter(x => x.w);
      const clean = rest
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160);
      for (const h of heads) out.push({ t: clock(h[1], h[2]), text: clean, ...(words.length && heads.length == 1 && { words }) });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  // each line in up to six short pieces with the moment they are sung: longer words take longer, and a pause after the line stays a pause
  function pieces(lines) {
    const out = [];
    lines.forEach((l, n) => {
      const words = l.text
        .replace(/[♪♫]/g, '')
        .split(' ')
        .filter(Boolean);
      if (!words.length) return;
      const next = lines[n + 1]?.t ?? l.t + 6,
        size = words.reduce((a, w) => a + w.length + 2, 0),
        long = Math.min(Math.max(0.3, next - l.t) * 0.92, 0.5 + size * 0.085),
        groups = [];
      for (let most = 9; ; most += 3) {
        groups.length = 0;
        let g = null;
        words.forEach((w, i) => {
          if (g && g.text.length + w.length < most) g.text += ' ' + w;
          else groups.push((g = { i, text: w }));
        });
        if (groups.length <= 6) break;
      }
      let sung = 0,
        at = 0;
      groups.forEach((g, k) => {
        for (; at < g.i; at++) sung += words[at].length + 2;
        const own = l.words?.length == words.length ? l.words[g.i].t : l.t + (long * sung) / size;
        out.push({ t: own, line: n, k, of: groups.length, text: g.text.toUpperCase(), end: Math.min(next, l.t + long + 1.6) });
      });
    });
    return out;
  }
  // ---- the song now ----
  const lyr = (NB.lyr = { parse, pieces, state: 'off', list: [], at: 0 });
  let key = '',
    blocks = [],
    last = -1,
    asked = 0;
  const on = () => STYLE[NB.G?.nbLyr],
    stamp = () => performance.now() / 1000,
    pos = () => {
      const s = NB.now;
      return s ? s.pos + (s.paused ? 0 : Math.min(3, (performance.now() - (NB.nowAt || 0)) / 1000)) + (+NB.G.nbLyrT || 0) : 0;
    };
  lyr.pos = pos;
  lyr.blocks = () => blocks;
  async function song() {
    const s = NB.now,
      k = s && on() ? JSON.stringify([s.title, s.artist, Math.round(s.dur)]) : '';
    if (k == key && !(lyr.state == 'failed' && stamp() - asked > 30)) return;
    key = k;
    blocks = [];
    lyr.list = [];
    last = -1;
    asked = stamp();
    lyr.state = k ? 'asking' : 'off';
    if (!k || !(s.dur > 0)) return;
    const r = await window.nbmod?.lyr?.(s.title, s.artist, s.dur).catch(() => null);
    if (key != k) return;
    lyr.state = r?.text ? 'there' : r?.none ? 'none' : 'failed';
    if (r?.text) lyr.list = pieces(parse(r.text));
  }
  lyr.note = () =>
    !NB.now
      ? ' Plays with SoundCloud and Spotify.'
      : { asking: ' Looking for the words of this song…', none: ' There are no timed words for this song.', failed: ' No answer from lrclib.net, it is tried again.', there: ' This song has words.' }[lyr.state] || '';
  // ---- the letters ----
  const CW = 96,
    CH = 128,
    COLS = 21,
    ROWS = 16,
    MAX = 260,
    DEEP = 12,
    BLOCKS = 16,
    canvas = typeof document == 'undefined' ? null : document.createElement('canvas');
  let glyphs = new Map(),
    look = '',
    pen = null,
    fresh = false,
    font = null;
  if (canvas) {
    canvas.width = CW * COLS;
    canvas.height = CH * ROWS;
  }
  function glyph(c) {
    let g = glyphs.get(c);
    if (g) return g;
    const n = glyphs.size;
    if (n >= COLS * ROWS) return null;
    const x = (n % COLS) * CW,
      y = Math.floor(n / COLS) * CH;
    const w = pen.measureText(c).width,
      f = Math.min(1, (CW - 16) / w);
    pen.save();
    pen.beginPath();
    pen.rect(x, y, CW, CH);
    pen.clip();
    pen.translate(x + CW / 2, y + CH * 0.8);
    pen.scale(f, 1);
    // green: the letter with its edge, red: the letter alone
    pen.strokeStyle = pen.fillStyle = '#0f0';
    pen.lineWidth = 9;
    pen.strokeText(c, 0, 0);
    pen.fillText(c, 0, 0);
    pen.fillStyle = '#ff0';
    pen.fillText(c, 0, 0);
    pen.restore();
    g = { u: x / canvas.width, v: y / canvas.height, w: Math.min(w, CW - 16) / CH };
    glyphs.set(c, g);
    fresh = true;
    return g;
  }
  function type(style) {
    pen = canvas.getContext('2d');
    pen.globalCompositeOperation = 'source-over';
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.globalCompositeOperation = 'lighten';
    pen.font = `${style.weight}${Math.round(CH * 0.74)}px ${style.font}`;
    pen.textAlign = 'center';
    pen.lineJoin = 'round';
    glyphs = new Map();
    fresh = true;
  }
  const HIGH = 4.7, // metres
    AHEAD = 34;
  function spawn(p) {
    const letters = [];
    let x = 0;
    for (const c of p.text) {
      if (c == ' ') {
        x += 0.3;
        continue;
      }
      const g = glyph(c);
      if (!g) {
        look = ''; // full: written anew with the next piece
        continue;
      }
      letters.push({ g, x: x + g.w / 2 });
      x += g.w + 0.045;
    }
    if (!letters.length) return;
    const side = p.k % 2 ? 1 : -1,
      scale = HIGH * Math.min(1, 16 / (x * HIGH)),
      rows = Math.ceil(p.of / 2),
      row = Math.floor(p.k / 2);
    blocks.push({
      line: p.line,
      end: p.end,
      letters,
      scale,
      wide: x * scale,
      side,
      y: 3.6 + (rows - 1 - row) * 4.1,
      born: stamp(),
      old: 0,
      die: 0,
      seed: Math.random() * 90,
    });
    if (blocks.length > BLOCKS) blocks.shift();
    laid = false;
  }
  const burst = b => {
    if (!b.die) {
      b.die = stamp();
      b.s = null; // the place on the road is held from the next picture on
    }
  };
  // once per picture: which pieces are due
  function tick() {
    const p = pos(),
      now = stamp();
    if (last < 0 || p < last - 0.6 || p > last + 1.5) {
      for (const b of blocks) burst(b);
      lyr.at = lyr.list.findIndex(x => x.t > p - 0.15);
      if (lyr.at < 0) lyr.at = lyr.list.length;
    }
    last = p;
    // it needs a moment to unfold
    for (let x; (x = lyr.list[lyr.at]) && x.t <= p + 0.1; lyr.at++) {
      for (const b of blocks) {
        if (b.line != x.line) burst(b);
        else b.old ||= now;
      }
      spawn(x);
    }
    if (!NB.now?.paused) for (const b of blocks) if (p > b.end) burst(b);
    const n = blocks.length;
    blocks = blocks.filter(b => !b.die || now - b.die < 2.2);
    if (blocks.length != n) laid = false;
  }
  let eye = null,
    shown = false,
    laid = false; // the letters of all pieces lie in the buffers
  // o: the eye in the world, me: the bike on its road
  lyr.frame = (o, me, hidden) => {
    song();
    shown = !!(!hidden && on() && NB.riding() && lyr.list.length && NB.now);
    if (!shown) {
      if (!NB.riding()) {
        blocks = [];
        last = -1;
      }
      return;
    }
    eye = { x: o.x, y: o.y, z: o.z, s: me.s, u: me.u };
  };
  const VERT = `attribute vec4 at,uvs;attribute vec3 who;uniform mat4 P,V;uniform vec4 B[${BLOCKS}],D[${BLOCKS}],E[${BLOCKS}];uniform float now;varying vec2 v;varying vec4 k;varying float y;
float h(float n){return fract(sin(n)*43758.5453);}
mat3 turn(vec3 a,float t){float c=cos(t),s=sin(t);vec3 q=a*(1.-c);return mat3(q.x*a.x+c,q.x*a.y+s*a.z,q.x*a.z-s*a.y,q.y*a.x-s*a.z,q.y*a.y+c,q.y*a.z+s*a.x,q.z*a.x+s*a.y,q.z*a.y-s*a.x,q.z*a.z+c);}
void main(){int i=int(who.x+.5);vec4 b=B[i],d=D[i],e=E[i];float size=d.x,born=now-d.y-who.y*.035,gone=d.w>0.?now-d.w:0.,seed=who.y*7.3+e.z;
  float in_=clamp(born/.26,0.,1.);in_=1.-pow(1.-in_,3.);
  vec3 p=vec3(position.xy*vec2(at.z,1.),(position.z-5.5)*.021);
  // every letter unfolds from the edge below, then stands
  float a=(1.-in_)*1.9;p.y+=.5;p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;p.y-=.5;p*=mix(.55,1.,in_);
  vec3 r=vec3(h(seed),h(seed+3.1),h(seed+8.7))*2.-1.;
  if(gone>0.){p=turn(normalize(vec3(r.xy*.42,r.z<0.?-1.:1.)),gone*(2.5+4.*h(seed+5.)))*p;}
  p.xy+=at.xy;p*=size;
  if(gone>0.){float g=1.-exp(-gone*1.6);p+=vec3(r.x*9.+sign(e.w)*2.,r.y*4.+2.5,r.z*7.)*g;p.y-=1.6*gone*gone;}
  vec3 right=vec3(cos(b.w),0.,sin(b.w)),fwd=vec3(sin(b.w),0.,-cos(b.w));float t=e.w;vec3 rr=right*cos(t)+fwd*sin(t),ff=fwd*cos(t)-right*sin(t);
  vec3 w=b.xyz+rr*p.x+vec3(0.,p.y,0.)+ff*p.z;gl_Position=P*V*vec4(w,1.);
  v=uvs.xy+(position.xy*vec2(1.,-1.)+.5)*uvs.zw;y=position.y+.5;k=vec4(clamp(born/.05,0.,1.)*(1.-smoothstep(1.1,2.1,gone)),d.z>0.?smoothstep(0.,.3,now-d.z):0.,position.z,in_);}`;
  const FRAG = `precision highp float;uniform sampler2D t,tD;uniform vec2 res;uniform vec3 top,low,edge,fresh;uniform float gain,day;varying vec2 v;varying vec4 k;varying float y;
void main(){vec2 c=texture2D(t,v).rg;float a=smoothstep(.35,.6,c.g);if(a*k.x<.01)discard;if(gl_FragCoord.z>textureLod(tD,gl_FragCoord.xy/res,0.).r)discard;
  float f=smoothstep(.35,.65,c.r);vec3 own=mix(low,top,smoothstep(.28,.8,y)),face=mix(mix(edge,own,f),mix(mix(fresh*.8,vec3(.012),day),fresh,f),1.-k.y);
  // the sides are the darker colour of the face
  vec3 col=k.z>.5?mix(own,fresh*.55,1.-k.y)*mix(.42,.16,k.z/${DEEP}.):face*(1.+1.4*(1.-k.w));gl_FragColor=vec4(col*gain,a*k.x);}`;
  let R = null;
  function make(p, cam) {
    const proto = Object.getPrototypeOf(p.q.geometry.constructor),
      Attr = p.q.geometry.attributes.position.constructor,
      M = p.mBlur.constructor,
      Mat = cam.projectionMatrix.constructor,
      V2 = p.mBlur.uniforms.px.value.constructor,
      g = new proto(),
      n = MAX * DEEP * 4,
      val = value => ({ value });
    const corner = new Float32Array(n * 3),
      index = [];
    for (let i = 0; i < MAX; i++)
      for (let d = 0; d < DEEP; d++) {
        const q = (i * DEEP + d) * 4;
        [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5].forEach((x, j) => (corner[(q + (j >> 1)) * 3 + (j & 1)] = x));
        for (let j = 0; j < 4; j++) corner[(q + j) * 3 + 2] = DEEP - 1 - d; // from the back to the front
        index.push(q, q + 1, q + 2, q, q + 2, q + 3);
      }
    g.setAttribute('position', new Attr(corner, 3));
    g.setAttribute('at', new Attr(new Float32Array(n * 4), 4));
    g.setAttribute('uvs', new Attr(new Float32Array(n * 4), 4));
    g.setAttribute('who', new Attr(new Float32Array(n * 3), 3));
    g.setIndex(index);
    const tex = new NB.tex.constructor(canvas);
    tex.colorSpace = '';
    tex.flipY = false;
    tex.generateMipmaps = true;
    tex.minFilter = NB.tex.minFilter;
    tex.anisotropy = 4;
    const flat = () => val(new Float32Array(BLOCKS * 4));
    const m = new M({
      uniforms: {
        P: val(new Mat()),
        V: val(new Mat()),
        B: flat(),
        D: flat(),
        E: flat(),
        now: val(0),
        t: val(tex),
        tD: val(null),
        res: val(new V2()),
        top: val([0, 0, 0]),
        low: val([0, 0, 0]),
        edge: val([0, 0, 0]),
        fresh: val([0, 0, 0]),
        gain: val(1),
        day: val(0),
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: 2,
    });
    const mesh = new p.q.constructor(g, m),
      scene = new p.sc.constructor();
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { p, g, m, tex, scene, start: stamp(), new: true };
  }
  // p: the game's picture pipeline, to: the picture after its motion blur, cam: its camera
  lyr.draw = (p, to, cam) => {
    const style = on();
    if (!shown || !eye || !style || !NB.tex) return;
    if (NB.G.nbLyr == 'gothic' && !font) {
      const f = new FontFace('NBGothic', Uint8Array.from(atob(NB.gothic), c => c.charCodeAt(0)));
      font = f.load().then(
        x => (document.fonts.add(x), (look = ''), (font = 'there')),
        () => (font = 'there'),
      );
    }
    if (NB.G.nbLyr == 'gothic' && font != 'there') return;
    if (look != NB.G.nbLyr) {
      type(style);
      blocks = [];
      look = NB.G.nbLyr;
    }
    tick();
    if (!blocks.length) return;
    if (R?.p != p) R = make(p, cam);
    const u = R.m.uniforms,
      { at, uvs, who } = R.g.attributes,
      G = NB.mp.game,
      now = stamp();
    let n = 0;
    if (R.new) laid = R.new = false;
    blocks.forEach((b, i) => {
      // it glides ahead of the bike and comes a little closer; when it bursts it stays where it is, and the bike rides through
      const age = now - b.born,
        s = b.die ? (b.s ??= eye.s + b.d) : eye.s + (b.d = AHEAD + 12 * Math.exp(-age * 1.5)),
        mid = (b.mid ??= eye.u) + (b.die ? 0 : (eye.u - b.mid) * 0.02);
      b.mid = mid;
      const at0 = mid * 0.55 + b.side * (2 + b.wide / 2),
        a = G.at(s, at0),
        c = G.at(s, at0 + 1);
      u.B.value.set([a.x - eye.x, a.y + b.y - eye.y, a.z - eye.z, Math.atan2(c.z - a.z, c.x - a.x)], i * 4);
      u.D.value.set([b.scale, b.born - R.start, b.old ? b.old - R.start : 0, b.die ? b.die - R.start : 0], i * 4);
      u.E.value.set([0, 0, b.seed, b.side * -0.16], i * 4);
      if (laid) return;
      b.letters.forEach((l, j) => {
        if (n >= MAX) return;
        for (let q = n * DEEP * 4; q < (n + 1) * DEEP * 4; q++) {
          at.array.set([l.x - b.wide / b.scale / 2, 0.5, CW / CH, 0], q * 4);
          uvs.array.set([l.g.u, l.g.v, 1 / COLS, 1 / ROWS], q * 4);
          who.array.set([i, j, 0], q * 3);
        }
        n++;
      });
    });
    if (!laid) {
      R.g.setDrawRange(0, n * DEEP * 6);
      at.needsUpdate = uvs.needsUpdate = who.needsUpdate = laid = true;
    }
    if (fresh) R.tex.needsUpdate = true;
    fresh = false;
    u.P.value.copy(cam.projectionMatrix);
    u.V.value.copy(cam.matrixWorldInverse);
    u.now.value = now - R.start;
    u.tD.value = p.main.depthTexture;
    u.res.value.set(p.ow, p.oh);
    for (const k of ['top', 'low', 'edge', 'fresh']) u[k].value = style[k];
    const night = p.nt.value > 0;
    u.gain.value = lyr.glow[night ? 1 : 0];
    u.day.value = night ? 0 : 1; // a bright word needs a dark edge before a bright sky
    const r = p.r,
      clear = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(to);
    r.render(R.scene, cam);
    r.autoClear = clear;
  };
  lyr.glow = [2.6, 1.6]; // by day, by night
  lyr.rows = () => [
    {
      k: 'nbLyr',
      t: 'pick',
      n: 'Lyrics on the road',
      o: () => [['off', 'Off'], ...Object.entries(STYLE).map(([k, x]) => [k, x.name])],
      d: e =>
        e == 'off'
          ? 'The words of your song stand over the road in time with the music. While it is on, title, artist and length of the song are sent to lrclib.net, a free service for lyrics.'
          : 'The words come from lrclib.net, which gets title, artist and length of the song.' + lyr.note(),
    },
    { k: 'nbLyrT', t: 'range', lo: -3, hi: 3, st: 0.1, n: 'Lyrics timing', if: () => !!on(), d: () => 'To the right the words come earlier, to the left later. For songs whose words are a little off.', u: x => (x > 0 ? '+' : '') + (+x).toFixed(1) + ' s' },
  ];
})();
