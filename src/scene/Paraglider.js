// The paraglider at the top of Mountain (Eric, 30 Dec 2026: "do the paragliding launch too that would be great").
// Two things. On the snow at the launch: the wing gathered in a heap, its lines run out to a harness, and a
// windsock on a pole that shows which way the air goes. And the wing in the air: a ram-air canopy of fourteen
// cells on its lines, and the harness he sits in, which follow him while he flies (islands/glide.js flies him).
//
// The launch is in its own space (`frame`): the harness at 0, +z the way he takes off.
// The flying rig is in his: his feet at 0, +z the way he faces, the wing hung from the two carabiners at his hips.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, stone, standing, clamp } from './lowpoly.js'

const UP = V(0, 1, 0)
const WHITE = '#f6f2e8', YELLOW = '#f2c230', ORANGE = '#ee7f34', RED = '#d23a30', NAVY = '#22345c'
const WEB = '#3b4254', LINE = '#e9e3d3', STEEL = '#aab0b8'
const bar = (k, a, b, r, colour, sides = 4) => k.add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), colour)
function put(k, part, m) {
  const v = V()
  for (let i = 0; i < part.p.length; i += 3) { v.set(part.p[i], part.p[i + 1], part.p[i + 2]).applyMatrix4(m); k.p.push(v.x, v.y, v.z) }
  for (const c of part.c) k.c.push(c)
}
const shade = (hex, by) => '#' + new THREE.Color(hex).multiplyScalar(by).getHexString()

// ── the wing ──
const CELLS = 14, LINES = 3.5, SPREAD = 0.7           // how many cells, how long its lines, half the arc it hangs in (radians)
const HIP = V(0, 0.95, 0.03)                           // between his two carabiners, in his own space
const CLIP = 0.25                                      // each carabiner, out from that
const chordAt = (f) => 1.3 * (1 - 0.56 * Math.pow(Math.abs(f), 2.3))       // f: -1 at one tip to 1 at the other
const colourAt = (i) => { const d = Math.abs(i + 0.5 - CELLS / 2); return d < 2 ? WHITE : d < 4 ? YELLOW : d < 6 ? ORANGE : RED }
// a rib's outline, front to back: [how far forward of its middle, how far out from the lines' arc], in chords
const TOP = [[0.42, 0.0], [0.33, 0.085], [0.08, 0.125], [-0.28, 0.07], [-0.58, 0.0]]
const UNDER = [[0.42, 0.0], [0.3, -0.035], [0.0, -0.03], [-0.3, -0.012], [-0.58, 0.0]]

