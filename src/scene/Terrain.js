// Ground the game builds itself: Mountain's peak, Lava's volcano and the field of cooled rock it stands on. The world file's islands are low
// plates; these stand on them. Each is one faceted skin laid over the island's own ground: a height for every
// point (in paces east and north of the island's middle, as main.js's groundAt counts them), cut into flat
// faces and painted face by face. He walks on it like any ground: what is too steep is a wall (Footing.js).
//
// A shape is { reach, centre, height(u, v) -> { h, ... }, paint(face) -> colour }. `buildTerrain` makes the skin.
import * as THREE from 'three'
import { V, clamp, lerp, sstep, hash, flatPaint } from './lowpoly.js'

const _c = new THREE.Color(), _d = new THREE.Color()
const hex = (h) => new THREE.Color(h)

// ── noise: smooth, repeatable, cheap ────────────────────────────────────────────────────────────────────
const h2 = (i, j) => hash(i * 157.31 + j * 311.7 + 0.5)
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v)
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + noise(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.15

/**
 * @param {object} o
 * @param {{ centre: number[], reach: number, height: Function, paint: Function }} o.shape
 * @param {(u: number, v: number) => THREE.Vector3} o.dirAt      the way out from the planet's middle over that spot (a unit vector)
 * @param {(u: number, v: number) => number | null} o.baseAt     how far out the island's ground is there; null off its edge
 * @param {number} [o.step]   the size of a face
 * @returns {THREE.Mesh}  in the planet's own space
 */
export function buildTerrain({ shape, dirAt, baseAt, step = 0.3, sink = 0.14, sinkOver = 0.3, name = 'terrain' }) {
  const [u0, v0] = shape.centre, n = Math.ceil(shape.reach * 2 / step), from = -n * step / 2
  // the corners: a square net, each knot nudged off its place so no two faces match
  const at = [], low = { r: Infinity }
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const edge = i === 0 || j === 0 || i === n || j === n, jig = edge ? 0 : step * 0.3
    const u = u0 + from + i * step + (hash(i * 3.7 + j * 9.1) - 0.5) * jig, v = v0 + from + j * step + (hash(i * 7.3 + j * 2.9 + 4) - 0.5) * jig
    const info = shape.height(u, v)
    at.push({ u, v, info, h: info.h, base: null, p: null })
  }
  const K = (i, j) => at[j * (n + 1) + i]
  // only where there is anything to build is the island's ground looked up
  const used = new Set()
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (Math.max(K(i, j).h, K(i + 1, j).h, K(i, j + 1).h, K(i + 1, j + 1).h) < 0.004) continue
    for (const k of [K(i, j), K(i + 1, j), K(i, j + 1), K(i + 1, j + 1)]) used.add(k)
  }
  for (const k of used) { k.base = baseAt(k.u, k.v); if (k.base !== null) low.r = Math.min(low.r, k.base) }
  for (const k of used) {
    const base = k.base ?? low.r - 0.4                                     // over the island's edge: down its bank
    k.p = dirAt(k.u, k.v).clone().multiplyScalar(base + k.h - sink * (1 - sstep(0, sinkOver, k.h)))
  }
  const pos = [], col = [], a = V(), b = V(), nrm = V(), mid = V()
  let f = 0
  const face = (A, B, C) => {
    a.subVectors(B.p, A.p); b.subVectors(C.p, A.p); nrm.crossVectors(a, b)
    mid.copy(A.p).add(B.p).add(C.p).multiplyScalar(1 / 3)
    let P = A, Q = B, R = C
    if (nrm.dot(mid) < 0) { Q = C; R = B; nrm.negate() }
    const up = nrm.normalize().dot(mid.normalize())
    const c = shape.paint({ h: (A.h + B.h + C.h) / 3, lo: Math.min(A.h, B.h, C.h), hi: Math.max(A.h, B.h, C.h), up, u: (A.u + B.u + C.u) / 3, v: (A.v + B.v + C.v) / 3, f: f++, a: A.info, b: B.info, c: C.info }, _c)
    for (const k of [P, Q, R]) { pos.push(k.p.x, k.p.y, k.p.z); col.push(c.r, c.g, c.b) }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const A = K(i, j), B = K(i + 1, j), C = K(i + 1, j + 1), D = K(i, j + 1)
    if (!used.has(A) || Math.max(A.h, B.h, C.h, D.h) < 0.004) continue
    // the fold runs between the two corners nearest in height, so a ledge keeps a clean edge
    if (Math.abs(A.h - C.h) <= Math.abs(B.h - D.h)) { face(A, B, C); face(A, C, D) } else { face(A, B, D); face(B, C, D) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox()
  const mesh = new THREE.Mesh(g, flatPaint({ roughness: 0.93 }))
  mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true
  return mesh
}

// ── Mountain ────────────────────────────────────────────────────────────────────────────────────────────
// A peak with a trail cut round it: a ledge that climbs at one even grade from the foot to a small level top,
// rock in bands below, snow above. The trail is where he walks; the faces between its turns are too steep.
const ROCKS = ['#8d8088', '#7a7079', '#9c8f90', '#6e6670', '#a5999a', '#857985']
const CLIFF = '#5f5862', SNOW = '#f6f8fc', SNOW_SHADE = '#dbe4f1', DIRT = '#cdb59a', TROD = '#e7edf6'

/**
 * @param {object} o
 * @param {number[]} o.peak     where the top is, in the island's paces
 * @param {number[]} o.from     where he walks in from: the trail leaves the foot on that side
 * @param {string} o.ground     the island's own colour, which the foot takes
 */
export function mountainShape({ peak, from, ground, radius = 5.6, top = 1.0, tall = 5.4, grade = 0.29, wide = 0.72, turn = 1 }) {
  const [px, py] = peak, POW = 1.3
  const coneOf = (r) => tall * Math.pow(clamp((radius - r) / (radius - top), 0, 1), POW)
  const rOf = (h) => radius - (radius - top) * Math.pow(clamp(h / tall, 0, 1), 1 / POW)
  // the trail: from the foot, round and up, each step as steep as the last
  const trail = [], a0 = Math.atan2(from[1] - py, from[0] - px)
  for (let h = 0, a = a0; ; ) {
    const r = rOf(h)
    trail.push({ u: px + Math.cos(a) * r, v: py + Math.sin(a) * r, h, a, r })
    if (h >= tall) break
    const ds = 0.06, dh = Math.min(tall - h, ds * grade)
    a += turn * ds / Math.max(r, 0.5); h += dh
  }
  // and the level way in to its foot, so the whole walk is one line
  const lead = []
  { const L = Math.hypot(from[0] - trail[0].u, from[1] - trail[0].v), N = Math.max(2, Math.ceil(L / 0.25))
    for (let i = 0; i < N; i++) lead.push({ u: lerp(from[0], trail[0].u, i / N), v: lerp(from[1], trail[0].v, i / N), h: 0 }) }
  const nearest = (u, v) => {
    let best = null, bd = Infinity
    for (let i = 0; i < trail.length; i += 2) { const t = trail[i], d = (t.u - u) * (t.u - u) + (t.v - v) * (t.v - v); if (d < bd) { bd = d; best = t } }
    return { t: best, d: Math.sqrt(bd) }
  }
  const height = (u, v) => {
    const x = u - px, y = v - py, r = Math.hypot(x, y), a = Math.atan2(y, x)
    if (r > radius + 1.2) return { h: 0, k: 0, r }
    // ribs and gullies down its sides, none on the top
    const rib = sstep(top, top + 1.2, r) * (0.075 * Math.sin(a * 5 + 1.3) + 0.05 * Math.sin(a * 9 + 4.1) + 0.03 * Math.sin(a * 17 + 0.4))
    let c = coneOf(r * (1 + rib))
    c += (fbm(u * 1.25 + 3.1, v * 1.25 + 8.2) - 0.5) * 0.5 * sstep(0, 0.7, c) * (1 - sstep(tall - 0.5, tall - 0.05, c))
    c = Math.max(0, c)
    const { t, d } = nearest(u, v)
    const k = 1 - sstep(wide, wide + 0.5, d)
    return { h: lerp(c, t.h, k), k, r, d }
  }
  const G = hex(ground), line = 0.6 * tall
  const paint = (q, out) => {
    const k = (q.a.k + q.b.k + q.c.k) / 3, n = fbm(q.u * 0.9 + 1.7, q.v * 0.9 + 4.4), j = hash(q.f * 1.37 + 2.2)
    // the rock: laid in bands, the bands not quite level; cliffs darker; the island's own colour at its foot
    const band = Math.floor((q.h + n * 0.9) / 0.46)
    out.set(ROCKS[((band * 3 + (j > 0.8 ? 1 : 0)) % ROCKS.length + ROCKS.length) % ROCKS.length])
    out.lerp(_d.set(CLIFF), sstep(0.62, 0.3, q.up) * 0.75)
    out.lerp(G, sstep(1.5, 0.1, q.h) * (0.55 + 0.45 * sstep(0.5, 0.9, q.up)))
    // snow: above the line, thicker where the ground is flatter; a steep face keeps only a dusting
    const deep = sstep(line - 0.5, line + 0.7, q.h + (n - 0.5) * 1.5), snow = deep * lerp(0.35, 1, sstep(0.35, 0.75, q.up))
    if (snow > 0.5) out.set(q.up > 0.7 ? SNOW : SNOW_SHADE)
    else if (snow > 0.32 && j > 0.45) out.set(SNOW_SHADE)
    // right under the top even the steps are snowed over: bare rock there read as a black hole beside the flag
    else if (deep > 0.98 && q.h > tall - 1.3) out.set(SNOW_SHADE).multiplyScalar(0.88)
    // the trail: trodden earth, trodden snow higher up
    if (k > 0.72 && q.up > 0.8) out.set(DIRT).lerp(_d.set(TROD), sstep(line - 0.9, line + 0.2, q.h))
    return out.offsetHSL(0, 0, (j - 0.5) * 0.045)
  }
  return { centre: peak, reach: radius + 0.9, height, paint, trail, lead, tall, radius, top }
}

// ── Volcano ─────────────────────────────────────────────────────────────────────────────────────────────
// A cone that steepens toward its mouth, a bowl in the top where the molten rock stands, and a breach in the
// rim on one side with a channel down the flank: the way the rock leaves it (scene/LavaWorks.js runs it down).
// On the seaward side, a second notch in the rim, and a spur of rock from the flank out to a lip over the water:
// the lava fall (scene/LavaFall.js).
const BASALTS = ['#2c2b31', '#35343a', '#25242a', '#3b393e', '#2a282d', '#201f24']
const ASH = '#48454a', BAKED = '#7a2a14', GLOW = '#c9481a', FLOW = '#17161a', CRACK = '#d2571c'

/**
 * @param {object} o
 * @param {number[]} o.at       its middle, in the island's paces
 * @param {number[]} o.toward   the spot the breach faces: where the river begins
 * @param {number[]} [o.spill]  a spot the second notch and its spur face: out to sea
 */
export function volcanoShape({ at, toward, ground, radius = 2.8, mouth = 0.96, pool = 0.74, tall = 3.7, lip = 0.5, spill = null }) {
  const [cx, cy] = at, a0 = Math.atan2(toward[1] - cy, toward[0] - cx), level = tall - lip, POW = 1.5
  const turnFrom = (a) => Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0)))
  // the spill (Eric, 31 Dec 2026: a lava fall off the island's edge): on the side `spill` the rim is cut down to the pool
  // a second time, and a spur of rock carries the flow out from the flank to a lip over the water
  const a1 = spill ? Math.atan2(spill[1] - cy, spill[0] - cx) : 0
  const SPUR = { knee: 1.45, lip: 2.62, top: 2.2, slope: 0.3, half: 0.36 }
  const height = (u, v) => {
    const x = u - cx, y = v - cy, r = Math.hypot(x, y), a = Math.atan2(y, x), off = turnFrom(a)
    if (r > radius + 1) return { h: 0, r, off, hot: 0 }
    // old flows: ribs running down it, and the rim not level
    const rib = sstep(mouth, mouth + 0.8, r) * (0.06 * Math.sin(a * 7 + 0.7) + 0.045 * Math.sin(a * 13 + 2.9))
    const crest = tall + (noise(Math.cos(a) * 2.3 + 4, Math.sin(a) * 2.3 + 9) - 0.5) * 0.5
    let h
    if (r >= mouth) {
      h = crest * Math.pow(clamp((radius - r * (1 + rib)) / (radius - mouth), 0, 1), POW)
      h += (fbm(u * 1.9 + 7.7, v * 1.9 + 2.1) - 0.5) * 0.3 * sstep(0, 0.5, h) * sstep(0.02, 0.3, r - mouth)
    } else h = lerp(level - 0.3, crest, sstep(pool - 0.08, mouth, r))          // the bowl: down to under the pool
    // the breach: the rim cut down to the pool's level, and a channel on from there to the foot
    const across = Math.sin(off) * r, along = Math.cos(off) * r                 // (measured off the line down the flank)
    if (off < 1.2 && along > 0) {
      const cut = 1 - sstep(0.34, 0.62, Math.abs(across))
      const bed = along < mouth ? level - 0.06 : Math.min(h, level - 0.06) - 0.2 * sstep(mouth, mouth + 0.5, along) * (1 - sstep(radius - 0.5, radius, along))
      h = lerp(h, Math.min(h, bed), cut)
    }
    let sAcross = 9, sAlong = -1
    if (spill) {
      const d = Math.atan2(Math.sin(a - a1), Math.cos(a - a1))
      sAcross = Math.abs(Math.sin(d) * r); sAlong = Math.cos(d) * r
      if (Math.abs(d) < 1.2 && sAlong > pool - 0.1) {
        const cut = 1 - sstep(SPUR.half, SPUR.half + 0.28, sAcross)
        // its bed: level with the pool through the rim, cut into the flank below it, then the spur's top, falling gently
        const bed = Math.max(Math.min(level - 0.06, h - 0.14), Math.min(level - 0.06, SPUR.top - SPUR.slope * (sAlong - SPUR.knee)))
        const to = sAlong < mouth ? level - 0.06 : lerp(bed, h, sstep(SPUR.lip, SPUR.lip + 0.12, sAlong))
        h = lerp(h, to, cut)
      }
    }
    return { h: Math.max(0, h), r, off, across, along, sAcross, sAlong, hot: r < mouth ? 1 : 0 }
  }
  const G = hex(ground)
  const paint = (q, out) => {
    const r = (q.a.r + q.b.r + q.c.r) / 3, n = fbm(q.u * 1.4 + 2.2, q.v * 1.4 + 6.1), j = hash(q.f * 1.91 + 0.7)
    const band = Math.floor((q.h + n * 0.7) / 0.38)
    out.set(BASALTS[((band * 2 + (j > 0.75 ? 1 : 0)) % BASALTS.length + BASALTS.length) % BASALTS.length])
    const a = Math.atan2(q.v - cy, q.u - cx)
    // tongues of old flow down it, blacker than the rock they ran over; ash, paler, toward the rim
    out.lerp(_d.set(FLOW), sstep(0.35, 0.8, Math.sin(a * 7 + 0.7 + n * 2.2)) * 0.8 * sstep(0.3, 1.2, q.h))
    out.lerp(_d.set(ASH), sstep(tall - 1.2, tall - 0.2, q.h) * 0.45 * (r >= mouth ? 1 : 0))
    out.lerp(G, sstep(0.8, 0.05, q.h) * 0.6)                                                        // the island's own colour at its foot
    // and here and there near the top, a crack that is still alight
    if (r >= mouth && q.h > tall * 0.45 && hash(q.f * 3.31 + 1.9) > 0.955) out.set(CRACK)
    // inside the mouth the rock is baked, and red hot down by the pool; so are the walls of the channel
    if (r < mouth + 0.06) out.lerp(_d.set(BAKED), 0.75).lerp(_d.set(GLOW), sstep(level + 0.45, level - 0.1, q.h) * 0.6)
    const side = Math.abs((q.a.across + q.b.across + q.c.across) / 3), down = (q.a.along + q.b.along + q.c.along) / 3
    if (down > 0 && (q.a.off + q.b.off + q.c.off) / 3 < 1.2 && side < 0.75 && r >= mouth) out.lerp(_d.set(BAKED), sstep(0.75, 0.4, side) * 0.7)
    // and the bed of the spill, out to its lip (the spur's own sides are plain rock)
    const sSide = (q.a.sAcross + q.b.sAcross + q.c.sAcross) / 3, sDown = (q.a.sAlong + q.b.sAlong + q.c.sAlong) / 3
    if (spill && sDown > mouth && sDown < SPUR.lip + 0.1 && sSide < 0.6 && q.up > 0.45) out.lerp(_d.set(BAKED), sstep(0.6, 0.3, sSide) * 0.7)
    return out.offsetHSL(0, 0, (j - 0.5) * 0.04)
  }
  return { centre: at, reach: radius + 0.6, height, paint, tall, level, radius, mouth, pool, facing: a0, spill: spill ? { facing: a1, ...SPUR } : null }
}

