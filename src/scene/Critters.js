// Arctic's animals, alive.
//
// The foxes and the polar bear are in the world file as single still meshes: no bones, one pose each
// (standing). Here each one gets a soft body. Its shape is read once (which way it faces, where its
// four legs, its head and its tail are), and from then on it is bent every frame about a handful of
// joints: a leg swings from its hip, the head turns on its neck, the whole body tips back onto its
// haunches or sinks onto its belly. A joint bends over a short stretch of the body, not at a cut, so
// the faces of the model fold the way thick fur does.
//
//   The foxes  sit or stand about, watch Eric when he is near, and trot a few steps off if he runs
//              at them (or walks right up to one). When he has gone they wander back.
//   The bear   sleeps, and breathes. It lifts its head when he comes near, and between naps it licks
//              its paws, sits and looks about, or stands and noses at the snow.
//
// Nothing here touches Eric: only his own animation clips ever move him.
import * as THREE from 'three'

const D = Math.PI / 180
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const smooth = (lo, hi, x) => { const k = clamp((x - lo) / (hi - lo), 0, 1); return k * k * (3 - 2 * k) }
const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.exp(-dt * k))
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const rand = (lo, hi) => lo + Math.random() * (hi - lo)

const BODY = 0, FL = 1, FR = 2, HL = 3, HR = 4, HEAD = 5, TAIL = 6

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3()

/** One still mesh, bent about soft joints. Coordinates here are the animal's own: `a` toward its nose, `h` up from the ground, `w` to its side. */
class SoftBody {
  /** @param {THREE.Mesh} mesh  @param {object} o  `tail`: it has one worth moving */
  constructor(mesh, { tail = true } = {}) {
    this.mesh = mesh
    const geo = mesh.geometry
    const src = geo.attributes.position, n = src.count
    // the file packs its corners into whole numbers; unpack them once so they can be moved freely
    const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) pos.setXYZ(i, src.getX(i), src.getY(i), src.getZ(i))
    pos.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', pos)
    this.pos = pos
    mesh.material.flatShading = true             // its faces are flat already; this way they stay right as they move
    mesh.material.needsUpdate = true
    mesh.frustumCulled = false                   // it moves outside the box it was drawn in
    this.n = n