/** The canopy and its lines, hung from 0 (the carabiners at ±CLIP), +y up to the wing, +z the way it flies. */
function buildWing() {
  const k = new Kit(), lines = new Kit()
  const rib = (i, bulge = 0) => {
    const f = i / CELLS * 2 - 1, a = f * SPREAD, c = chordAt(f), out = V(Math.sin(a), Math.cos(a), 0), at = out.clone().multiplyScalar(LINES)
    const pt = ([z, n]) => at.clone().addScaledVector(out, n * c + bulge * (n >= 0 ? 1 : -0.5) * Math.min(1, Math.abs(n) * 14 + 0.25)).add(V(0, 0, z * c))
    return { top: TOP.map(pt), under: UNDER.map(pt), at, out, c }
  }
  for (let i = 0; i < CELLS; i++) {
    // each cell in two halves, the seam between them pushed out by the air inside
    const a = rib(i), m = rib(i + 0.5, 0.045), b = rib(i + 1), colour = colourAt(i), dull = shade(colour, 0.9)
    for (const [l, r] of [[a, m], [m, b]]) {
      for (let j = 0; j < TOP.length - 1; j++) k.quad(l.top[j], l.top[j + 1], r.top[j + 1], r.top[j], j === 0 ? NAVY : colour)
      for (let j = 0; j < UNDER.length - 1; j++) k.quad(l.under[j], r.under[j], r.under[j + 1], l.under[j + 1], j === 0 ? shade(NAVY, 0.8) : dull)
    }
  }
  // its two tips, closed, each with a small fin
  for (const i of [0, CELLS]) {
    const r = rib(i), s = i ? 1 : -1
    for (let j = 1; j < TOP.length - 1; j++) k.tri(r.top[0], r.top[j], r.top[j + 1], RED)
    for (let j = 1; j < UNDER.length - 1; j++) k.tri(r.under[0], r.under[j + 1], r.under[j], RED)
    const fin = r.at.clone().addScaledVector(r.out, -0.3).add(V(s * 0.06, 0, -0.1 * r.c))
    k.tri(r.under[1], r.under[3], fin, RED)
  }
  // the lines: from each carabiner up a riser, out to four gathering points, and from each of those to three ribs
  for (const s of [-1, 1]) {
    const clip = V(s * CLIP, 0, 0), head = V(s * (CLIP + 0.03), 0.42, 0.02)
    lines.box(0.034, 0.44, 0.012, s * (CLIP + 0.015), 0.21, 0.01, WEB, undefined, 0, 0, -s * 0.07)
    lines.box(0.04, 0.05, 0.016, head.x, head.y, head.z, ORANGE)
    for (const [zc, colour] of [[0.24, LINE], [-0.26, LINE]]) {
      for (const g of [0, 1]) {
        const ribs = g === 0 ? [1, 2, 3] : [4, 5, 6.4]                    // counted in from the middle
        const mid = ribs[1], rm = rib(CELLS / 2 + s * mid), join = head.clone().lerp(rm.at.clone().add(V(0, 0, zc * rm.c)), 0.56)
        bar(lines, head, join, 0.0075, colour)
        for (const n of ribs) { const r = rib(CELLS / 2 + s * n); bar(lines, join, r.at.clone().add(V(0, 0, zc * r.c)).addScaledVector(r.out, -0.03 * r.c), 0.0055, colour) }
      }
    }
    // the brake: from the trailing edge near the tip down to a handle by his hand
    const handle = V(s * (CLIP + 0.07), 0.3, -0.06), fork = handle.clone().lerp(rib(CELLS / 2 + s * 5).at, 0.6).add(V(0, 0, -0.5))
    bar(lines, handle, fork, 0.006, RED)
    for (const n of [3.5, 5, 6.5]) { const r = rib(CELLS / 2 + s * n); bar(lines, fork, r.at.clone().add(V(0, 0, -0.57 * r.c)), 0.005, RED) }
    lines.add(new THREE.TorusGeometry(0.03, 0.009, 4, 8), M(handle.x, handle.y - 0.03, handle.z, 1, 1, 1, 0, Math.PI / 2, 0), '#1f2229')
    lines.add(new THREE.TorusGeometry(0.028, 0.008, 4, 8), M(clip.x, clip.y, clip.z, 1, 1.25, 1, 0, Math.PI / 2, 0), STEEL)
  }
  return { canopy: k, lines }
}

/** The harness, as he sits in it: his feet at 0, the seat's top where his own sitting clip puts him. */
function buildHarness() {
  const k = new Kit(), piping = (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(f * 1.3) - 0.5) * 0.03)
  k.box(0.48, 0.05, 0.42, 0, 0.47, 0.07, WEB, piping)                                           // the seat board
  k.box(0.5, 0.012, 0.44, 0, 0.44, 0.07, ORANGE)
  // the back: a padded shell, and under it the pod that holds the reserve
  k.add(new THREE.BoxGeometry(0.46, 0.66, 0.13, 1, 2, 1), M(0, 0.82, -0.215, 1, 1, 1, -0.1, 0, 0), WEB, piping)
  k.add(new THREE.BoxGeometry(0.34, 0.5, 0.05), M(0, 0.84, -0.295, 1, 1, 1, -0.1, 0, 0), '#4a5266')
  k.add(new THREE.BoxGeometry(0.2, 0.3, 0.012), M(0, 0.9, -0.325, 1, 1, 1, -0.1, 0, 0), ORANGE)
  k.add(new THREE.BoxGeometry(0.2, 0.05, 0.013), M(0, 0.7, -0.345, 1, 1, 1, -0.1, 0, 0), WHITE)
  k.add(new THREE.CylinderGeometry(0.2, 0.15, 0.44, 7, 1), M(0, 0.4, -0.16, 1, 1, 1, 0, 0, Math.PI / 2), '#2c313d', piping)
  k.box(0.1, 0.03, 0.05, 0, 0.3, -0.27, RED)                                                       // the reserve's handle
  // side wings up to the carabiners, and the strap across his chest
  for (const s of [-1, 1]) {
    k.box(0.03, 0.4, 0.3, s * 0.255, 0.64, 0.02, WEB, piping)
    bar(k, V(s * 0.25, 0.5, 0.26), V(s * CLIP, HIP.y, HIP.z), 0.014, '#1f2229')
    bar(k, V(s * 0.25, 1.1, -0.2), V(s * CLIP, HIP.y, HIP.z), 0.012, '#1f2229')
  }
  bar(k, V(-CLIP, HIP.y - 0.04, HIP.z + 0.02), V(-0.12, HIP.y - 0.03, 0.24), 0.011, '#1f2229'); bar(k, V(CLIP, HIP.y - 0.04, HIP.z + 0.02), V(0.12, HIP.y - 0.03, 0.24), 0.011, '#1f2229')
  bar(k, V(-0.12, HIP.y - 0.03, 0.24), V(0.12, HIP.y - 0.03, 0.24), 0.011, '#1f2229')
  k.box(0.05, 0.04, 0.02, 0, HIP.y - 0.03, 0.245, STEEL)
  return k
}

