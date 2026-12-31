// Replay: the last two minutes of a free ride are remembered, with every car on the road. "Watch replay" in the pause menu plays them from
// cameras beside the road, with slow motion at close passes and crashes. Afterwards the ride goes on where it was paused.
(() => {
  const NB = window.NB,
    KEEP = 120, // seconds
    STEP = 1 / 30,
    N = 8, // numbers per car: slot, look, road ahead of the rider, side, speed, side speed, blinker, brake
    clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    mix = (a, b, k) => a + (b - a) * k,
    G = () => NB.mp.game;

  // ---- remembering ----
  let film = [], // one entry per picture: t, the rider, the cars
    looks = [],
    clock = 0,
    due = 0,
    last = 0;
  const num = new Map(), // the look of the car in a slot, as its number in looks
    LOOK = ['kind', 'body', 'hl', 'hw', 'col', 'car', 'look', 'dark'];
  const lookOf = (key, c) => {
    let i = num.get(key);
    if (i === undefined || LOOK.some(k => looks[i][k] !== c[k])) {
      i = looks.push(Object.fromEntries(LOOK.map(k => [k, c[k]]))) - 1;
      num.set(key, i);
    }
    return i;
  };
  const forget = () => {
    film = [];
    looks = [];
    num.clear();
    clock = due = 0;
  };
  function note(me, mode) {
    const X = G().X,
      road = NB.mp.road(),
      L = [];
    [road.list, road.opp].forEach((list, far) =>
      list.forEach((c, i) => {
        const d = c.s - me.s;
        if (c.on && d > -160 && d < 700) L.push(far * 1000 + i, lookOf(far * 1000 + i, c), d, c.u, c.v, c.vu || 0, c.blink || 0, c.brk > 0 ? 1 : 0);
      }),
    );
    const was = film.at(-1),
      down = mode == 'crash',
      v = down ? (was ? Math.abs(me.s - was.s) / Math.max(clock - was.t, 0.01) : 0) : X.v;
    film.push({
      t: clock,
      s: me.s,
      u: me.u,
      v: Math.min(v, 130),
      vu: down ? 0 : X.v * Math.sin(X.psi || 0),
      // the game shows a fall from the saddle only; from outside the bike lies down on its side
      lean: down && was ? mix(was.lean, 1.35 * (Math.sign(was.lean) || 1), 0.2) : X.lean,
      rpm: X.rpm,
      gear: X.gear,
      thr: X.thr,
      brk: X.brk,
      steer: X.steer || 0,
      lift: X.lift || 0,
      wp: X.wp || 0,
      tuck: X.tuck || 0,
      head: X.head || 0,
      shift: X.cut > 0.01,
      down,
      cut: !was || Math.abs(me.s - was.s) > 25,
      cars: Float32Array.from(L),
    });
    if (film[0].t < clock - KEEP - 5) film.splice(0, film.findIndex(f => f.t >= clock - KEEP));
  }

  // ---- what happened: close passes at speed and falls, for the slow motion. The moments lie at least four seconds apart ----
  const highlights = film => {
    const all = [];
    film.forEach((f, i) => {
      if (f.down && i && !film[i - 1].down) all.push({ t: f.t, q: 9, crash: true });
      if (f.down || f.v < 22) return;
      for (let j = 0; j < f.cars.length; j += N) {
        const c = f.cars,
          look = f.looks ? f.looks[c[j + 1]] : looks[c[j + 1]],
          gap = Math.abs(c[j + 3] - f.u) - look.hw - 0.35;
        if (Math.abs(c[j + 2]) < look.hl && gap < 1.1 && f.v - (c[j] < 1000 ? c[j + 4] : -c[j + 4]) > 9) all.push({ t: f.t, q: 2 - gap });
      }
    });
    const out = [];
    for (const x of all.sort((a, b) => b.q - a.q)) if (out.every(o => Math.abs(o.t - x.t) > 4)) out.push(x);
    return out.sort((a, b) => a.t - b.t);
  };
  // how fast the film runs by itself at a moment: 1, or down to 0.25 round a highlight
  const auto = (t, marks) => {
    let k = 1;
    for (const m of marks) {
      const d = m.t + (m.crash ? 0.35 : 0.05) - t,
        near = clamp((Math.abs(d) - 0.35) / 0.45, 0, 1);
      k = Math.min(k, 0.25 + 0.75 * near * near * (3 - 2 * near));
    }
    return k;
  };

  // ---- cameras. s along the road from the bike, h height, x to the side; look: the point it looks at, along the road from the bike ----
  const SHOTS = [
      { n: 'Behind', s: -4.6, h: 1.5, x: 0.35, look: 9, lh: 0.95, lag: 6, fov: 58, blur: 0.8 },
      { n: 'Low', s: -3, h: 0.5, x: 0.9, look: 5, lh: 0.95, lag: 9, fov: 66, blur: 0.7 },
      { n: 'Front', s: 4.8, h: 0.8, x: -0.8, look: -6, lh: 0.95, lag: 5, fov: 50, blur: 0.7 },
      { n: 'Side', s: 0.9, h: 0.8, x: 2.9, look: 0, lh: 0.8, lag: 8, fov: 54, blur: 0.35 },
      { n: 'Drone', s: -10, h: 5, x: 0, look: 7, lh: 0.6, lag: 3, fov: 56, blur: 0.9 },
      { n: 'Roadside', stand: true, h: 1.2, lh: 0.8, lag: 9, blur: 0.12 },
      { n: 'First person', saddle: true, s: 0, h: 1.2, x: 0, look: 9, lh: 1, lag: 9, fov: 70, blur: 1 },
    ],
    TURN = [5, 1, 6, 3, 0, 2, 4], // the order when the film cuts by itself
    SPEEDS = [0, 1, 0.5, 0.25, 0.1]; // 0: by itself
  const cam = { fresh: true };
  let rider = null,
    shown = null, // the same for the picture, where all speeds shrink together, or things would smear against each other
    marks = [],
    at = 0,
    rate = 1,
    speed = 0,
    paused = false,
    shot = 0,
    cuts = true, // the film changes the camera
    since = 0,
    saved = null,
    heard = [], // the cars with their real speeds, for the sound
    seenBy = null,
    lastS = 0;
  // from the saddle a fall is not worth seeing: then the camera steps out behind the bike
  const view = () => (SHOTS[shot].saddle && rider?.down ? SHOTS[0] : SHOTS[shot]);

  const find = t => {
    let a = 0,
      b = film.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (film[m].t <= t) a = m;
      else b = m - 1;
    }
    return a;
  };
  // everything on the road as it was at the moment `at`
  function place(dt) {
    const i = find(at),
      a = film[i],
      b = film[i + 1] && !film[i + 1].cut ? film[i + 1] : a,
      k = b == a ? 0 : clamp((at - a.t) / Math.max(b.t - a.t, 1e-3), 0, 1),
      road = NB.mp.road(),
      seen = new Set();
    rider.down = a.down;
    const slow = view().saddle ? 1 : view().blur * (rate || 0.05);
    heard = [];
    for (const key of ['s', 'u', 'v', 'vu', 'lean', 'rpm', 'thr', 'brk', 'steer', 'lift', 'wp', 'tuck', 'head']) rider[key] = mix(a[key], b[key], k);
    rider.gear = a.gear;
    rider.shift = a.shift;
    rider.flags = 1 | (a.brk > 0.1 ? 2 : 0);
    Object.assign(shown, rider, { v: rider.v * slow, vu: rider.vu * slow });
    const next = new Map();
    for (let j = 0; j < b.cars.length; j += N) next.set(b.cars[j], j);
    for (let j = 0; j < a.cars.length; j += N) {
      const x = a.cars,
        id = x[j],
        far = id >= 1000,
        list = far ? road.opp : road.list,
        slot = id % 1000;
      while (list.length <= slot) list.push({ ...road.blank(list.length), lane: list.length % 3 });
      const c = list[slot],
        q = next.get(id),
        y = b.cars,
        s = a.s + x[j + 2],
        same = q !== undefined && y[q + 1] == x[j + 1] && Math.abs(b.s + y[q + 2] - s) < 20,
        look = looks[x[j + 1]];
      if (c.look !== look.look || c.col !== look.col || !c.on) Object.assign(c, look, { rl: undefined, rough: undefined });
      Object.assign(c, {
        on: true,
        s: same ? mix(s, b.s + y[q + 2], k) : s,
        u: same ? mix(x[j + 3], y[q + 3], k) : x[j + 3],
        v: x[j + 4] * slow,
        vu: x[j + 5] * slow,
        blink: x[j + 6],
        brk: x[j + 7] ? 0.3 : 0,
        age: 9,
      });
      seen.add(c);
      heard.push({ s: c.s, u: c.u, v: far ? -x[j + 4] : x[j + 4], big: look.hl > 5 });
      if (dt > 0) road.sway(c, dt, far);
    }
    for (const c of [...road.list, ...road.opp])
      if (!seen.has(c)) {
        c.on = false;
        c.s = -1e4;
      }
    const far = Math.abs(rider.s - lastS);
    if (far > 25) cam.fresh = true;
    if (far > 150) G().jump(Math.max(20, rider.s - 20)); // the road there has to be built first
    lastS = rider.s;
  }

  // the camera follows with a little delay and goes round cars, never through them
  function film_(dt) {
    const b = rider;
    since += dt;
    if (cuts && !paused && since > (SHOTS[shot].stand ? 5 : 4.5)) {
      // by night the bike is black from the front and from the side
      const list = G().time() == 'night' ? TURN.filter(i => !['Front', 'Side'].includes(SHOTS[i].n)) : TURN;
      change(list[(list.indexOf(shot) + 1) % list.length]);
    }
    const now = view();
    if (now != seenBy) cam.fresh = true;
    seenBy = now;
    if (cam.fresh) {
      G().cut(); // nothing of the picture before is mixed into the new one
      cam.u = b.u;
      cam.x = null;
      cam.stand = null;
    }
    const k = cam.fresh ? 1 : 1 - Math.exp(-dt * now.lag);
    if (now.stand) {
      if (cam.stand == null || b.s - cam.stand > 14 + b.v * 1.1 || cam.stand - b.s > 60 + b.v * 3) cam.stand = b.s + 18 + b.v * 1.3;
      Object.assign(cam, { s: cam.stand, y: 3.75 * G().lanes(cam.stand) + 1.1, h: now.h, tu: b.u, ts: b.s, th: now.lh });
      cam.fresh = false;
      return;
    }
    cam.u += (b.u - cam.u) * k;
    let x = now.x,
      up = now.h;
    if (now.n == 'Side' && b.u + x > 3.75 * G().lanes(b.s) + 0.8) x = -x;
    const block = side => {
      for (const o of NB.mp.road().list) if (o.on && Math.abs(o.s - b.s - now.s) < o.hl + 3 && Math.abs(cam.u + side - o.u) < o.hw + 0.55) return o;
    };
    let o = block(x);
    if (o && now.n == 'Side' && !block(-x)) x = -x;
    else if (o) {
      if (now.n != 'Side' && !block(b.u - cam.u)) x = b.u - cam.u;
      else up = Math.max(up, o.hl > 5 ? 4.6 : 2.7);
    }
    cam.x = cam.x == null ? x : mix(cam.x, x, 1 - Math.exp(-dt * 7));
    cam.h = cam.fresh ? up : mix(cam.h, up, 1 - Math.exp(-dt * 6));
    Object.assign(cam, { s: b.s + now.s, y: cam.u + cam.x, tu: now.n == 'Side' ? b.u : cam.u * 0.4 + b.u * 0.6, ts: b.s + now.look, th: now.lh, fresh: false });
  }
  const change = n => {
    shot = n;
    since = 0;
    cam.fresh = true;
  };

  // ---- the bar at the bottom ----
  let el = null,
    drawn = '';
  const clockText = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function bar() {
    if (el) return el;
    el = document.createElement('div');
    el.id = 'nbreplay';
    el.innerHTML = `<style>#nbreplay{position:fixed;left:0;right:0;bottom:0;z-index:99980;padding:46px 4vw 20px;background:linear-gradient(transparent,#05070ae0);color:#dfe6ec;font:17px Bahnschrift,"DIN Alternate","Segoe UI",sans-serif;user-select:none}
#nbreplay .l{position:relative;height:20px;cursor:pointer}#nbreplay .l::before,#nbreplay .p{content:"";position:absolute;left:0;top:8px;height:4px;width:100%;background:#ffffff38}#nbreplay .p{background:#e0452f;width:0}
#nbreplay .l i{position:absolute;top:5px;width:3px;height:10px;margin-left:-1px;background:#ffd84a}#nbreplay .r{display:flex;gap:26px;margin-top:6px;align-items:baseline}#nbreplay b{color:#fff;font-weight:600}
#nbreplay .k{margin-left:auto;color:#a9b6c1;font-size:15px}body.nbfilm #hud,body.nbfilm #pop{visibility:hidden}</style><div class="l"><div class="p"></div></div><div class="r"><b class="t"></b><span class="c"></span><span class="v"></span><span class="k">Space pause &nbsp; ← → 5 s &nbsp; ↑ ↓ speed &nbsp; Tab, 1–7 camera &nbsp; C cuts &nbsp; H hide &nbsp; Esc back</span></div>`;
    const line = el.querySelector('.l'),
      to = e => {
        const r = line.getBoundingClientRect();
        seek(film[0].t + clamp((e.clientX - r.left) / r.width, 0, 1) * (film.at(-1).t - film[0].t));
      };
    line.addEventListener('pointerdown', e => {
      line.setPointerCapture(e.pointerId);
      to(e);
    });
    line.addEventListener('pointermove', e => e.buttons & 1 && to(e));
    document.body.append(el);
    return el;
  }
  function show() {
    const a = film[0].t,
      len = Math.max(film.at(-1).t - a, 0.1),
      text = [clockText(at - a) + ' / ' + clockText(len), SHOTS[shot].n + (cuts ? ', changes by itself' : ''), paused ? (at >= film.at(-1).t ? 'The end, Space plays it again' : 'Paused') : speed ? `Speed ${SPEEDS[speed] * 100}%` : rate < 0.95 ? 'Slow motion' : 'Speed by itself'];
    el.querySelector('.p').style.width = ((at - a) / len) * 100 + '%';
    if (text.join() == drawn) return;
    drawn = text.join();
    ['.t', '.c', '.v'].forEach((c, i) => (el.querySelector(c).textContent = text[i]));
  }
  function seek(t) {
    at = clamp(t, film[0].t, film.at(-1).t);
    cam.fresh = true;
  }

  // ---- the sound, heard from the camera. o: what the game would play for the bike that only marks the place on the road ----
  // how loud the bike is there, 1 beside it
  const near = () => (view().saddle ? 1 : Math.min(1, 6 / (1 + Math.hypot(cam.s - rider.s, cam.y - rider.u, cam.h - 0.8))));
  function sound(o) {
    if (!R.on || !rider) return o;
    if (paused) return { ...o, dead: true, rpm: 0.1, thr: 0, v: 0, nbw: 1, cut: false, lim: false, near: null, gust: null, cars: [] };
    const c = view(),
      b = rider,
      low = rate < 1 ? rate ** 0.6 : 1, // slow motion sounds deeper, but not as deep as it is slow: the engine would only rumble
      here = c.saddle ? b.s : cam.s,
      side = c.saddle ? b.u : cam.y,
      own = c.stand ? 0 : b.v,
      gone = b.s - here,
      pitch = c.stand ? 343 / (343 + (b.v * low * gone) / Math.hypot(gone, b.u - side, 1)) : 1,
      all = c.stand ? [...heard, { s: b.s, u: b.u, v: b.v }] : heard;
    return {
      ...o,
      dead: b.down,
      rpm: b.rpm * low * pitch,
      // a bike far away does not crackle in the ear
      thr: near() < 0.5 ? Math.max(b.thr, 0.12) : b.thr,
      nbg: near() ** 0.9,
      cut: b.shift,
      lim: false,
      v: own * low * (c.saddle ? 1 : 0.6),
      nbw: c.saddle ? NB.wind(b.v) : 1,
      near: c.saddle ? o.near : null,
      gust: c.saddle ? o.gust : null,
      up: c.saddle ? o.up : 0,
      lean: c.saddle ? b.lean : 0,
      cars: all
        .map(x => ({ big: x.big, d: x.s - here, l: x.u - side, rv: (own - x.v) * low }))
        .sort((p, q) => p.d * p.d + p.l * p.l - q.d * q.d - q.l * q.l)
        .slice(0, 3),
    };
  }

  // ---- begin and end ----
  const plain = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v != 'object')),
    ready = () => film.length > 90 && !NB.mp.on;
  function open() {
    if (!ready() || R.on || G().mode() != 'pause') return false;
    const road = NB.mp.road();
    saved = { X: plain(G().X), list: road.list.map(c => ({ ...c })), opp: road.opp.map(c => ({ ...c })), frozen: road.frozen, n: road.list.length, o: road.opp.length };
    road.frozen = true;
    G().calm(); // no gear change, slide or wheelie of the paused moment stays in the sound or the picture
    rider = Object.assign(new NB.mp.Rider(99, ''), { on: true, bike: G().bike(), wear: NB.wear?.code() || '' });
    shown = new NB.mp.Rider(99, '');
    marks = highlights(film);
    at = film[0].t;
    lastS = film[0].s;
    speed = 0;
    paused = false;
    cuts = true;
    R.on = true;
    change(TURN[0]);
    bar().hidden = false;
    document.body.classList.add('nbfilm');
    el.querySelectorAll('.l i').forEach(e => e.remove());
    for (const m of marks) {
      const e = document.createElement('i');
      e.style.left = ((m.t - film[0].t) / Math.max(film.at(-1).t - film[0].t, 0.1)) * 100 + '%';
      el.querySelector('.l').append(e);
    }
    NB.resume();
    place(0);
    film_(0);
    G().jump(Math.max(20, rider.s - 20));
    return true;
  }
  // back: the ride goes on where it was paused. Otherwise the ride itself has ended
  function close(back = true) {
    if (!R.on) return;
    R.on = false;
    if (el) el.hidden = true;
    document.body.classList.remove('nbfilm');
    const road = NB.mp.road();
    road.frozen = saved.frozen;
    for (const [now, was, n] of [
      [road.list, saved.list, saved.n],
      [road.opp, saved.opp, saved.o],
    ]) {
      now.length = Math.min(now.length, n);
      now.forEach((c, i) => Object.assign(c, was[i]));
    }
    if (back) {
      Object.assign(G().X, saved.X);
      G().jump(saved.X.s);
      NB.pause();
    }
    saved = null;
  }

  // ---- called by the game ----
  let wasMode = '',
    pads = [];
  const R = (NB.replay = {
    on: false,
    open,
    close,
    ready,
    highlights,
    auto,
    seek,
    state: () => ({ at, rate, speed, paused, shot, cuts, marks, from: film[0]?.t, to: film.at(-1)?.t, n: film.length, rider, cam }), // for tests
    camera: n => {
      cuts = false;
      change(n);
    },
    // once per picture. me: the rider, or the one sliding on the road
    frame(me) {
      const mode = G().mode(),
        t = performance.now(),
        dt = clamp((t - last) / 1000, 0, 0.1);
      last = t;
      if (mode != wasMode) {
        wasMode = mode;
        if (mode == 'menu' || mode == 'away') {
          if (R.on) close(false);
          forget();
        }
        for (const b of document.querySelectorAll('[data-a="nbreplay"]')) b.hidden = !ready() || R.on;
        if (R.on && el) el.hidden = mode == 'pause';
      }
      if (R.on) return mode == 'ride' ? show() : undefined;
      if (G().trial() || NB.mp.on) return film.length ? forget() : undefined;
      if (mode != 'ride' && mode != 'crash') return;
      clock += dt;
      if (clock < due) return;
      due = Math.max(due + STEP, clock - STEP);
      note(me, mode);
    },
    // one step of the game while the film runs: the own bike only marks where the road has to be drawn
    follow(X, dt) {
      if (!R.on) return false;
      pad();
      if (!R.on) return true;
      const want = SPEEDS[speed] || auto(at, marks);
      rate = paused ? 0 : want;
      const end = film.at(-1).t;
      const was = at;
      at = Math.min(end, at + dt * rate);
      if (marks.some(m => m.crash && m.t > was && m.t <= at)) G().fall(1, { soft: rate < 0.5 ? 1 : 0, far: near() });
      if (at >= end) paused = true;
      place(dt * rate);
      film_(dt);
      const v = shown.v,
        r = rider;
      Object.assign(X, {
        time: saved.X.time + at - film[0].t, // shaking and rain slow down and stop with the film
        cut: 0,
        lim: 0,
        ax: 0,
        lw: 0,
        ...(R.saddle
          ? { s: r.s, u: r.u, lean: r.lean, psi: Math.atan2(r.vu, Math.max(8, r.v)), lift: r.lift, wp: r.wp, tuck: r.tuck, head: r.head }
          : { s: Math.max(20, Math.min(r.s, cam.s) - 18), u: 5.6, lean: 0, psi: 0, lift: 0, wp: 0 }),
        v,
        gear: rider.gear,
        rpm: rider.down ? 0.1 : rider.rpm,
        eng: rider.down ? 0.1 : rider.rpm,
        thr: rider.down ? 0 : rider.thr,
        brk: R.saddle ? r.brk : 0,
        steer: R.saddle ? r.steer : 0,
      });
      return true;
    },
    get saddle() {
      return !!rider && !!view().saddle;
    },
    // how long the shutter is open: from the saddle all speeds are the real ones, so slow motion shortens it
    shutter: () => (R.saddle ? rate : 1),
    real: v => (R.on ? rider.v : v),
    sound,
    // degrees. The camera at the roadside zooms in on a bike far away and opens as it comes past
    fov: () => (view().stand ? clamp(320 / Math.max(Math.abs(cam.stand - rider.s), 4), 24, 62) : view().fov),
    // the headlight sits on the bike in the film, not on the camera. p: its place, seen from the eye
    lamp(p, eye, place) {
      if (!R.on || R.saddle) return;
      const l = place(Math.max(1, rider.s + 0.7), rider.u, 0.8);
      p.set(l.x - eye.x, l.y - eye.y, l.z - eye.z);
    },
    eye(place, q, e) {
      const p = place(Math.max(3, cam.s), cam.y, cam.h),
        l = place(Math.max(1, cam.ts), cam.tu, cam.th),
        x = l.x - p.x,
        y = l.y - p.y,
        z = l.z - p.z;
      e.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), view().stand || view().n == 'Side' ? 0 : -rider.lean * (view().s > 0 ? -0.1 : 0.16), 'YXZ');
      q.setFromEuler(e);
      return p;
    },
    get rider() {
      return shown;
    },
  });

  const DO = {
    Space() {
      if (at >= film.at(-1).t) seek(film[0].t);
      paused = !paused;
    },
    ArrowLeft: () => seek(at - 5),
    ArrowRight: () => seek(at + 5),
    ArrowUp: () => (speed = Math.max(0, speed - 1)),
    ArrowDown: () => (speed = Math.min(SPEEDS.length - 1, speed + 1)),
    Tab: () => R.camera((shot + 1) % SHOTS.length),
    KeyC() {
      cuts = !cuts;
      since = 0;
    },
    KeyH: () => (el.style.opacity = el.style.opacity == '0' ? '' : '0'),
    Escape: () => close(),
  };
  // the film has the keys for itself; function keys stay with the game
  addEventListener(
    'keydown',
    e => {
      if (!R.on || G().mode() != 'ride' || /^F\d/.test(e.code) || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat && !/^Arrow(Left|Right)/.test(e.code)) return;
      const n = /^Digit([1-7])$/.exec(e.code);
      if (n) R.camera(n[1] - 1);
      DO[e.code]?.();
    },
    true,
  );
  // controller: A pause, B back, LB and RB the camera, left stick to the side winds
  function pad() {
    const p = [...(navigator.getGamepads?.() || [])].find(p => p?.connected),
      now = p ? p.buttons.map(b => b.pressed) : [],
      hit = i => now[i] && pads[i] === false;
    if (hit(0)) DO.Space();
    if (hit(4)) R.camera((shot + SHOTS.length - 1) % SHOTS.length);
    if (hit(5)) DO.Tab();
    const x = p?.axes[0] || 0;
    if (Math.abs(x) > 0.35) at = clamp(at + x * 0.06, film[0].t, film.at(-1).t);
    const out = pads[1] && !now[1]; // when B is let go, or the pause menu would take the same press as its own Back
    pads = now;
    if (out) close();
  }
})();
