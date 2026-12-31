// A human hand with nobody on the end of it: the two that play the ball at Meadow's hoop (Eric, 30 Dec 2026:
// "we cant have those mickeymouse hands, just do human hands"). A palm with its two pads, four fingers of three
// bones and a thumb, nails, and a sweatband where the wrist would go on. The fingers bend: every bone is its own
// piece of one mesh, and `pose` turns each about its joint, so it can lie on a ball, hang at rest or hook a rim.
//
// Its own space: the palm faces -y, the fingers point along +z, the thumb is on the -side of x (side 1 or -1).
// The middle of the palm is at 0. Sizes are a grown hand's, in metres; the mesh is then made `HAND` times that.
import * as THREE from 'three'

const D = Math.PI / 180
export const HAND = 1.4                              // a little over life size, to be seen from where he walks
export const PALM = 0.016 * HAND                     // from the middle of the palm to its skin: how far off a ball it is held

/** How a hand is held: [knuckle, middle joint, last joint (degrees of bend), how far the fingers are spread 0..1, how far out the thumb is 0..1]. */
export const POSE = {
  ball: [30, 20, 13, 1, 0.95],                       // laid over a ball, fingers wide
  rest: [20, 32, 18, 0.3, 0.4],                      // hanging easy
  limp: [10, 20, 13, 0.5, 0.55],                     // after the shot has gone: the wrist snapped over, the fingers loose
  hook: [52, 86, 42, 0.12, 0.15],                    // hung on the rim
}

const SKIN = new THREE.Color('#dba688'), PALM_SKIN = new THREE.Color('#efc3a8'), NAIL = new THREE.Color('#f6dccf')
const BAND = new THREE.Color('#f4f3ef'), STRIPE = new THREE.Color('#ee6a2c'), HOLLOW = new THREE.Color('#1f232c')
const FLAT = 0.84                                    // a finger is a little wider than it is deep

const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))

/** A tube along +z from 0 to `len`, `r0` at its near end and `r1` at its far end, then pressed to `sx` by `sy` across and moved to `z`. */
const zTube = (r0, r1, len, sx = 1, sy = 1, z = 0, sides = 10) => new THREE.CylinderGeometry(r1, r0, len, sides, 1, true).applyMatrix4(M(0, 0, len / 2, 1, 1, 1, Math.PI / 2, 0, 0)).applyMatrix4(M(0, 0, z, sx, sy, 1))

/** Skin over rings of points (each the same count, each a closed loop), both ends closed; smooth all over. */
function loft(rings) {
  const n = rings[0].length, pos = [], idx = []
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z)
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n
    idx.push(a, b, d, a, d, c)
  }
  for (const [ring, at, flip] of [[rings[0], 0, true], [rings[rings.length - 1], (rings.length - 1) * n, false]]) {
    const mid = ring.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / n), m = pos.length / 3
    pos.push(mid.x, mid.y, mid.z)
    for (let j = 0; j < n; j++) flip ? idx.push(m, at + (j + 1) % n, at + j) : idx.push(m, at + j, at + (j + 1) % n)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  g.computeVertexNormals()
  // (whichever way the rings were wound, its faces look outward)
  const p = g.attributes.position, c = new THREE.Vector3(); for (let i = 0; i < p.count; i++) c.add(new THREE.Vector3().fromBufferAttribute(p, i)); c.multiplyScalar(1 / p.count)
  const v = new THREE.Vector3().fromBufferAttribute(p, 0), nrm = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0)
  if (nrm.dot(v.sub(c)) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t } g.setIndex(idx); g.computeVertexNormals() }
  return g
}

/** One ring of the palm, at `z`: `w` half its width, `top` and `bot` how far its back and its palm are from the middle. */
function palmRing(z, w, top, bot, n = 16) {
  const e = 2 / 2.7
  return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return new THREE.Vector3(Math.sign(c) * Math.abs(c) ** e * w, (s > 0 ? top : bot) * Math.sign(s) * Math.abs(s) ** e, z) })
}

