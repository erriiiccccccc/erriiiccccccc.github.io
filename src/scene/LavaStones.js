// Lava's stepping stones (Eric, 31 Dec 2026). Where the river can be crossed, the tops of basalt columns broken off
// short stand in the flow, each a stone of its own: five, six or seven sides, as the rock cracked when it cooled, no
// two alike, with the molten rock showing in the joints between them. A stone takes his weight, sinks a little and
// tips toward his foot; the rock wells up bright round it, its cracks and its edge light, a few sparks jump; and
// behind him it comes back up and the light dies out of it.
//
// Every stone of every crossing is in one mesh (and its cracks in a second, the light round it in a third): what
// moves a stone is four numbers handed to the shader, so nothing is rebuilt. In the planet's own space.
import * as THREE from 'three'
import { V, hash, lerp, sstep, Dots } from './lowpoly.js'

const MAX = 64                                   // stones in all (the shader's list is this long)
const PITCH = 0.4                                // from one stone's middle to the next
const JOINT = 0.05                               // the joint between two stones, where the flow shows
const DEEP = 0.5                                 // half of how much of the river's length a crossing covers
const PROUD = [0.062, 0.088]                     // how far a stone in the flow stands out of it
const LAVA_UP = 0.065                            // the flow's surface over the ground, under a crossing
const SINK = 0.046, TIP = 0.085                  // how far one goes down under him, and how much it tips (a slope)
const TOPS = ['#5d5f68', '#676972', '#54565f', '#6f7079', '#5a5862'], SIDES = ['#2b2a30', '#333238', '#25242a']
const _c = new THREE.Color(), _d = new THREE.Color(), _p = V(), _q = V()

/** What is left of a polygon on the side of a line where `x * nx + z * nz <= d`. */
function cut(poly, nx, nz, d) {
  const out = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * nz - d, db = b[0] * nx + b[1] * nz - d
    if (da <= 0) out.push(a)
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
  }
  return out
}
const inside = (poly, x, z) => {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], k = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])
    if (k !== 0) { if (s && Math.sign(k) !== s) return false; s = Math.sign(k) }
  }
  return true
}
/** A polygon drawn in by `by` toward its middle `c`. */
const drawnIn = (poly, c, by) => poly.map(([x, z]) => { const l = Math.hypot(x - c[0], z - c[1]) || 1, k = Math.max(0.2, 1 - by / l); return [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k] })

