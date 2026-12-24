// Dolphins, leaping alongside the Pirate Ship now and then.
//
// Each is built by hand: a body lofted through a dolphin's own outline (beak, melon, the deep chest,
// the long taper to the tail), dark along the back and pale underneath, with its fins and flukes
// on it and all of it one mesh. It is bent each frame along its spine, so in a leap the whole animal
// arches over and the tail drives, and nothing is ever a stiff toy on a curve.
//
// A pod of two or three comes up beside the ship, in a lane of open water along her side, heading
// the way she points: out, over, in again, a ring on the water at each end (scene/Ripples.js), and
// again further on. Lives in the planet's own space: add `dolphins.group` to the planet group.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reflection } from './propKit.js'

const LENGTH = 1.5                   // beak to the notch of the flukes (Eric is 1.65 tall)
const RINGS = 34, ROUND = 16
const LEAP = { far: 2.7, high: 1.05, time: 1.25 }      // one leap: how far along, how high, how long
const AGAIN = [16, 34]               // seconds between pods
const NEAR = 0.55                    // how near Eric must be for a pod to bother (the cosine of the angle between him and the ship)

// the body's outline, tail to beak: [how far along 0..1, half height, half width, how far its middle is lifted]
const BODY = [
  [0.0, 0.016, 0.03, 0.0], [0.05, 0.03, 0.02, 0.0], [0.14, 0.052, 0.027, 0.002], [0.26, 0.094, 0.062, 0.006], [0.38, 0.136, 0.105, 0.008],
  [0.5, 0.162, 0.138, 0.006], [0.6, 0.168, 0.15, 0.002], [0.7, 0.158, 0.145, 0.0], [0.78, 0.14, 0.128, 0.004], [0.84, 0.118, 0.106, 0.012],
  [0.885, 0.09, 0.084, 0.012], [0.915, 0.056, 0.058, -0.004], [0.94, 0.036, 0.042, -0.016], [0.975, 0.027, 0.033, -0.02], [0.995, 0.014, 0.018, -0.02], [1.0, 0.004, 0.005, -0.02],
]
const BACK = new THREE.Color(0x35547a), FLANK = new THREE.Color(0x7699b8), BELLY = new THREE.Color(0xeef4f8), FIN = new THREE.Color(0x2e4768)

function outline(s) {
  let i = 1
  while (i < BODY.length - 1 && BODY[i][0] < s) i++
  const a = BODY[i - 1], b = BODY[i], p = BODY[Math.max(0, i - 2)], n = BODY[Math.min(BODY.length - 1, i + 1)]
  const t = (s - a[0]) / (b[0] - a[0] || 1)
  // a smooth curve through the points (Catmull-Rom on each of the three numbers)
  const cr = (k) => {
    const m0 = (b[k] - p[k]) / ((b[0] - p[0]) || 1) * (b[0] - a[0]), m1 = (n[k] - a[k]) / ((n[0] - a[0]) || 1) * (b[0] - a[0])
    const t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1
  }
  return [Math.max(0.003, cr(1)), Math.max(0.003, cr(2)), cr(3)]
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** A fin cut from a flat outline, thick in the middle and thin at its edge, all one colour. */
function fin(points, thick, colour) {
  const sh = new THREE.Shape()
  points.forEach((p, i) => {
    if (!i) sh.moveTo(p[0], p[1])
    else if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3])
    else sh.lineTo(p[0], p[1])
  })
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick * 0.3, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: thick * 0.55, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -thick * 0.15)
  const n = g.attributes.position.count, col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) colour.toArray(col, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}

