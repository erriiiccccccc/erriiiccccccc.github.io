// What Lava's volcano throws out (Eric, 30 Dec 2026: "lets do that erruption thing ... just a cool stone - like
// maybe thats the punch line kinda thing"). Every eruption, with all its noise, throws one stone. It comes down
// near him glowing, hisses, and cools to an ordinary stone: that is the joke. F on it has something dry to say
// (data/lavaLines.js). It crumbles when the next one is thrown, or after a few minutes: nothing here is kept.
import * as THREE from 'three'
import { V, Kit, flatPaint, hash, stone, Dots } from './lowpoly.js'

const FLIGHT = 2.7, COOLS = 11, LASTS = 200            // seconds in the air; to cool; before it crumbles by itself
const rnd = (a, b) => a + Math.random() * (b - a)
const HOT = [new THREE.Color('#000000'), new THREE.Color('#7a1404'), new THREE.Color('#ff5a12'), new THREE.Color('#ffc46a')]

export class CoolStone {
  /** @param {{ ground: (p: THREE.Vector3) => THREE.Vector3 | null, down: number }} o   `down`: the planet's radius there */
  constructor({ ground }) {
    this.ground = ground
    this.group = new THREE.Group(); this.group.name = 'lava:stone'
    // the stone: a rounded lump, a paler band of quartz round it (it is a nice stone), a few chips at its foot once landed
    const k = new Kit(), BODY = ['#3a3940', '#44434b', '#313036', '#4b4a53']
    const g = stone(41, 0.2, 0.15, 0.17, 0.2), p = g.attributes.position
    const tone = (y) => (Math.abs(y - 0.02) < 0.028 ? '#c9c4bd' : BODY[Math.floor(hash(y * 31) * 4)])
    const tri = new THREE.Triangle()
    const flat = g.index ? g.toNonIndexed() : g, q = flat.attributes.position
    for (let i = 0; i < q.count; i += 3) {
      tri.set(V().fromBufferAttribute(q, i), V().fromBufferAttribute(q, i + 1), V().fromBufferAttribute(q, i + 2))
      k.tri(tri.a, tri.b, tri.c, tone((tri.a.y + tri.b.y + tri.c.y) / 3))
    }
    void p
    this.paint = flatPaint({ roughness: 0.8, emissive: '#000000', emissiveIntensity: 1 })
    this.body = k.mesh(this.paint)
    this.spin = new THREE.Group(); this.spin.add(this.body)
    this.group.add(this.spin)
    this.group.visible = false
    this.trail = new Dots(90, V(), 1, 0.3); this.trail.material.blending = THREE.AdditiveBlending
    this.smoke = new Dots(50, V(), 0.4, 0.0)
    this.post = new THREE.Object3D()                                  // where it lies (planet space): F, the circle, and what stops him
    this.holder = new THREE.Group(); this.holder.add(this.group, this.trail.points, this.smoke.points, this.post)
    this.state = null; this.t = 0; this.heat = 0; this.light = 1
    this.at = V()
    this.events = []                                                  // ['thud'], ['tick', heat]
  }

  /** It is thrown from `from` to land at `to` (both planet space). */
  throw(from, to) {
    const end = this.ground(to) || to
    this.from = from.clone(); this.to = end.clone(); this.up = end.clone().normalize()
    this.state = 'fly'; this.t = 0; this.heat = 1
    this.at.copy(from); this.group.visible = true; this.group.scale.setScalar(1)
    this.axis = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize()
    this.trail.down.set(0, 0, 0); this.smoke.down.set(0, 0, 0)
  }

  /** It breaks up and is gone. */
  crumble() { if (this.state === 'hot' || this.state === 'cool') { this.state = 'gone'; this.t = 0 } }

  get cool() { return this.state === 'cool' }

