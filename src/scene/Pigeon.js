// The carrier pigeon that takes a sent message away (scene/MessageFlight.js), and the feathers it sheds.
//
// Blocked out the way a modeller would: a lofted body, a head that holds itself level, a wing in three
// parts with every flight feather a blade of its own, a tail that fans. Flat colour, one face one shade.
// It carries the letter by its top edge and never lets go of it.
import * as THREE from 'three'
import { Kit, M, V, clamp, flatPaint, hash, lerp, rnd, sstep, tint } from './lowpoly.js'

export function makePigeon() {
  const group = new THREE.Group(), bird = new THREE.Group(), SIZE = 1.05; bird.scale.setScalar(SIZE); group.add(bird)
  const plume = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, side: THREE.DoubleSide, emissive: '#9aa6bd', emissiveIntensity: 0.17 })

  // the body: rings from the root of the tail to the top of the neck [z, middle height, half width, half height]
  const RINGS = [[-0.205, 0.016, 0.022, 0.016], [-0.150, 0.008, 0.058, 0.048], [-0.070, -0.004, 0.090, 0.084], [0.015, -0.008, 0.104, 0.102], [0.095, -0.004, 0.100, 0.104], [0.150, 0.016, 0.080, 0.090], [0.186, 0.052, 0.056, 0.064], [0.208, 0.090, 0.045, 0.047]], SIDES = 10
  const rim = (r, j) => { const a = j / SIDES * Math.PI * 2, [z, cy, rx, ry] = RINGS[r]; return V(Math.sin(a) * rx, cy + Math.cos(a) * ry, z) }
  const coat = (p) => {
    if (p.z > 0.172) return p.y > 0.062 ? '#58a391' : '#8d73b5'          // the sheen on its neck: green over purple
    if (p.z > 0.12) return p.y < 0 ? '#a596be' : '#97a2b1'               // the crop
    if (p.y < -0.045) return p.z < -0.12 ? '#aab3be' : '#d6dbe2'         // pale underneath
    if (p.y > 0.02 && p.z < -0.085) return '#f1f2f4'                      // the white rump
    return '#b3bcc8'
  }
  const bk = new Kit(), mid = V()
  for (let r = 0; r < RINGS.length - 1; r++) for (let j = 0; j < SIDES; j++) {
    const a = rim(r, j), b = rim(r, j + 1), c = rim(r + 1, j + 1), d = rim(r + 1, j), n = r * SIDES + j
    bk.tri(a, b, c, tint(coat(mid.copy(a).add(b).add(c).divideScalar(3)), n))
    bk.tri(a, c, d, tint(coat(mid.copy(a).add(c).add(d).divideScalar(3)), n + 0.5))
  }
  for (let j = 0; j < SIDES; j++) bk.tri(V(0, 0.016, -0.215), rim(0, j), rim(0, j + 1), '#9aa4b0')
  for (const s of [-1, 1]) {                                              // feet, tucked up under it
    bk.box(0.018, 0.016, 0.062, s * 0.034, -0.088, -0.092, '#d9685c', null, 0.2)
    for (const a of [-0.35, 0, 0.35]) bk.box(0.007, 0.007, 0.036, s * 0.034 + Math.sin(a) * 0.02, -0.098, -0.136, '#c9564c', null, 0.2, a)
  }
  bird.add(bk.mesh(plume))

  // the head, on its own so it can stay level while the body works
  const head = new THREE.Group(), HEAD_Y = 0.092; head.position.set(0, HEAD_Y, 0.205); bird.add(head)
  const hk = new Kit()
  hk.add(new THREE.IcosahedronGeometry(1, 1), M(0, 0.04, 0.034, 0.053, 0.05, 0.06), '#8793a5', (c, x, y, z, i) => { if (y < 0.02) c.set('#7c889b'); c.offsetHSL(0, 0, (hash(i) - 0.5) * 0.03) })
  hk.add(new THREE.ConeGeometry(0.02, 0.075, 5), M(0, 0.03, 0.118, 1, 1, 1, Math.PI / 2 + 0.16, 0, 0), '#3b3a45')
  hk.add(new THREE.IcosahedronGeometry(1, 0), M(0, 0.045, 0.088, 0.019, 0.012, 0.02), '#f1ede6')                    // the white cere over its beak
  for (const s of [-1, 1]) {
    hk.add(new THREE.IcosahedronGeometry(0.0155, 1), M(s * 0.046, 0.05, 0.052), '#f08a2e')
    hk.add(new THREE.IcosahedronGeometry(0.0085, 0), M(s * 0.057, 0.051, 0.056), '#16161c')
  }
  head.add(hk.mesh(plume))

  // the letter, held by its top edge and streaming back under its chin. It never lets go.
  const env = new THREE.Group(); env.position.set(0, 0.024, 0.146); head.add(env)
  const ek = new Kit(), EW = 0.2, EH = 0.13, TOPE = 0.012
  ek.box(EW, EH, 0.006, 0, TOPE - EH / 2, 0, '#fbf7ee')
  ek.tri(V(-EW / 2, TOPE, 0.0036), V(EW / 2, TOPE, 0.0036), V(0, TOPE - EH * 0.56, 0.0036), '#eee3cf')            // the flap
  ek.add(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 7), M(0, TOPE - EH * 0.55, 0.005, 1, 1, 1, Math.PI / 2, 0, 0), '#c13a2e')   // the wax
  for (let i = 0; i < 3; i++) ek.box(0.09 - i * 0.016, 0.006, 0.001, -0.02 - i * 0.008, TOPE - 0.062 - i * 0.02, -0.0036, '#b3ab9d')   // the address
  ek.box(0.03, 0.036, 0.001, 0.068, TOPE - 0.03, -0.0036, '#4f8fbf')                                                // the stamp
  env.add(ek.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide, emissive: '#fff4dc', emissiveIntensity: 0.26 })))

  /** A feather lying along -z from its root. `cut`: [how far along, how wide there], root to tip; `ink`: a colour for each stretch between. */
  const blade = (kit, L, w, cut, ink, { x = 0, y = 0, yaw = 0, droop = 0, seed = 0 } = {}) => {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, 0)
    const pt = (f, wf, s) => V(s * w * 0.5 * wf, -droop * f * f, -L * f).applyMatrix4(m)
    for (let i = 0; i < cut.length - 1; i++) {
      const [f0, w0] = cut[i], [f1, w1] = cut[i + 1]
      kit.quad(pt(f0, w0, -1), pt(f0, w0, 1), pt(f1, w1, 1), pt(f1, w1, -1), tint(ink[i], seed * 7 + i, 0.025))
    }
  }
  const GREY = '#aeb7c3', BAR = '#3d434e', PALE = '#9ea8b4'

  // the tail: seven feathers with a dark band, fanned out or drawn in
  const tail = new THREE.Group(); tail.position.set(0, 0.016, -0.19); bird.add(tail)
  const quills = []
  for (let i = -3; i <= 3; i++) {
    const k = new Kit()
    blade(k, 0.185 - Math.abs(i) * 0.008, 0.05, [[0, 0.45], [0.3, 0.95], [0.6, 1], [0.86, 1], [0.95, 0.85], [1, 0.4]], ['#a2abb7', '#99a3af', BAR, BAR, '#8f99a6'], { y: -Math.abs(i) * 0.0022, droop: 0.012, seed: i + 9 })
    const m = k.mesh(plume); tail.add(m); quills.push({ m, i })
  }

  // a wing: upper arm, forearm and hand. The two dark bars cross the inner feathers, as on a real rock pigeon.
  const A = 0.085, F = 0.125, H = 0.075
  const inner = (kit, x, L, yaw, seed) => blade(kit, L, 0.047, [[0, 0.6], [0.36, 1], [0.5, 1], [0.76, 1], [0.9, 0.9], [1, 0.45]], [GREY, BAR, GREY, BAR, PALE], { x, yaw, droop: 0.01, seed })
  /** The small feathers over the front of the wing from x0 to x1: grey above, white beneath. */
  const coverts = (kit, x0, x1, lead0, lead1, back0, back1, seed) => {
    const N = 3
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N, xa = lerp(x0, x1, u0), xb = lerp(x0, x1, u1), la = lerp(lead0, lead1, u0), lb = lerp(lead0, lead1, u1), ba = lerp(back0, back1, u0), bb = lerp(back0, back1, u1)
      kit.quad(V(xa, 0, la), V(xb, 0, lb), V(xb, 0.017, lb - 0.028), V(xa, 0.017, la - 0.028), tint('#a4aebb', seed + i))
      kit.quad(V(xa, 0.017, la - 0.028), V(xb, 0.017, lb - 0.028), V(xb, 0.006, bb), V(xa, 0.006, ba), tint('#b6bfcb', seed + i + 5))
      kit.quad(V(xa, 0, la), V(xb, 0, lb), V(xb, -0.007, bb - 0.035), V(xa, -0.007, ba - 0.035), tint('#f2f3f5', seed + i + 9, 0.02))
    }
  }
  const wings = []
  for (const s of [-1, 1]) {
    const mirror = new THREE.Group(); mirror.scale.x = s; bird.add(mirror)
    const arm = new THREE.Group(); arm.position.set(0.066, 0.06, 0.078); mirror.add(arm)
    const fore = new THREE.Group(); fore.position.x = A; arm.add(fore)
    const hand = new THREE.Group(); hand.position.x = F; fore.add(hand)
    const ak = new Kit(); coverts(ak, -0.02, A, 0.04, 0.05, -0.05, -0.05, 1)
    for (let i = 0; i < 3; i++) inner(ak, 0.012 + i * 0.03, 0.14 + i * 0.008, 0.12 - i * 0.06, 20 + i)
    arm.add(ak.mesh(plume))
    const fk = new Kit(); coverts(fk, 0, F, 0.05, 0.046, -0.05, -0.045, 11)
    for (let i = 0; i < 5; i++) inner(fk, 0.008 + i * 0.027, 0.158 + i * 0.004, -i * 0.03, 30 + i)
    fore.add(fk.mesh(plume))
    const wk = new Kit(); coverts(wk, 0, H, 0.046, 0.012, -0.04, -0.02, 21)
    hand.add(wk.mesh(plume))
    const prim = []                                                                             // the eight long feathers of the hand
    for (let i = 0; i < 8; i++) {
      const u = i / 7, k = new Kit()
      blade(k, [0.165, 0.182, 0.2, 0.216, 0.229, 0.236, 0.228, 0.2][i], lerp(0.045, 0.031, u), [[0, 0.55], [0.3, 1], [0.5, 1], [0.8, 0.9], [1, 0.3]], ['#a6afbb', '#8f99a6', '#6a7380', '#454c57'], { droop: 0.012, seed: 40 + i })
      const m = k.mesh(plume); m.position.set(u * H, -0.001 * i, 0); m.rotation.order = 'YXZ'; hand.add(m)
      prim.push({ m, fan: lerp(0.2, 1.22, Math.pow(u, 0.9)), u })
    }
    wings.push({ arm, fore, hand, prim })
  }

  let beat = 0, glide = 0, time = 0
  /**
   * One step of its flying. `rate`: beats a second. `effort`: 0 a glide, 1 flapping. `nose`: how far its body is
   * pitched up, which its head undoes. `flare`: how much wider than usual its tail is fanned.
   */
  const fly = (dt, rate, effort, nose = 0, flare = 0) => {
    time += dt
    glide += ((1 - effort) - glide) * Math.min(1, dt * 7)
    beat += dt * rate * Math.PI * 2 * (1 - 0.7 * glide)
    const p = beat - 0.25 * (1 - Math.cos(beat))                       // the stroke down takes longer than the stroke up
    const c = Math.cos(p), sn = Math.sin(p), fold = Math.max(0, -sn), g = glide, amp = 0.6 + 0.32 * clamp((rate - 6) / 3.5, 0, 1)
    for (const w of wings) {
      // down: the wing reaches forward, flat and wide. Up: it folds at the wrist and lets the air through.
      w.arm.rotation.set(lerp(0.22 * sn, 0.04, g), lerp(0.3 * fold - 0.12 * Math.max(0, sn), 0.05, g), lerp(0.08 + amp * c, 0.2, g))
      w.fore.rotation.set(0, lerp(-0.22 * fold, 0, g), lerp(-0.14 + 0.5 * amp * Math.cos(p - 0.7), -0.1, g))
      w.hand.rotation.set(0, lerp(0.85 * fold, 0.12, g), lerp(-0.1 + 0.6 * amp * Math.cos(p - 1.35), -0.08, g))
      const open = lerp(1 - 0.42 * fold, 0.92, g)
      for (const f of w.prim) { f.m.rotation.y = -f.fan * open; f.m.rotation.z = lerp(0.55 * fold * f.u, 0, g) }
    }
    // each stroke down lifts the body; the head rides it out, so the letter stays steady
    const bob = -0.024 * c * (1 - g), rock = 0.05 * sn * (1 - g)
    bird.position.y = bob; bird.rotation.x = rock
    head.position.y = HEAD_Y - 0.6 * bob / SIZE; head.rotation.x = nose * 0.75 - rock
    tail.rotation.x = lerp(0.1 * Math.cos(p - 0.6), 0.04, g) - nose * 0.3
    const spread = lerp(0.5, 0.95, g) + flare
    for (const q of quills) q.m.rotation.y = -q.i * 0.125 * spread
    env.rotation.set(0.95 + 0.15 * Math.sin(p - 1.2) * (1 - g) + 0.05 * Math.sin(time * 13), 0, 0.1 * Math.sin(time * 7.3))
  }
  fly(0, 0, 0)
  group.name = 'pigeon'
  group.visible = false
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.raycast = () => {} } })
  return { group, fly, bird }
}