    // ── which way it faces: from its hind feet to its front feet ──
    const P = []
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < n; i++) { const p = new THREE.Vector3().fromBufferAttribute(pos, i); P.push(p); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y) }
    const H = hi - lo
    const feet = P.filter(p => p.y < lo + H * 0.22)
    // split the feet into two bunches along the line they are spread on
    const c = feet.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / feet.length)
    let xx = 0, xz = 0, zz = 0
    for (const p of feet) { const x = p.x - c.x, z = p.z - c.z; xx += x * x; xz += x * z; zz += z * z }
    const along = 0.5 * Math.atan2(2 * xz, xx - zz)
    let f = new THREE.Vector3(Math.cos(along), 0, Math.sin(along))
    let front = new THREE.Vector3(), hind = new THREE.Vector3(), nf = 0, nh = 0
    for (const p of feet) { if ((p.x - c.x) * f.x + (p.z - c.z) * f.z > 0) { front.add(p); nf++ } else { hind.add(p); nh++ } }
    front.multiplyScalar(1 / nf); hind.multiplyScalar(1 / nh)
    // its head is the highest thing on it: the front is the end the head is at
    const top = P.reduce((b, p) => (p.y > b.y ? p : b))
    const mid = front.clone().add(hind).multiplyScalar(0.5)
    if ((top.x - mid.x) * (front.x - hind.x) + (top.z - mid.z) * (front.z - hind.z) < 0) [front, hind] = [hind, front]
    f = new THREE.Vector3(front.x - hind.x, 0, front.z - hind.z)
    const L = f.length()
    f.normalize()
    const u = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(f, u)
    this.f = f; this.u = u; this.s = s
    this.o = new THREE.Vector3(mid.x, lo, mid.z)
    this.L = L; this.H = H

    // every corner, in its own terms
    const ra = this.ra = new Float32Array(n), rh = this.rh = new Float32Array(n), rw = this.rw = new Float32Array(n)
    for (let i = 0; i < n; i++) { _v.copy(P[i]).sub(this.o); ra[i] = _v.dot(f); rh[i] = _v.dot(u); rw[i] = _v.dot(s) }

    // ── its parts ──
    const aF = L / 2, aH = -L / 2
    let belly = Infinity, aMax = -Infinity, aMin = Infinity
    for (let i = 0; i < n; i++) { if (Math.abs(ra[i]) < L * 0.16) belly = Math.min(belly, rh[i]); aMax = Math.max(aMax, ra[i]); aMin = Math.min(aMin, ra[i]) }
    this.hip = belly + H * 0.05                                // how high its hips and shoulders are
    const legTop = belly + H * 0.2
    const neckA = this.neckA = aF + L * 0.12, neckH = this.neckH = belly + H * 0.36
    const tailA = this.tailA = aH - L * 0.3
    this.tailH = belly + H * 0.3
    this.aF = aF; this.aH = aH; this.belly = belly
    const part = this.part = new Uint8Array(n), wt = this.wt = new Float32Array(n), chest = this.chest = new Float32Array(n)
    let headH = 0, headN = 0, tailW = 0, tailN = 0
    for (let i = 0; i < n; i++) {
      const a = ra[i], h = rh[i], w = rw[i]
      const nearF = Math.abs(a - aF) < L * 0.34, nearH = Math.abs(a - aH) < L * 0.36
      if (h < legTop && (nearF || nearH) && !(a > aF + L * 0.2 && h > belly)) {
        const fore = nearF && (!nearH || Math.abs(a - aF) < Math.abs(a - aH))
        part[i] = fore ? (w < 0 ? FL : FR) : (w < 0 ? HL : HR)
        wt[i] = 1 - smooth(belly - H * 0.04, legTop, h)
      } else if (a > neckA - L * 0.06 && h > belly) {
        part[i] = HEAD
        wt[i] = smooth(neckA - L * 0.06, neckA + L * 0.3, a)
        if (wt[i] > 0.9) { headH += h; headN++ }
      } else if (tail && a < tailA + L * 0.04) {
        part[i] = TAIL
        wt[i] = smooth(tailA + L * 0.04, aMin, a)
        tailW += w; tailN++
      }
      // its chest and flanks: what rises when it breathes
      if (part[i] === BODY) chest[i] = smooth(aH - L * 0.2, aH + L * 0.25, a) * (1 - smooth(aF - L * 0.1, aF + L * 0.3, a)) * smooth(belly - H * 0.02, belly + H * 0.2, h)
    }
    // each leg's shaft (its rear edge and its middle) and its paw, for folding it flat on the snow
    const ankle = this.ankle = H * 0.1
    const rear = this.legRear = [0, Infinity, Infinity, Infinity, Infinity], fore = [0, -Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = 0; i < n; i++) {
      const k = part[i]
      if (k < FL || k > HR || rh[i] < ankle * 1.2 || rh[i] > belly) continue
      rear[k] = Math.min(rear[k], ra[i]); fore[k] = Math.max(fore[k], ra[i])
    }
    this.legMid = [0, 0, 0, 0, 0]
    for (let k = FL; k <= HR; k++) {
      if (!isFinite(rear[k])) { rear[k] = (k <= FR ? aF : aH) - L * 0.08; fore[k] = rear[k] + L * 0.16 }
      this.legMid[k] = (rear[k] + fore[k]) / 2
    }
    const foot = this.foot = new Float32Array(n)
    for (let i = 0; i < n; i++) if (part[i] >= FL && part[i] <= HR) foot[i] = 1 - smooth(ankle * 0.7, ankle * 1.5, rh[i])
    this.lieH = belly - H * 0.015                              // how far it sinks to lie on its belly
    this.headH = headN ? headH / headN : neckH + H * 0.2       // how high it carries its head
    this.tailW = tailN ? tailW / tailN * 0.5 : 0               // its tail may hang to one side
    this.reach = aMax                                          // nose
    this.scale = mesh.getWorldScale(_v).x                      // its own units to the world's

    this.pose = SoftBody.rest()
    this._last = ''
    this.apply()
  }

  static rest() {
    return {
      pitch: 0, drop: 0,                 // the whole body: tipped back onto its haunches (front up), sunk toward the ground
      fl: 0, fr: 0, hl: 0, hr: 0,        // each leg, swung forward from its joint
      pfl: 0, pfr: 0, phl: 0, phr: 0,    // each paw, turned up on its ankle
      lie: 0,                            // its legs fold from where the body meets the ground (lying), not from the hip
      stretch: 0,                        // its front legs reach a little (a sitting animal props itself on them)
      headYaw: 0, headPitch: 0, headDrop: 0, headRoll: 0,
      tailYaw: 0, tailPitch: 0,
      breath: 0,
      yaw: 0, ma: 0, mh: 0, mw: 0,       // turned on the spot, and moved from where it was drawn (its own units)
    }
  }

  /** Bend it to `this.pose`. */
  apply() {
    const p = this.pose
    const { n, ra, rh, rw, part, wt, chest, pos, f, u, s, o, hip, aF, aH, H, foot, ankle, legMid, legRear } = this
    const leg = [0, p.fl, p.fr, p.hl, p.hr], paw = [0, p.pfl, p.pfr, p.phl, p.phr]
    const ph = hip + (this.lieH - hip) * p.lie
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
    const arr = pos.array
    for (let i = 0; i < n; i++) {
      let a = ra[i], h = rh[i], w = rw[i]
      const k = part[i], t = wt[i]
      if (k >= FL && k <= HR) {
        // a leg: swung about its hip or shoulder, less and less toward the joint
        const joint = k <= FR ? aF : aH, pa = joint + (legRear[k] - joint) * p.lie, ang = leg[k] * t
        if (paw[k] && foot[i]) { const g = paw[k] * foot[i], c = Math.cos(g), sn = Math.sin(g), da = a - legMid[k], dh = h - ankle; a = legMid[k] + da * c - dh * sn; h = ankle + da * sn + dh * c }
        if (k <= FR && p.stretch) h = hip + (h - hip) * (1 + p.stretch * t)
        if (ang) { const c = Math.cos(ang), sn = Math.sin(ang), da = a - pa, dh = h - ph; a = pa + da * c - dh * sn; h = ph + da * sn + dh * c }
      } else if (k === HEAD) {
        if (p.headYaw) { const ang = p.headYaw * t, c = Math.cos(ang), sn = Math.sin(ang), da = a - this.neckA; a = this.neckA + da * c - w * sn; w = da * sn + w * c }
        if (p.headPitch) { const ang = p.headPitch * t, c = Math.cos(ang), sn = Math.sin(ang), da = a - this.neckA, dh = h - this.neckH; a = this.neckA + da * c - dh * sn; h = this.neckH + da * sn + dh * c }
        if (p.headRoll) { const ang = p.headRoll * t, c = Math.cos(ang), sn = Math.sin(ang), dh = h - this.headH; h = this.headH + dh * c - w * sn; w = dh * sn + w * c }
        h -= p.headDrop * t
      } else if (k === TAIL) {
        if (p.tailYaw) { const ang = p.tailYaw * t, c = Math.cos(ang), sn = Math.sin(ang), da = a - this.tailA, dw = w - this.tailW; a = this.tailA + da * c - dw * sn; w = this.tailW + da * sn + dw * c }
        if (p.tailPitch) { const ang = -p.tailPitch * t, c = Math.cos(ang), sn = Math.sin(ang), da = a - this.tailA, dh = h - this.tailH; a = this.tailA + da * c - dh * sn; h = this.tailH + da * sn + dh * c }
      } else if (p.breath) {
        const b = p.breath * chest[i]
        w *= 1 + 0.05 * b; h += 0.012 * H * b
      }
      // the whole body tips about its hips, then sinks
      if (p.pitch) { const da = a - aH, dh = h - hip; a = aH + da * cp - dh * sp; h = hip + da * sp + dh * cp }
      h -= p.drop
      // turned where it stands, and moved off
      if (p.yaw) { const a2 = a * cy - w * sy; w = a * sy + w * cy; a = a2 }
      a += p.ma; h += p.mh; w += p.mw
      arr[i * 3]     = o.x + f.x * a + u.x * h + s.x * w
      arr[i * 3 + 1] = o.y + f.y * a + u.y * h + s.y * w
      arr[i * 3 + 2] = o.z + f.z * a + u.z * h + s.z * w
    }
    pos.needsUpdate = true
  }

  /** A point of the world, in its own terms (a, h, w from where it was drawn). */
  toOwn(world, out) {
    this.mesh.worldToLocal(_v.copy(world)).sub(this.o)
    return out.set(_v.dot(this.f), _v.dot(this.u), _v.dot(this.s))
  }
  /** One of its own points (a, h, w), in the world. */
  toWorld(a, h, w, out) {
    out.copy(this.o).addScaledVector(this.f, a).addScaledVector(this.u, h).addScaledVector(this.s, w)
    return this.mesh.localToWorld(out)
  }
}