  update(dt, { camera = null, height = 600, light = 1 } = {}) {
    if (camera) { this.trail.update(dt, camera, height); this.smoke.update(dt, camera, height) }
    this.light = light
    const s = this.state
    if (!s) return
    this.t += dt
    if (s === 'fly') {
      const k = Math.min(1, this.t / FLIGHT)
      this.at.lerpVectors(this.from, this.to, k).setLength(THREE.MathUtils.lerp(this.from.length(), this.to.length(), k) + 4.2 * 4 * k * (1 - k))
      this.spin.rotateOnAxis(this.axis, dt * 9)
      for (let i = 0; i < 2; i++) this.trail.spawn(this.at, V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3)), ['#ffd36a', '#ff9a2e', '#ff5a14'][i + (Math.random() < 0.3 ? 1 : 0)], rnd(0.08, 0.2), rnd(0.4, 0.9), 0, 0.5, -0.6)
      if (Math.random() < 0.5) this.smoke.spawn(this.at, V(rnd(-0.1, 0.1), rnd(-0.1, 0.1), rnd(-0.1, 0.1)), '#3a3432', rnd(0.2, 0.35), rnd(0.8, 1.4), 0, 0.3, 1.6)
      if (k >= 1) {
        this.state = 'hot'; this.t = 0; this.events.push(['thud'])
        for (let i = 0; i < 26; i++) { const v = this.up.clone().multiplyScalar(rnd(1, 3.4)).add(V(rnd(-1.6, 1.6), rnd(-1.6, 1.6), rnd(-1.6, 1.6))); this.trail.spawn(this.to, v, ['#ffd36a', '#ff9a2e', '#ff5a14', '#fff1c4'][i % 4], rnd(0.04, 0.1), rnd(0.4, 0.9), 0, 0.9, -0.5) }
        for (let i = 0; i < 8; i++) this.smoke.spawn(this.to, this.up.clone().multiplyScalar(rnd(0.3, 0.8)).add(V(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5))), '#4a4340', rnd(0.3, 0.5), rnd(1.2, 2.2), 0, 0.5, 1.8)
      }
    } else if (s === 'hot') {
      // one bounce, then it lies still and cools
      const hop = this.t < 0.42 ? Math.sin(this.t / 0.42 * Math.PI) * 0.3 : 0
      this.at.copy(this.to).addScaledVector(this.up, 0.11 + hop)
      if (this.t < 0.42) this.spin.rotateOnAxis(this.axis, dt * 5)
      this.heat = Math.max(0, 1 - this.t / COOLS)
      if ((this._tick = (this._tick ?? 0) - dt) < 0 && this.heat > 0.08) {
        this._tick = rnd(0.5, 1.3)
        this.events.push(['tick', this.heat])
        this.smoke.spawn(this.at, this.up.clone().multiplyScalar(rnd(0.25, 0.5)).add(V(rnd(-0.08, 0.08), rnd(-0.08, 0.08), rnd(-0.08, 0.08))), '#e8e2dc', rnd(0.14, 0.24), rnd(1.4, 2.4), 0, 0.3, 1.8)
      }
      if (this.heat <= 0) { this.state = 'cool'; this.t = 0 }
    } else if (s === 'cool') {
      if (this.t > LASTS) this.crumble()
    } else if (s === 'gone') {
      const k = Math.min(1, this.t / 0.7)
      this.group.scale.setScalar(1 - k * k)
      if (k === 0 || (this._dust = (this._dust ?? 0) - dt) < 0) { this._dust = 0.08; this.smoke.spawn(this.at, this.up.clone().multiplyScalar(rnd(0.1, 0.4)).add(V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3))), '#5a5450', rnd(0.12, 0.22), rnd(0.6, 1.2), 0, 0.5, 1.5) }
      if (k >= 1) { this.state = null; this.group.visible = false }
    }
    this.group.position.copy(this.at)
    if (s !== 'fly') { this.post.position.copy(this.to) }
    // it glows by its heat: white-orange in the air, a dull red as it goes out
    const h = this.heat, c = this.paint.emissive
    if (h > 0.5) c.copy(HOT[2]).lerp(HOT[3], (h - 0.5) * 2); else if (h > 0.2) c.copy(HOT[1]).lerp(HOT[2], (h - 0.2) / 0.3); else c.copy(HOT[0]).lerp(HOT[1], h / 0.2)
    this.paint.emissiveIntensity = 0.5 + 1.2 * h
    this.paint.color.setScalar(0.45 + 0.55 * light)
  }
}
