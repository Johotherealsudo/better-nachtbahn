// Made by tools/share-hokkaido.ts out of the mod Hokkaido. The land is made from a scan by Metazeon, CC BY 4.0: see hokkaido.txt
(() => {
// The scanned land: a picture (snow.jpg) and heights (land.json), 270 m long and 76 m wide on both sides of the road.
// Every second piece is mirrored, so that the ends always fit together.
const PIECE = 90 // metres of road in one mesh
const AHEAD = 12
const STEP = 2
const own = {} // what Better Nachtbahn does in its own way
const far = []
for (let d = 1.2; d < 10; d += 1) far.push(d)
for (let d = 10.2; d < 40; d += 2) far.push(d)
for (let d = 42; d <= 78; d += 4) far.push(d)
for (let d = 84; d <= 150; d += 8) far.push(d)

async function land(game, mod, name) {
  const THREE = game.three
  const data = await mod.json('land.json')
  const picture = await game.texture('snow.jpg')
  picture.wrapS = picture.wrapT = 1001 // ClampToEdgeWrapping
  picture.anisotropy = 8
  const { rows, cols, length } = data
  let id = name

  // heights without the bushes: these shape the game's own ground, so that trees and falls fit
  // what stands out more than a little is a tree or a hole of the scan: it goes, twice over
  const calm = h => {
    for (const high of [300, 110]) {
      const b = blur(h, rows, cols, 7)
      h = Float32Array.from(h, (v, i) => Math.max(b[i] - high, Math.min(b[i] + high, v)))
    }
    return h
  }
  const scans = [data.left, data.right].map(calm)
  const ground = scans.map(h => blur(h, rows, cols, 5))

  const along = way => {
    const t = ((way % (2 * length)) + 2 * length) % (2 * length)
    return t > length ? 2 * length - t : t
  }
  const read = (h, way, d) => {
    const s = along(way)
    const j = Math.max(0, Math.min(cols - 1.001, d))
    const a = Math.min(rows - 2, Math.floor(s))
    const b = Math.floor(j)
    const x = s - a
    const y = j - b
    const at = (r, c) => h[r * cols + c]
    return ((at(a, b) * (1 - x) + at(a + 1, b) * x) * (1 - y) + (at(a, b + 1) * (1 - x) + at(a + 1, b + 1) * x) * y) / 100
  }
  const soft = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  // How far the game's own ground is laid below the snow. Both are made of triangles of another size: side by side they would show through each other
  const sink = away => 0.04 + 0.36 * soft(1.2, 3.6, away) + 0.5 * soft(3.6, 10, away)
  const under = away => (away > 1.2 && away < 190 ? sink(away) * (1 - soft(150, 190, away)) : 0)

  // the game builds its ground from `rise`: height above the road at a distance from its edge
  game.change('course.build', old => (d, ...rest) => {
    const course = old(d, ...rest)
    if (d.id !== id && !String(d.id).endsWith(name)) return course
    const own = course.rise
    course.rise = (way, side, away, x, z) => {
      const before = own(way, side, away, x, z)
      const k = soft(2.5, 7, away) * (1 - soft(70, 150, away))
      const high = k ? before * (1 - k) + read(ground[side > 0 ? 1 : 0], way, away) * k : before
      return high - Math.max(0, under(away))
    }
    return course
  })

  const material = own.snow?.(picture) || new THREE.MeshStandardMaterial({ map: picture, color: new THREE.Color(1.25, 1.22, 1.16), roughness: 0.95, metalness: 0, side: 2 })
  const lines = PIECE / STEP + 1
  const count = lines * far.length * 2
  const index = []
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < lines - 1; i++) {
      for (let j = 0; j < far.length - 1; j++) {
        const a = side * lines * far.length + i * far.length + j
        const b = a + far.length
        if (side) index.push(a, a + 1, b, b, a + 1, b + 1)
        else index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const pieces = Array.from({ length: AHEAD + 2 }, () => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
    g.setIndex(index)
    const mesh = new THREE.Mesh(g, material)
    const spot = game.road.put(mesh, { way: -1e6, side: 0, height: 0 })
    const piece = { g, spot, n: null }
    // road.put hides everything that begins more than 60 m behind the bike: here that is the snow you are riding through
    Object.defineProperty(mesh, 'visible', { get: () => piece.n !== null, set() {} })
    return piece
  })

  function build(piece, n) {
    const start = n * PIECE
    const groundY = game.get('road.groundY')
    const zero = game.road.at(start)
    const cos = Math.cos(zero.h)
    const sin = Math.sin(zero.h)
    const p = piece.g.attributes.position.array
    const t = piece.g.attributes.uv.array
    let k = 0
    for (let side = 0; side < 2; side++) {
      const out = side ? 1 : -1
      for (let i = 0; i < lines; i++) {
        const way = start + i * STEP
        const r = game.road.at(way)
        const wide = game.road.width(way)
        const c = Math.cos(r.h)
        const s = Math.sin(r.h)
        for (const d of far) {
          const u = side ? wide + d : -d
          const low = groundY(way, u)
          const scan = read(scans[side], way, d)
          const lift = soft(2.5, 7, d) * (1 - soft(55, 75, d))
          const dx = r.x + c * u - zero.x
          const dz = r.z + s * u - zero.z
          p[k * 3] = dx * cos + dz * sin
          p[k * 3 + 1] = r.y - zero.y + low + sink(d) + lift * Math.max(0, Math.min(1.5, scan - low - sink(d)))
          p[k * 3 + 2] = -dx * sin + dz * cos
          t[k * 2] = 0.001 + 0.998 * along(way) / length
          t[k * 2 + 1] = 1 - (side * 0.5 + 0.002 + 0.496 * (d < 75.5 ? d : 151 - d) / 76)
          k++
        }
      }
    }
    piece.g.attributes.position.needsUpdate = true
    piece.g.attributes.uv.needsUpdate = true
    piece.g.computeVertexNormals()
    piece.n = n
    piece.spot.way = start
  }

  const course = () => game.get('road.course')()
  return {
    use: x => { id = x },
    here: () => course()?.id === id,
    pieces,
    step(here) {
      const now = here ? course() : null
      if (pieces.course !== now) {
        pieces.course = now
        for (const p of pieces) p.n = null
      }
      if (!here) return
      const first = Math.max(0, Math.floor(game.bike.way / PIECE) - 3)
      // the nearest missing piece, two in one picture at most
      let left = 2
      for (let n = first; n < first + pieces.length && left; n++) {
        if (pieces.some(p => p.n === n)) continue
        const free = pieces.find(p => p.n === null || p.n < first || p.n >= first + pieces.length)
        if (!free) break
        build(free, n)
        left--
      }
    }
  }
}

function blur(h, rows, cols, r) {
  let a = Float32Array.from(h)
  for (const [n, m, step, jump] of [[rows, cols, 1, cols], [cols, rows, cols, 1]]) {
    const b = new Float32Array(a.length)
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        let sum = 0
        for (let k = -r; k <= r; k++) sum += a[j * step + Math.max(0, Math.min(n - 1, i + k)) * jump]
        b[j * step + i * jump] = sum / (2 * r + 1)
      }
    }
    a = b
  }
  return a
}

