// Mountain's goat (Eric, 30 Dec 2026: "mountain goat lets do that hahahah please that would be awesome").
// White, shaggy, black horns, a beard. It stands on a crag above the trail and watches him come up; when he is
// nearly under it, it bleats and goes on up the slope in a few bounds to the next crag, always a little ahead of
// him, until it is standing just under the summit. When he has left the island it goes back down to the first.
//
// Built here: a body, a neck and head, four legs with a knee each, a tail. Nothing of it has bones; the parts
// turn about their joints. Everything is in the planet's space; a perch is a point on the slope and the way out
// from the mountain there.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, stone } from './lowpoly.js'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.exp(-dt * k))
const rnd = (a, b) => a + Math.random() * (b - a)
const COAT = ['#f4f1e8', '#ebe7db', '#fbf9f3', '#e2ddd0'], HORN = '#2b2a2e', HOOF = '#3b3836', DARK = '#2a2326'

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
/** A ring across the body at `z`: middle height `y`, half as wide as `w`, half as tall as `h`; its underside hangs shaggy. */
const hoop = (z, y, w, h, seed = 0, n = 8, shag = 0.035) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2 + Math.PI / n, s = Math.sin(a), under = s < -0.3 ? shag * (0.5 + hash(seed * 3.1 + i * 7.7)) : 0
  return V(Math.cos(a) * w, y + s * h - under, z + (hash(seed + i * 1.3) - 0.5) * 0.02)
})
const coat = (seed) => (i, j) => COAT[Math.floor(hash(seed + i * 5.3 + j * 2.9) * COAT.length)]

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
    this.paint = flatPaint({ roughness: 0.95 })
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
    // the trunk: rump, belly, the hump of its shoulders, the base of the neck; a ridge of longer hair along its back
    const k = new Kit()
    const spine = [[-0.5, 0.71, 0.08, 0.1], [-0.42, 0.7, 0.17, 0.18], [-0.24, 0.69, 0.2, 0.225], [0.0, 0.7, 0.21, 0.25], [0.2, 0.765, 0.21, 0.3], [0.33, 0.8, 0.16, 0.25], [0.42, 0.83, 0.115, 0.19]]
    loft(k, spine.map(([z, y, w, h], i) => hoop(z, y, w, h, i * 11, 8, 0.05)), coat(1))
    body.add(part(k))
    // the tail: a short tuft, turned up
    const tk = new Kit()
    tk.tri(V(-0.045, 0, 0), V(0.045, 0, 0), V(0, 0.02, -0.15), COAT[2]); tk.tri(V(0.045, 0, 0), V(0, -0.05, -0.02), V(0, 0.02, -0.15), COAT[1]); tk.tri(V(0, -0.05, -0.02), V(-0.045, 0, 0), V(0, 0.02, -0.15), COAT[3])
    this.tail = part(tk, false); this.tail.position.set(0, 0.79, -0.49); this.tail.rotation.x = -0.9
    body.add(this.tail)

    // the neck and head, turning at the base of the neck
    const neck = this.neck = new THREE.Group(); neck.position.set(0, 0.84, 0.4); body.add(neck)
    const n = new Kit()
    const ring = (c, w, h, tiltX, seed) => { const r = hoop(0, 0, w, h, seed, 8, 0.03); const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), tiltX); return r.map(p => p.applyQuaternion(q).add(c)) }
    loft(n, [ring(V(0, 0, 0), 0.125, 0.19, -0.5, 21), ring(V(0, 0.1, 0.12), 0.108, 0.155, -0.9, 22), ring(V(0, 0.19, 0.22), 0.09, 0.115, -0.75, 23)], coat(2), false)
    neck.add(part(n))
    const head = this.head = new THREE.Group(); head.position.set(0, 0.21, 0.24); neck.add(head)
    const h = new Kit()
    // the skull back to the muzzle
    const face = [[-0.07, 0.0, 0.08, 0.085], [0.02, 0.02, 0.1, 0.1], [0.1, 0.01, 0.095, 0.092], [0.19, -0.025, 0.068, 0.07], [0.26, -0.05, 0.05, 0.05]]
    loft(h, face.map(([z, y, w, hh], i) => hoop(z, y, w, hh, 40 + i, 8, 0.008)), coat(3))
    h.box(0.046, 0.028, 0.026, 0, -0.032, 0.262, DARK)                                              // the nose
    h.box(0.04, 0.007, 0.02, 0, -0.082, 0.252, '#8f7f78')                                           // the mouth's line
    for (const s of [-1, 1]) {
      h.add(new THREE.IcosahedronGeometry(0.018, 0), M(s * 0.088, 0.035, 0.115), '#1c1a1c')            // an eye
      // an ear: out and a little back, its inside pink
      h.tri(V(s * 0.08, 0.065, 0.02), V(s * 0.08, 0.02, -0.01), V(s * 0.175, 0.06, -0.045), COAT[1]); h.tri(V(s * 0.08, 0.02, -0.01), V(s * 0.08, 0.065, 0.02), V(s * 0.175, 0.06, -0.045), '#d9b6a6')
      // a horn: black, ringed, sweeping up and back to a point
      const pts = [V(s * 0.042, 0.085, 0.035), V(s * 0.05, 0.185, 0.012), V(s * 0.06, 0.262, -0.045), V(s * 0.07, 0.3, -0.12)], rad = [0.03, 0.024, 0.016, 0.003]
      for (let i = 0; i < 3; i++) h.add(new THREE.CylinderGeometry(rad[i + 1], rad[i], pts[i].distanceTo(pts[i + 1]), 6), new THREE.Matrix4().compose(pts[i].clone().add(pts[i + 1]).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), pts[i + 1].clone().sub(pts[i]).normalize()), V(1, 1, 1)), i % 2 ? '#35343a' : HORN)
    }
    // the beard: a tuft under the chin, to a point
    const chin = V(0, -0.085, 0.15)
    const tuft = [V(-0.045, 0, 0.055), V(0.045, 0, 0.055), V(0.035, 0, -0.07), V(-0.035, 0, -0.07)].map(p => p.add(chin)), tip = V(0, -0.23, 0.12)
    for (let i = 0; i < 4; i++) h.tri(tuft[i], tip, tuft[(i + 1) % 4], COAT[i % 4])
    head.add(part(h))

    // the legs: shaggy to the knee, thin below it, a dark cloven hoof
    this.legs = []
    for (const [x, z, front] of [[-0.13, 0.26, 1], [0.13, 0.26, 1], [-0.13, -0.34, 0], [0.13, -0.34, 0]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.56, z); body.add(hip)
      const up = new Kit()
      loft(up, [[0.05, 0.1, 0.125], [-0.1, 0.09, 0.108], [-0.27, 0.058, 0.064]].map(([y, w, d], i) => Array.from({ length: 6 }, (_, j) => { const a = j / 6 * Math.PI * 2; return V(Math.cos(a) * w, y - (i === 2 ? 0.035 * hash(j * 3.3 + x * 9 + z) : 0), Math.sin(a) * d) })), coat(5 + x + z))
      hip.add(part(up))
      const knee = new THREE.Group(); knee.position.set(0, -0.27, 0); hip.add(knee)
      const lo = new Kit()
      lo.add(new THREE.CylinderGeometry(0.044, 0.036, 0.24, 6), M(0, -0.11, 0), COAT[3])
      lo.box(0.034, 0.065, 0.1, -0.02, -0.258, 0.014, HOOF); lo.box(0.034, 0.065, 0.1, 0.02, -0.258, 0.014, HOOF)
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
    for (const leg of this.legs) {
      // crouched: knees bent; in the air: the fore legs reach out, then tuck, the hind legs trail
      const fold = 0.55 * c
      const reach = leg.front ? air * (0.9 - 1.5 * sstep(0.45, 1, this._hop ? this._hop.t : 1)) : -air * 0.8
      leg.hip.rotation.x = (leg.front ? -fold : fold) * 0.9 - reach
      leg.knee.rotation.x = (leg.front ? 1 : -1) * (fold * 1.8 + air * (leg.front ? 0.9 : -0.6) * 0.8)
    }
  }
}