// ── Lava's ground: a field of cooled rock, dark plates with rust in them, cracks still alight near the river ──
const PLATES = ['#3d3338', '#463a3c', '#362d33', '#4d3f3e', '#41363a', '#2f282e']
const RUSTS = ['#6b3a2c', '#5a3229', '#7a4330'], CINDER = '#57504f', SCORCH = '#5e2416', EMBER = '#e0611c', EMBER_LOW = '#8f3414'

/**
 * @param {object} o
 * @param {number} o.reach                         how far from the island's middle it is laid
 * @param {(u: number, v: number) => number} o.inside   0 at the island's edge and on its banks, 1 well inside
 * @param {number[][]} o.hot                       the river's course and the volcano's foot: the rock is baked and cracked near them
 * @param {string} o.ground                        the island's own colour, which it fades into at its edge
 */
export function fieldShape({ reach, inside, hot, ground }) {
  const toHot = (u, v) => {
    let best = Infinity
    for (let i = 0; i < hot.length - 1; i++) {
      const [ax, ay] = hot[i], [bx, by] = hot[i + 1], dx = bx - ax, dy = by - ay
      const t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1)
      best = Math.min(best, Math.hypot(u - ax - dx * t, v - ay - dy * t))
    }
    return best
  }
  const height = (u, v) => {
    const e = sstep(0.1, 0.9, inside(u, v))
    if (e <= 0) return { h: 0, e: 0, d: 9 }
    // low swells, and here and there a ridge where the crust buckled as it cooled
    const ridge = Math.pow(1 - Math.abs(noise(u * 0.7 + 3.1, v * 0.7 + 8.4) * 2 - 1), 6)
    const h = e * (0.05 + 0.1 * fbm(u * 0.8 + 1.7, v * 0.8 + 4.2) + 0.07 * ridge)
    return { h, e, d: toHot(u, v) }
  }
  const G = hex(ground)
  const paint = (q, out) => {
    const j = hash(q.f * 1.73 + 0.3), n = fbm(q.u * 1.6 + 2.2, q.v * 1.6 + 6.1), big = fbm(q.u * 0.5 + 3.3, q.v * 0.5 + 8.8)
    const e = (q.a.e + q.b.e + q.c.e) / 3, d = (q.a.d + q.b.d + q.c.d) / 3
    out.set(PLATES[Math.floor(n * 4 + j * 1.6) % PLATES.length])
    out.lerp(_d.set(RUSTS[Math.floor(j * 2.99)]), sstep(0.5, 0.68, big) * 0.75)                        // patches gone to rust
    out.lerp(_d.set(CINDER), sstep(0.52, 0.72, fbm(q.u * 0.42 + 20.5, q.v * 0.42 + 5.5)) * 0.4)      // and drifts of cinder
    out.lerp(_d.set(SCORCH), sstep(1.5, 0.45, d) * 0.6)                                              // baked beside the river
    // cracks still alight: a few anywhere, many near the molten rock
    if (hash(q.f * 3.31 + 1.9) > 1 - (0.005 + 0.075 * sstep(2.2, 0.6, d)) && e > 0.6) out.set(d < 1.3 ? EMBER : EMBER_LOW)
    else out.offsetHSL(0, 0, (j - 0.5) * 0.035)
    return out.lerp(G, sstep(0.45, 0.05, e))
  }
  return { centre: [0, 0], reach, height, paint, colour: PLATES[0] }
}