const _up = V(), _fwd = V(), _q = new THREE.Quaternion(), _basis = new THREE.Matrix4(), X = V(1, 0, 0), Z = V(0, 0, 1)

/** The feathers it sheds: each one rocks down the way a feather does, and lies on the sand a while. */
export class Feathers {
  /**
   * @param {number} n        how many can be about at once
   * @param {THREE.Vector3} down   the middle of the planet, in the space they are added to
   * @param {(p: THREE.Vector3) => number} groundAt  how high the ground is under a point there (its y)
   */
  constructor(n, down, groundAt) {
    this.group = new THREE.Group()
    this.group.name = 'feathers'
    this.down = down; this.groundAt = groundAt
    const k = new Kit(), L = 0.17, W = 0.052, cut = [[0.14, 0.2], [0.36, 1], [0.74, 0.9], [1, 0.1]], ink = ['#f4f5f7', '#bcc4ce', '#98a2af']
    const bow = (f) => 0.012 * Math.sin(f * Math.PI), z = (f) => L * (0.5 - f)
    for (let i = 0; i < cut.length - 1; i++) for (const s of [-1, 1]) {
      const [f0, w0] = cut[i], [f1, w1] = cut[i + 1]
      k.quad(V(0, bow(f0), z(f0)), V(s * W * 0.5 * w0, bow(f0) - 0.007 * w0, z(f0) + 0.012), V(s * W * 0.5 * w1, bow(f1) - 0.007 * w1, z(f1) + 0.012), V(0, bow(f1), z(f1)), ink[i])
    }
    k.box(0.006, 0.006, L * 0.3, 0, 0.002, L * 0.38, '#f1ece0')              // the quill
    const g = k.geometry()
    this.list = Array.from({ length: n }, () => {
      const m = new THREE.Mesh(g, flatPaint({ side: THREE.DoubleSide, transparent: true, roughness: 0.9, emissive: '#aab4c4', emissiveIntensity: 0.22 }))
      m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.scale.setScalar(1.25)
      this.group.add(m)
      return { m, v: V(), side: V(), life: 0, age: 0, ph: 0, w: 3, amp: 0.2, down: false }
    })
    this._next = 0
  }

