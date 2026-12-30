// The logbook at the top of Mountain (Eric, 30 Dec 2026: "summit logbook is fucking cool, they can just put
// signatures"). A summit register as climbers leave them: a timber post wedged in stones, a weathered box on it
// tilted like a lectern with its lid propped open, and in the box a thick red book lying open, written in, a
// ribbon down its gutter and a pencil on a cord. One leaf of it lifts in the wind while he is on the island.
//
// In its own space (`frame`): the ground under the post at 0, +z toward the one reading it.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, stone, standing } from './lowpoly.js'

const UP = V(0, 1, 0)
const WOOD = '#8a6a48', DARK = '#62482f', IRON = '#3c3638', BRASS = '#d0a24a', STONE = '#8d8a86'
const PAPER = '#f4ecd6', EDGE = '#dccfae', LEATHER = '#8f2d2a', RIBBON = '#d23a30'
const INKS = ['#2b3a67', '#1f1a17', '#3d2b1f', '#274b3a']
const TOP = 0.82                   // how high the box's middle is
const TILT = 0.52                  // how far it leans toward the reader
const grain = (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(Math.floor(f / 2) * 3.1) - 0.5) * 0.07)
const bar = (k, a, b, r, colour, sides = 5) => k.add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), colour)
/** Everything in `part`, moved by `m`, into `k`. */
function put(k, part, m) {
  const v = V()
  for (let i = 0; i < part.p.length; i += 3) { v.set(part.p[i], part.p[i + 1], part.p[i + 2]).applyMatrix4(m); k.p.push(v.x, v.y, v.z) }
  for (const c of part.c) k.c.push(c)
}
// a page block's top, from the gutter out to its edge: [how far from the spine, how high]
const PAGE = [[0, 0.02], [0.02, 0.04], [0.06, 0.05], [0.13, 0.047], [0.2, 0.042], [0.265, 0.036]]
const HALF = 0.175                 // half the book's height (along the spine)
const pageY = (x) => { for (let i = 1; i < PAGE.length; i++) if (x <= PAGE[i][0]) { const [x0, y0] = PAGE[i - 1], [x1, y1] = PAGE[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0) } return PAGE[PAGE.length - 1][1] }

/**
 * One ruled line of a page, and a name written on it. `s`: which page (-1 left, 1 right); `r`: which line;
 * `yOf(x)`: the paper's height that far from the spine.
 */
function writeLine(k, s, r, written, yOf) {
  const z = -HALF + 0.04 + r * 0.039
  const at = (x, zz, lift) => V(s * x, yOf(x) + lift, zz)
  // a stroke of the pen from one point of the page to another (x from the spine, z along it)
  const stroke = (xa, za, xb, zb, w, colour, lift) => {
    const dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w
    const A = at(xa - nx, za - nz, lift), B = at(xa + nx, za + nz, lift), C = at(xb + nx, zb + nz, lift), E = at(xb - nx, zb - nz, lift)
    if (s > 0) k.quad(A, B, C, E, colour); else k.quad(A, E, C, B, colour)
  }
  for (let x = 0.035; x < 0.249; x += 0.043) stroke(x, z, Math.min(0.25, x + 0.043), z, 0.0008, '#b7c4d6', 0.0012)
  if (!written) return
  // a name: joined-up writing, up and down along the line, in that visitor's own hand and ink
  const h = hash(r * 7.3 + s * 3.1), ink = INKS[Math.floor(h * 97) % INKS.length], tall = 0.008 + hash(r * 5 + s) * 0.005, lean = 0.002 + h * 0.003
  let x = 0.042 + hash(r + s * 5) * 0.02
  const words = 1 + Math.floor(hash(r * 3 + s) * 2.4)
  for (let w = 0; w < words && x < 0.19; w++) {
    const long = Math.min(0.212 - x, 0.04 + hash(r * 11 + w * 5 + s) * 0.05), n = Math.max(4, Math.round(long / 0.0062))
    let px = x, pz = z - 0.002 - tall * 1.5                                    // a tall first letter
    for (let j = 1; j <= n; j++) {
      const up = j % 2 === 1, big = hash(r * 13 + w * 7 + j) > 0.8
      const qx = x + long * j / n + (up ? 0 : lean), qz = z - 0.002 - (up ? 0 : tall * (big ? 1.5 : 0.75 + hash(j + r) * 0.4))
      stroke(px, pz, qx, qz, 0.0011, ink, 0.0022)
      px = qx; pz = qz
    }
    x += long + 0.014
  }
  if (hash(r * 2.7 + s) > 0.45) stroke(x - 0.07, z + 0.0035, x - 0.014, z + 0.0015, 0.0009, ink, 0.0022)      // some underline theirs
  for (let j = 0; j < 3; j++) stroke(0.222 + j * 0.009, z - 0.002, 0.228 + j * 0.009, z - 0.0065, 0.0008, '#7d828c', 0.0022)   // the day, small, at the line's end
}