// Hokkaido under Ride, Free Ride: a card of its own. It rides like The Island: at the end of the road it begins again.
// Both get the choice of traffic and weather that the game hides there.
const SKIES = ['Light snow', 'Heavy snow', 'Clear']
const CSS = `#menu #p-free.isle [data-a=cars],#menu #p-free.isle:not(.hok) [data-a=weather]{display:revert-layer!important}
#p-free:not(.hok) [data-a=hokkaido-sky],#p-free.hok [data-a=weather]{display:none!important}`

function free(game, mod, id, sky) {
  let chosen = false
  let road = null
  game.change('isle.isleRoad', old => (...a) => {
    if (!chosen) return old(...a)
    return road ||= Object.assign(game.get('course.build')(game.get('courses.courseOf')(id)), { free: true })
  })

  const click = e => {
    const card = e.target.closest?.('[data-a^="ride-"]')
    if (card) chosen = card.dataset.ride === 'hokkaido'
    const button = e.target.closest?.('[data-a="hokkaido-sky"]')
    if (!button) return
    e.stopPropagation()
    sky.now = (sky.now + 1) % SKIES.length
    sky.save()
    label()
  }
  document.addEventListener('click', click, true)

  let card = null
  let button = null
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.append(style)
  const label = () => { if (button) button.querySelector('b').textContent = SKIES[sky.now] }
  let timer = 0
  const put = () => {
    const page = document.querySelector('#p-free .cards')
    const isle = page?.querySelector('[data-ride="island"]')
    if (!isle) { timer = setTimeout(put, 300); return }
    card = isle.cloneNode(true)
    card.dataset.ride = 'hokkaido' // data-a stays ride-island: the game starts its closed road, and isleRoad above hands it this one
    card.classList.remove('sel')
    card.querySelector('img').src = mod.url('card.jpg')
    card.querySelector('video').remove()
    const film = document.createElement('video') // the menu wants one in every card
    film.busy = true // and does not look for a film of it
    card.querySelector('i').before(film)
    const text = card.querySelector('span')
    text.innerHTML = '<strong>Hokkaido</strong>A mountain road in the snow.<em></em>'
    for (const n of isle.querySelectorAll('span')[0].childNodes) if (n.nodeType === 3) n.textContent = n.textContent.replace(' No traffic.', '')
    const weather = document.querySelector('#p-free [data-a="weather"]')
    button = weather.cloneNode(true)
    button.dataset.a = 'hokkaido-sky'
    button.querySelector('i').textContent = ''
    weather.after(button)
    label()
    const pick = () => {
      for (const c of page.children) c.classList.toggle('sel', c === card)
      document.querySelector('#p-free').classList.add('isle', 'hok')
    }
    card.addEventListener('focus', pick)
    card.addEventListener('mousemove', () => { if (document.activeElement !== card) card.focus({ preventScroll: true }) })
    for (const c of page.children) c.addEventListener('focus', () => { card.classList.remove('sel'); document.querySelector('#p-free').classList.remove('hok') })
    page.style.setProperty('grid-template-columns', 'repeat(4, 1fr)', 'important')
    page.style.setProperty('max-width', '1660px', 'important')
    page.append(card)
  }
  put()
  mod.onOff(() => {
    clearTimeout(timer)
    document.removeEventListener('click', click, true)
    style.remove()
    button?.remove()
    if (card) { card.parentNode.removeAttribute('style'); card.remove() }
  })
  return () => chosen // Hokkaido and not The Island
}

