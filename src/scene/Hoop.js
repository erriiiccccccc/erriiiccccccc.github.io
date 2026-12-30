// The basketball hoop on Meadow, and a game that never stops (Eric, 30 Dec 2026: "a basketball thats infront of
// it thats like non stop animating ... no need character ... a floating hand and basketball and the hoop").
// A small court painted on the grass, a hoop with a glass board and a net, a ball, and two white gloves that
// play it with nobody in them: they dribble, cross over, go behind the back, spin, pull up and shoot, and now
// and then go to the rim and dunk. He walks through all of it.
//
// Everything is in the space of the rim (`frame`): the ground under the rim's middle at 0, +z out into the court,
// +x to the right of someone on the court who faces the hoop.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, lerp, sstep } from './lowpoly.js'
import { canvasTexture, reflection } from './propKit.js'
import { laid } from './courtKit.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
const RIM_H = 2.55, RIM_R = 0.2, BOARD_Z = -0.33
const BALL = 0.135                                   // the ball's radius
const HIGH = 0.98, LOW = 0.7                         // where a hand meets the ball in a dribble: easy, and low for a crossover
const COURT = { half: 1.15, back: -1.05, straight: 0.95 }      // its width, its baseline, and where its round end begins
const UP = V(0, 1, 0)
const ease = (t) => t * t * (3 - 2 * t)
const rnd = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

/** A cartoon glove: a round palm, four fingers a little curled, a thumb, a cuff with a band. Palm down, fingers to +z. */
export function glove(side) {
  const parts = [], add = (g, m) => { g.applyMatrix4(m); parts.push(g.index ? g.toNonIndexed() : g) }
  const palm = new THREE.SphereGeometry(1, 18, 12)
  add(palm, M(0, 0, 0, 0.066, 0.03, 0.074))
  for (let i = 0; i < 4; i++) {
    const fan = (i - 1.5) * 0.2, x = (i - 1.5) * 0.034, long = [0.07, 0.082, 0.078, 0.062][i]
    const root = V(x, 0, 0.055), dir1 = V(Math.sin(fan), -0.16, Math.cos(fan)).normalize(), knuckle = root.clone().addScaledVector(dir1, long * 0.55)
    const dir2 = V(Math.sin(fan), -0.62, Math.cos(fan) * 0.9).normalize(), tip = knuckle.clone().addScaledVector(dir2, long * 0.5)
    for (const [a, b] of [[root, knuckle], [knuckle, tip]]) {
      const g = new THREE.CapsuleGeometry(0.0185, a.distanceTo(b), 4, 10)
      add(g, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)))
    }
  }
  {
    const a = V(-side * 0.055, -0.004, 0.012), b = V(-side * 0.098, -0.03, 0.052)
    add(new THREE.CapsuleGeometry(0.021, a.distanceTo(b), 4, 10), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)))
  }
  const white = []
  for (const g of parts) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); white.push(g) }
  // the cuff: the glove widens back from the wrist to a rolled edge, dark inside, with a band in the ball's colour;
  // and the three stitched lines on its back that such gloves have
  const flat = (g) => g.applyMatrix4(M(0, 0, 0, 1, 0.74, 1))
  const tube = flat(new THREE.CylinderGeometry(0.041, 0.054, 0.07, 20, 1, true).applyMatrix4(M(0, 0.003, -0.088, 1, 1, 1, Math.PI / 2, 0, 0)))
  const roll = flat(new THREE.TorusGeometry(0.054, 0.011, 8, 22).applyMatrix4(M(0, 0.003, -0.123)))
  const dark = flat(new THREE.CircleGeometry(0.05, 20).applyMatrix4(M(0, 0.003, -0.118, 1, 1, 1, 0, Math.PI, 0)))
  const band = flat(new THREE.CylinderGeometry(0.0475, 0.0505, 0.017, 20, 1, true).applyMatrix4(M(0, 0.003, -0.092, 1, 1, 1, Math.PI / 2, 0, 0)))
  const darts = [-1, 0, 1].map(i => new THREE.CapsuleGeometry(0.0034, 0.04, 3, 6).applyMatrix4(M(i * 0.026, 0.0285 - Math.abs(i) * 0.0035, 0.0, 1, 1, 1, Math.PI / 2, 0, i * 0.1)))
  const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g }
  const all = [...white.map(g => col(g, '#ffffff')), col(tube, '#ffffff'), col(roll, '#f1f2f4'), col(dark, '#20242e'), col(band, '#ee6a2c'), ...darts.map(g => col(g, '#b9bec9'))]
  let count = 0; for (const g of all) count += g.attributes.position.count
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), colr = new Float32Array(count * 3)
  let o = 0
  for (const g of all) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); colr.set(g.attributes.color.array, o); o += g.attributes.position.array.length }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(colr, 3))
  out.scale(1.5, 1.5, 1.5)
  return out
}