export class Paraglider {
  /**
   * @param {object} o
   * @param {THREE.Vector3} o.at      where the harness lies at the launch, planet space
   * @param {THREE.Vector3} o.faces   a point down the way he takes off
   * @param {THREE.Vector3} o.wind    the way the wind blows, planet space
   */
  constructor({ at, faces, wind }) {
    this.group = new THREE.Group(); this.group.name = 'mountain:glider'
    this.foot = at.clone()
    const frame = this.frame = new THREE.Group()
    this.inPlanet = standing(at, faces)
    this.inPlanet.decompose(frame.position, frame.quaternion, frame.scale)
    this.group.add(frame)
    this.t = hash(3) * 9

    // ── the launch: the harness on the snow, its lines run back to the wing in a heap ──
    const pad = new Kit()
    put(pad, buildHarness(), M(0, 0.2, 0.32, 1, 1, 1, -1.32, 0, 0))                     // on its back, the seat toward the way out
    // the wing, gathered: a ruffled mound of its own cloth, pleated where the lines draw it in, its dark
    // leading edge showing as a band round it
    const heap = new Kit(), R = 0.6, RINGS = 5, SECT = 26
    const fold = (j, i) => {
      const f = j / RINGS, a = i / SECT * Math.PI * 2, pleat = Math.sin(a * 13 + j * 1.9) * 0.5 + Math.sin(a * 5 + j * 0.7) * 0.5
      const r = R * f * (1 + 0.1 * pleat * f) * (1 + 0.16 * Math.cos(a) * Math.cos(a))            // wider across than deep
      const h = 0.4 * Math.pow(1 - f * f, 0.55) + 0.075 * pleat * Math.sin(f * Math.PI) + (j === RINGS ? 0.012 : 0.03)
      return V(Math.cos(a) * r, h * 0.9, -0.82 + Math.sin(a) * r * 0.8)
    }
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < SECT; i++) {
      const d = Math.abs(((i + 0.5) / SECT * 2 + 0.5) % 1 * 2 - 1)                                 // across the span: 0 at its middle, 1 at a tip
      const base = j === 2 ? NAVY : d < 0.22 ? WHITE : d < 0.5 ? YELLOW : d < 0.78 ? ORANGE : RED
      const colour = shade(base, 0.92 + hash(i * 3.1 + j * 7.7) * 0.14)
      const p00 = fold(j, i), p01 = fold(j, i + 1), p10 = fold(j + 1, i), p11 = fold(j + 1, i + 1)
      if (j === 0) heap.tri(p00, p11, p10, colour); else if ((i + j) % 2) heap.tri(p00, p01, p11, colour).tri(p00, p11, p10, colour); else heap.tri(p00, p01, p10, colour).tri(p01, p11, p10, colour)
    }
    put(pad, heap, M(0, 0, 0))
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {                                // the lines, slack on the snow
      const end = V(s * (0.08 + j * 0.13), 0.16, -0.42), from = V(s * 0.24, 0.24, 0.1)
      let was = from
      for (let n = 1; n <= 4; n++) { const p = from.clone().lerp(end, n / 4); p.x += Math.sin(n * 2.4 + j) * 0.05 * (n < 4 ? 1 : 0); p.y = n < 4 ? 0.025 : 0.16; bar(pad, was, p, 0.0055, j === 3 ? RED : LINE); was = p }
    }
    this.pad = pad.mesh(flatPaint({ roughness: 0.78, side: THREE.DoubleSide }))
    frame.add(this.pad)