// ── Mountain's ground: the same rock as the peak, lying in low ledges, scree where the peak comes down to it, ──
// ── alpine turf further out, and a trodden way from the shore to the foot of the trail                        ──
export const ALP_ROCK = '#877b80', ALP_BANK = '#6f6468'
const SLABS = ['#8d8088', '#83777e', '#978a8c', '#7b7078', '#9d9192', '#857985']
const SCREE = ['#6f666e', '#7c727a', '#665e67', '#8a7f86', '#5f5862']
const TURFS = ['#7f9160', '#718657', '#8c9a66', '#657a50', '#94a06e'], TURF_DRY = '#a39b6c', LICHEN = '#a3a08a'

/**
 * @param {object} o
 * @param {number} o.reach                         how far from the island's middle it is laid
 * @param {(u: number, v: number) => number} o.inside   0 at the island's edge and on its banks, 1 well inside
 * @param {number[]} o.peak                        the peak's middle, and `radius` how far out its foot is
 * @param {{u: number, v: number}[]} o.path        the way he walks in, to the foot of the trail
 */
export function alpShape({ reach, inside, peak, radius, path, ground = ALP_BANK }) {
  const [px, py] = peak
  const toPath = (u, v) => {
    let best = Infinity
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], dx = b.u - a.u, dy = b.v - a.v
      const t = clamp(((u - a.u) * dx + (v - a.v) * dy) / (dx * dx + dy * dy || 1), 0, 1)
      best = Math.min(best, Math.hypot(u - a.u - dx * t, v - a.v - dy * t))
    }
    return best
  }
  const height = (u, v) => {
    const r = Math.hypot(u - px, v - py)
    // (nothing is laid deep under the peak, which hides it)
    const e = sstep(0.1, 0.9, inside(u, v)) * sstep(radius - 2.2, radius - 1.2, r)
    if (e <= 0) return { h: 0, e: 0, r, d: 9, way: 0 }
    const d = toPath(u, v), way = 1 - sstep(0.42, 0.95, d)
    // bedrock in low ledges, each with a level top; rubble banked up against the peak; the way in worn level
    const lay = fbm(u * 0.55 + 6.3, v * 0.55 + 1.9)
    const ledge = Math.floor(lay * 7) / 7 + sstep(0.72, 1, (lay * 7) % 1) / 7
    const heap = sstep(radius + 1.3, radius - 0.3, r) * (0.05 + 0.1 * noise(u * 2.6 + 4.4, v * 2.6 + 7.1))
    const h = lerp(0.05 + 0.2 * ledge + 0.035 * fbm(u * 1.7 + 2.2, v * 1.7 + 9.4) + heap, 0.07 + 0.1 * lay, way)
    return { h: e * h, e, r, d, way }
  }
  const G = hex(ground)
  const paint = (q, out) => {
    const j = hash(q.f * 1.73 + 0.3), j2 = hash(q.f * 2.91 + 5.1), n = fbm(q.u * 0.9 + 1.7, q.v * 0.9 + 4.4)
    const e = (q.a.e + q.b.e + q.c.e) / 3, r = (q.a.r + q.b.r + q.c.r) / 3, way = (q.a.way + q.b.way + q.c.way) / 3
    // the rock: the peak's own, in the same bands, a ledge's riser darker than its top
    out.set(SLABS[Math.floor(n * 5 + j * 1.4) % SLABS.length])
    out.lerp(_d.set(CLIFF), sstep(0.985, 0.94, q.up) * 0.5)
    if (j2 > 0.9) out.lerp(_d.set(LICHEN), 0.5)
    // scree against the foot of the peak: loose stone, every piece its own grey
    const scree = sstep(radius + 1.5, radius + 0.2, r + (n - 0.5) * 1.6)
    if (scree > 0.35 && j > 1 - scree * 0.85) out.set(SCREE[Math.floor(j2 * SCREE.length) % SCREE.length])
    // turf: in drifts on the level ground away from the peak, thinning to single tufts at a drift's edge
    const turf = sstep(0.32, 0.5, fbm(q.u * 0.38 + 11.2, q.v * 0.38 + 3.6)) * sstep(radius - 0.1, radius + 1.8, r) * sstep(0.95, 0.985, q.up)
    if (turf > 0.25 && j2 < turf * 1.15) out.set(TURFS[Math.floor(j * TURFS.length) % TURFS.length]).lerp(_d.set(TURF_DRY), sstep(0.55, 0.3, turf) * 0.6)
    // the way in: trodden earth, as on the trail it leads to, ragged at its edges
    if (way > 0.55 + (j - 0.5) * 0.5) out.set(DIRT).lerp(_d.set(ALP_ROCK), (1 - way) * 0.5 + j2 * 0.12)
    out.offsetHSL(0, 0, (j - 0.5) * 0.04)
    return out.lerp(G, sstep(0.45, 0.05, e))
  }
  return { centre: [0, 0], reach, height, paint, colour: ALP_ROCK, bank: ALP_BANK }
}
