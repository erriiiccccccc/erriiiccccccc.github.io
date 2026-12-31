// Lava's fall (Eric, 31 Dec 2026: "the lava fall off the island edge"). On the volcano's seaward side the pool spills
// through a second notch in the rim, runs down a channel in the flank and out along a spur of rock (scene/Terrain.js
// cuts both), and pours off a lip of basalt in one rope of molten rock, past a face of broken columns, into the sea.
// Where it lands the water steams, spits and is lit from below, and it has built a small mound of new black rock.
//
// The island's own shore is nowhere a pace above the water, so the fall is off the volcano: its seaward foot is the shore.
// Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, lerp, sstep, stone, speckle, standing, Dots } from './lowpoly.js'

const BASALT = ['#5b5d66', '#666870', '#4f515a', '#70717a', '#585660'], ROCK = ['#3a3b42', '#45464d', '#303138', '#4d4c52', '#38363b'], FRESH = ['#1b1a1e', '#232227', '#17161a', '#2a282c']
const HOT = new THREE.Color('#6a2110'), WARM = new THREE.Color('#b0552a')
const SPOUT = 0.32                               // how far the lip of basalt stands out past the end of the spur
const THROW = 0.66                               // how far out from the lip it lands
const WIDE = [0.58, 0.44, 0.4]                    // the flow: through the rim, on the spur, at the lip
const MOUND = 0.46                               // the new rock it has built in the sea: its size