export class Hand {
  /** @param {1 | -1} side   which hand: its thumb is on the -side of x */
  constructor(side) {
    const t = -side                                   // the thumb's side of x
    this.parts = []                                   // { joint, pos, nor, col }: each piece, at rest, in the space of the joint that carries it
    this.joints = []                                  // how each joint is built: { parent, at, len } and what turns it
    const add = (joint, g, colour) => {
      const n = g.index ? g.toNonIndexed() : g, pos = n.attributes.position.array, nor = n.attributes.normal.array, col = new Float32Array(pos.length), c = new THREE.Color()
      for (let i = 0; i < pos.length; i += 3) { (typeof colour === 'function' ? colour(c, nor[i], nor[i + 1], nor[i + 2], pos[i], pos[i + 1], pos[i + 2]) : c.copy(colour)); col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b }
      this.parts.push({ joint, pos, nor, col })
    }
    // skin: the back of the hand, paler on the side that is the palm, a touch redder at the joints
    const skin = (c, _nx, ny) => c.copy(SKIN).lerp(PALM_SKIN, THREE.MathUtils.smoothstep(-ny, 0.05, 0.6))

    // ── the palm: a loft from the wrist to the knuckles, the two pads under it, a knuckle over each finger ──
    add(0, loft([palmRing(-0.07, 0.0275, 0.0165, 0.0165), palmRing(-0.048, 0.03, 0.0165, 0.016), palmRing(-0.028, 0.0375, 0.0158, 0.0165), palmRing(0.0, 0.043, 0.0148, 0.014), palmRing(0.03, 0.0445, 0.0138, 0.0122), palmRing(0.05, 0.0435, 0.0128, 0.0112), palmRing(0.06, 0.04, 0.009, 0.008)]), skin)
    add(0, new THREE.SphereGeometry(1, 12, 9).applyMatrix4(M(t * 0.023, -0.0085, -0.02, 0.0175, 0.0115, 0.029, 0, t * 0.38, 0)), PALM_SKIN)      // the pad at the thumb's root
    add(0, new THREE.SphereGeometry(1, 10, 8).applyMatrix4(M(-t * 0.029, -0.0075, -0.02, 0.0125, 0.0105, 0.031)), PALM_SKIN)                      // and the one down the other edge
    add(0, new THREE.SphereGeometry(1, 10, 6).applyMatrix4(M(0, -0.0068, 0.038, 0.036, 0.0075, 0.012)), PALM_SKIN)                                // the pads under the knuckles

    // ── the fingers: from the thumb's side, the first, the long one, the third and the little one ──
    //            where its knuckle is            its three bones          how wide   how much it bends   how far it fans, at rest and spread
    const FINGERS = [
      { at: [t * 0.0322, 0.001, 0.053], len: [0.036, 0.022, 0.019], w: 0.0195, k: 0.94, fan: [t * 4, t * 15] },
      { at: [t * 0.0105, 0.001, 0.058], len: [0.04, 0.025, 0.02], w: 0.02, k: 1, fan: [t * 0.5, t * 3] },
      { at: [-t * 0.0105, 0.001, 0.054], len: [0.037, 0.023, 0.019], w: 0.0188, k: 1.04, fan: [-t * 4, -t * 10] },
      { at: [-t * 0.0312, 0.0, 0.045], len: [0.029, 0.017, 0.017], w: 0.0165, k: 1.1, fan: [-t * 9, -t * 24] },
    ]
    const bone = (joint, len, w, tip) => {
      const r0 = w / 2, r1 = r0 * (tip ? 0.86 : 0.93)
      add(joint, zTube(r0, r1, len, 1, FLAT), skin)
      add(joint, new THREE.SphereGeometry(r0 * 1.04, 10, 7).applyMatrix4(M(0, 0, 0, 1, FLAT, 1)), skin)                                         // the joint itself
      if (!tip) return
      add(joint, new THREE.SphereGeometry(r1, 10, 7).applyMatrix4(M(0, 0, len, 1, FLAT * 0.94, 1.3)), skin)                                    // the fingertip
      // the nail: a small curved plate on its back
      const nw = r1 * 0.74, y = (x) => FLAT * Math.sqrt(Math.max(0, r1 * r1 - x * x)) + 0.0007, g = new THREE.BufferGeometry(), p = []
      for (const [z0, z1, k0, k1] of [[len * 0.42, len * 0.8, 1, 1], [len * 0.8, len * 1.02, 1, 0.72]]) for (const [xa, xb] of [[-1, 0], [0, 1]]) {
        const q = [[xa * nw * k0, z0], [xb * nw * k0, z0], [xb * nw * k1, z1], [xa * nw * k1, z1]].map(([x, z]) => [x, y(x) - (z > len * 0.9 ? 0.0012 : 0), z])
        p.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2])
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals()
      add(joint, g, NAIL)
    }
    this.fingers = FINGERS.map((f) => {
      const first = this.joints.length + 1                                                                   // (joint 0 is the palm)
      for (let j = 0; j < 3; j++) { this.joints.push(null); bone(first + j, f.len[j], f.w * (1 - 0.06 * j), j === 2) }
      add(0, new THREE.SphereGeometry(1, 9, 6).applyMatrix4(M(f.at[0], 0.0062, f.at[2] - 0.005, f.w * 0.6, 0.0058, f.w * 0.7)), SKIN)         // its knuckle, on the back of the hand
      return { ...f, first }
    })
    // ── the thumb: its root is in the pad, then two bones ──
    const TH = { at: [t * 0.026, -0.003, -0.03], len: [0.04, 0.03, 0.027], w: [0.0245, 0.021, 0.0198] }
    this.thumb = { ...TH, first: this.joints.length + 1, t }
    for (let j = 0; j < 3; j++) { this.joints.push(null); bone(this.thumb.first + j, TH.len[j], TH.w[j], j === 2) }

