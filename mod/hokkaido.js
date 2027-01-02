// Made by tools/share-hokkaido.ts out of the mod Hokkaido. The land is made from a scan by Metazeon, CC BY 4.0: see hokkaido.txt
(() => {
// The scanned land: a picture (snow.jpg) and heights (land.json), 270 m long and 76 m wide on both sides of the road.
// Every second piece is mirrored, so that the ends always fit together.
const PIECE = 90 // metres of road in one mesh
const AHEAD = 12
const STEP = 2
const own = {} // Better Nachtbahn puts a material of its own in here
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

// Hokkaido under Ride, Free Ride: a card of its own. It rides like The Island: no traffic, and at the end of the road it begins again.
function free(game, mod, id) {
  let chosen = false
  let road = null
  game.change('isle.isleRoad', old => (...a) => {
    if (!chosen) return old(...a)
    return road ||= Object.assign(game.get('course.build')(game.get('courses.courseOf')(id)), { free: true })
  })

  const click = e => {
    const card = e.target.closest?.('[data-a^="ride-"]')
    if (card) chosen = card.dataset.ride === 'hokkaido'
  }
  document.addEventListener('click', click, true)

  let card = null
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
    text.innerHTML = '<strong>Hokkaido</strong>A mountain road in the snow. No traffic.<em></em>'
    const pick = () => {
      for (const c of page.children) c.classList.toggle('sel', c === card)
      document.querySelector('#p-free').classList.add('isle')
    }
    card.addEventListener('focus', pick)
    card.addEventListener('mousemove', () => { if (document.activeElement !== card) card.focus({ preventScroll: true }) })
    for (const c of page.children) c.addEventListener('focus', () => card.classList.remove('sel'))
    page.style.setProperty('grid-template-columns', 'repeat(4, 1fr)', 'important')
    page.style.setProperty('max-width', '1660px', 'important')
    page.append(card)
  }
  put()
  mod.onOff(() => {
    clearTimeout(timer)
    document.removeEventListener('click', click, true)
    if (card) { card.parentNode.removeAttribute('style'); card.remove() }
  })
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
  free(game, mod, id)

  const air = game.add.flakes({ size: 0.022, fall: 1.3, sway: 0.5 })
  let was = false
  game.on('before', () => {
    const here = snow.here()
    snow.step(here)
    if (!here && !was) return
    was = here
    air.count = here ? set.fall * 90 : 0
    game.world.snow = here ? 1 : 0
    game.world.fog = here ? set.fog : 1
    game.world.land = here ? [2.3, 2.3, 2.3] : [1, 1, 1]
    game.world.road = here ? [1.15, 1.2, 1.28] : [1, 1, 1]
    game.tune({ grip: here ? set.grip : 1 })
  })
}

// What the mod loader gives a mod, given by Better Nachtbahn: only the few things Hokkaido needs.
const NB = window.NB;
const U = { uSnow: { value: 0 }, uLandC: { value: [1, 1, 1] }, uRoadC: { value: [1, 1, 1] }, uTreeC: { value: [1, 1, 1] } };
const wrap = {}, frames = [], put = [];
let G = null, def = null;
const H = (NB.hok = {
  U,
  // switches the game's own snow on in its shaders; with snow 0 and colours 1 the picture stays as it is
  GLSL: '\n#ifndef MODS_G\n#define MODS_G\nuniform float uSnow;uniform vec3 uLandC,uRoadC,uTreeC;\n#endif\n',
  isle: old => (wrap['isle.isleRoad'] ? wrap['isle.isleRoad'](old)() : old()),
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
};
let flakes = null;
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
  get: name => ({ 'road.groundY': G.groundY, 'road.course': G.course, 'courses.courseOf': () => def, 'course.build': d => wrap['course.build'](G.build)(d) })[name],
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
    set fog(v) {},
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
  const N = 9000, R = 16, at = new Float32Array(N * 3).map(() => Math.random());
  const g = new G.Geometry();
  g.setAttribute('position', new G.Attribute(at, 3));
  const u = { uE: { value: [0, 0, 0] }, uT: { value: 0 }, uK: { value: innerHeight } };
  const mesh = new G.Points(g, new G.Shader({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `uniform vec3 uE;uniform float uT,uK;varying float vA;void main(){vec3 p=position*${R * 2}.;p.y-=uT*1.3;p.x+=sin(uT*.7+position.z*40.)*.5;p=mod(p-uE,${R * 2}.)-${R}.;float d=length(p);vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(.022*uK/max(.3,-mv.z),1.,9.);vA=.75*smoothstep(${R}.,${R * 0.6},d)*smoothstep(.5,1.5,d);}`,
    fragmentShader: 'precision highp float;varying float vA;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.42,.45,.52),vA*smoothstep(.5,.2,r));}',
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  G.scene.add(mesh);
  return {
    set count(n) { mesh.visible = n > 0; g.setDrawRange(0, Math.min(N, n)); },
    step(eye) { if (mesh.visible) { u.uE.value = [eye.x % (R * 2), eye.y % (R * 2), eye.z % (R * 2)]; u.uT.value = (performance.now() / 1000) % 3200; u.uK.value = innerHeight; } },
  };
}
})();
