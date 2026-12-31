// Mountain's goat (Eric, 30 Dec 2026: "mountain goat lets do that hahahah please that would be awesome").
// White, shaggy, black horns, a beard. It stands on a crag above the trail and watches him come up; when he is
// nearly under it, it bleats and goes on up the slope in a few bounds to the next crag, always a little ahead of
// him, until it is standing just under the summit. When he has left the island it goes back down to the first.
//
// Built here after the real animal (Oreamnos americanus; Eric, 30 Dec 2026: it "can be optimized many times"):
// heavy in front, with a hump over the shoulders higher than its rump and a back that falls away behind it; a
// short thick neck that carries the long narrow face low; a coat that hangs in locks along its belly, down its
// throat and in "pantaloons" to its knees, with a crest of longer hair down its spine; slim black horns that rise
// and lean back; a beard; short strong legs on big black cloven hooves. Nothing of it has bones; the parts turn
// about their joints: a neck and head, four legs with a knee (a hock behind) each, a tail. Everything is in the planet's space; a perch is a point on the slope and the way out
// from the mountain there.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, stone } from './lowpoly.js'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.exp(-dt * k))
const rnd = (a, b) => a + Math.random() * (b - a)
const COAT = ['#f4f1e8', '#ebe7db', '#fbf9f3', '#e6e1d4'], UNDER = ['#d9d3c4', '#cfc8b8', '#e0dacc'], HORN = ['#2b2a2e', '#39373c'], HOOF = '#2f2c2b', DARK = '#241f22'

/** Skin over rings of points (each the same count). `cap`: close its two ends. */
function loft(k, rings, colour, cap = true) {
  const tone = (i, j) => typeof colour === 'function' ? colour(i, j) : colour
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], n = a.length; for (let j = 0; j < n; j++) k.quad(a[j], a[(j + 1) % n], b[(j + 1) % n], b[j], tone(i, j)) }
  if (!cap) return
  for (const [ring, flip, i] of [[rings[0], true, 0], [rings[rings.length - 1], false, rings.length - 1]]) {
    const c = ring.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / ring.length)
    for (let j = 0; j < ring.length; j++) flip ? k.tri(c, ring[(j + 1) % ring.length], ring[j], tone(i, j)) : k.tri(c, ring[j], ring[(j + 1) % ring.length], tone(i, j))
  }
}
/**
 * A ring across the body at `z`: middle height `y`, half as wide as `w`, half as tall as `h`. Not a plain oval:
 * it narrows to a ridge along the spine and is fullest low on the flank, as a coat hangs.
 */
const hoop = (z, y, w, h, seed = 0, n = 12, ridge = 0.38) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2 + Math.PI / n, c = Math.cos(a), sn = Math.sin(a)
  const wide = sn > 0 ? 1 - ridge * sn * sn : 1 + 0.1 * Math.sin(-sn * Math.PI)
  return V(c * w * wide, y + sn * h, z + (hash(seed + i * 1.3) - 0.5) * 0.016)
})
const coat = (seed) => (i, j) => COAT[Math.floor(hash(seed + i * 5.3 + j * 2.9) * COAT.length)]
const under = (seed) => UNDER[Math.floor(hash(seed * 3.7) * UNDER.length)]
/** A lock of hair: from an edge `a` to `b` down to a point. */
const lock = (k, a, b, tip, seed = 0) => k.tri(a, b, tip, hash(seed * 1.9) < 0.45 ? under(seed) : COAT[Math.floor(hash(seed) * COAT.length)])
/** A fringe hung from a line of points: one lock between each two, `drop` long and thrown `out` a little. */
function fringe(k, pts, drop, out = V(), seed = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], r = hash(seed + i * 4.3), r2 = hash(seed * 1.7 + i * 9.1)
    // each lock a little wider than its share, so they lap; no two the same length or hang
    const a1 = a.clone().lerp(b, -0.25 * r2), b1 = b.clone().lerp(a, -0.25 * (1 - r2))
    lock(k, a1, b1, a.clone().lerp(b, 0.15 + 0.7 * r2).add(V(0, -drop * (0.45 + 1.0 * r * r), 0)).addScaledVector(out, 0.5 + r), seed + i)
  }
}