// ── What a pose is made of ──────────────────────────────────────────────────
// Each is worked out from the animal's own build, so one recipe sits a fox and a bear alike.

/** Sat on its haunches: rump down, front legs propping it, hind legs folded forward under it. */
function sitPose(b, out) {
  const rump = b.hip * 0.2
  out.stretch = 0.16
  out.drop = b.hip - rump
  out.pitch = Math.asin(clamp((b.hip * (1 + out.stretch) - rump) / b.L, 0, 0.75))
  out.fl = out.fr = -out.pitch                                 // front legs stay upright
  out.hl = out.hr = 80 * D - out.pitch                         // hind legs fold forward along the ground
  out.headPitch = -out.pitch                                   // and its head stays level
  out.tailPitch = out.pitch * 0.9                              // and its tail lies along the snow
  return out
}
/** Down on its belly, front legs out ahead, hind legs tucked forward. */
function liePose(b, out) {
  out.drop = b.lieH
  out.lie = 1
  out.fl = out.fr = out.hl = out.hr = 88 * D                   // legs laid flat along the snow
  out.pfl = out.pfr = out.phl = out.phr = -84 * D              // and paws turned back down
  return out
}

const KEYS = Object.keys(SoftBody.rest())

/** Something that eases from the pose it is in toward the one it wants, and adds the small movements of being alive. */
class Critter {
  constructor(mesh, opts) {
    this.body = new SoftBody(mesh, opts)
    this.want = SoftBody.rest()
    this.t = Math.random() * 20
    this.rate = 3.2
    this._eric = new THREE.Vector3()
  }
  /** Where Eric is from here: `dist` in the world's units, `yaw` the turn (from its own facing) that looks at him. */
  see(eric) {
    const b = this.body, p = b.pose
    b.toOwn(eric, this._eric)
    const da = this._eric.x - p.ma, dw = this._eric.z - p.mw
    this.dist = Math.hypot(da, dw) * b.scale
    this.toEric = Math.atan2(dw, da)
    this.ericUp = this._eric.y * b.scale
  }
  /** Move toward `want`; `live(pose)` then adds what never stops (breathing, a tail). */
  settle(dt, calm, live) {
    const p = this.body.pose, w = this.want
    for (const k of KEYS) {
      if (k === 'ma' || k === 'mh' || k === 'mw' || k === 'yaw') continue          // where it is: set outright
      p[k] = calm ? w[k] : ease(p[k], w[k], dt, this.rate)
    }
    const keep = {}
    if (live && !calm) { for (const k of KEYS) keep[k] = p[k]; live(p) }
    this.body.apply()
    if (live && !calm) for (const k of KEYS) if (k !== 'ma' && k !== 'mh' && k !== 'mw' && k !== 'yaw') p[k] = keep[k]
  }
  clearWant() { const w = this.want, r = SoftBody.rest(); for (const k of KEYS) if (k !== 'ma' && k !== 'mh' && k !== 'mw' && k !== 'yaw') w[k] = r[k]; return w }
}