    // the windsock: a pole off to one side, the sock on a ring at its head
    const pole = new Kit(), POLE = 2.3, px = -1.05, pz = -0.2
    pole.add(new THREE.CylinderGeometry(0.02, 0.028, POLE, 6), M(px, POLE / 2, pz), '#c9c2b4')
    for (let i = 0; i < 4; i++) { const a = i * 1.7, s = 0.09 + hash(i * 4.1) * 0.04; pole.add(stone(300 + i, s * 1.2, s * 0.8, s), M(px + Math.cos(a) * 0.1, s * 0.3, pz + Math.sin(a) * 0.1, 1, 1, 1, 0, a, 0), '#8d8a86') }
    pole.add(new THREE.SphereGeometry(0.03, 6, 4), M(px, POLE + 0.02, pz), ORANGE)
    this.pole = pole.mesh(flatPaint({ roughness: 0.85 }))
    frame.add(this.pole)
    const sock = new Kit(), SEG = 5, LONG = 0.8
    for (let i = 0; i < SEG; i++) {
      const r0 = 0.125 - i * 0.017, r1 = 0.125 - (i + 1) * 0.017
      sock.add(new THREE.CylinderGeometry(r1, r0, LONG / SEG, 8, 1, true), M(0, 0, 0.06 + (i + 0.5) * LONG / SEG, 1, 1, 1, Math.PI / 2, 0, 0), i % 2 ? WHITE : ORANGE)
    }
    sock.add(new THREE.TorusGeometry(0.125, 0.01, 4, 10), M(0, 0, 0.06), STEEL)
    this.sock = sock.mesh(flatPaint({ roughness: 0.8, side: THREE.DoubleSide }), false)
    this.sock.position.set(px, POLE - 0.2, pz)
    frame.add(this.sock)
    // which way it streams: the wind, as the launch sees it
    const w = wind.clone().applyQuaternion(frame.quaternion.clone().invert()); w.y = 0
    this._downwind = Math.atan2(w.x, w.z)
    this.sock.rotation.set(0.9, this._downwind, 0, 'YXZ')

    // ── the rig that flies: the harness on him, the wing over him ──
    const rig = this.rig = new THREE.Group(); rig.name = 'mountain:glider-rig'; rig.visible = false
    this.harness = buildHarness().mesh(flatPaint({ roughness: 0.8, side: THREE.DoubleSide }))
    const { canopy, lines } = buildWing()
    this.wing = new THREE.Group(); this.wing.position.copy(HIP)
    this.canopy = canopy.mesh(flatPaint({ roughness: 0.62, side: THREE.DoubleSide }))
    this.lines = lines.mesh(flatPaint({ roughness: 0.7 }), false)
    this.wing.add(this.canopy, this.lines)
    rig.add(this.harness, this.wing)

    this.flying = false
    this.posts = []                                       // (the heap is knee-high: walked through, like every small thing lying about)
    this.lit = [this.pad, this.pole, this.sock, this.harness, this.canopy, this.lines]
    this.pose(0)
  }

  /** The wing is his now (the heap and the harness leave the snow), or back at the launch. */
  fly(on) {
    this.flying = on
    this.pad.visible = !on
    this.rig.visible = on
  }

  /**
   * How far up the wing is: 0 a small heap on the ground behind him, 1 overhead and full.
   * `tip`: tipped further forward (+) or back (-), radians.
   */
  pose(up, tip = 0) {
    const k = clamp(up, 0, 1.2), e = k * k * (3 - 2 * Math.min(1, k))
    this.wing.scale.setScalar(0.3 + 0.7 * Math.min(1, e))
    this.wing.rotation.x = -1.48 * (1 - Math.min(1.08, e)) + tip
  }

  /** The rig goes where he is (his own group: place, turn, bank). */
  follow(him) {
    this.rig.position.copy(him.position)
    this.rig.quaternion.copy(him.quaternion)
    this.rig.scale.setScalar(1)
  }

  /** @param {{ on: boolean, calm: boolean }} o   on: he is on the island (the wind only blows then) */
  update(dt, { on = true, calm = false } = {}) {
    if (!on && !this.flying) return
    this.t += dt
    const t = this.t, gust = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1)
    if (calm) { this.sock.rotation.set(0.25, this._downwind, 0, 'YXZ'); return }
    // the sock: lifted by the wind, swinging a little either side of it
    this.sock.rotation.set(0.5 - gust * 0.42 + Math.sin(t * 6.1) * 0.035, this._downwind + Math.sin(t * 1.3) * 0.22 + Math.sin(t * 3.7) * 0.06, Math.sin(t * 4.3) * 0.05, 'YXZ')
    if (this.flying) {
      // the canopy breathes: a slow yaw and roll on its lines
      this.wing.rotation.z = Math.sin(t * 1.1) * 0.022
      this.wing.rotation.y = Math.sin(t * 0.8 + 1) * 0.02
    }
  }
}