export class SummitBook {
  /**
   * @param {THREE.Vector3} foot    where the post stands, planet space
   * @param {THREE.Vector3} faces   a point the open book looks toward
   */
  constructor(foot, faces) {
    this.group = new THREE.Group(); this.group.name = 'mountain:logbook'
    this.foot = foot.clone()
    const frame = this.frame = new THREE.Group()
    standing(foot, faces).decompose(frame.position, frame.quaternion, frame.scale)
    this.group.add(frame)
    this.t = hash(7) * 20

    const k = new Kit()
    // stones wedged round the post's foot
    const course = (n, r, y, size) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + hash(n * 5 + i) * 0.6, d = r * (0.9 + hash(n + i * 3) * 0.25), s = size * (0.8 + hash(n * 9 + i) * 0.45)
        k.add(stone(n * 60 + i * 11, s * 1.15, s * 0.74, s), M(Math.cos(a) * d, y + s * 0.3, Math.sin(a) * d, 1, 1, 1, (hash(i + n) - 0.5) * 0.4, a + hash(i * 3 + n) * 2, (hash(i * 7 + n) - 0.5) * 0.4), STONE, (c, x, yy, z, f) => c.offsetHSL(0, 0, (hash(f * 2.3 + n) - 0.5) * 0.1))
      }
    }
    course(7, 0.25, 0, 0.14); course(4, 0.12, 0.11, 0.1)
    // the post: a squared timber, a little narrower at the top, with a brass plate on its face
    k.add(new THREE.CylinderGeometry(0.066, 0.082, TOP + 0.1, 4, 3), M(0, (TOP - 0.1) / 2, 0, 1, 1, 1, 0, Math.PI / 4, 0), WOOD, grain)
    k.box(0.085, 0.055, 0.008, 0, 0.56, 0.06, BRASS)
    for (const x of [-0.03, 0.03]) k.box(0.01, 0.01, 0.012, x, 0.56, 0.062, IRON)

    // ── the box, in its own tilted space: its floor at 0, its front edge the low one ──
    const D = M(0, TOP, 0.03, 1, 1, 1, TILT, 0, 0), d = new Kit()
    const W = 0.68, L = 0.5, WALL = 0.085
    d.box(W, 0.03, L, 0, -0.015, 0, WOOD, grain)
    d.box(0.34, 0.05, 0.24, 0, -0.055, 0, DARK, grain)                                   // the bearer under it, on the post's head
    for (const x of [-1, 1]) d.box(0.03, WALL, L, x * (W / 2 - 0.015), WALL / 2, 0, DARK, grain)
    d.box(W, WALL, 0.03, 0, WALL / 2, -(L / 2 - 0.015), DARK, grain)
    d.box(W, 0.05, 0.03, 0, 0.025, L / 2 - 0.015, DARK, grain)                           // a low lip at the front: the book rests against it
    for (const x of [-1, 1]) for (const z of [-1, 1]) d.box(0.042, z < 0 ? WALL + 0.012 : 0.062, 0.042, x * (W / 2 - 0.012), (z < 0 ? WALL + 0.012 : 0.062) / 2 - 0.004, z * (L / 2 - 0.012), IRON)

    // the lid: hinged along the back wall's top, stood open a little past upright; a peak cut into its inside
    const lid = new Kit(), LW = W + 0.03, LL = L + 0.03
    lid.box(LW, 0.028, LL, 0, 0, LL / 2, WOOD, grain)
    for (const x of [-1, 1]) lid.box(0.03, 0.05, LL, x * (LW / 2 - 0.015), -0.012, LL / 2, DARK, grain)
    lid.box(LW, 0.05, 0.03, 0, -0.012, LL - 0.015, DARK, grain)
    for (const x of [-0.2, 0.2]) lid.box(0.07, 0.012, 0.11, x, 0.02, 0.05, IRON)             // its two strap hinges
    const y0 = -0.0155, P = (x, z) => V(x, y0, z)
    lid.quad(P(-0.2, 0.1), P(-0.2, 0.42), P(0.2, 0.42), P(0.2, 0.1), '#33485c')              // a plate of evening sky (seen from its other side: wound to face down)
    const Q = (x, z, n) => V(x, y0 - n * 0.0012, z)                                            // each colour a hair proud of the one under it
    lid.add(new THREE.CircleGeometry(0.024, 8), M(-0.14, y0 - 0.0012, 0.36, 1, 1, 1, Math.PI / 2, 0, 0), '#f2c230')   // a low sun
    lid.tri(Q(-0.17, 0.1, 2), Q(0.02, 0.1, 2), Q(-0.06, 0.33, 2), '#7b8794')                   // the far peak
    lid.tri(Q(-0.082, 0.27, 3), Q(-0.038, 0.27, 3), Q(-0.06, 0.33, 3), '#e6e4dc')
    lid.tri(Q(-0.07, 0.1, 4), Q(0.2, 0.1, 4), Q(0.06, 0.39, 4), '#9aa3ad')                     // the near one
    lid.tri(Q(0.027, 0.31, 5), Q(0.091, 0.31, 5), Q(0.06, 0.39, 5), '#f3f1ea')                 // its snow
    for (const [x, z, w, h] of [[0, 0.1, 0.4, 0.012], [0, 0.42, 0.4, 0.012], [-0.2, 0.26, 0.012, 0.332], [0.2, 0.26, 0.012, 0.332]]) lid.box(w, 0.006, h, x, y0 - 0.004, z, BRASS)   // a brass frame round it
    put(d, lid, M(0, WALL + 0.005, -(L / 2 - 0.015), 1, 1, 1, -1.78, 0, 0))
    // the stay that holds it open
    bar(d, V(W / 2 - 0.012, WALL, -0.02), V(W / 2 - 0.004, WALL + 0.005 + 0.2 * 0.978, -(L / 2 - 0.015) - 0.2 * 0.208), 0.006, IRON)

    // ── the book, open in the box ──
    const b = new Kit()
    b.box(0.56, 0.012, HALF * 2 + 0.03, 0, 0.006, 0, LEATHER, (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(f) - 0.5) * 0.04))
    b.box(0.05, 0.016, HALF * 2 + 0.03, 0, 0.006, 0, '#6e211f')
    for (const s of [-1, 1]) {
      for (let i = 1; i < PAGE.length; i++) {
        const [x0, h0] = PAGE[i - 1], [x1, h1] = PAGE[i]
        const A = V(s * x0, h0, -HALF), B = V(s * x0, h0, HALF), C = V(s * x1, h1, HALF), E = V(s * x1, h1, -HALF)
        const tone = new THREE.Color(PAPER).offsetHSL(0, 0, -0.02 * (i === 1 ? 2.2 : 0) + (hash(i + s) - 0.5) * 0.012).getHex()
        if (s > 0) b.quad(A, B, C, E, tone); else b.quad(A, E, C, B, tone)
        // the block's head and tail: the edges of all its leaves
        for (const z of [-HALF, HALF]) {
          const a0 = V(s * x0, 0.012, z), a1 = V(s * x1, 0.012, z), t0 = V(s * x0, h0, z), t1 = V(s * x1, h1, z)
          if ((z > 0) === (s > 0)) b.quad(a0, a1, t1, t0, EDGE); else b.quad(a0, t0, t1, a1, EDGE)
        }
      }
      const xe = PAGE[PAGE.length - 1][0], he = PAGE[PAGE.length - 1][1]
      const f0 = V(s * xe, 0.012, -HALF), f1 = V(s * xe, 0.012, HALF), f2 = V(s * xe, he, HALF), f3 = V(s * xe, he, -HALF)
      if (s > 0) b.quad(f0, f3, f2, f1, EDGE); else b.quad(f0, f1, f2, f3, EDGE)
      // ruled lines, and what has been written on them: the left page is full
      for (let r = 0; r < 8; r++) writeLine(b, s, r, s < 0, pageY)
    }
    // the ribbon: down the gutter and over the front lip, its end cut to a fork
    const R = (x, y, z) => V(x, y, z), rw = 0.011
    const path = [[0.024, -HALF + 0.01], [0.024, HALF], [0.014, HALF + 0.035], [-0.03, HALF + 0.075], [-0.085, HALF + 0.085]]
    for (let i = 1; i < path.length; i++) {
      const [ya, za] = path[i - 1], [yb, zb] = path[i]
      b.quad(R(-rw, ya, za), R(rw, ya, za), R(rw, yb, zb), R(-rw, yb, zb), i > 1 ? '#b82e27' : RIBBON)
    }
    const [ye, ze] = path[path.length - 1]
    b.tri(R(-rw, ye, ze), R(0, ye - 0.012, ze), R(-rw, ye - 0.03, ze + 0.004), RIBBON)
    b.tri(R(0, ye - 0.012, ze), R(rw, ye, ze), R(rw, ye - 0.03, ze + 0.004), RIBBON)
    put(d, b, M(0, 0, -0.035))

    // the pencil, lying along the lip at the right, and the cord that keeps it there
    const pen = new Kit()
    pen.add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.15, 6), M(0, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#e8b830', (c, x, y, z, f) => c.offsetHSL(0, 0, (f % 2 ? 0.03 : -0.03)))
    pen.add(new THREE.CylinderGeometry(0.0105, 0.0026, 0.026, 6), M(-0.088, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#dcbd90')
    pen.add(new THREE.CylinderGeometry(0.0034, 0.0006, 0.009, 5), M(-0.1035, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#2a2a2e')
    pen.add(new THREE.CylinderGeometry(0.0112, 0.0112, 0.016, 6), M(0.083, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#b9bcc2')
    pen.add(new THREE.CylinderGeometry(0.0098, 0.0098, 0.016, 6), M(0.099, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#e79a9a')
    put(d, pen, M(0.16, 0.012, L / 2 - 0.05, 1, 1, 1, 0, 0.14, 0))
    const nail = V(W / 2 - 0.03, WALL - 0.01, 0.1), end = V(0.262, 0.014, L / 2 - 0.064)
    d.box(0.012, 0.012, 0.012, nail.x, nail.y, nail.z, IRON)
    let was = end
    for (let i = 1; i <= 6; i++) {                                                     // the cord sags onto the box's floor on its way
      const t = i / 6, p = end.clone().lerp(nail, t); p.y = Math.max(0.006, p.y - Math.sin(t * Math.PI) * 0.05); p.x += Math.sin(t * Math.PI) * 0.012
      bar(d, was, p, 0.0032, '#d8ccb0', 4); was = p
    }
    put(k, d, D)
    // two braces from the post up under the box
    for (const x of [-1, 1]) bar(k, V(x * 0.03, TOP - 0.36, 0.02), V(x * 0.24, 0, 0.02).applyMatrix4(M(0, 0, 0, 1, 1, 1, TILT, 0, 0)).add(V(0, TOP - 0.035, 0.03)), 0.017, DARK, 4)

    this.things = k.mesh(flatPaint({ roughness: 0.84, side: THREE.DoubleSide }))
    frame.add(this.things)

    // the leaf the wind keeps lifting: hung on the spine, lying on the right-hand page when the air is still
    const leaf = new Kit()
    for (let i = 1; i < PAGE.length; i++) {
      const [x0, h0] = PAGE[i - 1], [x1, h1] = PAGE[i], lift = 0.004
      leaf.quad(V(x0, h0 - 0.02 + lift, -HALF + 0.004), V(x0, h0 - 0.02 + lift, HALF - 0.004), V(x1, h1 - 0.02 + lift, HALF - 0.004), V(x1, h1 - 0.02 + lift, -HALF + 0.004), i % 2 ? '#f7f0dc' : '#f1e8d0')
    }
    for (let r = 0; r < 8; r++) writeLine(leaf, 1, r, r < 3, (x) => pageY(x) - 0.016)
    this.leaf = leaf.mesh(flatPaint({ roughness: 0.9, side: THREE.DoubleSide }), false)
    this.desk = new THREE.Group()
    D.decompose(this.desk.position, this.desk.quaternion, this.desk.scale)
    this.leaf.position.set(0, 0.02, -0.035)
    this.leaf.rotation.z = 0.05
    this.desk.add(this.leaf)
    frame.add(this.desk)

    this.lit = [this.things, this.leaf]
    this.posts = [[frame, 0.3]]
    /** Where the page is, in planet space: what F is measured from. */
    this.at = V(0, TOP, 0.05).applyMatrix4(new THREE.Matrix4().compose(frame.position, frame.quaternion, frame.scale))
  }

  /** @param {{ on: boolean, calm: boolean }} o   on: he is on the island (the wind only blows then) */
  update(dt, { on = true, calm = false } = {}) {
    if (!on && this.leaf.rotation.z <= 0.051) return
    this.t += dt
    const gust = Math.max(0, Math.sin(this.t * 0.83) + Math.sin(this.t * 2.1) * 0.5 - 0.55)
    const want = on && !calm ? 0.05 + gust * 0.62 + Math.sin(this.t * 13) * 0.035 * gust : 0.05
    this.leaf.rotation.z += (want - this.leaf.rotation.z) * Math.min(1, dt * (want > this.leaf.rotation.z ? 5 : 2.4))
  }
}