// ── A fox ──────────────────────────────────────────────────────────────────

const FOX = {
  notice: 4.6,             // how near he is before it watches him (world units)
  bolt: 2.5,               // he runs at it and gets this near: it trots off
  crowd: 0.75,             // or he simply walks right up to it
  run: [2.3, 1.6],         // how far it goes (it tries the longer first)
  speed: 3.1,
  far: 4.6,                // never farther than this from where it lives
  home: 5.5,               // he is this far off (or gone) for a while: it wanders back
}

// A fox comes from the world file as one mesh in one colour of fur, with no face at all (it never had
// one). It is given the least that makes a face: the faces that meet at the tip of its snout go dark for a
// nose, and one small dark eye is set on each side of its head, flat on the fur. They are part of its own
// mesh, so they turn and nod with its head.
const FACE_DARK = [0.012, 0.01, 0.012]
function giveFace(mesh) {
  const b = new SoftBody(mesh, { tail: true })                 // read once, for where its head is
  const { ra, rh, rw, n, L, f, u, s, o } = b
  const index = mesh.geometry.index?.array
  if (!index) return
  let tip = 0
  for (let i = 1; i < n; i++) if (ra[i] > ra[tip]) tip = i
  const headLen = ra[tip] - b.neckA
  const EXTRA = 2 * 7 + 3 * 16
  const pos = new Float32Array((n + EXTRA) * 3), col = new Float32Array((n + EXTRA) * 3).fill(1), idx = Array.from(index)
  const put = (i, a, h, w) => { pos[i * 3] = o.x + f.x * a + u.x * h + s.x * w; pos[i * 3 + 1] = o.y + f.y * a + u.y * h + s.y * w; pos[i * 3 + 2] = o.z + f.z * a + u.z * h + s.z * w }
  for (let i = 0; i < n; i++) put(i, ra[i], rh[i], rw[i])

  let made = n
  // the nose: a small dark cap over the very tip of the snout, cut from the faces that meet there and laid a hair above them
  const atTip = (i) => Math.abs(ra[i] - ra[tip]) + Math.abs(rh[i] - rh[tip]) + Math.abs(rw[i] - rw[tip]) < L * 0.006
  const T = [ra[tip], rh[tip], rw[tip]], cap = headLen * FACE.nose
  for (let t = 0, done = 0; t < index.length && done < 16; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]], at = tri.findIndex(atTip)
    if (at < 0) continue
    const first = made
    for (let c = 0; c < 3; c++) {
      const i = tri[(at + c) % 3]
      let a = ra[i] - T[0], h = rh[i] - T[1], w = rw[i] - T[2]
      const len = Math.hypot(a, h, w)
      if (c && len > cap) { a *= cap / len; h *= cap / len; w *= cap / len }
      if (!c) { a = h = w = 0 }
      put(made, T[0] + a + headLen * 0.012, T[1] + h * 1.06, T[2] + w * 1.06); col.set(FACE_DARK, made * 3); made++
    }
    idx.push(first, first + 1, first + 2)
    done++
  }

  // the eyes: where a line through the head from side to side comes out, a little back and up from the nose
  const aE = ra[tip] - headLen * FACE.back, hE = rh[tip] + headLen * FACE.up, r = headLen * FACE.size
  for (const side of [-1, 1]) {
    let best = null
    for (let t = 0; t < index.length; t += 3) {
      const [i, j, k] = [index[t], index[t + 1], index[t + 2]]
      const d = (ra[j] - ra[i]) * (rh[k] - rh[i]) - (ra[k] - ra[i]) * (rh[j] - rh[i])
      if (Math.abs(d) < 1e-12) continue
      const wj = ((aE - ra[i]) * (rh[k] - rh[i]) - (ra[k] - ra[i]) * (hE - rh[i])) / d, wk = ((ra[j] - ra[i]) * (hE - rh[i]) - (aE - ra[i]) * (rh[j] - rh[i])) / d
      if (wj < 0 || wk < 0 || wj + wk > 1) continue
      const w = rw[i] + (rw[j] - rw[i]) * wj + (rw[k] - rw[i]) * wk
      if (!best || side * w > side * best.w) best = { w, i, j, k }
    }
    if (!best) continue
    // the fur's own slope there, so the eye lies flat on it
    const A = new THREE.Vector3(ra[best.i], rh[best.i], rw[best.i]), N = new THREE.Vector3(ra[best.j], rh[best.j], rw[best.j]).sub(A).cross(new THREE.Vector3(ra[best.k], rh[best.k], rw[best.k]).sub(A)).normalize()
    if (N.z * side < 0) N.negate()
    const T1 = new THREE.Vector3(1, 0, 0).addScaledVector(N, -N.x).normalize(), T2 = new THREE.Vector3().crossVectors(N, T1)
    const C = new THREE.Vector3(aE, hE, best.w).addScaledVector(N, r * 0.22)
    const c = made
    put(made, C.x, C.y, C.z); col.set(FACE_DARK, made * 3); made++
    for (let q = 0; q < 6; q++) {
      const ang = q / 6 * Math.PI * 2, P = C.clone().addScaledVector(T1, Math.cos(ang) * r * FACE.long).addScaledVector(T2, Math.sin(ang) * r).addScaledVector(N, -r * 0.2)
      put(made, P.x, P.y, P.z); col.set(FACE_DARK, made * 3); made++
    }
    for (let q = 0; q < 6; q++) { const p0 = c + 1 + q, p1 = c + 1 + (q + 1) % 6; idx.push(c, p0, p1, c, p1, p0) }   // seen from either side
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, made * 3), 3))
  g.setAttribute('color', new THREE.BufferAttribute(col.slice(0, made * 3), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  mesh.geometry = g                                            // its own: two foxes drawn from one model no longer share it
  mesh.material.vertexColors = true
  mesh.material.needsUpdate = true
}
// where an eye sits, in lengths of the head (nose tip to neck): how far back from the nose, how far above it, how big, how long for its height
const FACE = { back: 0.3, up: 0.2, size: 0.05, long: 1.25, nose: 0.085 }

class Fox extends Critter {
  constructor(mesh) {
    try { giveFace(mesh) } catch (err) { console.warn('[arctic] a fox keeps its plain face:', err) }
    super(mesh, { tail: true })
    this.sitting = Math.random() < 0.5
    this.mood = rand(3, 14)              // seconds to its next change of mind
    this.state = 'idle'                  // idle, trot, alert
    this.path = []                       // where it has trotted to, back to where it lives: [{a, w, h}]
    this.to = null
    this.gait = 0
    this.away = 0                        // seconds he has been far off
    this.lastDist = Infinity
    this.wait = 0
    this.look = 0; this.lookUp = 0
  }

  /**
   * @param {object} c  `eric` (world), `here` he is on Arctic, `fast` he is sprinting, `moving`,
   *                    `ground(x, z)` the snow under a world point: `{ ok, snow, y }`, `calm` reduced motion
   */
  update(dt, c) {
    this.t += dt
    const b = this.body, p = b.pose
    this.see(c.eric)
    const near = c.here && this.dist < FOX.notice
    const closing = (this.lastDist - this.dist) / Math.max(dt, 1e-3)
    this.lastDist = this.dist

    if (this.state === 'trot') this._trot(dt)
    else {
      // off it goes: he ran at it, or walked right up
      const startled = c.here && !c.calm && ((c.fast && c.moving && this.dist < FOX.bolt && closing > 0.4) || this.dist < FOX.crowd)
      if (startled && this._flee(c)) { /* trotting now */ }
      else if (this.path.length && !c.calm) {
        // he has gone, or left it alone: back the way it came
        this.away = c.here && this.dist < FOX.home ? 0 : this.away + dt
        if (this.away > 3.5 + this.path.length) { this.to = this.path.length > 1 ? this.path[this.path.length - 2] : { a: 0, w: 0, h: 0 }; this.path.pop(); this.state = 'trot'; this.homing = true; this._h = p.mh }
      }
    }

    const w = this.clearWant()
    if (this.state === 'trot') {
      this.rate = 9
      w.tailPitch = 0.35; w.headPitch = 0.1
    } else {
      this.rate = 3.4
      if (this.state === 'alert' && (this.wait -= dt) <= 0) { this.state = 'idle'; this.sitting = true; this.mood = rand(6, 16) }
      if (this.state === 'idle' && (this.mood -= dt) <= 0) { this.sitting = !this.sitting; this.mood = rand(7, 20) }
      if (this.state === 'idle' && this.sitting) { sitPose(b, w); w.tailYaw = 0.9 }
      // it turns to face him after a run; at home it turns back the way it was drawn
      const face = this.state === 'alert' || (near && this.path.length) ? this.toEric : this.path.length ? p.yaw : 0
      if (!c.calm) p.yaw += turn(p.yaw, face) * (1 - Math.exp(-dt * 3.5))
      // watching him: its head follows, as far as a neck goes, and tips up when he is close
      const yaw = near ? clamp(turn(p.yaw, this.toEric), -1.25, 1.25) : 0.35 * Math.sin(this.t * 0.31) * Math.max(0, Math.sin(this.t * 0.13 + 1))
      this.look = c.calm ? yaw : ease(this.look, yaw, dt, near ? 5 : 1.6)
      this.lookUp = ease(this.lookUp, near ? clamp((2.6 - this.dist) * 0.16, 0, 0.3) : 0, dt, 3)
      w.headYaw = this.look
      w.headPitch += this.lookUp
    }
    this.settle(dt, c.calm, (q) => {
      const trot = this.state === 'trot' ? 1 : 0
      q.breath = 0.5 + 0.5 * Math.sin(this.t * 2.6)
      q.tailYaw += (trot ? 0.22 * Math.sin(this.gait) : 0.1 * Math.sin(this.t * 1.3) + 0.05 * Math.sin(this.t * 3.1))
      q.headRoll += near && !trot ? 0.07 * Math.sin(this.t * 0.7) : 0
      if (trot) {
        // a trot: each front leg with the hind leg on the other side
        const s = Math.sin(this.gait) * 0.62
        q.fl += s; q.hr += s; q.fr -= s; q.hl -= s
        q.mh += Math.abs(Math.cos(this.gait)) * b.H * 0.035
        q.headPitch += 0.05 * Math.sin(this.gait * 2)
      }
    })
    if (this.state === 'trot') p.mh = this._h                  // (the bob was only for the picture)
  }

  /** Is it (or the spot it is trotting to) within `r` of this place in the world? */
  standsNear(x, z, r) {
    const b = this.body, p = b.pose, at = this.state === 'trot' && this.to ? this.to : { a: p.ma, w: p.mw }
    b.toWorld(at.a, 0, at.w, _u)
    return Math.hypot(_u.x - x, _u.z - z) < r
  }

  /** Somewhere to trot to, away from him, on open snow. */
  _flee(c) {
    const b = this.body, p = b.pose
    if (this.path.length >= 3) return false
    b.toWorld(p.ma, p.mh, p.mw, _v)
    const dx = _v.x - c.eric.x, dz = _v.z - c.eric.z, base = Math.atan2(dx, dz)
    for (const far of FOX.run) for (const off of [0, 0.55, -0.55, 1.1, -1.1]) {
      const x = _v.x + Math.sin(base + off) * far, z = _v.z + Math.cos(base + off) * far
      const end = c.ground(x, z), half = c.ground((x + _v.x) / 2, (z + _v.z) / 2)
      if (!end.ok || !end.snow || !half.ok || !half.snow) continue
      b.toOwn(_w.set(x, end.y, z), _w)
      if (Math.hypot(_w.x, _w.z) * b.scale > FOX.far) continue
      if (c.foxes?.some(o => o !== this && o.standsNear(x, z, 0.62))) continue      // not onto another fox
      this.to = { a: _w.x, w: _w.z, h: _w.y }
      this.path.push(this.to)
      this.state = 'trot'; this.homing = false; this.sitting = false; this.away = 0; this._h = p.mh
      return true
    }
    return false
  }

  _trot(dt) {
    const b = this.body, p = b.pose, to = this.to
    const da = to.a - p.ma, dw = to.w - p.mw, d = Math.hypot(da, dw)
    const step = (FOX.speed * (this.homing ? 0.62 : 1) / b.scale) * dt
    this.gait += dt * (this.homing ? 11 : 15)
    if (d <= step) {
      p.ma = to.a; p.mw = to.w; p.mh = this._h = to.h
      this.state = 'alert'; this.wait = this.homing ? 0.2 : rand(2.4, 4)
      return
    }
    p.yaw += turn(p.yaw, Math.atan2(dw, da)) * (1 - Math.exp(-dt * 12))
    p.ma += da / d * step; p.mw += dw / d * step
    // the ground between here and there is taken as one even slope
    this._h = p.mh = p.mh + (to.h - p.mh) * Math.min(1, step / d)
  }
}

// ── The bear ───────────────────────────────────────────────────────────────

const BEAR = { notice: 5.2 }
// what it does, and for how long; when he is near it is awake more
const ACTS = {
  sleep: [16, 30], doze: [5, 9], lick: [6, 10], sit: [6, 11], stand: [4, 7], sniff: [5, 9],
}
const NEXT = {
  sleep: ['doze'], doze: ['lick', 'sit', 'sleep'], lick: ['doze', 'sit', 'sleep'],
  sit: ['stand', 'lick', 'doze'], stand: ['sniff', 'sit'], sniff: ['stand', 'sit', 'doze'],
}

class Bear extends Critter {
  constructor(mesh) {
    super(mesh, { tail: false })
    mesh.material.side = THREE.DoubleSide        // his skin is folded in places: seen from both sides, no crack shows the sky through him
    mesh.material.shadowSide = THREE.BackSide
    this.act = 'sleep'
    this.left = rand(...ACTS.sleep)
    this.look = 0
    this.woke = 0
    this.rate = 2.2
    // asleep from the first frame: this is how he should be found
    this._pose({ near: false })
    Object.assign(this.body.pose, this.want)
    this.body.apply()
  }

  _go(act) { this.act = act; this.left = rand(...ACTS[act]) }

  update(dt, c) {
    this.t += dt
    this.see(c.eric)
    const near = c.here && this.dist < BEAR.notice
    // he has come near while it slept: its head comes up to see who it is
    if (near && this.act === 'sleep' && !this.woke) { this._go('doze'); this.woke = 1 }
    if (!near) this.woke = 0
    if ((this.left -= dt) <= 0) {
      let options = NEXT[this.act]
      if (!near) options = options.concat(this.act === 'sleep' ? [] : ['sleep', 'sleep'])       // left alone, it mostly sleeps
      else options = options.filter(a => a !== 'sleep' || Math.random() < 0.35)
      this._go(options[Math.floor(Math.random() * options.length)] || 'doze')
    }
    this._pose({ near })
    const a = this.act
    this.settle(dt, c.calm, (q) => {
      // asleep it breathes slow and deep; awake, quicker and lighter
      q.breath = a === 'sleep' ? 0.5 + 0.5 * Math.sin(this.t * 1.5) : 0.35 + 0.35 * Math.sin(this.t * 2.3)
      if (a === 'sleep') q.headDrop += this.body.H * 0.012 * Math.sin(this.t * 1.5)
      if (a === 'lick') {
        // long slow licks down one paw, which lifts to meet them
        const lick = Math.sin(this.t * 4.4)
        q.headPitch += 0.09 * lick; q.headDrop += this.body.H * 0.02 * lick
        q.fl += 0.07 * lick; q.pfl += 0.12 * lick
      }
      if (a === 'sniff') { q.headYaw += 0.3 * Math.sin(this.t * 0.9); q.headPitch += 0.05 * Math.sin(this.t * 5.2) }
      if (a === 'sit' || a === 'stand') q.headRoll += 0.05 * Math.sin(this.t * 0.6)
    })
  }

  _pose(c) {
    const b = this.body, w = this.clearWant(), a = this.act
    const yaw = c.near ? clamp(this.toEric, -1.15, 1.15) : 0
    const idle = 0.5 * Math.sin(this.t * 0.27) * Math.max(0, Math.sin(this.t * 0.11 + 0.6))
    this.rate = a === 'sleep' ? 1.5 : 2.4
    if (a === 'sleep') {
      liePose(b, w)
      w.headDrop = b.headH - b.belly - b.H * 0.2; w.headPitch = -0.2; w.headYaw = 0.42; w.headRoll = 0.25
    } else if (a === 'doze') {
      liePose(b, w)
      w.headDrop = b.H * 0.06; w.headPitch = 0.12; w.headYaw = c.near ? yaw : idle
    } else if (a === 'lick') {
      liePose(b, w)
      w.headDrop = b.headH - b.belly - b.H * 0.34; w.headPitch = -0.5; w.headYaw = -0.22; w.fl = 122 * D; w.pfl = -46 * D
    } else if (a === 'sit') {
      sitPose(b, w)
      w.headYaw = c.near ? yaw : idle; w.headPitch += 0.08
    } else if (a === 'stand') {
      w.headYaw = c.near ? yaw : idle; w.headPitch = 0.06
    } else if (a === 'sniff') {
      w.headPitch = -0.62; w.headDrop = b.H * 0.2; w.fl = 0.1; w.fr = 0.1; w.pitch = -0.07
    }
    this.look = w.headYaw
  }
}

// ── All of them ─────────────────────────────────────────────────────────────

export class Critters {
  constructor() {
    this.foxes = []
    this.bear = null
    this.ready = false
  }

  /**
   * Take the foxes and the bear out of the world.
   * @param {THREE.Object3D} model            the world
   * @param {(o: THREE.Object3D) => string} nameOf  an object's name in the world file (`arctic:fox_1`)
   */
  read(model, nameOf) {
    for (const top of model.children) {
      const name = nameOf(top) || ''
      const fox = /^arctic:fox_\d+$/.test(name), bear = name === 'arctic:polar_bear'
      if (!fox && !bear) continue
      let mesh = null
      top.traverse(o => { if (o.isMesh && !mesh) mesh = o })
      if (!mesh) continue
      top.updateWorldMatrix(true, true)
      try {
        if (fox) this.foxes.push(new Fox(mesh))
        else this.bear = new Bear(mesh)
      } catch (err) { console.warn('[arctic]', name, 'stays as it was drawn:', err) }
    }
    this.ready = this.foxes.length > 0 || !!this.bear
    return this.ready
  }

  /** Every animal, for tests: `critters.all`. */
  get all() { return this.bear ? [...this.foxes, this.bear] : this.foxes }

  /** @param {object} c see Fox.update */
  update(dt, c) {
    if (!this.ready) return
    c.foxes = this.foxes
    for (const f of this.foxes) f.update(dt, c)
    this.bear?.update(dt, c)
  }
}