// Traffic on roads with one lane each way (The Island, Hokkaido). The game leaves these roads empty: its own traffic needs a motorway.
// Cars in your lane and cars that come towards you; they slow down for bends, for each other and for you. Points are not counted there, as before.
const LEVELS = { off: 0, low: 3, normal: 6, high: 11 } // cars in each direction
const MINE = 5.62 // metres from the left edge: the middle of the right lane
const THEIRS = 1.88

function traffic(game, pace) {
  const get = name => game.get(name)
  const course = () => get('road.course')()
  let road = null // the game's traffic
  let on = 0
  let last = 0
  const views = new WeakMap()

  const put = (c, way, towards) => {
    const r = Math.random()
    c.kind = r < 0.74 ? 'sedan' : r < 0.9 ? 'van' : 'truck'
    road.dress(c)
    c.want = (c.kind === 'truck' ? 17 : 19 + Math.random() * 6) * pace()
    Object.assign(c, { on: true, towards, s: way, lane: towards ? 0 : 1, next: -1, u: towards ? THEIRS : MINE, v: towards ? -c.want : c.want })
    Object.assign(c, { ru: 0, la: 0, vu: 0, acc: 0, blink: 0, bt: 0, brk: 0, cool: 0, think: 0, age: 0, mg: 9, pd: towards ? -1 : 1 })
  }
  const off = c => { c.on = false; c.s = -1e4; c.cool = Math.random() * 2 }
  const inside = way => way > 110 && way < course().fin - 10
  const free = (way, towards) => road.list.every(c => !c.on || c.towards !== towards || Math.abs(c.s - way) > 40)

  const lay = way => {
    last = way
    road.list.forEach((c, i) => {
      off(c)
      if (i >= on * 2) return
      const towards = i >= on
      const at = way + (towards ? 170 : 75) + (i % on + Math.random() * 0.6) * 850 / on
      if (inside(at)) put(c, at, towards)
    })
  }

  function drive(c, dt, riders) {
    const dir = c.towards ? -1 : 1
    const k = course().k
    let bend = 1e-5
    for (let x = 0; x <= 60; x += 15) bend = Math.max(bend, Math.abs(k(c.s + dir * x)))
    const fast = Math.min(c.want, Math.sqrt(3.2 / bend))
    const v = Math.abs(c.v)
    let gap = 1e9
    let ahead = 0
    const see = (s, half, speed) => {
      const d = (s - c.s) * dir
      if (d > 0 && d - half - c.hl < gap) { gap = d - half - c.hl; ahead = speed * dir }
    }
    for (const o of road.list) if (o !== c && o.on && o.towards === c.towards) see(o.s, o.hl, o.v)
    for (const r of riders) if (Math.abs(r.u - c.u) < 1.6) see(r.s, 1, r.v)
    let acc = Math.max(-3, 1.6 * (1 - (v / fast) ** 4))
    if (gap < 300) acc -= 1.6 * ((4 + Math.max(0, v * 1.4 + v * (v - ahead) / 4)) / Math.max(0.5, gap)) ** 2
    acc = Math.max(-7, acc)
    c.v = Math.max(0, v + acc * dt) * dir
    c.acc = acc
    c.s += c.v * dt
    c.brk = acc < -0.9 ? 0.3 : Math.max(0, c.brk - dt)
    c.age += dt
    c.dive = (c.dive || 0) + (Math.max(-6, acc) - (c.dive || 0)) * Math.min(1, dt * 5)
    c.u = (c.towards ? THEIRS : MINE) + 0.16 * Math.sin(c.age * 0.4 + c.id)
    road.sway(c, dt, c.towards)
  }

  function step(dt, me) {
    road.clock += dt
    if (road.frozen) return
    if (Math.abs(me.s - last) > 100) lay(me.s) // the road began again
    last = me.s
    const riders = me.extra ? [me, me.extra] : [me]
    for (let i = 0; i < on * 2; i++) {
      const c = road.list[i]
      if (!c) continue
      if (c.on) {
        drive(c, dt, riders)
        const far = c.s - me.s
        if (far < (c.towards ? -80 : -160) || far > 1000 || !inside(c.s)) off(c)
      } else if ((c.cool -= dt) < 0) {
        c.cool = 0.8
        const way = me.s + 620 + Math.random() * 330
        if (inside(way) && free(way, i >= on)) put(c, way, i >= on)
      }
    }
  }

  // The game takes a vehicle for oncoming when it is far left of the motorway's middle, and it looks only once. Here it gets that first look, then the true place.
  function facing(c) {
    let v = views.get(c)
    if (!v) {
      v = Object.create(c, { u: { get() { if (this.first) { this.first = false; return -9 } return c.u } }, v: { get: () => Math.abs(c.v) }, first: { value: true, writable: true } })
      views.set(c, v)
    }
    v.first = true
    return v
  }

  function install() {
    const t = get('main.traffic')
    if (road || !t) return
    road = t
    const old = { lay: t.lay, free: t.free, step: t.step, draw: t.draw }
    t.lay = function (plan, seed) {
      old.lay.call(this, plan, seed)
      const c = course()
      on = !plan && c?.free && !own.together?.() ? LEVELS[get('settings.settings').cars] ?? LEVELS.normal : 0
      if (!on) return
      while (this.list.length < on * 2) this.list.push(this.blank(this.list.length))
      lay(118)
    }
    t.free = function () {
      on = 0
      for (const c of this.list) delete c.towards
      return old.free.call(this)
    }
    t.step = function (dt, me) { return on && course()?.free ? step(dt, me) : old.step.call(this, dt, me) }
    t.draw = function (...a) {
      const list = this.list
      if (!list.some(c => c.on && (c.towards || c.v < -1))) return old.draw.apply(this, a)
      this.list = list.map(c => (c.on && (c.towards || c.v < -1) ? facing(c) : c))
      try { return old.draw.apply(this, a) } finally { this.list = list }
    }
    return () => { for (const k in old) delete t[k] }
  }
  return { install, cars: () => (on ? road.list.filter(c => c.on) : []) }
}