let _geo = null
function dolphinGeometry() {
  if (_geo) return _geo
  // the body: rings of points from the tail to the beak
  const pos = [], col = [], idx = []
  const c = new THREE.Color()
  for (let i = 0; i <= RINGS; i++) {
    // more rings where the shape changes fastest: at the head and at the tail
    const u = i / RINGS, s = u < 0.5 ? 0.5 * Math.pow(u * 2, 1.25) : 1 - 0.5 * Math.pow((1 - u) * 2, 1.35)
    const [h, w, lift] = outline(s)
    for (let j = 0; j < ROUND; j++) {
      const a = j / ROUND * Math.PI * 2, top = Math.cos(a), side = Math.sin(a)
      // flatter underneath than on top, and a little squarer at the shoulder than an ellipse
      const y = top > 0 ? h * top : h * top * 0.9
      const x = w * side * (1 + 0.06 * (1 - top * top))
      pos.push(x, y + lift * LENGTH, (s - 0.5) * LENGTH)
      // dark cape over the back, a paler flank, a white belly; the cape dips lower behind the fin
      const cape = 0.08 + 0.16 * Math.sin(s * 7.0)
      c.copy(BELLY).lerp(FLANK, smooth(-0.5, -0.08, top)).lerp(BACK, smooth(cape - 0.08, cape + 0.42, top))
      col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) {
    const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND, d = a + ROUND, e = b + ROUND
    idx.push(a, d, b, b, d, e)
  }
  const body = new THREE.BufferGeometry()
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  body.setIndex(idx)
  body.computeVertexNormals()
  const parts = [body.toNonIndexed()]

  const at = (s) => { const [h, w, lift] = outline(s); return { h, w, y: lift * LENGTH, z: (s - 0.5) * LENGTH } }
  // the dorsal fin: tall, swept back, hollow along its trailing edge. Drawn in (z, y), then stood on the back.
  const d = at(0.53)
  const dorsal = fin([[0.15, 0], [0.06, 0.15, -0.115, 0.205], [-0.135, 0.212, -0.14, 0.19], [-0.055, 0.1, -0.085, 0]], 0.028, FIN)
  dorsal.rotateY(-Math.PI / 2).translate(0, d.y + d.h - 0.012, d.z)
  parts.push(dorsal)
  // the flukes: two swept lobes with a notch between, flat on the water. Drawn in (x, z).
  const t = at(0.02)
  const flukes = fin([[0, 0.085], [0.09, 0.07, 0.235, -0.115], [0.245, -0.13, 0.225, -0.135], [0.1, -0.055, 0, -0.035], [-0.1, -0.055, -0.225, -0.135], [-0.245, -0.13, -0.235, -0.115], [-0.09, 0.07, 0, 0.085]], 0.024, FIN)
  flukes.rotateX(Math.PI / 2).translate(0, t.y, t.z + 0.02)
  parts.push(flukes)
  // the flippers: one each side, low on the chest, trailing back and down
  const f = at(0.74)
  for (const sgn of [-1, 1]) {
    const flipper = fin([[0, 0.04], [0.08, 0.045, 0.19, -0.06], [0.198, -0.082, 0.176, -0.086], [0.07, -0.05, 0, -0.036]], 0.018, FIN)
    flipper.rotateX(Math.PI / 2)                    // flat: x out to the side, z fore and aft
    if (sgn < 0) flipper.scale(-1, 1, 1)
    flipper.rotateZ(-0.62 * sgn).rotateY(-0.5 * sgn)
    flipper.translate(sgn * f.w * 0.86, f.y - f.h * 0.52, f.z)
    if (sgn < 0) { const ix = flipper.attributes.position; for (let i = 0; i < ix.count; i += 3) { for (const a of [flipper.attributes.position, flipper.attributes.normal, flipper.attributes.color]) { const v = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, ...v) } } }
    parts.push(flipper)
  }
  // the eyes: small, dark and wet, just behind the corner of the mouth
  const e = at(0.868)
  for (const sgn of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.0135, 10, 8).toNonIndexed()
    eye.deleteAttribute('uv')
    const n = eye.attributes.position.count, cc = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cc.set([0.03, 0.035, 0.045], i * 3)
    eye.setAttribute('color', new THREE.BufferAttribute(cc, 3))
    eye.translate(sgn * e.w * 0.9, e.y + e.h * 0.12, e.z)
    parts.push(eye)
  }
  for (const p of parts) if (p.index) p.toNonIndexed()
  _geo = mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)))
  return _geo
}