export class Goat {
  /**
   * @param {object} o
   * @param {{ at: THREE.Vector3, out: THREE.Vector3 }[]} o.perches    where it stands, lowest first: a point on the slope and the way out from the mountain there (planet space)
   * @param {THREE.Vector3[][]} o.ways     for each perch but the last: the spots it lands on between that perch and the next
   * @param {number} [o.size]
   */
  constructor({ perches, ways, size = 1 }) {
    this.group = new THREE.Group(); this.group.name = 'mountain:goat'
    this.size = size
    this.paint = flatPaint({ roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide })          // (its locks are single leaves; shadows from its far side only, or its own coat stripes it)
    // the crags: a slab jutting level out of the slope at each perch, on two smaller stones
    const rock = new Kit()
    this.perches = perches.map(({ at, out }, i) => {
      const up = at.clone().normalize(), o = out.clone().addScaledVector(up, -out.dot(up)).normalize(), side = V().crossVectors(up, o)
      const m = new THREE.Matrix4().makeBasis(side, up, o).setPosition(at.clone().addScaledVector(up, 0.16).addScaledVector(o, 0.1))
      const put = (g, x, y, z, ry, colour) => { g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry))); g.applyMatrix4(m); rock.add(g, null, colour, (c, _x, _y, _z, f) => c.offsetHSL(0, 0, (hash(f * 1.7 + i) - 0.5) * 0.06)) }
      put(stone(300 + i * 7, 0.62, 0.36, 0.5, 0.14), 0, -0.19, 0.05, i * 1.3, ['#8d8f95', '#a19e99', '#84858b'][i % 3])
      put(stone(320 + i * 7, 0.34, 0.3, 0.3, 0.16), -0.36, -0.34, 0.2, i * 2.1, '#7e7b80')
      put(stone(340 + i * 7, 0.28, 0.26, 0.26, 0.16), 0.38, -0.36, 0.12, i * 0.7, '#96928c')
      // where its feet are, and which way it stands: across the slope, its flank to the valley
      const stand = at.clone().addScaledVector(up, 0.16 - 0.012).addScaledVector(o, 0.14)
      return { at: stand, up, out: o, side }
    })
    this.crags = rock.mesh(flatPaint({ roughness: 0.95 }))
    this.group.add(this.crags)
    this.ways = ways

    this._build()
    this.i = 0                                  // the perch it is on (or is leaving)
    this.state = 'stand'; this.t = 0; this.wait = rnd(2, 5)
    this.pos = this.perches[0].at.clone(); this.yaw = 0
    this.look = 0; this.nod = 0; this.graze = 0; this.crouch = 0; this.air = 0; this.pitch = 0
    this.events = []
    this._hop = null; this._gone = 0
    this._facing = this.perches[0].side.clone()
    this._place()
    this.lit = [this.crags, this.root]
  }

  _build() {
    const paint = this.paint, part = (k, shadow = true) => k.mesh(paint, shadow)
    const root = this.root = new THREE.Group()                 // its feet on the ground at 0, +z to its nose
    const body = this.body = new THREE.Group(); root.add(body)
    // the trunk, tail to breast: the rump, the long belly, the hump of the shoulders (its highest point), the chest
    const k = new Kit()
    const spine = [[-0.55, 0.71, 0.06, 0.09], [-0.47, 0.7, 0.165, 0.19], [-0.3, 0.685, 0.215, 0.235], [-0.08, 0.69, 0.225, 0.25], [0.12, 0.73, 0.235, 0.295], [0.28, 0.765, 0.22, 0.315], [0.4, 0.765, 0.175, 0.275], [0.49, 0.75, 0.1, 0.18]]
    // (drawn through those shapes in twice as many rings, so its side is round and not slabs)
    const at = (u) => { const i = Math.min(spine.length - 2, Math.floor(u)), f = u - i, p0 = spine[Math.max(0, i - 1)], p1 = spine[i], p2 = spine[i + 1], p3 = spine[Math.min(spine.length - 1, i + 2)]; return p1.map((v, c) => 0.5 * (2 * v + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * v + 4 * p2[c] - p3[c]) * f * f + (3 * v - p0[c] - 3 * p2[c] + p3[c]) * f * f * f)) }
    const fine = []; for (let u = 0; u <= spine.length - 1 + 1e-6; u += 0.5) fine.push(at(u))
    const rings = fine.map(([z, y, w, h], i) => hoop(z, y, w, h, i * 11))
    loft(k, rings, (i, j) => (j >= 7 && j <= 10 ? under(i * 7 + j) : coat(1)(i, j)))                // (its underside is in its own shade)
    // the coat's hem: locks hanging along each flank, longest under the chest
    for (const side of [-1, 1]) {
      const line = []
      for (let z = -0.44; z <= 0.461; z += 0.06) {
        const f = (z + 0.44) / 0.9, i = Math.min(spine.length - 2, spine.findIndex(r => r[0] > z) - 1), a = spine[Math.max(0, i)], b = spine[Math.max(0, i) + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1)
        const y = a[1] + (b[1] - a[1]) * u, w = a[2] + (b[2] - a[2]) * u, h = a[3] + (b[3] - a[3]) * u
        line.push(V(side * w * 0.96, y - h * 0.62, z).add(V(0, 0, 0)).setY(y - h * 0.62 - 0.01 * f))
      }
      fringe(k, line, 0.13, V(side * 0.012, 0, 0), side * 17)
      fringe(k, line.map(p => p.clone().add(V(-side * 0.05, -0.05, 0.03))), 0.1, V(side * 0.006, 0, 0), side * 31)
    }
    // the crest down its spine: a ragged ridge of longer hair, tallest on the hump
    for (let z = -0.2; z < 0.44; z += 0.05) {
      const i = Math.max(0, spine.findIndex(r => r[0] > z) - 1), a = spine[i], b = spine[i + 1], u = clamp((z - a[0]) / (b[0] - a[0]), 0, 1)
      const top = a[1] + a[3] + (b[1] + b[3] - a[1] - a[3]) * u - 0.014, tall = (0.012 + 0.03 * sstep(-0.1, 0.3, z)) * (0.6 + 0.8 * hash(z * 31))
      const z0 = z + 0.02 * (hash(z * 13) - 0.5)
      for (const sd of [-1, 1]) k.tri(V(sd * 0.045, top - 0.012, z0 - 0.035), V(sd * 0.045, top - 0.012, z0 + 0.05), V(0, top + tall, z0 - 0.05), COAT[Math.floor(hash(z * 9 + sd) * 3)])
    }
    // the ruff on its breast
    fringe(k, [V(-0.1, 0.66, 0.5), V(-0.035, 0.63, 0.53), V(0.035, 0.63, 0.53), V(0.1, 0.66, 0.5)], 0.14, V(0, 0, 0.02), 51)
    body.add(part(k))
    // the tail: a short tuft of three locks, turned up
    const tk = new Kit()
    for (const [x, r] of [[-0.03, 0], [0, 1], [0.03, 2]]) { tk.tri(V(x - 0.03, 0, 0), V(x + 0.03, 0, 0), V(x * 1.4, 0.015 - 0.01 * r, -0.16), COAT[r]); tk.tri(V(x + 0.03, 0, 0), V(x, -0.045, -0.015), V(x * 1.4, 0.015 - 0.01 * r, -0.16), under(r)); tk.tri(V(x, -0.045, -0.015), V(x - 0.03, 0, 0), V(x * 1.4, 0.015 - 0.01 * r, -0.16), COAT[3]) }
    this.tail = part(tk, false); this.tail.position.set(0, 0.79, -0.53); this.tail.rotation.x = -0.9
    body.add(this.tail)

    // the neck and head, turning at the base of the neck: short and thick, hung with hair down the throat
    const neck = this.neck = new THREE.Group(); neck.position.set(0, 0.84, 0.4); body.add(neck)
    const n = new Kit()
    const ring = (c, w, h, tiltX, seed, cnt = 10) => { const r = hoop(0, 0, w, h, seed, cnt, 0.3); const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), tiltX); return r.map(p => p.applyQuaternion(q).add(c)) }
    loft(n, [ring(V(0, -0.01, -0.04), 0.15, 0.225, -0.45, 21), ring(V(0, 0.07, 0.1), 0.125, 0.18, -0.8, 22), ring(V(0, 0.15, 0.2), 0.1, 0.135, -0.85, 23), ring(V(0, 0.19, 0.27), 0.085, 0.105, -0.7, 24)], coat(2), false)
    fringe(n, [V(-0.07, -0.11, 0.13), V(0, -0.13, 0.16), V(0.07, -0.11, 0.13)], 0.12, V(0, 0, 0.02), 61)                  // the throat
    fringe(n, [V(-0.06, 0.0, 0.24), V(0, -0.02, 0.265), V(0.06, 0.0, 0.24)], 0.09, V(0, 0, 0.015), 67)
    neck.add(part(n))
    const head = this.head = new THREE.Group(); head.position.set(0, 0.2, 0.27); neck.add(head)
    const h = new Kit()
    // the skull: broad between the eyes, then a long face narrowing to the muzzle
    const face = [[-0.1, 0.005, 0.066, 0.075], [-0.02, 0.022, 0.097, 0.104], [0.08, 0.008, 0.09, 0.094], [0.18, -0.026, 0.068, 0.074], [0.27, -0.056, 0.054, 0.056], [0.325, -0.07, 0.044, 0.042]]
    loft(h, face.map(([z, y, w, hh], i) => hoop(z, y, w, hh, 40 + i, 8, 0.22)), coat(3))
    // the nose: a black pad over the end of the muzzle, a nostril each side; the dark line of its mouth
    loft(h, [[0.318, -0.052, 0.036, 0.022], [0.336, -0.06, 0.034, 0.026], [0.346, -0.07, 0.022, 0.016]].map(([z, y, w, hh], i) => hoop(z, y, w, hh, 70 + i, 6, 0)), DARK)
    h.box(0.05, 0.008, 0.07, 0, -0.103, 0.3, '#6b5d58', undefined, 0.2)
    for (const sd of [-1, 1]) {
      // an eye: dark, set at the side of the head under a lid of coat, a point of light in it
      h.add(new THREE.IcosahedronGeometry(0.018, 1), M(sd * 0.084, 0.036, 0.085, 1, 1, 1), '#17151a')
      h.add(new THREE.IcosahedronGeometry(0.005, 0), M(sd * 0.096, 0.044, 0.093), '#f6f3ea')
      h.tri(V(sd * 0.078, 0.066, 0.05), V(sd * 0.102, 0.052, 0.085), V(sd * 0.08, 0.062, 0.122), COAT[1])                        // (its lid)
      // an ear: a pointed leaf, out to the side and a little back, cupped, pink inside
      const root = V(sd * 0.078, 0.05, -0.02), tipE = V(sd * 0.2, 0.075, -0.075), fore = V(sd * 0.115, 0.082, -0.005), aft = V(sd * 0.11, 0.03, -0.06)
      h.tri(root, fore, tipE, COAT[0]); h.tri(root, tipE, aft, COAT[3]); h.tri(fore, aft, tipE, '#d8b3a4'); h.tri(root, aft, fore, '#c9a092')
      // a horn: slim and black, ringed at its base, rising and leaning back to a point
      const pts = [V(sd * 0.04, 0.09, 0.0), V(sd * 0.046, 0.165, 0.0), V(sd * 0.053, 0.235, -0.018), V(sd * 0.061, 0.295, -0.05), V(sd * 0.068, 0.34, -0.095), V(sd * 0.073, 0.365, -0.14)], rad = [0.029, 0.025, 0.02, 0.014, 0.008, 0.002]
      for (let i = 0; i < pts.length - 1; i++) h.add(new THREE.CylinderGeometry(rad[i + 1], rad[i], pts[i].distanceTo(pts[i + 1]) * 1.04, 6), new THREE.Matrix4().compose(pts[i].clone().add(pts[i + 1]).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), pts[i + 1].clone().sub(pts[i]).normalize()), V(1, 1, 1)), HORN[i % 2])
      h.add(new THREE.CylinderGeometry(0.031, 0.034, 0.02, 6), M(sd * 0.04, 0.09, 0.0), HORN[1])
      // the cheek's hair
      fringe(h, [V(sd * 0.085, -0.045, -0.04), V(sd * 0.09, -0.06, 0.03), V(sd * 0.075, -0.075, 0.1)], 0.07, V(sd * 0.01, 0, 0), 81 + sd)
    }
    // the beard: three long locks under the chin
    for (const [x, z, long, sd] of [[0, 0.2, 0.2, 0], [-0.03, 0.15, 0.16, 1], [0.03, 0.15, 0.16, 2]]) {
      const top = [V(x - 0.035, -0.09, z + 0.045), V(x + 0.035, -0.09, z + 0.045), V(x + 0.03, -0.085, z - 0.05), V(x - 0.03, -0.085, z - 0.05)], tip = V(x * 1.3, -0.09 - long, z - 0.02)
      for (let i = 0; i < 4; i++) h.tri(top[i], tip, top[(i + 1) % 4], i % 2 ? under(sd + i) : COAT[(i + sd) % 4])
    }
    head.add(part(h))

    // the legs: short and strong; the coat hangs to the knee in pantaloons, the cannon bone below it is bare, and
    // it stands on a big black cloven hoof with two dew claws behind it. Behind, the joint is a hock: it bends back.
    this.legs = []
    for (const [x, z, front] of [[-0.135, 0.27, 1], [0.135, 0.27, 1], [-0.135, -0.35, 0], [0.135, -0.35, 0]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.56, z); body.add(hip)
      const back = front ? 0.01 : -0.055                                                      // where the joint is, fore and aft of the hip
      const up = new Kit(), seed = x * 9 + z * 5
      const hoopLeg = (y, w, d, zc) => Array.from({ length: 8 }, (_, j) => { const a = j / 8 * Math.PI * 2 + 0.39; return V(Math.cos(a) * w, y, zc + Math.sin(a) * d) })
      const thigh = [hoopLeg(0.12, 0.115, front ? 0.15 : 0.19, front ? 0.01 : 0.03), hoopLeg(-0.02, 0.108, front ? 0.128 : 0.16, back * 0.2), hoopLeg(-0.13, 0.09, front ? 0.1 : 0.115, back * 0.6), hoopLeg(-0.21, 0.07, front ? 0.076 : 0.08, back * 0.9), hoopLeg(-0.262, 0.055, 0.06, back)]
      loft(up, thigh, coat(seed + 3), false)
      fringe(up, [...thigh[4], thigh[4][0]].map(p => V(p.x * 1.15, p.y + 0.02, back + (p.z - back) * 1.15)), 0.09, V(), seed + 40)   // the hem of the pantaloons
      fringe(up, [...thigh[3], thigh[3][0]].map(p => V(p.x * 1.05, p.y, back * 0.9 + (p.z - back * 0.9) * 1.05)), 0.075, V(), seed + 60)
      fringe(up, [...thigh[2], thigh[2][0]].map(p => V(p.x * 1.03, p.y, p.z * 1.03)), 0.07, V(), seed + 70)
      hip.add(part(up))
      const knee = new THREE.Group(); knee.position.set(0, -0.27, back); hip.add(knee)
      const lo = new Kit(), fwd = -back                                                         // (the cannon bone leans back under the hip)
      loft(lo, [hoopLeg(0.02, 0.043, 0.047, 0), hoopLeg(-0.1, 0.034, 0.036, fwd * 0.5), hoopLeg(-0.215, 0.036, 0.04, fwd)].map(r => r.slice(0, 8)), (i, j) => COAT[(j + i) % 2 ? 3 : 1], false)
      fringe(lo, [V(-0.03, -0.18, fwd - 0.035), V(0, -0.185, fwd - 0.05), V(0.03, -0.18, fwd - 0.035)], 0.05, V(0, 0, -0.01), seed + 80)     // the fetlock's tuft
      for (const t of [-1, 1]) {
        // one toe: broad at the ground, its front edge sloping
        const toe = (y, w, d0, d1) => [V(t * 0.004, y, fwd + d1), V(t * (0.004 + w), y, fwd + d1 * 0.82), V(t * (0.004 + w), y, fwd + d0), V(t * 0.004, y, fwd + d0)]
        const rs = [toe(-0.2, 0.034, -0.04, 0.045), toe(-0.255, 0.04, -0.045, 0.07), toe(-0.29, 0.042, -0.046, 0.085)]
        loft(lo, t > 0 ? rs : rs.map(r => [...r].reverse()), HOOF)
        lo.add(new THREE.IcosahedronGeometry(0.014, 0), M(t * 0.022, -0.215, fwd - 0.052), HOOF)        // a dew claw
      }
      knee.add(part(lo))
      this.legs.push({ hip, knee, front, side: Math.sign(x) })
    }
    root.scale.setScalar(this.size)
    this.group.add(root)
  }

  /** Stand it where it is: its feet at `pos`, upright on the planet, its nose the way it is facing. */
  _place() {
    const up = this.pos.clone().normalize(), f = this._facing.clone().addScaledVector(up, -this._facing.dot(up)).normalize()
    this.root.position.copy(this.pos)
    this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, f), up, f))
  }

  /** Where its head is, planet space (for a sound, or a bubble). */
  headAt(out = V()) { return out.set(0, 1.2 * this.size, 0.6 * this.size).applyMatrix4(this.root.matrix) }

  /** Back to the first crag, quietly (nobody is there to see it). */
  home() { this.i = 0; this.state = 'stand'; this._hop = null; this.pos.copy(this.perches[0].at); this._facing.copy(this.perches[0].side); this.crouch = this.air = this.pitch = 0; this._place() }

  /**
   * @param {{ on: boolean, calm: boolean, him: THREE.Vector3 | null }} o   `him`: where he stands, planet space
   */
  update(dt, { on = true, calm = false, him = null } = {}) {
    if (!on) {
      // nobody here: after a while it is back where it began
      if (this.i > 0 || this.state !== 'stand') { this._gone += dt; if (this._gone > 4) this.home() }
      return
    }
    this._gone = 0
    this.t += dt
    const perch = this.perches[this.i], far = him ? him.distanceTo(this.pos) : Infinity
    let wantLook = 0, wantNod = 0, wantGraze = 0, wantCrouch = 0
    if (him && far < 9) {
      // it watches him: its head turns to where he is
      const up = this.pos.clone().normalize(), f = this._facing, side = V().crossVectors(up, f), to = him.clone().sub(this.pos)
      wantLook = clamp(Math.atan2(to.dot(side), to.dot(f)), -1.25, 1.25)
      wantNod = clamp(-Math.atan2(to.dot(up) - 1, Math.hypot(to.dot(side), to.dot(f))) * 0.6, -0.3, 0.55)
    }
    else if (!calm) wantLook = 0.5 * Math.sin(this.t * 0.31) + 0.2 * Math.sin(this.t * 0.83)      // nobody near: it looks about, slowly
    switch (this.state) {
      case 'stand': {
        // nearly under it: it has seen enough
        if (him && far < 3.3 && this.i < this.perches.length - 1 && !calm) { this.state = 'mind'; this.t = 0; this.events.push(['bleat', 1]); break }
        if (far > 5 && (this.wait -= dt) < 0) { this.state = 'graze'; this.t = 0; this.wait = rnd(2.5, 4.5) }
        break
      }
      case 'graze':                                          // head down to the rock, a few pulls, up again
        wantGraze = 1; wantLook = 0
        if (this.t > this.wait || far < 4.5) { this.state = 'stand'; this.wait = rnd(4, 9) }
        break
      case 'mind':                                           // it looks at him a moment longer, then gathers itself
        wantCrouch = sstep(0.75, 1.15, this.t)
        if (this.t > 1.2) this._go()
        break
      case 'bound': {
        const hp = this._hop
        hp.t += dt / hp.T
        if (hp.t >= 1) {
          this.pos.copy(hp.to); this.events.push(['clack', 0.7])
          if (hp.left.length) this._leap(hp.left)
          else { this.state = 'land'; this.t = 0; this.i++; this._want = this.perches[this.i].side.clone() }
        } else {
          const k = hp.t, up = hp.mid
          this.pos.lerpVectors(hp.from, hp.to, k).addScaledVector(up, hp.high * 4 * k * (1 - k))
          this.air = Math.sin(k * Math.PI)
          this.pitch = (0.5 - k) * 0.9 * hp.steep
        }
        break
      }
      case 'land':                                           // it turns to stand across the slope again
        wantCrouch = 1 - sstep(0, 0.35, this.t)
        this._facing.lerp(this._want, 1 - Math.exp(-dt * 5)).normalize()
        if (this.t > 0.9) { this.state = 'stand'; this.wait = rnd(3, 6); if (this.i === this.perches.length - 1) this.events.push(['bleat', 0.8]) }
        break
    }
    if (this.state !== 'bound') { this.air = ease(this.air, 0, dt, 12); this.pitch = ease(this.pitch, 0, dt, 9) }
    this.look = ease(this.look, wantLook, dt, 4.5); this.nod = ease(this.nod, wantNod, dt, 4)
    this.graze = ease(this.graze, wantGraze, dt, 3.2); this.crouch = ease(this.crouch, wantCrouch, dt, 10)
    this._place()
    this._pose(calm)
    void perch
  }

  /** Off to the next crag, a bound at a time. */
  _go() {
    this.state = 'bound'
    this._leap([...(this.ways[this.i] || []), this.perches[this.i + 1].at])
  }
  _leap(spots) {
    const from = this.pos.clone(), to = spots[0], long = from.distanceTo(to), mid = from.clone().add(to).normalize()
    const rise = to.length() - from.length()
    this._hop = { from, to, left: spots.slice(1), t: 0, T: clamp(0.32 + long * 0.13, 0.4, 0.8), high: 0.28 + long * 0.16, mid, steep: clamp(1 + Math.abs(rise) / Math.max(long, 0.2), 1, 1.8) * Math.sign(rise || 1) }
    this._facing.copy(to).sub(from)
    this.events.push(['spring', 0.6])
  }

  /** Its parts, from what it is doing. */
  _pose(calm) {
    const t = calm ? 0 : this.t, air = this.air, c = this.crouch, g = this.graze
    const breath = Math.sin(t * 1.9) * 0.006
    this.body.position.y = -0.1 * c + breath
    this.body.rotation.x = -this.pitch
    // the head: turned to him, down to graze (with small pulls), up and forward in the air
    this.neck.rotation.set(0.95 * g + this.nod * (1 - g) - 0.25 * air + (g > 0.6 ? 0.06 * Math.sin(t * 7) : 0), this.look * 0.55 * (1 - g), 0)
    this.head.rotation.set(0.5 * g - 0.1 * air, this.look * 0.45 * (1 - g), (g > 0.6 ? 0.08 * Math.sin(t * 9) : 0))
    this.tail.rotation.x = -0.9 + 0.5 * air + (Math.sin(t * 0.9) > 0.93 ? 0.5 * Math.sin(t * 31) : 0)
    // a bound, as the animal does it: the hind legs drive off and trail straight behind, then are gathered up
    // under it; the fore legs reach out ahead, fold, and come down first; and all four stay under it as its body
    // tips up to leave and down to land (they used to be carried round with the body, and it landed on legs
    // slanted back)
    const k = this.state === 'bound' && this._hop ? this._hop.t : 1
    const trail = air * (1 - sstep(0.4, 0.75, k)), gather = air * sstep(0.45, 0.85, k), level = this.pitch * 0.7, fold = 0.55 * c
    for (const leg of this.legs) {
      if (leg.front) {
        leg.hip.rotation.x = -fold * 0.9 - air * (0.95 - 0.75 * sstep(0.35, 0.7, k)) + level
        leg.knee.rotation.x = fold * 1.8 + air * (1 - 0.6 * sstep(0.6, 1, k)) * 0.85
      } else {
        leg.hip.rotation.x = fold * 0.9 + 0.85 * trail - 0.6 * gather + level
        leg.knee.rotation.x = -fold * 1.8 + 0.4 * trail - 0.9 * gather
      }
    }
  }
}