export class LavaFall {
  /**
   * @param {object} o
   * @param {THREE.Vector3[]} o.path       the bed of the channel, a little over the ground, from the pool to the end of the spur
   * @param {(dir: THREE.Vector3) => THREE.Vector3 | null} o.seaAt   the water's surface along a line from the planet's middle
   * @param {Function} o.lava              molten rock: (speed, heat, grain, crust, bubbles, sway) => material (LavaWorks makes it)
   * @param {Function} o.band              the light on the water: (colour, glow) => material
   * @param {THREE.Vector3} [o.wind]       the way the steam leans
   */
  constructor({ path, seaAt, lava, band, wind = null }) {
    this.group = new THREE.Group(); this.group.name = 'lava:fall'
    const end = path[path.length - 1], up = this.up = end.clone().normalize()
    const line = new THREE.CatmullRomCurve3(path, false, 'centripetal'), total = line.getLength()
    // the way out: level, away from the volcano
    const out = this.out = line.getTangentAt(1); out.addScaledVector(up, -out.dot(up)).normalize()
    const across = V().crossVectors(up, out).normalize()
    this.wind = wind ? wind.clone() : across.clone().multiplyScalar(0.5)

    // ── the flow in its channel, and out along the lip ──
    const rows = [], N = Math.max(14, Math.round(total / 0.09))
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = line.getPointAt(t)
      rows.push({ p, s: t * total, w: t < 0.3 ? lerp(WIDE[0], WIDE[1], sstep(0, 0.3, t)) : lerp(WIDE[1], WIDE[2], sstep(0.3, 1, t)) })
    }
    for (let i = 1; i <= 4; i++) { const z = SPOUT * i / 4; rows.push({ p: end.clone().addScaledVector(out, z).addScaledVector(up, -0.05 * i / 4), s: total + z, w: WIDE[2] - 0.02 * i / 4 }) }
    const ACROSS = [[-1, 0, 0], [-0.6, 0.032, 0.2], [0, 0.046, 0.5], [0.6, 0.032, 0.8], [1, 0, 1]], C = ACROSS.length
    const P = [], uvs = [], flow = [], cool = [], idx = []
    rows.forEach((r, i) => {
      for (const [k, lift, u] of ACROSS) { const q = r.p.clone().addScaledVector(across, k * r.w / 2).addScaledVector(up, lift); P.push(q.x, q.y, q.z); uvs.push(u, 0); flow.push(u * r.w, r.s); cool.push(0) }
      if (i < rows.length - 1) for (let c = 0; c < C - 1; c++) { const a = i * C + c; idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C) }
    })
    const cg = new THREE.BufferGeometry()
    cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); cg.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); cg.setAttribute('aCool', new THREE.Float32BufferAttribute(cool, 1)); cg.setIndex(idx)
    this.channel = new THREE.Mesh(cg, lava(0.85, 1.2, 3.4, 0.1))

    // ── the fall itself: one rope of it, leaving the lip level and bending down, with a thin thread beside it ──
    const tip = this.tip = rows[rows.length - 1].p.clone().addScaledVector(up, 0.02)
    const seaUnder = (p) => (seaAt(p.clone().normalize()) ?? p.clone().setLength(end.length() - 2.1))
    const F = { p: [], uv: [], flow: [], cool: [], sway: [], idx: [] }
    /** A rope from `from`, landing `reach` out: `a` its half-width, `b` its half-thickness, at the lip and lower down. */
    const rope = (from, reach, a, b, SEG, RINGS, s0) => {
      const land = seaUnder(from.clone().addScaledVector(out, reach)), H = from.dot(up) - land.dot(up) + 0.04
      const base = F.p.length / 3
      let s = s0, last = null
      const at = (t) => from.clone().addScaledVector(out, reach * t).addScaledVector(up, -H * t * t)
      for (let j = 0; j <= RINGS; j++) {
        const t = j / RINGS * 1.06, c = at(t), tan = out.clone().multiplyScalar(reach).addScaledVector(up, -2 * H * t).normalize()
        const n = V().crossVectors(tan, across).normalize()                           // its thickness: up at the lip, out to sea lower down
        if (n.dot(up) + n.dot(out) < 0) n.negate()
        if (last) s += c.distanceTo(last); last = c
        const wide = lerp(a[0], a[1], sstep(0, 0.45, t)) * (1 + 0.13 * Math.sin(t * 11 + 1 + s0)), thick = lerp(b[0], b[1], sstep(0, 0.35, t)) * (1 + 0.1 * Math.sin(t * 8 + s0))
        const amp = 0.028 * Math.pow(t, 1.4)
        for (let q = 0; q <= SEG; q++) {
          const f = q / SEG, ang = -Math.PI / 2 + f * Math.PI * 2, x = Math.cos(ang), y = Math.sin(ang)       // (its seam is at the back, toward the rock)
          const v = c.clone().addScaledVector(across, x * wide).addScaledVector(n, y * thick)
          F.p.push(v.x, v.y, v.z); F.uv.push(0.5 + 0.3 * x, 0); F.flow.push(f * 0.62 + s0, s * 0.4); F.cool.push(0.1 * t)
          F.sway.push(across.x * amp + n.x * amp * 0.4, across.y * amp + n.y * amp * 0.4, across.z * amp + n.z * amp * 0.4)
        }
        if (j < RINGS) for (let q = 0; q < SEG; q++) { const A = base + j * (SEG + 1) + q; F.idx.push(A, A + 1, A + SEG + 1, A + 1, A + SEG + 2, A + SEG + 1) }
      }
      return { land, H, at }
    }
    const main = rope(tip, THROW, [WIDE[2] / 2 - 0.012, 0.112], [0.034, 0.086], 10, 18, total + SPOUT)
    rope(tip.clone().addScaledVector(across, 0.225).addScaledVector(out, -0.07).addScaledVector(up, -0.035), THROW * 0.5, [0.024, 0.019], [0.017, 0.019], 5, 10, 3.7)
    const fg = new THREE.BufferGeometry()
    fg.setAttribute('position', new THREE.Float32BufferAttribute(F.p, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(F.uv, 2)); fg.setAttribute('aFlow', new THREE.Float32BufferAttribute(F.flow, 2)); fg.setAttribute('aCool', new THREE.Float32BufferAttribute(F.cool, 1)); fg.setAttribute('aSway', new THREE.Float32BufferAttribute(F.sway, 3)); fg.setIndex(F.idx)
    this.stream = new THREE.Mesh(fg, lava(1.15, 1.32, 2.5, 0.06, false, true))
    this.pathAt = main.at; this.H = main.H
    const S = this.at = main.land.clone(), sUp = S.clone().normalize()

    // ── the rock: the lip, the lumps the flow has thrown up beside itself, and the columns under the lip ──
    const k = new Kit(), Fs = new THREE.Matrix4().makeBasis(across, up, out).setPosition(end.clone().addScaledVector(up, -0.07)), col = new THREE.Color()
    const put = (m) => new THREE.Matrix4().multiplyMatrices(Fs, m)
    const baked = (hex, by) => '#' + col.set(hex).lerp(HOT, by).getHexString()
    // the lip: a tongue of rock the flow has laid out past the spur, and two jaws of it either side
    k.add(stone(11, 0.4, 0.16, 0.36, 0.14), put(M(0, -0.09, 0.02, 1, 1, 1, 0.05, 0.3, 0)), ROCK[2], speckle(3))
    k.add(stone(17, 0.29, 0.11, 0.25, 0.16), put(M(0.02, -0.075, SPOUT - 0.07, 1, 1, 1, 0.12, 1.1, 0)), FRESH[1], speckle(5, 0.05))
    for (const sd of [-1, 1]) [[-0.2, 0.125, 0.31], [0.02, 0.105, 0.3], [0.2, 0.085, 0.27], [0.31, 0.06, 0.24]].forEach(([z, r, x], n) => {
      k.add(stone(23 + n * 7 + sd, r * 1.25, r * 0.95, r * 1.35, 0.2), put(M(sd * x, r * 0.3 - 0.03, z, 1, 1, 1, hash(n + sd) * 0.5, hash(n * 3 + sd) * 6, 0)), baked(ROCK[(n + (sd > 0 ? 1 : 0)) % ROCK.length], 0.3 + 0.2 * hash(n * 5 + sd)), speckle(n + sd * 9))
    })
    // lumps along the channel: sparse on the steep of it, a low wall of them either side on the spur
    rows.forEach((r, i) => {
      if (i < 3 || i > N) return
      const t = i / N, flat = t > 0.42
      for (const sd of [-1, 1]) {
        if (hash(i * 3.1 + sd) > (flat ? 0.62 : 0.3)) continue
        const sz = (flat ? 0.065 : 0.05) + hash(i * 5.7 + sd) * 0.05, d = r.w / 2 + sz * (0.4 + hash(i * 2.3 + sd) * 0.6)
        const at = r.p.clone().addScaledVector(across, sd * d).addScaledVector(up, -0.075 + sz * 0.3)
        k.add(stone(4000 + i * 11 + sd, sz * 1.3, sz * 0.85, sz, 0.24), standing(at, null, hash(i * 4.9 + sd) * 6.283), baked(ROCK[(i + (sd > 0 ? 2 : 0)) % ROCK.length], 0.25 + 0.3 * hash(i * 9.1 + sd)), speckle(i + sd * 50))
      }
    })
    // the columns: six-sided basalt in steps down to the water, the tallest holding the lip up
    const sea = S.dot(up) - (end.dot(up) - 0.07)                                   // the water, measured down from the lip
    const column = (x, z, r, top, n) => {
      const h = top - (sea - 0.5), turn = Math.PI / 6 + (hash(n * 3.9) - 0.5) * 0.5
      // (the faces nearest the rope are warm with its light)
      const warm = 0.42 * Math.max(0, 1 - Math.hypot(x, z - 0.55) / 0.62)
      const shade = (c, _x, _y, _z, f) => c.offsetHSL(0, 0, (hash(f * 0.5 + n * 17) - 0.5) * 0.05).lerp(WARM, warm * (0.6 + 0.4 * hash(f * 1.3 + n)))
      k.add(new THREE.CylinderGeometry(r, r * 1.04, h, 6, 1), put(M(x, top - h / 2, z, 1, 1, 1, 0, turn, 0)), BASALT[n % BASALT.length], shade)
      k.add(new THREE.CylinderGeometry(r * 0.8, r, 0.045, 6, 1), put(M(x, top + 0.022, z, 1, 1, 1, (hash(n * 1.7) - 0.5) * 0.14, turn, (hash(n * 2.9) - 0.5) * 0.14)), BASALT[(n + 3) % BASALT.length], (c) => c.offsetHSL(0, 0, 0.08))
    }
    let n = 0
    const row = (z, xs, lo, hi, bow) => xs.forEach((x) => { n++; column(x + (hash(n * 5.3) - 0.5) * 0.05, z - bow * (x / 0.46) ** 2 + (hash(n * 7.1) - 0.5) * 0.06, 0.112 + hash(n * 2.3) * 0.03, Math.abs(x) < 0.12 && lo > -0.3 ? -0.2 : lerp(lo, hi, hash(n * 9.7)), n) })
    row(0.17, [-0.47, -0.235, 0, 0.235, 0.47], -0.22, -0.52, 0.2)
    row(0.4, [-0.36, -0.125, 0.11, 0.35], sea * 0.4, sea * 0.6, 0.12)
    row(0.63, [-0.26, -0.02, 0.22], sea * 0.68, sea * 0.84, 0.08)
    row(-0.07, [-0.66, 0.66], sea * 0.22, sea * 0.48, 0)
    row(-0.3, [-0.78, 0.8], sea * 0.5, sea * 0.72, 0)
    // the mound in the sea: pillows of new rock round where it lands
    const land = sUp.clone().cross(across).normalize(), wide = V().crossVectors(sUp, land).normalize()
    const onSea = (x, z, h = 0) => { const p = S.clone().addScaledVector(wide, x).addScaledVector(land, z); return (seaAt(p.clone().normalize()) ?? p.setLength(S.length())).addScaledVector(sUp, h) }
    for (let i = 0; i < 11; i++) {
      const a = (i + hash(i * 2.3) * 0.7) / 11 * Math.PI * 2, R = MOUND * (0.78 + hash(i * 4.1) * 0.3), sz = 0.085 + hash(i * 6.7) * 0.1
      k.add(stone(7600 + i * 9, sz * 1.35, sz * 0.72, sz, 0.16), standing(onSea(Math.sin(a) * R, Math.cos(a) * R, sz * 0.12 - 0.03), null, hash(i * 8.9) * 6.283), FRESH[i % FRESH.length], speckle(i * 5, 0.05))
    }
    this.rock = k.mesh(flatPaint({ roughness: 0.86 }))

    // its top: a skin that is still alight, brightest where the rope comes down on it
    const SEG = 14, RINGS = [[0, 0.13, 0.05], [0.42, 0.105, 0.3], [0.78, 0.045, 0.52], [1, -0.05, 0.62]]
    const reach = (a) => MOUND * (0.9 + 0.12 * Math.sin(a * 3 + 0.6) + 0.06 * Math.sin(a * 5 + 2.1))
    const Pm = [], uvm = [], flm = [], com = [], ixm = []
    for (let s = 0; s < SEG; s++) {
      const a = s / SEG * Math.PI * 2, R = reach(a)
      RINGS.forEach(([f, h, cold], r) => {
        const x = Math.sin(a) * R * f, z = Math.cos(a) * R * f, q = onSea(x, z, h + (r && r < 3 ? (hash(s * 5.3 + r * 2.9) - 0.5) * 0.03 : 0))
        Pm.push(q.x, q.y, q.z); uvm.push(r === 3 ? 0 : r === 2 ? 0.16 : 0.5, 0); flm.push(x, z); com.push(cold + (hash(s * 3.7 + r) - 0.5) * 0.1)
      })
      const m = RINGS.length, A = s * m, B = ((s + 1) % SEG) * m
      for (let r = 0; r < m - 1; r++) ixm.push(A + r, B + r, A + r + 1, B + r, B + r + 1, A + r + 1)
    }
    const mg = new THREE.BufferGeometry()
    mg.setAttribute('position', new THREE.Float32BufferAttribute(Pm, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(uvm, 2)); mg.setAttribute('aFlow', new THREE.Float32BufferAttribute(flm, 2)); mg.setAttribute('aCool', new THREE.Float32BufferAttribute(com, 1)); mg.setIndex(ixm)
    this.mound = new THREE.Mesh(mg, lava(0.05, 1.1, 3.1, 0.3))
    // the water round it, lit from below
    const Wp = [], amount = [], along = [], ix = [], ROUND = 22
    for (let s = 0; s < ROUND; s++) {
      const a = s / ROUND * Math.PI * 2, R = reach(a)
      ;[[0.5, 0], [1.03, 1], [1.03 + 1.15 / R, 0]].forEach(([f, am]) => { const q = onSea(Math.sin(a) * R * f, Math.cos(a) * R * f, 0.018); Wp.push(q.x, q.y, q.z); amount.push(am * 0.78); along.push(a * 2) })
      const A = s * 3, B = ((s + 1) % ROUND) * 3
      for (const r of [0, 1]) ix.push(A + r, B + r, A + r + 1, B + r, B + r + 1, A + r + 1)
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(Wp, 3)); wg.setAttribute('aAmount', new THREE.Float32BufferAttribute(amount, 1)); wg.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1)); wg.setIndex(ix)
    this.seaLight = new THREE.Mesh(wg, band('#ff7424', false)); this.seaLight.renderOrder = 3
    for (const o of [this.channel, this.stream, this.mound, this.seaLight]) { o.frustumCulled = false; o.raycast = () => {} }
    this.rock.raycast = () => {}
    // steam off it, the water spitting, and clots of rock that leave the rope on the way down
    this.steam = new Dots(240, V(0, 0, 0), 0.3, 0.05)
    this.spit = new Dots(90, V(0, 0, 0), 1, 0.3)
    this.fizz = new Dots(50, V(0, 0, 0), 0.8)
    this.group.add(this.rock, this.channel, this.stream, this.mound, this.seaLight, this.steam.points, this.spit.points, this.fizz.points)
    this._onSea = onSea
    // what stops him standing under it
    this.post = new THREE.Object3D(); this.post.position.copy(S); this.group.add(this.post)
    this.r = MOUND * 1.05
    this._steamT = 0; this._spitT = 0; this._fizzT = 0; this._clotT = 0
  }

  /** @param {boolean} o.on   he is near enough to see it: on Lava, or on the sea beside it */
  update(dt, { on, calm, camera, height }) {
    if (on && !calm) {
      const S = this.at, up = this.up, rnd = () => Math.random() - 0.5
      if ((this._steamT -= dt) < 0) {
        this._steamT = 0.035 + Math.random() * 0.04
        // (it comes off the water round the mound, not from under the rope, which it would hide)
        const a = Math.random() * 6.283, d = MOUND * (0.6 + Math.random() * 1.2), from = this._onSea(Math.sin(a) * d, Math.cos(a) * d, 0.05)
        const v = up.clone().multiplyScalar(0.7 + Math.random() * 0.75).addScaledVector(this.wind, 0.45 + Math.random() * 0.6).add(V(rnd(), rnd(), rnd()).multiplyScalar(0.22))
        this.steam.spawn(from, v, ['#f4efe9', '#e2dcd7', '#ffffff', '#ffe2cc'][Math.floor(Math.random() * 4)], 0.2 + Math.random() * 0.22, 2.6 + Math.random() * 2.0, 0, 0.3, 2.5)
      }
      // where it hits: rock thrown up and out, falling back
      if ((this._spitT -= dt) < 0) {
        this._spitT = 0.04 + Math.random() * 0.08
        const from = S.clone().addScaledVector(up, 0.12)
        const v = up.clone().multiplyScalar(1.3 + Math.random() * 1.9).addScaledVector(this.out, rnd() * 1.6).add(V(rnd(), rnd(), rnd()).multiplyScalar(1.5))
        this.spit.spawn(from, v, ['#ffd36a', '#ff9a2e', '#ff5a14', '#ffe9a8'][Math.floor(Math.random() * 4)], 0.04 + Math.random() * 0.05, 0.5 + Math.random() * 0.5, 7.5, 0.25, -0.35)
      }
      // a clot leaves the rope on its way down
      if ((this._clotT -= dt) < 0) {
        this._clotT = 0.12 + Math.random() * 0.3
        const t = 0.25 + Math.random() * 0.6, from = this.pathAt(t), v = this.out.clone().multiplyScalar(0.5 + rnd() * 0.5).addScaledVector(up, -2.2 * t).add(V(rnd(), rnd(), rnd()).multiplyScalar(0.5))
        this.spit.spawn(from, v, Math.random() < 0.5 ? '#ffb347' : '#ff7a1e', 0.045 + Math.random() * 0.045, 0.45 + Math.random() * 0.3, 7.5, 0.1, -0.2)
      }
      if ((this._fizzT -= dt) < 0) {
        this._fizzT = 0.05 + Math.random() * 0.07
        const a = Math.random() * 6.283, at = this._onSea(Math.sin(a) * MOUND * 1.1, Math.cos(a) * MOUND * 1.1, 0.02)
        this.fizz.spawn(at, up.clone().multiplyScalar(0.12 + Math.random() * 0.2), Math.random() < 0.3 ? '#ffd9b0' : '#ffffff', 0.03 + Math.random() * 0.035, 0.35 + Math.random() * 0.4, 0, 0, 0.8)
      }
    }
    this.steam.update(dt, camera, height); this.spit.update(dt, camera, height); this.fizz.update(dt, camera, height)
  }
}