    // ── the sweatband: white towelling with one stripe, rolled at both edges, and nothing inside it ──
    const BW = 0.0345, BH = 0.0255, Z0 = -0.047, Z1 = -0.097
    add(0, zTube(1, 1, Z0 - Z1, BW, BH, Z1, 18), BAND)
    add(0, zTube(1.025, 1.025, 0.013, BW, BH, (Z0 + Z1) / 2 - 0.0065, 18), STRIPE)
    for (const z of [Z0, Z1]) add(0, new THREE.TorusGeometry(1, 0.11, 6, 18).applyMatrix4(M(0, 0, z, BW * 0.97, BH * 0.97, 0.03)), BAND)
    add(0, new THREE.CircleGeometry(1, 18).applyMatrix4(M(0, 0, Z1 + 0.004, BW * 0.93, BH * 0.93, 1, 0, Math.PI, 0)), HOLLOW)

    // ── one mesh of all of it ──
    let count = 0; for (const p of this.parts) count += p.pos.length
    const g = this.geometry = new THREE.BufferGeometry(), col = new Float32Array(count)
    this.pos = new Float32Array(count); this.nor = new Float32Array(count)
    let o = 0; for (const p of this.parts) { p.at = o; col.set(p.col, o); o += p.pos.length }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.02), 0.16)
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }))
    this.mesh.scale.setScalar(HAND)
    this.mats = Array.from({ length: this.joints.length + 1 }, () => new THREE.Matrix4())
    this.now = [...POSE.rest]
    this._posed = null
    this.pose(this.now)
  }

  /** Ease toward a pose; rebuilt only when it has moved. */
  ease(to, k) {
    let moved = false
    for (let i = 0; i < 5; i++) { const d = (to[i] - this.now[i]) * k; this.now[i] += d; if (Math.abs(d) > (i < 3 ? 0.02 : 0.0004)) moved = true }
    if (moved || !this._posed) this.pose(this.now)
  }

  /** Put every bone where `p` has it ([knuckle, middle, last, spread, thumb out]) and move the mesh's points with them. */
  pose(p) {
    this._posed = true
    const [mcp, pip, dip, spread, out] = p, m = this.mats, T = _t, R = _r
    m[0].identity()
    for (const f of this.fingers) {
      const fan = (f.fan[0] + (f.fan[1] - f.fan[0]) * spread) * D
      m[f.first].makeTranslation(f.at[0], f.at[1], f.at[2]).multiply(R.makeRotationY(fan)).multiply(R.makeRotationX(mcp * f.k * D))
      m[f.first + 1].copy(m[f.first]).multiply(T.makeTranslation(0, 0, f.len[0])).multiply(R.makeRotationX(pip * f.k * D))
      m[f.first + 2].copy(m[f.first + 1]).multiply(T.makeTranslation(0, 0, f.len[1])).multiply(R.makeRotationX(dip * f.k * D))
    }
    {
      // the thumb: it points out to the side and forward, further out the more `out`; its joints bend it in toward the palm
      const th = this.thumb, a = (20 + 40 * out) * D
      const z = _z.set(th.t * Math.sin(a), -0.24, Math.cos(a)).normalize()
      const f = _f.set(-th.t * 0.8, -0.6, 0); f.addScaledVector(z, -f.dot(z)).normalize()
      const y = _y.copy(f).negate(), x = _x.crossVectors(y, z)
      m[th.first].makeBasis(x, y, z).setPosition(th.at[0], th.at[1], th.at[2])
      m[th.first + 1].copy(m[th.first]).multiply(T.makeTranslation(0, 0, th.len[0])).multiply(R.makeRotationX((30 - 20 * out) * D))
      m[th.first + 2].copy(m[th.first + 1]).multiply(T.makeTranslation(0, 0, th.len[1])).multiply(R.makeRotationX((44 - 28 * out) * D))
    }
    const P = this.pos, N = this.nor
    for (const part of this.parts) {
      const e = m[part.joint].elements, src = part.pos, sn = part.nor, at = part.at
      for (let i = 0; i < src.length; i += 3) {
        const x = src[i], y = src[i + 1], z = src[i + 2], nx = sn[i], ny = sn[i + 1], nz = sn[i + 2]
        P[at + i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[at + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[at + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
        N[at + i] = e[0] * nx + e[4] * ny + e[8] * nz; N[at + i + 1] = e[1] * nx + e[5] * ny + e[9] * nz; N[at + i + 2] = e[2] * nx + e[6] * ny + e[10] * nz
      }
    }
    this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.normal.needsUpdate = true
  }
}
const _t = new THREE.Matrix4(), _r = new THREE.Matrix4()
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _f = new THREE.Vector3()