const SPINE = 40
export class Dolphin {
  constructor() {
    const base = dolphinGeometry()
    this.geometry = base.clone()
    this._p0 = base.attributes.position.array
    this._n0 = base.attributes.normal.array
    this.mesh = new THREE.Mesh(this.geometry, Dolphin.material())
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false            // it is bent each frame: its box would be a guess
    this.mesh.raycast = () => {}
    this.group = new THREE.Group()
    this.group.add(this.mesh)
    this._sy = new Float32Array(SPINE + 1); this._sz = new Float32Array(SPINE + 1); this._sa = new Float32Array(SPINE + 1)
    this._t = 0
    this.pose(0, 0)
  }

  static material() {
    return (Dolphin._mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0, envMap: reflection(), envMapIntensity: 0.5 }))
  }

  /**
   * Bend it. `arch`: how far the whole body curves, in radians from tail to beak (positive: back up,
   * head and tail down, as over the top of a leap). `tail`: -1..1, where the tail is in its beat.
   */
  pose(arch, tail) {
    const sy = this._sy, sz = this._sz, sa = this._sa, half = LENGTH / 2, step = LENGTH / SPINE
    // the spine: start at its middle and walk out both ways, turning as it goes
    const mid = SPINE / 2
    const angle = (k) => {
      const s = k / SPINE                                         // 0 tail .. 1 beak
      return -arch * (s - 0.5) + tail * 0.5 * Math.pow(Math.max(0, 0.62 - s) / 0.62, 1.7) - tail * 0.06 * smooth(0.7, 1, s)
    }
    sy[mid] = 0; sz[mid] = 0; sa[mid] = angle(mid)
    for (let k = mid + 1; k <= SPINE; k++) { const a = angle(k - 0.5); sa[k] = angle(k); sz[k] = sz[k - 1] + Math.cos(a) * step; sy[k] = sy[k - 1] + Math.sin(a) * step }
    for (let k = mid - 1; k >= 0; k--) { const a = angle(k + 0.5); sa[k] = angle(k); sz[k] = sz[k + 1] - Math.cos(a) * step; sy[k] = sy[k + 1] - Math.sin(a) * step }
    const p0 = this._p0, n0 = this._n0, p = this.geometry.attributes.position.array, n = this.geometry.attributes.normal.array
    for (let i = 0; i < p0.length; i += 3) {
      const f = Math.min(SPINE - 0.0001, Math.max(0, (p0[i + 2] + half) / step)), k = Math.floor(f), t = f - k
      const a = sa[k] + (sa[k + 1] - sa[k]) * t, ca = Math.cos(a), sn = Math.sin(a)
      const y = p0[i + 1]
      p[i] = p0[i]
      p[i + 1] = sy[k] + (sy[k + 1] - sy[k]) * t + y * ca
      p[i + 2] = sz[k] + (sz[k + 1] - sz[k]) * t - y * sn
      n[i] = n0[i]
      n[i + 1] = n0[i + 1] * ca + n0[i + 2] * sn
      n[i + 2] = -n0[i + 1] * sn + n0[i + 2] * ca
    }
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.normal.needsUpdate = true
  }

  /** Swimming on the spot (for the prop viewer). */
  swim(dt) { this._t += dt; this.pose(0.12 * Math.sin(this._t * 1.1), Math.sin(this._t * 5)) }
}

const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion()
const X_AXIS = new THREE.Vector3(1, 0, 0)