export class LavaStones {
  /**
   * @param {object} o
   * @param {{ at: THREE.Vector3, side: THREE.Vector3, wide: number }[]} o.crossings   the river's middle at each, the way across it, its width
   * @param {(dir: THREE.Vector3) => THREE.Vector3 | null} o.landAt   the island's ground along a line from the planet's middle
   * @param {(p: THREE.Vector3) => number} [o.edge]   how far a point is from the flow's edge: under 0 in it, over 0 on the bank (the river bends)
   * @param {object} o.uniforms    LavaWorks' own (uTime, uLight)
   */
  constructor({ crossings, landAt, uniforms, edge = null }) {
    this._edge = edge
    this.group = new THREE.Group(); this.group.name = 'lava:stones'
    this.stones = []; this.crossings = []
    this.state = new Float32Array(MAX * 4)                       // per stone: how far down, its tip across and along, its heat
    this.events = []
    const R = { p: [], c: [], up: [], ride: [], hot: [] }, K = { p: [], up: [], ride: [], a: [] }, W = { p: [], up: [], ride: [], a: [] }
    crossings.forEach((cr, n) => this._crossing(cr, n, landAt, R, K, W))
    const geo = (o, more) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(o.up, 3)); g.setAttribute('aRide', new THREE.Float32BufferAttribute(o.ride, 4))
      for (const [name, list, size] of more) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
      return g
    }
    const u = this.uniforms = { uStone: { value: this.state }, uTime: uniforms.uTime, uLight: uniforms.uLight }
    const RIDE = /* glsl */`
      attribute vec3 aUp; attribute vec4 aRide; uniform vec4 uStone[${MAX}];
      vec4 stoneOf() { return uStone[int(aRide.z + 0.5)]; }
      vec3 ridden(vec3 p, vec4 st) { return p + aUp * ((-st.x + st.y * aRide.x + st.z * aRide.y) * aRide.w); }`
    // the rock
    const rg = geo(R, [['color', R.c, 3], ['aHot', R.hot, 1]]); rg.computeVertexNormals()
    const paint = new THREE.MeshStandardMaterial({ name: 'lava-stones', vertexColors: true, flatShading: true, roughness: 0.84, metalness: 0 })
    paint.onBeforeCompile = (sh) => {
      sh.uniforms.uStone = u.uStone
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${RIDE}\nattribute float aHot; varying float vHot;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vec4 st = stoneOf(); transformed = ridden(transformed, st); vHot = aHot * (0.3 + 0.9 * st.w);`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHot;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.3, 0.035) * vHot;')
    }
    paint.customProgramCacheKey = () => 'lava-stones'
    this.rock = new THREE.Mesh(rg, paint); this.rock.castShadow = true; this.rock.receiveShadow = true
    // the cracks in their tops: dark, until one is stood on
    this.cracks = new THREE.Mesh(geo(K, [['aAlpha', K.a, 1]]), new THREE.ShaderMaterial({
      name: 'lava-stone-cracks', uniforms: u, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `${RIDE}\n varying float vOn; attribute float aAlpha; varying float vAt;
        void main() { vec4 st = stoneOf(); vOn = st.w; vAt = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(ridden(position, st), 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uLight; varying float vOn, vAt;
        void main() {
          float on = smoothstep(vAt * 0.55, vAt * 0.55 + 0.4, vOn);                 // the light runs out along it from where it starts
          vec3 glow = mix(vec3(1.0, 0.3, 0.03), vec3(1.0, 0.66, 0.2), on) * (1.05 + 0.12 * sin(uTime * 8.0 + vAt * 9.0));
          gl_FragColor = vec4(mix(vec3(0.05, 0.042, 0.046) * uLight, glow, on), 1.0);
          #include <colorspace_fragment>
        }`,
    }))
    // the light: on a stone's edge, and in the flow welling up round it
    this.wells = new THREE.Mesh(geo(W, [['aAlpha', W.a, 1]]), new THREE.ShaderMaterial({
      name: 'lava-stone-light', uniforms: u, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `${RIDE}\n attribute float aAlpha; varying float vA;
        void main() { vec4 st = stoneOf(); vA = aAlpha * st.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(ridden(position, st), 1.0); }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main() {
          gl_FragColor = vec4(vec3(1.0, 0.5, 0.12) * vA * (0.3 + 0.7 * vA), 1.0);
          #include <colorspace_fragment>
        }`,
    }))
    for (const o of [this.rock, this.cracks, this.wells]) { o.frustumCulled = false; o.raycast = () => {} }
    this.cracks.renderOrder = 2; this.wells.renderOrder = 3
    this.sparks = new Dots(70, V(0, 0, 0), 1, 0.35)
    this.group.add(this.rock, this.cracks, this.wells, this.sparks.points)
    this._awake = false
  }

  // One crossing: its stones laid out, cut to shape, and built.
  _crossing({ at, side, wide }, n, landAt, R, K, W) {
    const up = at.clone().normalize(), ax = side.clone().addScaledVector(up, -side.dot(up)).normalize(), al = V().crossVectors(ax, up).normalize()
    const reach = (wide + 0.5) / 2
    const cr = { at: at.clone(), up, ax, al, reach, from: this.stones.length, to: 0 }
    // where their middles are: rows of them, each row half a step along from the last, none quite in its place
    const sites = []
    for (let row = -3; row <= 3; row++) for (let col = -4; col <= 4; col++) {
      const seed = n * 131 + row * 17 + col * 7 + 60
      const x = (col + (row & 1 ? 0.5 : 0)) * PITCH + (hash(seed * 1.3) - 0.5) * 0.13, z = row * PITCH * 0.866 + (hash(seed * 2.7) - 0.5) * 0.11
      // (a ragged end on each bank, and a ragged edge up and down the river: he can cross anywhere between the two)
      const keep = (Math.abs(row) <= 1 || (Math.abs(row) === 2 && hash(seed * 9.3) > 0.38)) && Math.abs(x) < reach + (hash(seed * 4.1) - 0.5) * 0.22
      sites.push({ x, z, keep, seed })
    }
    for (const s of sites) {
      if (!s.keep || this.stones.length >= MAX) continue
      // its outline: everything nearer to it than to any other, less half a joint
      let poly = [[s.x - 1, s.z - 1], [s.x + 1, s.z - 1], [s.x + 1, s.z + 1], [s.x - 1, s.z + 1]]
      for (const o of sites) {
        if (o === s) continue
        const dx = o.x - s.x, dz = o.z - s.z, l = Math.hypot(dx, dz)
        if (l > 1.3) continue
        poly = cut(poly, dx / l, dz / l, ((s.x + o.x) / 2 * dx + (s.z + o.z) / 2 * dz) / l - JOINT / 2)
      }
      if (poly.length < 3) continue
      // a corner or two knocked off
      const chipped = []
      poly.forEach((v, i) => {
        const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length]
        if (hash(s.seed * 3.3 + i * 5.1) > 0.74) {
          const k = 0.16 + hash(s.seed * 6.7 + i) * 0.16
          chipped.push([lerp(v[0], a[0], k), lerp(v[1], a[1], k)], [lerp(v[0], b[0], k), lerp(v[1], b[1], k)])
        } else chipped.push(v)
      })
      poly = chipped
      const c = poly.reduce((m, v) => [m[0] + v[0] / poly.length, m[1] + v[1] / poly.length], [0, 0])
      this._stone(cr, s, poly, c, wide, landAt, R, K, W)
    }
    cr.to = this.stones.length
    this.crossings.push(cr)
  }

  _stone(cr, s, poly, c, wide, landAt, R, K, W) {
    const i = this.stones.length, { at, up, ax, al } = cr
    // how it stands: on the ground under it; out in the flow it stands proud of the flow, on the bank it is set in the ground
    const here = at.clone().addScaledVector(ax, c[0]).addScaledVector(al, c[1]), g = landAt ? landAt(here.clone().normalize()) : null
    const ground = g ? g.dot(up) - at.dot(up) : -0.045
    const inFlow = this._edge ? sstep(0.13, -0.06, this._edge(here)) : sstep(wide / 2 + 0.16, wide / 2 - 0.06, Math.abs(c[0]))
    const rise = lerp(0.035 + hash(s.seed * 7.9) * 0.03, LAVA_UP + lerp(PROUD[0], PROUD[1], hash(s.seed * 8.3)), inFlow)
    const top = ground + rise, flow = ground + LAVA_UP
    const P = (x, z, y) => at.clone().addScaledVector(ax, x).addScaledVector(al, z).addScaledVector(up, y)
    const ride = (x, z, move = 1) => [x - c[0], z - c[1], i, move]
    // a face, turned to look the way `out` does
    const push = (o, v, r, more) => { o.p.push(v.x, v.y, v.z); o.up.push(up.x, up.y, up.z); o.ride.push(...r); more?.() }
    const face = (pts, out, colour, hot = [0, 0, 0]) => {
      let [a, b, cc] = pts.map(q => P(q[0], q[1], q[2])), ord = [0, 1, 2]
      if (_p.subVectors(b, a).cross(_q.subVectors(cc, a)).dot(out) < 0) { [b, cc] = [cc, b]; ord = [0, 2, 1] }
      _c.set(colour)
      ;[a, b, cc].forEach((v, k) => push(R, v, ride(pts[ord[k]][0], pts[ord[k]][1]), () => { R.c.push(_c.r, _c.g, _c.b); R.hot.push(hot[ord[k]]) }))
    }
    const tone = TOPS[Math.floor(hash(s.seed * 5.3) * TOPS.length)], dark = SIDES[Math.floor(hash(s.seed * 9.1) * SIDES.length)]
    const BEVEL = 0.03, inner = drawnIn(poly, c, BEVEL), n = poly.length, drop = 0.024
    for (let k = 0; k < n; k++) {
      const a = poly[k], b = poly[(k + 1) % n], ia = inner[k], ib = inner[(k + 1) % n]
      const out = V().addScaledVector(ax, (a[0] + b[0]) / 2 - c[0]).addScaledVector(al, (a[1] + b[1]) / 2 - c[1]).normalize()
      // its top: worn, a shade lighter, no two faces of it quite alike
      _d.set(tone).offsetHSL(0, -0.01, 0.02 + (hash(s.seed + k * 3.7) - 0.5) * 0.05)
      face([[c[0], c[1], top + 0.007], [ia[0], ia[1], top], [ib[0], ib[1], top]], up, '#' + _d.getHexString())
      // the edge worn round
      _d.set(tone).offsetHSL(0, 0, -0.045 + (hash(s.seed + k * 6.1) - 0.5) * 0.03)
      const edge = '#' + _d.getHexString(), slope = out.clone().addScaledVector(up, 1.2)
      face([[ia[0], ia[1], top], [a[0], a[1], top - drop], [b[0], b[1], top - drop]], slope, edge)
      face([[ia[0], ia[1], top], [b[0], b[1], top - drop], [ib[0], ib[1], top]], slope, edge)
      // its side: dark above the flow, baked red where it stands in it (and that part glows)
      const y0 = top - drop, y1 = Math.min(y0 - 0.012, flow + 0.016), y2 = top - 0.5
      _d.set(dark).offsetHSL(0, 0, (k % 3) * 0.018)
      const wall = '#' + _d.getHexString()
      face([[a[0], a[1], y0], [b[0], b[1], y0], [b[0], b[1], y1]], out, wall, [0, 0, 0.55 * inFlow])
      face([[a[0], a[1], y0], [b[0], b[1], y1], [a[0], a[1], y1]], out, wall, [0, 0.55 * inFlow, 0.55 * inFlow])
      const foot = '#' + _d.lerp(_c.set('#5a1c0e'), inFlow).getHexString()                // (one set in the bank is plain rock all the way down)
      face([[a[0], a[1], y1], [b[0], b[1], y1], [b[0], b[1], y2]], out, foot, [inFlow, inFlow, inFlow])
      face([[a[0], a[1], y1], [b[0], b[1], y2], [a[0], a[1], y2]], out, foot, [inFlow, inFlow, inFlow])
      // the light on its edge, and in the flow round it
      const quad = (o, q, alphas) => { for (const j of [0, 1, 2, 0, 2, 3]) push(o, P(q[j][0], q[j][1], q[j][2]), ride(q[j][0], q[j][1], q[j][3]), () => o.a.push(alphas[j])) }
      quad(W, [[ia[0], ia[1], top + 0.002, 1], [a[0], a[1], top - drop + 0.002, 1], [b[0], b[1], top - drop + 0.002, 1], [ib[0], ib[1], top + 0.002, 1]], [0.3, 0.95, 0.95, 0.3])
      // and a warmth over its whole top, least at its middle
      for (const [v, al] of [[[c[0], c[1], top + 0.009, 1], 0.07], [[ia[0], ia[1], top + 0.002, 1], 0.3], [[ib[0], ib[1], top + 0.002, 1], 0.3]]) push(W, P(v[0], v[1], v[2]), ride(v[0], v[1], v[3]), () => W.a.push(al))
      if (inFlow > 0.3) {
        const far = (v) => { const l = Math.hypot(v[0] - c[0], v[1] - c[1]) || 1, k2 = 1 + 0.085 / l; return [c[0] + (v[0] - c[0]) * k2, c[1] + (v[1] - c[1]) * k2] }
        const fa = far(a), fb = far(b), y = flow + 0.006
        quad(W, [[a[0], a[1], y, 0], [fa[0], fa[1], y, 0], [fb[0], fb[1], y, 0], [b[0], b[1], y, 0]], [inFlow, 0, 0, inFlow])
      }
    }
    // cracks across its top: from somewhere near the middle out to an edge, forking once
    const strip = (x0, z0, x1, z1, w0, w1, t0, t1) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l, y = top + 0.0035
      const q = [[x0 - px * w0, z0 - pz * w0, t0], [x0 + px * w0, z0 + pz * w0, t0], [x1 + px * w1, z1 + pz * w1, t1], [x1 - px * w1, z1 - pz * w1, t1]]
      for (const j of [0, 1, 2, 0, 2, 3]) push(K, P(q[j][0], q[j][1], y), ride(q[j][0], q[j][1]), () => K.a.push(q[j][2]))
    }
    const run = (x, z, turn, far, wide0, t0) => {
      const steps = 3 + Math.floor(hash(s.seed * 2.1 + turn) * 2)
      let w = wide0
      for (let k = 0; k < steps; k++) {
        const a = turn + (hash(s.seed * 4.7 + k * 3.3 + turn) - 0.5) * 1.1, l = far / steps
        let x1 = x + Math.cos(a) * l, z1 = z + Math.sin(a) * l
        if (!inside(inner, x1, z1)) { x1 = lerp(x, x1, 0.45); z1 = lerp(z, z1, 0.45); if (!inside(inner, x1, z1)) return [x, z] }
        const w1 = wide0 * (1 - (k + 1) / steps * 0.75)
        strip(x, z, x1, z1, w, w1, t0 + k / steps * (1 - t0), t0 + (k + 1) / steps * (1 - t0))
        x = x1; z = z1; w = w1
      }
      return [x, z]
    }
    const span = Math.min(...poly.map(v => Math.hypot(v[0] - c[0], v[1] - c[1]))), sx = c[0] + (hash(s.seed * 1.9) - 0.5) * span * 0.5, sz = c[1] + (hash(s.seed * 3.1) - 0.5) * span * 0.5
    const t0 = hash(s.seed * 5.9) * 6.283
    const mid = run(sx, sz, t0, span * 0.95, 0.0075, 0)
    run(sx, sz, t0 + Math.PI + (hash(s.seed * 7.3) - 0.5), span * 0.8, 0.0065, 0)
    if (hash(s.seed * 8.7) > 0.4) run(lerp(sx, mid[0], 0.5), lerp(sz, mid[1], 0.5), t0 + 1.3, span * 0.5, 0.005, 0.4)
    this.stones.push({ i, cr, poly, c, rise, inFlow, at: P(c[0], c[1], top), y: 0, vy: 0, tx: 0, tz: 0, heat: 0, press: 0, was: 0, fx: 0, fz: 0, note: Math.floor(hash(s.seed * 11.3) * 5) })
  }

  /** The stone under a point (planet space), or the nearest within a hand's breadth; null off the crossings. */
  under(p, slack = 0.09) {
    for (const cr of this.crossings) {
      _p.subVectors(p, cr.at)
      const x = _p.dot(cr.ax), z = _p.dot(cr.al)
      if (Math.abs(x) > cr.reach + 0.5 || Math.abs(z) > DEEP + 0.5 || Math.abs(_p.dot(cr.up)) > 1.2) continue
      let best = null, d = slack
      for (let i = cr.from; i < cr.to; i++) {
        const s = this.stones[i]
        if (inside(s.poly, x, z)) { this._x = x; this._z = z; return s }
        const q = Math.hypot(x - s.c[0], z - s.c[1]) - Math.min(...s.poly.map(v => Math.hypot(v[0] - s.c[0], v[1] - s.c[1])))
        if (q < d) { d = q; best = s }
      }
      this._x = x; this._z = z
      return best
    }
    return null
  }

  /** How far above the ground the stone under a point holds him up, as it stands now. */
  liftAt(p) {
    const s = this.under(p, 0.16)
    return s ? Math.max(0, s.rise - s.y + s.tx * (this._x - s.c[0]) + s.tz * (this._z - s.c[1])) : 0
  }

  /**
   * @param {{ at: THREE.Vector3, w: number }[]} feet   what stands on them now: each foot that is down (planet space) and its weight
   * @returns {boolean} whether any stone is moving or alight
   */
  update(dt, { feet = [], calm = false, camera, height }) {
    this.events.length = 0
    if (!feet.length && !this._awake) { this.sparks.update(dt, camera, height); return false }
    for (const s of this.stones) s.press = 0
    for (const f of feet) {
      const s = this.under(f.at)
      if (!s) continue
      if (f.w >= s.press) { s.fx = this._x - s.c[0]; s.fz = this._z - s.c[1] }
      s.press = Math.max(s.press, f.w)
    }
    const step = Math.min(dt, 0.033)
    let awake = false
    for (const s of this.stones) {
      const down = s.press * SINK * (0.35 + 0.65 * s.inFlow)                              // (one set in the bank hardly gives)
      // a weight on thick liquid: it goes down quickly, and comes back up with a small bob
      s.vy += ((down - s.y) * 240 - s.vy * (s.press ? 21 : 13)) * step; s.y += s.vy * step
      const l = Math.hypot(s.fx, s.fz) || 1, lean = s.press * TIP * Math.min(1, l / 0.11) * s.inFlow
      s.tx += (-s.fx / l * lean - s.tx) * Math.min(1, step * 11); s.tz += (-s.fz / l * lean - s.tz) * Math.min(1, step * 11)
      s.heat += ((s.press > 0 ? Math.min(1, 0.45 + 0.55 * s.press) : 0) - s.heat) * (1 - Math.exp(-step * (s.press > s.heat ? 9 : 0.85)))
      if (s.press > 0.6 && s.was <= 0.6) {
        this.events.push(['step', s.note, s.inFlow])
        if (!calm && s.inFlow > 0.3) for (let k = 0; k < 6; k++) {
          const v = s.poly[Math.floor(Math.random() * s.poly.length)], cr = s.cr
          const from = _p.copy(s.at).addScaledVector(cr.ax, (v[0] - s.c[0]) * 1.05).addScaledVector(cr.al, (v[1] - s.c[1]) * 1.05).addScaledVector(cr.up, -0.05)
          const vel = _q.copy(cr.up).multiplyScalar(0.9 + Math.random() * 1.3).addScaledVector(cr.ax, (v[0] - s.c[0]) * 2 + Math.random() - 0.5).addScaledVector(cr.al, (v[1] - s.c[1]) * 2 + Math.random() - 0.5)
          this.sparks.spawn(from, vel, ['#ffd36a', '#ff9a2e', '#ffe9a8'][k % 3], 0.03 + Math.random() * 0.035, 0.35 + Math.random() * 0.4, 5.5, 0.3, -0.3)
        }
      }
      s.was = s.press
      if (Math.abs(s.y) < 1e-4 && Math.abs(s.vy) < 1e-3 && s.heat < 0.004 && !s.press) { s.y = s.vy = s.tx = s.tz = s.heat = 0 } else awake = true
      this.state.set([s.y, s.tx, s.tz, s.heat], s.i * 4)
    }
    this._awake = awake
    this.sparks.update(dt, camera, height)
    return awake
  }
}