// Hokkaido: a closed mountain road in the snow. The land beside it comes from a real scan (CREDITS.txt).

const COURSE = {
  id: 'hokkaido',
  name: 'Hokkaido',
  text: 'A closed mountain road in the snow of Japan. Long bends, cold tyres.',
  ride: 'dusk',
  closed: true,
  slope: [[0, 0, 0]], // the game needs it on closed roads; the scan shapes the land
  // no bend tighter than 240 m, so that the land inside of it never folds over itself
  road: [[350], [620, 24], [140], [380, -42], [120], [300, 38], [200], [820, -22], [260], [340, 46], [90], [260, -52],
    [240], [540, 30], [180], [300, -44], [110], [420, 40], [320], [700, -26], [150], [280, 40], [130], [360, -34], [350]],
  hills: [[0, 0], [400, -5], [800, -12], [1300, -6], [1800, 8], [2300, 18], [2800, 24], [3300, 14], [3900, 4], [4500, -6], [5200, 0], [6000, 4]],
  split: [1400, 2800, 4000]
}

async function hokkaido (game, mod) {
  const set = mod.settings({
    fall: { name: 'Falling snow', slider: [0, 100, 5], value: 35, unit: '%' },
    fog: { name: 'Haze', slider: [0.5, 6, 0.5], value: 2, unit: 'x' },
    grip: { name: 'Grip of the tyres', slider: [0.5, 1, 0.05], value: 0.9, about: '1 is a dry road.' }
  })

  const snow = await land(game, mod, COURSE.id)
  const id = game.add.course(COURSE)
  snow.use(id)
  const sky = { now: mod.load('sky', 0), save: () => mod.save('sky', sky.now) } // 0 light snow, 1 heavy snow, 2 clear
  const chosen = free(game, mod, id, sky)
  own.chosen = chosen
  const cars = traffic(game, () => (chosen() ? 0.85 : 1) * (game.world.rain ? 0.85 : 1))
  // the grass stands on the game's ground, and that lies below the snow here: only crooked tips would look out
  game.change('road.nearBridge', old => (way, room) => (room === 7 && snow.here()) || old(way, room))
  let undo = cars.install()
  mod.onOff(() => undo?.())
  game.change('main.useRoad', old => (name, isle) => {
    undo ||= cars.install()
    // rain on The Island: the game never starts it there
    if (isle && game.get('main.setWeather') && !chosen() && game.get('settings.settings').weather === 'rain' && !game.world.rain) {
      game.get('main.setWeather')(true)
      game.get('specs.setWet')(true)
    }
    return old(name, isle)
  })

  const air = game.add.flakes({ size: 0.022, fall: 1.3, sway: 0.5 })
  let was = false
  game.on('before', () => {
    const here = snow.here()
    snow.step(here)
    if (!here && !was) return
    was = here
    air.count = here ? [set.fall, 260, 0][sky.now] * 90 : 0
    game.world.snow = here ? 1 : 0
    game.world.fog = here ? [set.fog, 14, 1][sky.now] : 1
    game.world.land = here ? [2.3, 2.3, 2.3] : [1, 1, 1]
    game.world.road = here ? [1.15, 1.2, 1.28] : [1, 1, 1]
    game.tune({ grip: here ? set.grip * (sky.now === 1 ? 0.9 : 1) : 1 })
  })
}