export class Dolphins {
  /** @param {import('./Ripples.js').Ripples} ripples */
  constructor(ripples) {
    this.ripples = ripples
    this.group = new THREE.Group()
    this.group.name = 'dolphins'
    this.pod = [0, 1, 2].map(() => {
      const d = new Dolphin()
      d.group.visible = false
      this.group.add(d.group)
      return { d, on: false, t: 0, wait: 0, lane: null, z0: 0, off: 0, leaps: 0, phase: Math.random() * 6, wet: [false, false] }
    })
    // spray: a few drops thrown up where one leaves the water and where it goes back in
    this._drops = { n: 0, max: 90, pos: new Float32Array(90 * 3), vel: new Float32Array(90 * 3), age: new Float32Array(90), up: new Float32Array(90 * 3) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this._drops.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setDrawRange(0, 0)
    this._spray = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf4fbff, size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false }))
    this._spray.frustumCulled = false
    this._spray.raycast = () => {}
    this.group.add(this._spray)
    this.lanes = []
    this.wait = 9
    this.onSplash = null             // (world point, loud): for the sound
    this.ready = false
  }

  /**
   * Find the water beside the ship.
   * @param {import('./PirateShip.js').PirateShip} ship
   * @param {(dir: THREE.Vector3) => number|null} seaRadius
   * @param {(dir: THREE.Vector3, room: number) => boolean} openSea
   */
  read(ship, seaRadius, openSea) {
    this.ship = ship
    this.seaRadius = seaRadius
    this.lanes.length = 0
    const long = ship.half.length
    for (const side of [1, -1]) {
      for (const off of [ship.half.beam + 2.4, ship.half.beam + 1.7, ship.half.beam + 3.2]) {
        // a run of open water along her side, as long as two leaps and the gap between them
        let from = null, to = null
        for (let z = -long * 1.5; z <= long * 1.7; z += 0.4) {
          const open = openSea(this._dir(z, side * off, _c), 0.7)
          if (open) { if (from === null) from = z; to = z } else if (from !== null && to - from >= LEAP.far + 0.6) break; else from = to = null
        }
        if (from !== null && to - from >= LEAP.far + 0.6) { this.lanes.push({ side, off: side * off, from, to }); break }
      }
    }
    this.ready = this.lanes.length > 0
    return this.ready
  }

  /** A direction from the planet's centre: `z` along her keel from her middle, `x` across. */
  _dir(z, x, out) {
    const s = this.ship
    return out.copy(s.centre).addScaledVector(s.keel, z).addScaledVector(s.across, x).normalize()
  }

  /** A pod comes up, now. */
  leap(count = 2 + (Math.random() < 0.45 ? 1 : 0), lane = this.lanes[Math.floor(Math.random() * this.lanes.length)], from = null) {
    if (!this.ready) return false
    const twice = lane.to - lane.from >= LEAP.far * 2 + 1.2
    const start = from ?? lane.from + Math.random() * Math.max(0, lane.to - lane.from - (twice ? LEAP.far * 2 + 0.9 : LEAP.far))
    this.pod.forEach((p, i) => {
      if (i >= count) return
      p.on = true; p.lane = lane; p.t = -(i * 0.34 + Math.random() * 0.12)
      p.z0 = start + i * -0.55 + (Math.random() - 0.5) * 0.2
      p.off = lane.off + Math.sign(lane.off) * (i === 1 ? 0.62 : i === 2 ? -0.5 : 0)
      p.leaps = twice ? 2 : 1
      p.scale = 0.86 + Math.random() * 0.22
      p.wet = [false, false]
    })
    return true
  }

  /**
   * @param {number} dt
   * @param {boolean} calm  reduced motion: they stay under
   * @param {THREE.Vector3} here  where Eric is: a unit vector in the planet's own space
   */
  update(dt, calm, here) {
    if (!this.ready) return
    if (!calm && (this.wait -= dt) <= 0 && !this.pod.some(p => p.on)) {
      this.wait = AGAIN[0] + Math.random() * (AGAIN[1] - AGAIN[0])
      if (here.dot(_c.copy(this.ship.centre).normalize()) > NEAR) this.leap()
    }
    for (const p of this.pod) {
      if (!p.on) continue
      p.t += dt
      const d = p.d
      if (p.t < 0) { d.group.visible = false; continue }
      const T = LEAP.time, u = p.t / T
      if (u >= 1) {
        if (--p.leaps > 0) { p.t = -0.42; p.z0 += LEAP.far + 0.75; p.wet = [false, false] } else { p.on = false; d.group.visible = false }
        continue
      }
      // out a little before the water and in a little after it, so it is never seen to appear
      const v = -0.1 + u * 1.2, h = 4 * LEAP.high * v * (1 - v), z = p.z0 + LEAP.far * v
      const dir = this._dir(z, p.off, _c)
      const sea = this.seaRadius(dir)
      if (sea === null) { d.group.visible = false; continue }
      d.group.visible = true
      // its own frame here: up is away from the planet, forward is along the ship's keel
      _u.copy(dir)
      _f.copy(this.ship.keel).addScaledVector(_u, -this.ship.keel.dot(_u)).normalize()
      _s.crossVectors(_u, _f)
      const climb = Math.atan2(4 * LEAP.high * (1 - 2 * v), LEAP.far)
      d.group.position.copy(dir).multiplyScalar(sea + h - 0.02)
      d.group.quaternion.setFromRotationMatrix(_m.makeBasis(_s, _u, _f)).multiply(_q.setFromAxisAngle(X_AXIS, -climb))
      d.group.scale.setScalar(p.scale)
      d.pose(0.62 * (1 - Math.abs(1 - 2 * v) * 0.35), Math.sin(p.phase + p.t * 15) * (0.45 + 0.55 * Math.abs(1 - 2 * v)))
      // a ring and a little spray where it breaks the water, going up and coming down
      if (!p.wet[0] && v > 0.02) { p.wet[0] = true; this._splash(dir, sea, 0.8) }
      if (!p.wet[1] && v > 0.97) { p.wet[1] = true; this._splash(dir, sea, 1.25) }
    }
    this._stepDrops(dt)
  }

  _splash(dir, sea, size) {
    _c.copy(dir).multiplyScalar(sea)
    this.ripples?.spawn(_c, dir, 1.5 * size, 1.5, 0.95)
    this.ripples?.spawn(_c, dir, 2.4 * size, 2.0, 0.5)
    const D = this._drops, n = Math.round(11 * size)
    for (let i = 0; i < n && D.n < D.max; i++) {
      const k = D.n++, j = k * 3, a = Math.random() * 6.283, out = 0.5 + Math.random() * 1.1
      _s.crossVectors(dir, this.ship.keel).normalize(); _f.crossVectors(_s, dir)
      D.pos[j] = _c.x; D.pos[j + 1] = _c.y; D.pos[j + 2] = _c.z
      const vx = _s.x * Math.cos(a) * out + _f.x * Math.sin(a) * out + dir.x * (1.6 + Math.random() * 1.6)
      const vy = _s.y * Math.cos(a) * out + _f.y * Math.sin(a) * out + dir.y * (1.6 + Math.random() * 1.6)
      const vz = _s.z * Math.cos(a) * out + _f.z * Math.sin(a) * out + dir.z * (1.6 + Math.random() * 1.6)
      D.vel[j] = vx; D.vel[j + 1] = vy; D.vel[j + 2] = vz
      D.up[j] = dir.x; D.up[j + 1] = dir.y; D.up[j + 2] = dir.z
      D.age[k] = 0
    }
    this.onSplash?.(this.group.localToWorld(_c.clone()), size > 1)
  }

  _stepDrops(dt) {
    const D = this._drops
    if (!D.n && !this._spray.geometry.drawRange.count) return
    for (let k = 0; k < D.n; k++) {
      const j = k * 3
      D.age[k] += dt
      if (D.age[k] > 0.75) {
        const l = --D.n, m = l * 3
        for (const a of [D.pos, D.vel, D.up]) { a[j] = a[m]; a[j + 1] = a[m + 1]; a[j + 2] = a[m + 2] }
        D.age[k] = D.age[l]; k--
        continue
      }
      for (let c = 0; c < 3; c++) { D.vel[j + c] -= D.up[j + c] * 6.5 * dt; D.pos[j + c] += D.vel[j + c] * dt }
    }
    this._spray.geometry.setDrawRange(0, D.n)
    this._spray.geometry.attributes.position.needsUpdate = true
  }
}