  drop(p, v, life = 6.5) {
    const f = this.list[this._next++ % this.list.length]
    f.m.position.copy(p); f.v.copy(v); f.life = life; f.age = 0; f.down = false
    f.side.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); f.ph = rnd(0, 6.28); f.w = rnd(2.7, 3.6); f.amp = rnd(0.16, 0.3)
    f.m.visible = true
  }

  clear() { for (const f of this.list) { f.life = 0; f.m.visible = false } }

  update(dt) {
    for (const f of this.list) {
      if (f.life <= 0) continue
      f.life -= dt; f.age += dt
      const p = f.m.position, up = _up.copy(p).sub(this.down).normalize()
      f.side.addScaledVector(up, -f.side.dot(up)).normalize()
      _fwd.crossVectors(up, f.side)
      _basis.makeBasis(f.side, up, _fwd)
      if (!f.down) {
        const ease = sstep(0.1, 0.8, f.age), sw = f.w * f.age + f.ph
        f.v.multiplyScalar(Math.exp(-3.2 * dt))                              // the throw dies away, then it only drifts
        p.addScaledVector(f.v, dt).addScaledVector(f.side, Math.cos(sw) * f.amp * f.w * ease * dt).addScaledVector(up, -(0.4 + 0.3 * Math.abs(Math.cos(sw))) * ease * dt)
        // it lies flat on the air and rocks with each swing; fresh from the bird it still tumbles
        f.m.quaternion.setFromRotationMatrix(_basis).multiply(_q.setFromAxisAngle(Z, 0.85 * Math.sin(sw) * ease)).multiply(_q.setFromAxisAngle(X, (1 - ease) * f.age * 11 + 0.25 * Math.cos(sw) * ease))
        const g = this.groundAt(p)
        if (p.y < g + 0.03) { f.down = true; f.life = Math.min(f.life, 3.2); p.y = g + 0.014 }
      } else f.m.quaternion.slerp(_q.setFromRotationMatrix(_basis), Math.min(1, dt * 8))
      f.m.material.opacity = clamp(f.life / 0.9, 0, 1)
      if (f.life <= 0) f.m.visible = false
    }
  }
}