// What the mod loader gives a mod, given by Better Nachtbahn: only the few things Hokkaido needs.
const NB = window.NB;
const U = { uSnow: { value: 0 }, uLandC: { value: [1, 1, 1] }, uRoadC: { value: [1, 1, 1] }, uTreeC: { value: [1, 1, 1] }, uFog: { value: 42e-5 } };
const wrap = {}, frames = [], put = [];
let G = null, def = null;
const H = (NB.hok = {
  U,
  // switches the game's own snow on in its shaders; with snow 0 and colours 1 the picture stays as it is
  GLSL: '\n#ifndef MODS_G\n#define MODS_G\nuniform float uSnow;uniform vec3 uLandC,uRoadC,uTreeC;\n#endif\n',
  isle: old => (wrap['isle.isleRoad'] ? wrap['isle.isleRoad'](old)() : old()),
  // the game asks before a ride on The Island: may it rain there? Not on Hokkaido, which has a weather of its own
  rain: isle => !isle || !own.chosen?.(),
  on: () => !!def && G.course()?.id == def.id,
  start(g) {
    G = g;
    hokkaido(game(), mod).catch(e => console.warn('hokkaido', e));
    return 1;
  },
  // once in every picture: eye = the place of the camera in the world
  frame(eye) {
    if (!G) return;
    for (const f of frames) f();
    for (const o of put) {
      if (!o.mesh.visible) continue;
      const p = G.place(Math.max(0, o.way), 0);
      o.mesh.position.set(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      o.mesh.rotation.y = -p.h;
    }
    flakes?.step(eye);
  },
});
const FILES = { 'snow.jpg': '/hokkaido.jpg', 'card.jpg': '/hokkaido-card.jpg', 'land.json': '/hokkaido.json' };
const mod = {
  url: f => FILES[f],
  json: f => fetch(FILES[f]).then(r => r.json()),
  settings: d => Object.fromEntries(Object.entries(d).map(([k, x]) => [k, x.value])),
  onOff() {},
  load: (k, other) => { try { return JSON.parse(localStorage['nb-hokkaido-' + k]); } catch { return other; } },
  save: (k, v) => { try { localStorage['nb-hokkaido-' + k] = JSON.stringify(v); } catch {} },
};
let flakes = null;
own.together = () => !!NB.mp?.on; // with friends the game's own way with cars stays as it is
// the game's dusk on snow: light from above, the glow where the sun went down, then its haze
own.snow = map =>
  G.keep(
      new G.Shader({
        side: 2,
        uniforms: { ...G.light(), uMap: { value: map } },
        vertexShader: 'varying vec2 vU;varying vec3 vP,vN;varying float vD;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz-cameraPosition;vN=mat3(modelMatrix)*normal;vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'precision highp float;varying vec2 vU;varying vec3 vP,vN;varying float vD;uniform sampler2D uMap;' + G.haze + 'void main(){vec3 n=normalize(vN);if(n.y<0.)n=-n;vec3 l=mix(vec3(.085,.095,.120),vec3(.300,.325,.385),n.y*n.y)+vec3(.12,.10,.10)*max(0.,dot(n,normalize(vec3(.309,.10,-.951))));gl_FragColor=vec4(haze(texture2D(uMap,vU).rgb*l*vec3(1.42,1.54,1.76),vD,vP),1.);}',
      }),
    );

const game = () => ({
  three: { BufferGeometry: G.Geometry, BufferAttribute: G.Attribute, Mesh: G.Mesh },
  texture: f => G.load(FILES[f]).then(t => ((t.colorSpace = 'srgb'), t)),
  change: (name, f) => (wrap[name] = f),
  get: name => ({ 'road.groundY': G.groundY, 'road.course': G.course, 'courses.courseOf': () => def, 'main.traffic': G.traffic(), 'settings.settings': G.settings, 'course.build': d => wrap['course.build'](G.build)(d) })[name],
  road: {
    at: G.at,
    width: G.width,
    put(mesh, at) {
      mesh.frustumCulled = false;
      G.scene.add(mesh);
      const o = { mesh, way: at.way };
      put.push(o);
      return o;
    },
  },
  bike: { get way() { return G.S.s; } },
  world: {
    set snow(v) { U.uSnow.value = v; },
    set land(v) { U.uLandC.value = v; },
    set road(v) { U.uRoadC.value = v; },
    set fog(v) { U.uFog.value = 42e-5 * v * (v > 6 ? 2.5 : 1); },
    get rain() { return G.night.rain; },
  },
  tune() {},
  on: (when, f) => frames.push(f),
  add: {
    // not in the list of the Time Trial: its times go online, and this road is not the game's
    course(c) {
      const long = c.road.reduce((a, r) => a + (r.length == 1 ? r[0] : (r[0] * Math.abs(r[1]) * Math.PI) / 180), 0);
      def = { v: 1, seed: 7, round: 200, zones: [[0, 0]], lanes: [], bridges: [], signs: [], traffic: null, least: [0, 0, 0, 0], medals: [0, 0, 0, 0], split: [long / 3], ...c, n: 0 };
      return def.id;
    },
    flakes: () => (flakes = snowfall()),
  },
});
// falling snow: points in a box that goes with the rider
function snowfall() {
  const N = 24000, R = 16, at = new Float32Array(N * 3).map(() => Math.random());
  const g = new G.Geometry();
  g.setAttribute('position', new G.Attribute(at, 3));
  const u = { uE: { value: [0, 0, 0] }, uT: { value: 0 }, uK: { value: innerHeight }, uZ: { value: 0.022 } };
  const mesh = new G.Points(g, new G.Shader({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `uniform vec3 uE;uniform float uT,uK,uZ;varying float vA;void main(){vec3 p=position*${R * 2}.;p.y-=uT*1.3;p.x+=sin(uT*.7+position.z*40.)*.5;p=mod(p-uE,${R * 2}.)-${R}.;float d=length(p);vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(uZ*uK/max(.3,-mv.z),1.,14.);vA=.75*smoothstep(${R}.,${R * 0.6},d)*smoothstep(.5,1.5,d);}`,
    fragmentShader: 'precision highp float;varying float vA;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.42,.45,.52),vA*smoothstep(.5,.2,r));}',
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  G.scene.add(mesh);
  return {
    set count(n) { mesh.visible = n > 0; u.uZ.value = n > 9000 ? 0.034 : 0.022; g.setDrawRange(0, Math.min(N, n)); },
    step(eye) { if (mesh.visible) { u.uE.value = [eye.x % (R * 2), eye.y % (R * 2), eye.z % (R * 2)]; u.uT.value = (performance.now() / 1000) % 3200; u.uK.value = innerHeight; } },
  };
}
})();