/** The ball's skin: orange pebbled leather and the eight black seams. */
function ballTexture() {
  return canvasTexture(512, 256, (x, w, h) => {
    x.fillStyle = '#e2681f'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${i % 2 ? '120,40,5' : '255,170,90'},${0.05 + (i * 0.618 % 1) * 0.1})`; x.fillRect((i * 97.3) % w, (i * 51.7) % h, 2, 2) }
    x.strokeStyle = '#1b1310'; x.lineWidth = 5; x.lineCap = 'round'
    x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke()                                         // round its middle
    for (const u of [0, 0.5]) { x.beginPath(); x.moveTo(u * w, 0); x.lineTo(u * w, h); x.stroke() }           // over its poles
    x.beginPath(); x.moveTo(w, 0); x.lineTo(w, h); x.stroke()
    for (const u of [0.25, 0.75]) {                                                                           // the two curved ones
      x.beginPath()
      for (let i = 0; i <= 40; i++) { const t = i / 40, px = (u + 0.115 * Math.sin(t * Math.PI)) * w, py = t * h; i ? x.lineTo(px, py) : x.moveTo(px, py) }
      x.stroke(); x.beginPath()
      for (let i = 0; i <= 40; i++) { const t = i / 40, px = (u - 0.115 * Math.sin(t * Math.PI)) * w, py = t * h; i ? x.lineTo(px, py) : x.moveTo(px, py) }
      x.stroke()
    }
  })
}

export class Hoop {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      the ground under the rim (planet space)
   * @param {THREE.Vector3} o.faces   a point out on the court: the hoop faces it
   */
  constructor({ planet, ground, at, faces }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = faces.clone().sub(o).addScaledVector(up, -faces.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'meadow:hoop'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    const low = this.low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : null }
    this._court(low)
    this._stand(low(0, -0.92) ?? 0)
    this._players()
    this.clearings = [[0, -0.5, 1.4], [0, 0.25, 1.4], [0, 0.95, 1.4]]                  // where no grass may grow: [x, z, radius]
    this.t = 0; this.queue = []; this.seg = null; this.s = 0
    this.C = V(0.35, 0, 1.45); this.goal = this.C.clone(); this.hand = 0; this.possession = 0
    this.netKick = 0; this.rimKick = 0; this.events = []                             // what just happened, for main.js to sound: 'bounce', 'swish', 'rim', 'dunk'
    // it always begins the same way (the loading screen's picture of the planet must match): the ball in the right hand, two plain bounces
    this.hand = 1; this.ball.position.copy(this.spot(1)); this._prev = this.ball.position.clone()
    for (const h of this.hands) { h.p.copy(this.spot(h.side * 1.25, 0)).setY(this.ground(this.C) + 1.1); h.to.copy(h.p) }
    this._dribble(1, 1); this._dribble(1, 1)
    this._place(0.0001)
  }

  /** The court: a round-ended pad of blue hard court laid on the grass (it follows the ground), a red key, white lines. */
  _court(low) {
    const k = new Kit(), { half, back, straight } = COURT
    const { sheet, line } = laid(k, low)
    const long = straight - back + half
    const pad = (grow) => (u, v) => { const z = back - grow + v * (long + grow * 2), over = Math.max(0, z - straight), w = over > 0 ? Math.sqrt(Math.max(0, (half + grow) ** 2 - over * over)) : half + grow; return [u * w, z] }
    sheet(pad(0.07), 12, 22, 0.022, '#e9edf0', 0.01)                                 // the white line all round it is the pad's own edge, a hand wider
    sheet(pad(0), 12, 22, 0.03, '#3b6f9c')
    sheet((u, v) => [u * 0.56, -0.5 + v * 1.62], 5, 8, 0.036, '#d2603a')             // the key
    line((t) => [lerp(-0.56, 0.56, t), 1.12], 5)                                     // the free throw line
    for (const s of [-1, 1]) line((t) => [s * 0.56, lerp(-0.5, 1.12, t)], 7)         // the key's sides
    line((t) => [lerp(-half, half, t), -0.5], 10)                                    // the baseline
    line((t) => [Math.cos(Math.PI * t) * 0.56, 1.12 + Math.sin(Math.PI * t) * 0.56], 14)      // the half circle above the key
    line((t) => [Math.cos(Math.PI * t) * 0.36, Math.sin(Math.PI * t) * 0.36], 10, 0.035)      // the small arc under the rim
    this.court = k.mesh(flatPaint({ roughness: 0.9 }), false)
    this.frame.add(this.court)
  }

  /** The hoop: a post in a padded sleeve, an arm, a glass board in a steel frame, the rim and its net. */
  _stand(y0) {
    const k = new Kit(), env = reflection(), POST = -0.92, steel = '#2c3a52', pad = '#d9482f'
    k.box(0.5, 0.06, 0.5, 0, y0 + 0.03, POST, '#27303f')                               // its foot plate, bolted down
    for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) k.add(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 6), M(x, y0 + 0.07, POST + z), '#aeb7c4')
    k.box(0.13, 2.85 - y0, 0.13, 0, (2.85 + y0) / 2, POST, steel)
    // the sleeve: four pads laced round the post, seams between them
    for (let i = 0; i < 4; i++) {
      const g = new THREE.CylinderGeometry(0.128, 0.128, 0.355, 8, 3), at = g.attributes.position
      for (let j = 0; j < at.count; j++) { const yy = at.getY(j) / 0.1775, full = 1 + 0.085 * (1 - yy * yy); at.setX(j, at.getX(j) * full); at.setZ(j, at.getZ(j) * full) }
      k.add(g, M(0, y0 + 0.265 + i * 0.372, POST, 1, 1, 1, 0, Math.PI / 8, 0), i % 2 ? '#e4573b' : pad)
      k.add(new THREE.CylinderGeometry(0.109, 0.109, 0.02, 8), M(0, y0 + 0.265 + i * 0.372 + 0.186, POST, 1, 1, 1, 0, Math.PI / 8, 0), '#8f2a1b')       // the seam between two
    }
    // the arm: two bars out from the post's top to the board, and a brace up from below
    for (const yy of [2.78, 2.52]) k.box(0.07, 0.07, POST * -1 + BOARD_Z - 0.02, 0, yy, (POST + BOARD_Z - 0.04) / 2, steel)
    k.add(new THREE.BoxGeometry(0.05, 0.05, 0.74), M(0, 2.3, (POST + BOARD_Z) / 2 - 0.02, 1, 1, 1, -0.6, 0, 0), steel)
    // the board's frame, behind the glass
    const BW = 1.3, BH = 0.84, BY = RIM_H - 0.14
    for (const [w, h, x, y] of [[BW + 0.05, 0.05, 0, BY], [BW + 0.05, 0.05, 0, BY + BH], [0.05, BH, -BW / 2, BY + BH / 2], [0.05, BH, BW / 2, BY + BH / 2]]) k.box(w, h, 0.05, x, y, BOARD_Z - 0.03, '#c9d2dc')
    k.box(BW * 0.8, 0.07, 0.06, 0, BY - 0.03, BOARD_Z - 0.005, pad)                    // the pad along its lower edge
    // what is painted on the glass: its border, and the shooter's square
    const paint = (w, h, x, y, c = '#ffffff') => k.box(w, h, 0.004, x, y, BOARD_Z + 0.011, c)
    paint(BW - 0.04, 0.035, 0, BY + BH - 0.04); paint(BW - 0.04, 0.035, 0, BY + 0.045); paint(0.035, BH - 0.08, -BW / 2 + 0.04, BY + BH / 2); paint(0.035, BH - 0.08, BW / 2 - 0.04, BY + BH / 2)
    const SQ = 0.5, SH = 0.36, SY = RIM_H + 0.02
    paint(SQ, 0.035, 0, SY + SH, '#f0672b'); paint(SQ, 0.035, 0, SY, '#f0672b'); paint(0.035, SH, -SQ / 2, SY + SH / 2, '#f0672b'); paint(0.035, SH, SQ / 2, SY + SH / 2, '#f0672b')
    this.stand = k.mesh(flatPaint({ roughness: 0.6 }))
    this.frame.add(this.stand)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, 0.018), new THREE.MeshStandardMaterial({ color: '#dff1ff', roughness: 0.06, metalness: 0.3, envMap: env, envMapIntensity: 0.9, transparent: true, opacity: 0.3, depthWrite: false }))
    glass.position.set(0, BY + BH / 2, BOARD_Z); glass.renderOrder = 3
    this.frame.add(glass)
    // the rim: an orange ring on a plate, two stays under it; it gives when it is hung on
    this.rim = new THREE.Group(); this.rim.position.set(0, RIM_H, BOARD_Z + 0.012)
    this.frame.add(this.rim)
    const r = new Kit(), orange = '#f0672b', Z = -BOARD_Z - 0.012
    r.add(new THREE.TorusGeometry(RIM_R, 0.013, 8, 28), M(0, 0, Z, 1, 1, 1, Math.PI / 2, 0, 0), orange)
    r.box(0.16, 0.13, 0.012, 0, -0.03, 0.006, orange); r.box(0.11, 0.02, Z - RIM_R + 0.02, 0, 0, (Z - RIM_R + 0.02) / 2, orange)
    for (const s of [-1, 1]) r.add(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 5), M(s * 0.085, -0.055, 0.115, 1, 1, 1, 1.12, 0, 0), orange)
    this.rim.add(r.mesh(flatPaint({ roughness: 0.45, metalness: 0.3 })))
    // the net: twelve cords down in diamonds, drawn in toward its foot
    this.net = new THREE.Group(); this.net.position.set(0, 0, Z)
    this.rim.add(this.net)
    const n = new Kit(), RINGS = [[RIM_R, -0.012], [0.172, -0.13], [0.142, -0.25], [0.118, -0.36], [0.108, -0.44]], N = 12
    const at = (ring, j) => { const [rr, y] = RINGS[ring], a = (j + (ring % 2) * 0.5) / N * Math.PI * 2; return V(Math.cos(a) * rr, y, Math.sin(a) * rr) }
    for (let i = 0; i < RINGS.length - 1; i++) for (let j = 0; j < N; j++) for (const d of [0, 1]) {
      const a = at(i, j), b = at(i + 1, j + d - (i % 2 ? 0 : 1)), g = new THREE.CylinderGeometry(0.0055, 0.0055, a.distanceTo(b), 4)
      n.add(g, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), (i + j) % 2 ? '#ffffff' : '#eceff3')
    }
    this.net.add(n.mesh(flatPaint({ roughness: 0.9 })))
  }

  /** The ball, and the two gloves. */
  _players() {
    const tex = ballTexture()
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 28, 20), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 }))
    this.ball.castShadow = true
    this.frame.add(this.ball)
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
    this.hands = [1, -1].map((side) => {
      const m = new THREE.Mesh(glove(side), skin)
      m.castShadow = true
      this.frame.add(m)
      return { side, mesh: m, p: V(side * 0.3, 1, 1.5), q: new THREE.Quaternion(), to: V(side * 0.3, 1, 1.5), n: V(0, -1, 0), f: V(0, 0, -1), k: 16 }
    })
  }

  // ── the game ─────────────────────────────────────────────────────────────────
  get fwd() { return V(-this.C.x, 0, -this.C.z).normalize() }                           // from the player toward the rim
  get right() { const f = this.fwd; return V(-f.z, 0, f.x).negate() }
  /** Where a hand holds the ball in a dribble: beside the player, a little ahead. `side`: 1 his right, -1 his left. */
  spot(side, h = HIGH) { return this.C.clone().addScaledVector(this.right, side * 0.3).addScaledVector(this.fwd, 0.16).setY(this.ground(this.C) + h) }
  ground(p) { return this.low(p.x, p.z) ?? 0 }

  _push(T, run, begin = null) { this.queue.push({ T, run, begin }) }

  /** One bounce from a hand to a hand (the same one, or across). `behind`: it goes round behind him. */
  _dribble(from, to, { T = 0.5, h = HIGH, behind = 0 } = {}) {
    let P0, P1, Pm
    this._push(T, (s, c) => {
      const k = 0.44, floor = this.ground(Pm) + BALL
      if (s < k) { const a = s / k; c.ball.lerpVectors(P0, Pm, a); c.ball.y = P0.y - (P0.y - floor) * a ** 1.6 }
      else { const b = (s - k) / (1 - k); c.ball.lerpVectors(Pm, P1, b); c.ball.y = floor + (P1.y - floor) * (1 - (1 - b) ** 2) }
      c.squash = 1 - 0.16 * Math.max(0, 1 - Math.abs(s - k) / 0.05)
      if (c.crossed(k)) this.events.push('bounce')
      // the hand that sent it rides it down a little way, the hand that takes it comes down onto it
      const lean = (side) => V(0, 1, 0).addScaledVector(this.right, side * 0.22).normalize()
      c.onBall(from, lean(from), s < k * 0.4 ? 60 : -1)
      if (to !== from || s > 0.5) c.onBall(to, lean(to), s > 0.86 ? 60 : -1)
      c.hover(from, s < k * 0.4 ? null : P0.y + BALL + 0.02 - (from === to ? 0 : 0.05)); c.hover(to, s > 0.86 ? null : P1.y + BALL + 0.03)
    }, () => {
      P0 = this.ballAt.clone(); this.hand = to
      P1 = this.spot(to, h)
      Pm = P0.clone().lerp(P1, 0.5).addScaledVector(this.fwd, 0.1 - behind); Pm.y = 0
    })
  }

  /** Both hands take it and bring it to `where()` over `T`. */
  _gather(T, where, grip = 0) {
    let P0, P1
    this._push(T, (s, c) => {
      const e = ease(s)
      c.ball.lerpVectors(P0, P1, e); c.ball.y += Math.sin(s * Math.PI) * 0.05
      c.hold(grip)
    }, () => { P0 = this.ballAt.clone(); P1 = where() })
  }

  /** A turn right round with the ball held low, to one side. */
  _spin(dir) {
    let C0, P0
    this._push(0.85, (s, c) => {
      const a = ease(s) * Math.PI * 2 * dir, f = this.fwd, r = this.right
      this.C.copy(C0).addScaledVector(r, dir * 0.55 * ease(s)); this.goal.copy(this.C)
      const out = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a))
      c.ball.copy(this.C).addScaledVector(out, 0.32).setY(this.ground(this.C) + 0.86 + Math.sin(s * Math.PI) * 0.08)
      if (s < 0.12) c.ball.lerp(P0, 1 - s / 0.12)
      c.hold(0, out)
    }, () => { C0 = this.C.clone(); P0 = this.ballAt.clone() })
  }

  /** Up, and a jump shot: it goes in four times in five. Then the ball comes back to him off the floor. */
  _shot() {
    const made = Math.random() < 0.8
    let S, R, target, high, rimAt = V(0, RIM_H, 0)
    this._gather(0.3, () => (S = this.C.clone().addScaledVector(this.fwd, 0.2).setY(this.ground(this.C) + 1.32)))
    this._push(0.42, (s, c) => {                                                       // the rise
      c.ball.lerpVectors(S, R, ease(s))
      c.shoot(s)
    }, () => { R = this.C.clone().addScaledVector(this.fwd, 0.14).setY(this.ground(this.C) + 2.2) })
    this._push(1, (s, c) => {                                                          // its flight
      c.ball.lerpVectors(R, target, s); c.ball.y = lerp(R.y, target.y, s) + 4 * high * s * (1 - s)
      c.spin = -9                                                                      // backspin
      c.follow(Math.min(1, s * 4))
    }, (seg) => {
      const d = Math.hypot(R.x, R.z)
      target = made ? rimAt.clone().setY(RIM_H + 0.02) : V(rnd(-0.07, 0.07), RIM_H + BALL * 0.75, RIM_R * 0.92)
      seg.T = 0.72 + d * 0.18; high = 0.55 + d * 0.3
    })
    if (made) {
      this._push(0.62, (s, c) => {                                                     // through the net and down
        const floor = this.ground(rimAt) + BALL
        c.ball.set(0, lerp(RIM_H + 0.02, floor, s < 0.22 ? s * 0.7 : 0.154 + (s - 0.22) / 0.78 * 0.846) , 0.02)
        c.ball.y = RIM_H + 0.02 - (RIM_H + 0.02 - floor) * (s < 0.2 ? s * 0.55 : 0.11 + ((s - 0.2) / 0.8) ** 1.7 * 0.89)
        if (c.crossed(0.02)) { this.netKick = 1; this.events.push('swish') }
        if (c.crossed(0.995)) this.events.push('bounce')
        c.follow(1 - sstep(0.3, 0.9, s)); c.rest(0.3)
      })
      this._back(V(0, 0, 0.02), 1.05)
    } else {
      let off
      this._push(0.7, (s, c) => {                                                      // off the rim and away
        c.ball.lerpVectors(target, off, s); c.ball.y = lerp(target.y, off.y, s) + 4 * 0.5 * s * (1 - s)
        if (c.crossed(0.01)) { this.rimKick = 0.6; this.events.push('rim') }
        if (c.crossed(0.995)) this.events.push('bounce')
        c.follow(1 - sstep(0, 0.5, s)); c.rest(0)
      }, () => { off = V(rnd(-0.8, 0.8), 0, rnd(0.5, 0.9)); off.y = this.ground(off) + BALL })
      this._back(null, 0.8)
    }
  }

  /** The ball comes back to his hand off the floor in two hops, each lower. `from`: where it starts, if not where it is. */
  _back(from, first) {
    let P0, P1, P2
    const hop = (T, a, b, high, last) => this._push(T, (s, c) => {
      const A = a(), B = b()
      c.ball.lerpVectors(A, B, s); c.ball.y = lerp(A.y, B.y, s) + 4 * high * s * (1 - s)
      if (!last && c.crossed(0.995)) this.events.push('bounce')
      c.rest(last ? sstep(0.3, 0.8, s) : 0)
      if (last) c.onBall(this.hand, UP, s > 0.8 ? 60 : -1)
    })
    this._push(0.001, () => {}, () => {
      P0 = (from || this.ballAt).clone(); P0.y = this.ground(P0) + BALL
      this._wander()
      const to = this.spot(this.hand)
      P1 = P0.clone().lerp(to, 0.6); P1.y = this.ground(P1) + BALL
      P2 = to
    })
    hop(0.95, () => P0, () => P1, first, false)
    hop(0.55, () => P1, () => P2, 0.28, true)
  }

  /** In to the rim and a dunk: he hangs there a moment. */
  _dunk() {
    let P0, A, C0
    this._gather(0.28, () => this.C.clone().addScaledVector(this.fwd, 0.2).setY(this.ground(this.C) + 1.1))
    this._push(0.62, (s, c) => {                                                       // two steps and up
      const e = ease(s)
      this.C.lerpVectors(C0, A, e); this.goal.copy(this.C)
      c.ball.lerpVectors(P0, V(0, RIM_H + 0.3, 0.16), e); c.ball.y = lerp(P0.y, RIM_H + 0.3, e) + Math.sin(s * Math.PI) * 0.22
      c.hold(1)
    }, () => { P0 = this.ballAt.clone(); C0 = this.C.clone(); A = V(rnd(-0.12, 0.12), 0, 0.5) })
    this._push(0.13, (s, c) => {                                                       // down through it
      c.ball.set(0, lerp(RIM_H + 0.3, RIM_H - 0.12, s * s), lerp(0.16, 0.02, s))
      c.hold(1)
      if (c.crossed(0.6)) { this.netKick = 1.3; this.rimKick = 1; this.events.push('dunk') }
    })
    this._push(0.6, (s, c) => {                                                        // he hangs on the rim; the ball goes on down
      const floor = this.ground(V()) + BALL
      c.ball.set(0, RIM_H - 0.12 - (RIM_H - 0.12 - floor) * Math.min(1, s / 0.75) ** 1.6, 0.02)
      if (c.crossed(0.75)) this.events.push('bounce')
      c.hang()
    })
    this._back(V(0, 0, 0.02), 0.85)
  }

  /** Somewhere else on the court to play from. */
  _wander() {
    const a = rnd(-1.05, 1.05), far = rnd(0.95, 1.75)
    this.goal.set(Math.max(-0.8, Math.min(0.8, Math.sin(a) * far)), 0, Math.min(1.7, Math.max(0.75, Math.cos(a) * far + 0.25)))
  }

  /** What he does next: a few dribble moves, then a finish. */
  _plan() {
    const n = 3 + Math.floor(Math.random() * 4), o = -this.hand || 1
    let h = this.hand || 1
    this.hand = h
    if (!this.possession++) this._wander()
    for (let i = 0; i < n; i++) {
      const move = pick(['pound', 'pound', 'cross', 'cross', 'cross', 'behind', 'spin', 'hesi', 'double'])
      if (move === 'pound') { this._dribble(h, h, { T: rnd(0.44, 0.52) }); this._dribble(h, h, { T: rnd(0.44, 0.52) }) }
      else if (move === 'cross') { this._dribble(h, -h, { T: 0.36, h: LOW }); h = -h; this._dribble(h, h, { T: 0.42 }) }
      else if (move === 'double') { this._dribble(h, -h, { T: 0.33, h: LOW }); this._dribble(-h, h, { T: 0.33, h: LOW }); this._dribble(h, -h, { T: 0.36, h: LOW }); h = -h }
      else if (move === 'behind') { this._dribble(h, -h, { T: 0.5, behind: 0.52, h: 0.82 }); h = -h; this._dribble(h, h, { T: 0.44 }) }
      else if (move === 'hesi') { this._dribble(h, h, { T: 0.74, h: 1.12 }); this._dribble(h, -h, { T: 0.34, h: LOW }); h = -h }
      else { this._gather(0.2, () => this.C.clone().addScaledVector(this.fwd, 0.32).setY(this.ground(this.C) + 0.86)); this._spin(h); this._dribble(h, h, { T: 0.42 }) }
      if (i === Math.floor(n / 2)) this._push(0.001, () => {}, () => this._wander())
    }
    void o
    if (Math.random() < 0.26) this._dunk(); else this._shot()
  }

  /** Each frame. `on`: someone is there to see it (it stands still otherwise); `calm`: reduced motion. */
  update(dt, { on = true, calm = false } = {}) {
    this.netKick = Math.max(0, this.netKick - dt * 1.9); this.rimKick = Math.max(0, this.rimKick - dt * 2.4)
    this.net.scale.y = 1 + 0.42 * this.netKick * Math.abs(Math.sin(this.t * 17)); this.net.rotation.z = 0.12 * this.netKick * Math.sin(this.t * 13)
    this.rim.rotation.x = 0.1 * this.rimKick * (0.6 + 0.4 * Math.sin(this.t * 30))
    if (!on || calm) { this.events.length = 0; return }
    dt = Math.min(dt, 0.05)
    this.t += dt
    // he drifts toward where he means to play from
    const d = this.goal.clone().sub(this.C), far = d.length()
    if (far > 1e-3) this.C.addScaledVector(d, Math.min(1, 0.95 * dt / far))
    this._place(dt)
  }

  get ballAt() { return this.ball.position }

  _place(dt) {
    let left = dt
    for (let guard = 0; guard < 8; guard++) {
      if (!this.seg) {
        if (!this.queue.length) this._plan()
        this.seg = this.queue.shift(); this.s = 0; this._was = -1
        this.seg.begin?.(this.seg)
      }
      const T = this.seg.T, room = (1 - this.s) * T
      if (left < room || guard === 7) { this._was = this.s; this.s = Math.min(1, this.s + left / T); break }
      this._was = this.s; this.s = 1; this._run(); left -= room; this.seg = null
    }
    if (this.seg) this._run()
    // the ball turns as it goes; the gloves ease to where they are wanted
    const b = this.ball, v = b.position.clone().sub(this._prev), flat = Math.hypot(v.x, v.z)
    if (this._spinRate) b.rotateOnWorldAxis(this.right, this._spinRate * dt)
    else if (flat > 1e-5) b.rotateOnWorldAxis(V(v.z, 0, -v.x).normalize(), flat / BALL)
    this._prev.copy(b.position)
    for (const h of this.hands) {
      const k = h.k < 0 ? 16 : h.k
      h.p.lerp(h.to, 1 - Math.exp(-k * dt))
      // palm toward `n`, fingers along `f`
      const y = h.n.clone().negate(), z = h.f.clone().addScaledVector(y, -h.f.dot(y))
      if (z.lengthSq() < 1e-4) z.copy(UP).addScaledVector(y, -UP.dot(y))
      z.normalize()
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z))
      h.q.slerp(want, 1 - Math.exp(-14 * dt))
      h.mesh.position.copy(h.p); h.mesh.quaternion.copy(h.q)
    }
  }

  _run() {
    const s = this.s, was = this._was, self = this, H = (side) => this.hands[side > 0 ? 0 : 1], f = this.fwd, r = this.right
    const c = {
      ball: this.ball.position, squash: 1, spin: 0,
      crossed: (k) => was < k && s >= k,
      /** A hand on the ball, at `d` from its middle. `k`: how hard it is held to it (-1: only if it was not told otherwise). */
      onBall(side, d, k) { const h = H(side); if (k < 0) return; h.to.copy(c.ball).addScaledVector(d, BALL + 0.012); h.n.copy(d).negate(); h.f.copy(f); h.k = k },
      /** A hand waiting at its side, at height `y` (null: leave it where it was put). */
      hover(side, y) { if (y === null) return; const h = H(side); h.to.copy(self.spot(side, 0)).setY(y); h.n.set(0, -1, 0); h.f.copy(f); h.k = 14 },
      /** Both hands hold it: `grip` 0 at its sides, 1 from above (to slam it). `ahead`: the way he faces just now. */
      hold(grip, ahead = f) {
        const side = V(-ahead.z, 0, ahead.x).negate()
        for (const h of self.hands) {
          const d = side.clone().multiplyScalar(h.side * lerp(0.92, 0.5, grip)).addScaledVector(UP, lerp(-0.1, 0.8, grip)).addScaledVector(ahead, -0.3 * (1 - grip)).normalize()
          h.to.copy(c.ball).addScaledVector(d, BALL + 0.012); h.n.copy(d).negate(); h.f.copy(grip > 0.5 ? ahead : UP).addScaledVector(ahead, 0.4); h.k = 60
        }
      },
      /** The shot going up: the shooting hand comes under and behind it, the other steadies its side. */
      shoot(t) {
        const sh = H(self.hand), gd = H(-self.hand), e = ease(t)
        const d = f.clone().multiplyScalar(-lerp(0.3, 0.72, e)).addScaledVector(UP, -lerp(0.2, 0.68, e)).addScaledVector(r, self.hand * lerp(0.9, 0.1, e)).normalize()
        sh.to.copy(c.ball).addScaledVector(d, BALL + 0.012); sh.n.copy(d).negate(); sh.f.copy(UP).addScaledVector(f, -0.3); sh.k = 60
        const g = r.clone().multiplyScalar(-self.hand * 0.95).addScaledVector(UP, 0.15).addScaledVector(f, 0.1).normalize()
        gd.to.copy(c.ball).addScaledVector(g, BALL + 0.012); gd.n.copy(g).negate(); gd.f.copy(UP); gd.k = 60
      },
      /** After it has gone: the wrist snapped over, held there; the other hand still up. `t`: how far into it. */
      follow(t) {
        const sh = H(self.hand), gd = H(-self.hand), base = self.C.clone().setY(self.ground(self.C))
        sh.to.copy(base).addScaledVector(f, 0.34).addScaledVector(r, self.hand * 0.1).setY(base.y + 2.33)
        sh.n.copy(f).multiplyScalar(lerp(0.2, 0.75, t)).addScaledVector(UP, -lerp(0.9, 0.65, t)).normalize(); sh.f.copy(f).addScaledVector(UP, -lerp(0, 0.9, t)); sh.k = 22
        gd.to.copy(base).addScaledVector(f, 0.2).addScaledVector(r, -self.hand * 0.2).setY(base.y + 2.12)
        gd.n.copy(r).multiplyScalar(self.hand).addScaledVector(f, 0.2).normalize(); gd.f.copy(UP); gd.k = 12
      },
      /** Hands down at his sides, waiting. `t`: 0 keeps what they were told, 1 fully at rest. */
      rest(t) { if (t <= 0) return; for (const h of self.hands) { const p = self.spot(h.side, 0).setY(self.ground(self.C) + 1.02); h.to.lerp(p, t); h.n.lerp(V(0, -1, 0), t).normalize(); h.f.lerp(f, t); h.k = 9 } },
      /** Both hands on the rim. */
      hang() { for (const h of self.hands) { h.to.set(h.side * 0.13, RIM_H - 0.05, RIM_R + 0.075); h.n.set(0, -0.35, -1).normalize(); h.f.set(0, 1, -0.45); h.k = 40 } },
    }
    this._spinRate = 0
    // a hand that is told nothing waits out at its side, a little up, as a player's off hand does
    for (const h of this.hands) { h.to.copy(this.spot(h.side * 1.25, 0)).setY(this.ground(this.C) + 1.1 + 0.025 * Math.sin(this.t * 3.1 + h.side)); h.n.set(0, -1, 0).addScaledVector(r, h.side * 0.25).normalize(); h.f.copy(f).addScaledVector(r, h.side * 0.3); h.k = 10 }
    this.seg.run(s, c, this.seg)
    this._spinRate = c.spin
    this.ball.scale.set(1 + (1 - c.squash) * 0.5, c.squash, 1 + (1 - c.squash) * 0.5)
  }
}
