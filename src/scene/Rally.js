// The badminton court on Meadow, and a rally that never ends (Eric, 30 Dec 2026: "2 sides racket and shuttlecock
// jsut fighting ... just keep going and looping different moves, n oneed character ... just racket and shuttlecock and net").
// Its lines brushed onto the grass by hand (no mat: "just some lines is cool, just looks like someone did a
// simple paint job"), two posts and a net, two rackets with nobody holding them and one shuttle. They clear,
// smash, drop, play it tight at the net, lift and drive, each shot chosen from where the last one came down, and
// nobody ever misses. He walks through all of it.
//
// Everything is in the court's space (`frame`): the ground under the net's middle at 0, +x along the net,
// +z one player's side and -z the other's.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, lerp } from './lowpoly.js'
import { canvasTexture } from './propKit.js'
import { laid } from './courtKit.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
export const COURT = { long: 2.15, wide: 0.98 }      // half its length and half its width
const NET = 1.3                                      // the tape's height
const GRIP = 0.56                                    // from the hand to the middle of the strings, as the racket is built
const BIG = 1.22                                     // the rackets are a little over life size, to be seen from where he walks
const REACH = GRIP * BIG
const UP = V(0, 1, 0)
const ease = (t) => t * t * (3 - 2 * t)
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

/** Each shot: where the other side takes it (how far from the net, how high), how long it flies, how it flies, how it is swung. */
const SHOTS = {
  //       far from net   height        seconds       lift          drag  over the tape  hard  back  through  swing
  clear: { z: [1.5, 1.88], y: [2.05, 2.4], T: [1.2, 1.42], h: [1.0, 1.35], p: 1.9, over: 0.5, hard: 0.6, back: 1.35, thru: 1.05, w: 0.13 },
  lift:  { z: [1.5, 1.88], y: [2.05, 2.4], T: [1.28, 1.5], h: [1.2, 1.5], p: 1.9, over: 0.6, hard: 0.45, back: 1.15, thru: 1.15, w: 0.13 },
  smash: { z: [0.9, 1.4], y: [0.35, 0.6], T: [0.38, 0.45], h: [0, 0], p: 1.25, over: 0.1, hard: 1, back: 1.55, thru: 1.35, w: 0.095 },
  drop:  { z: [0.45, 0.7], y: [0.5, 0.85], T: [0.85, 1.0], h: [0.2, 0.3], p: 2.1, over: 0.12, hard: 0.2, back: 0.95, thru: 0.4, w: 0.15 },
  net:   { z: [0.36, 0.56], y: [0.98, 1.16], T: [0.55, 0.68], h: [0.08, 0.12], p: 1.3, over: 0.1, hard: 0.05, back: 0.35, thru: 0.25, w: 0.16 },
  block: { z: [0.4, 0.62], y: [0.7, 1.0], T: [0.6, 0.72], h: [0.1, 0.15], p: 1.5, over: 0.1, hard: 0.12, back: 0.22, thru: 0.18, w: 0.14 },
  drive: { z: [1.0, 1.4], y: [1.22, 1.5], T: [0.42, 0.5], h: [0.03, 0.06], p: 1.4, over: 0.08, hard: 0.75, back: 0.95, thru: 0.85, w: 0.1 },
}

/** A racket: an oval head, strung, a thin shaft, a wrapped handle. Its long way is +y, the hand at 0, the strings facing +z. */
function racket({ frame, tip, shaft, grip, cap }) {
  const g = new THREE.Group()
  const k = new Kit()
  // the head: a squared oval of tube, darker over its top
  const A = 0.127, B = 0.158, pts = []
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.5; pts.push(V(Math.sign(c) * Math.abs(c) ** e * A, GRIP + Math.sign(s) * Math.abs(s) ** e * B * (s < 0 ? 1.04 : 1), 0)) }
  const head = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.0092, 7, true)
  k.add(head, M(0, 0, 0), frame, (c, _x, y) => { if (y > GRIP + B * 0.42) c.set(tip); else if (y < GRIP - B * 0.62) c.set(tip) })
  // the throat: two arms down from the head to the shaft
  for (const s of [-1, 1]) {
    const a = V(s * 0.047, GRIP - B * 0.985, 0), b = V(0, GRIP - B - 0.085, 0)
    k.add(new THREE.CylinderGeometry(0.0072, 0.0082, a.distanceTo(b), 6), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, a.clone().sub(b).normalize()), V(1, 1, 1)), tip)
  }
  const TOP = GRIP - B - 0.07, HANDLE = 0.105
  k.add(new THREE.CylinderGeometry(0.0062, 0.0062, TOP - HANDLE, 7), M(0, (TOP + HANDLE) / 2, 0), shaft)
  k.add(new THREE.CylinderGeometry(0.0075, 0.019, 0.05, 8), M(0, HANDLE + 0.012, 0), cap)                   // the cone where shaft meets handle
  // the handle: eight-sided, wrapped: each turn of the tape a ring leaning the same way
  for (let i = 0; i < 9; i++) {
    const y = HANDLE - 0.022 - i * 0.0235
    k.add(new THREE.CylinderGeometry(0.0195 + (i % 2) * 0.0008, 0.0195 + ((i + 1) % 2) * 0.0008, 0.0245, 8), M(0, y, 0, 1, 1, 1, 0.1, Math.PI / 8, 0), grip, (c) => c.offsetHSL(0, 0, (i % 2 ? -0.045 : 0.02)))
  }
  k.add(new THREE.CylinderGeometry(0.0205, 0.0245, 0.02, 8), M(0, HANDLE - 0.022 - 9 * 0.0235 + 0.003, 0, 1, 1, 1, 0, Math.PI / 8, 0), cap)       // the butt cap
  const body = k.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15 }))
  g.add(body)
  // the strings: a fine grid inside the head
  const tex = canvasTexture(256, 320, (x, w, h) => {
    x.clearRect(0, 0, w, h)
    x.save(); x.beginPath()
    for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.5, px = w / 2 + Math.sign(c) * Math.abs(c) ** e * w * 0.49, py = h / 2 - Math.sign(s) * Math.abs(s) ** e * h * 0.49; i ? x.lineTo(px, py) : x.moveTo(px, py) }
    x.clip()
    x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(0, 0, w, h)
    x.strokeStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = 2.2
    for (let i = 1; i < 17; i++) { x.beginPath(); x.moveTo(i * w / 17, 0); x.lineTo(i * w / 17, h); x.stroke() }
    for (let i = 1; i < 21; i++) { x.beginPath(); x.moveTo(0, i * h / 21); x.lineTo(w, i * h / 21); x.stroke() }
    x.restore()
  })
  const strings = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, B * 2.04), new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 0.6, depthWrite: false, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 }))
  strings.position.set(0, GRIP - B * 0.02, 0); strings.renderOrder = 2
  g.add(strings)
  g.userData.body = body
  g.scale.setScalar(BIG)
  return g
}

/** The shuttle: a cork with a band, sixteen feathers tied with two rounds of thread. It flies cork first: +y. */
function shuttle() {
  const k = new Kit(), N = 16
  k.add(new THREE.SphereGeometry(0.036, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0, 0.012, 0), '#fbfaf5')
  k.add(new THREE.CylinderGeometry(0.036, 0.0345, 0.024, 12), M(0, 0, 0), '#fbfaf5')
  k.add(new THREE.CylinderGeometry(0.0368, 0.0368, 0.009, 12), M(0, -0.004, 0), '#2a8f63')                 // its green band
  const R0 = 0.027, R1 = 0.088, LONG = 0.19
  const quill = (i, t) => { const a = i / N * Math.PI * 2, r = lerp(R0, R1, t ** 0.85); return V(Math.cos(a) * r, -0.012 - t * LONG, Math.sin(a) * r) }
  for (let i = 0; i < N; i++) {
    const a = quill(i, 0), b = quill(i, 1)
    k.add(new THREE.CylinderGeometry(0.0028, 0.0034, a.distanceTo(b), 4), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, a.clone().sub(b).normalize()), V(1, 1, 1)), '#f1eee4')
    // the vane: from halfway down to a rounded tip, turned a little so each lies over the next
    const ang = i / N * Math.PI * 2, out = V(Math.cos(ang), 0, Math.sin(ang)), side = V(-Math.sin(ang), 0, Math.cos(ang)).applyAxisAngle(b.clone().sub(a).normalize(), 0.5)
    const at = (t, w) => quill(i, t).addScaledVector(side, w).addScaledVector(out, Math.abs(w) * 0.12)
    const rows = [[0.42, 0.004], [0.6, 0.017], [0.8, 0.021], [0.94, 0.017], [1.03, 0.0]]
    for (let j = 0; j < rows.length - 1; j++) {
      const [t0, w0] = rows[j], [t1, w1] = rows[j + 1], c = (i + j) % 2 ? '#ffffff' : '#f6f4ee'
      k.quad(at(t0, -w0), at(t0, w0), at(t1, w1), at(t1, -w1), c)
    }
  }
  for (const t of [0.2, 0.36]) {                                                                               // the two rounds of thread
    const r = lerp(R0, R1, t ** 0.85) + 0.002
    k.add(new THREE.TorusGeometry(r, 0.0026, 4, N), M(0, -0.012 - t * LONG, 0, 1, 1, 1, Math.PI / 2, 0, 0), '#d9d2bd')
  }
  const m = k.mesh(flatPaint({ roughness: 0.75, side: THREE.DoubleSide }))
  return m
}

export class Rally {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      the ground under the net's middle (planet space)
   * @param {THREE.Vector3} o.along   a point further along the court's length: +z
   */
  constructor({ planet, ground, at, along }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = along.clone().sub(o).addScaledVector(up, -along.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'meadow:badminton'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    const low = this.low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : null }
    this._court(low)
    this._net(low)
    this.rackets = [
      { side: 1, mesh: racket({ frame: '#f4c531', tip: '#1d1f26', shaft: '#1d1f26', grip: '#f5f3ee', cap: '#f4c531' }) },
      { side: -1, mesh: racket({ frame: '#e9462f', tip: '#f4f5f7', shaft: '#f4f5f7', grip: '#23262e', cap: '#e9462f' }) },
    ]
    for (const r of this.rackets) {
      r.base = V(0, (low(0, r.side * 1.15) ?? 0) + 1.02, r.side * 1.15)
      r.p = r.base.clone(); r.q = this._idle(r, new THREE.Quaternion()); r.job = null
      r.mesh.traverse(m => { if (m.isMesh && !m.material.transparent) m.castShadow = true })
      this.frame.add(r.mesh)
    }
    this.bird = shuttle(); this.bird.castShadow = true
    this.frame.add(this.bird)
    // the streak a hard shot leaves
    this.streak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 1, 8, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    this.streak.renderOrder = 3
    this.bird.add(this.streak)
    this.clearings = [-1.8, -0.9, 0, 0.9, 1.8].map(z => [0, z, 1.5])    // where no grass may grow: [x, z, radius]
    this.t = 0; this.events = []; this._last = []                       // what just happened, for main.js to sound: ['hit', how hard]
    this._vel = V(0, 1, 0); this._prev = V()
    // the first shot: a serve from the +z side
    const c0 = V(0.2, (low(0.2, 0.7) ?? 0) + 0.95, 0.7)
    this.cur = this._plan(c0, 1, 'lift'); this.cur.t0 = 0
    this.next = this._plan(this.cur.to, -1)
    this._job(this.rackets[1], this.cur, this.next)
    // the server is already through its swing
    const r = this.rackets[0]; r.p.copy(c0).addScaledVector(V(0, -0.55, -0.75).normalize(), -REACH)
    this._place(0)
  }

  /** The court: white paint on the grass, by hand. The outer lines, the two short service lines and the line down the middle of each side. */
  _court(low) {
    const k = new Kit(), { brushed } = laid(k, low), { long, wide } = COURT
    let seed = 3
    const paint = (x0, z0, x1, z1) => brushed(x0, z0, x1, z1, 0.05, 0.014, '#f3f4ee', seed += 7.3)
    for (const s of [-1, 1]) {
      paint(s * wide, -long, s * wide, long)                                       // the side lines
      paint(-wide, s * long, wide, s * long)                                       // the back line
      paint(-wide, s * 0.64, wide, s * 0.64)                                       // the short service line
      paint(0, s * 0.64, 0, s * long)                                              // the centre line
    }
    const mat = flatPaint({ roughness: 0.9 })
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2      // it lies on the ground: never fought over with it
    this.paint = k.mesh(mat, false)
    this.frame.add(this.paint)
  }

  _net(low) {
    const k = new Kit(), X = COURT.wide + 0.07
    for (const s of [-1, 1]) {
      const y0 = low(s * X, 0) ?? 0
      k.box(0.3, 0.035, 0.42, s * (X + 0.05), y0 + 0.018, 0, '#25303f')                                       // the post's foot: a flat weight
      k.box(0.2, 0.03, 0.3, s * (X + 0.05), y0 + 0.05, 0, '#3a475b')
      k.add(new THREE.CylinderGeometry(0.024, 0.027, NET + 0.05 - y0, 10), M(s * X, (NET + 0.05 + y0) / 2, 0), '#dfe5ec')
      k.add(new THREE.SphereGeometry(0.03, 8, 6), M(s * X, NET + 0.05, 0), '#f0b93b')                         // its cap
      k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), M(s * X, y0 + 0.09, 0), '#f0b93b')
      // the cord from the tape's end down the post to its cleat
      k.add(new THREE.CylinderGeometry(0.004, 0.004, 0.5, 4), M(s * (X + 0.027), NET - 0.25, 0), '#f3f3ef')
      k.box(0.03, 0.02, 0.02, s * (X + 0.03), NET - 0.5, 0, '#8d99aa')
    }
    this.posts = k.mesh(flatPaint({ roughness: 0.5, metalness: 0.2 }))
    this.frame.add(this.posts)
    // the net: brown mesh under a white tape, hanging a finger lower in the middle
    const DEEP = 0.62, tex = canvasTexture(1024, 256, (x, w, h) => {
      x.clearRect(0, 0, w, h)
      x.strokeStyle = 'rgba(58,38,24,0.92)'; x.lineWidth = 2.6
      const cell = h / 14
      for (let i = 0; i <= w / cell; i++) { x.beginPath(); x.moveTo(i * cell, 0); x.lineTo(i * cell, h); x.stroke() }
      for (let i = 0; i <= 14; i++) { x.beginPath(); x.moveTo(0, i * cell); x.lineTo(w, i * cell); x.stroke() }
      x.fillStyle = '#fbfbf8'; x.fillRect(0, 0, w, h * 0.085)
      x.fillStyle = 'rgba(0,0,0,0.1)'; x.fillRect(0, h * 0.075, w, h * 0.012)
      x.fillStyle = 'rgba(58,38,24,0.95)'; x.fillRect(0, h - 5, w, 5); x.fillRect(0, 0, 4, h); x.fillRect(w - 4, 0, 4, h)
    })
    tex.anisotropy = 4
    const geo = new THREE.PlaneGeometry(X * 2 - 0.04, DEEP, 16, 4), at = geo.attributes.position
    for (let i = 0; i < at.count; i++) { const x = at.getX(i) / X; at.setY(i, at.getY(i) - 0.022 * (1 - x * x)); at.setZ(i, 0) }
    geo.computeVertexNormals()
    this.net = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 0.8, depthWrite: false }))
    this.net.position.set(0, NET - DEEP / 2, 0); this.net.renderOrder = 1
    this.frame.add(this.net)
    this._netAt = at; this._netRest = Float32Array.from(at.array); this.netKick = 0
    // by one post: a tube of shuttles, and two that were played out
    const t = new Kit(), tx = X + 0.33, tz = 0.46, ty = low(tx, tz) ?? 0
    t.add(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 10), M(tx, ty + 0.21, tz), '#e9e4d2', (c, _x, y) => { if (y - ty > 0.1 && y - ty < 0.3) c.set('#2a8f63') })
    t.add(new THREE.CylinderGeometry(0.047, 0.047, 0.03, 10), M(tx, ty + 0.425, tz), '#c8382c')
    this.frame.add(t.mesh(flatPaint({ roughness: 0.7 })))
    for (const [x, z, turn, tip] of [[X + 0.2, 0.62, 0.7, 1.25], [X + 0.42, 0.28, 2.4, 1.32]]) {
      const s = shuttle(); s.position.set(x, (low(x, z) ?? 0) + 0.085, z); s.rotation.set(tip, turn, 0); s.scale.setScalar(0.9)
      this.frame.add(s)
    }
  }

  /** How a racket is held while it waits: up in front of its player, leaning to the net. */
  _idle(r, out) {
    const A = V(0.12 * r.side, 0.86, -r.side * 0.5).normalize(), N = V(0, 0, -r.side).addScaledVector(A, A.z * r.side).normalize()
    return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(A, N), A, N))
  }

  /**
   * The shot played from `from` by the player on `side`, chosen by where it is taken (or `kind` given).
   * Gives its flight: where the other player takes it, how long it flies, how it curves.
   */
  _plan(from, side, kind = null) {
    const near = Math.abs(from.z) < 0.85, y = from.y - (this.low(from.x, from.z) ?? 0), run = this._last
    const count = (k) => { let n = 0; for (let i = run.length - 1; i >= 0 && run[i] === k; i--) n++; return n }
    if (!kind) {
      const r = Math.random()
      if (y > 1.8) kind = r < 0.3 ? 'clear' : r < 0.72 ? 'smash' : 'drop'
      else if (y < 1.2 && near) kind = count('net') >= 2 || r < 0.5 ? 'lift' : 'net'
      else if (y < 1.0) kind = r < 0.5 ? 'lift' : r < 0.8 ? 'block' : 'drive'
      else kind = count('drive') >= 2 ? (r < 0.5 ? 'lift' : 'block') : r < 0.45 ? 'drive' : r < 0.75 ? 'lift' : 'block'
      if (kind === 'smash' && count('smash') >= 1 && run[run.length - 2] === 'smash') kind = 'drop'
    }
    run.push(kind); if (run.length > 6) run.shift()
    const S = SHOTS[kind], to = V(rnd(-0.62, 0.62), 0, -side * rnd(...S.z))
    to.y = (this.low(to.x, to.z) ?? 0) + rnd(...S.y)
    const f = { kind, side, from: from.clone(), to, T: rnd(...S.T), h: rnd(...S.h), p: S.p, S, t0: 0 }
    // it must clear the tape: find when it crosses the net and lift its curve until it does
    const u = from.z / (from.z - to.z), s = 1 - (1 - u) ** (1 / f.p), need = NET + S.over - lerp(from.y, to.y, s)
    f.h = Math.max(f.h, need / (4 * s * (1 - s)))
    f.out = this._at(f, 0.02, V()).sub(from).normalize()                           // the way it leaves the strings
    return f
  }
  /** Where a flight is at `s` of its way (0..1): quick off the strings and slowing, as a shuttle does. */
  _at(f, s, out) {
    const u = 1 - (1 - s) ** f.p
    return out.set(lerp(f.from.x, f.to.x, u), lerp(f.from.y, f.to.y, s) + 4 * f.h * s * (1 - s), lerp(f.from.z, f.to.z, u))
  }

  /** The racket that will take `flight` gets ready to play `shot` from where it comes down. */
  _job(r, flight, shot) {
    const c = flight.to, y = c.y - (this.low(c.x, c.z) ?? 0), toNet = -r.side, sx = c.x >= r.p.x ? 1 : -1
    // how the racket lies as it meets the shuttle: up for an overhead, low and forward for an underhand, out to the side between
    const A = y > 1.8 ? V(sx * 0.1, 0.94, toNet * (shot.kind === 'smash' ? 0.42 : 0.25)) : y < 1.02 ? V(sx * 0.38, -0.55, toNet * 0.72) : shot.kind === 'net' ? V(sx * 0.3, 0.2, toNet * 0.9) : V(sx * 0.82, 0.3, toNet * 0.4)
    A.normalize()
    const N = shot.out.clone().addScaledVector(A, -shot.out.dot(A)).normalize()
    const axis = V().crossVectors(A, shot.out).normalize()
    r.job = {
      t0: flight.t0, tc: flight.t0 + flight.T, shot, axis,
      hand: c.clone().addScaledVector(A, -REACH),
      q0: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(A, N), A, N)),
      p0: r.p.clone(), qFrom: r.q.clone(),
    }
    const j = r.job, S = shot.S
    j.back = new THREE.Quaternion().setFromAxisAngle(axis, -S.back).multiply(j.q0)
    j.move = Math.min(Math.max(0.5 * (flight.T - S.w), 0.2), 0.55, flight.T - S.w)
    j.wind = Math.min(0.3, flight.T - S.w)
  }

  /** Each frame. `on`: someone is there to see it (it stands still otherwise); `calm`: reduced motion. */
  update(dt, { on = true, calm = false } = {}) {
    if (!on || calm) { this.events.length = 0; return }
    this._place(Math.min(dt, 0.05))
  }

  _place(dt) {
    this.t += dt
    const t = this.t
    // the shot in the air ends on the other racket's strings, and the next begins
    while (t >= this.cur.t0 + this.cur.T) {
      const hit = this.next; hit.t0 = this.cur.t0 + this.cur.T
      this.events.push(['hit', hit.S.hard])
      if (hit.kind === 'net' || hit.kind === 'block') this.netKick = Math.max(this.netKick, 0.25)
      this.cur = hit
      this.next = this._plan(hit.to, -hit.side)
      this._job(this.rackets[hit.side > 0 ? 1 : 0], hit, this.next)
    }
    const f = this.cur, s = (t - f.t0) / f.T, b = this.bird
    this._at(f, s, b.position)
    // cork first: it turns to the way it is going (and so flips over just after it is hit)
    const v = b.position.clone().sub(this._prev); this._prev.copy(b.position)
    const speed = dt > 0 ? v.length() / dt : 0
    if (v.lengthSq() > 1e-10) this._vel.lerp(v.normalize(), 1 - Math.exp(-26 * dt)).normalize()
    b.quaternion.setFromUnitVectors(UP, this._vel)
    b.rotateY(t * 9)
    this.streak.material.opacity = clamp01((speed - 4.2) / 5) * 0.34
    this.streak.scale.set(1, clamp01((speed - 3) / 6) * 0.9 + 0.05, 1)
    for (const r of this.rackets) this._swing(r, t, dt)
    // the net shivers when a shot is played tight over it
    if (this.netKick > 0.001 || this._netMoved) {
      this.netKick = Math.max(0, this.netKick - dt * 1.4)
      const at = this._netAt, rest = this._netRest
      for (let i = 0; i < at.count; i++) { const x = rest[i * 3], y = rest[i * 3 + 1]; at.setZ(i, this.netKick * 0.05 * Math.sin(t * 24 + x * 5) * (1 - (x / (COURT.wide + 0.07)) ** 2) * (0.5 - y)) }
      at.needsUpdate = true; this._netMoved = this.netKick > 0.001
    }
  }

  _swing(r, t, dt) {
    const j = r.job, bob = 0.035 * Math.sin(t * 2.6 + r.side)
    if (!j) { r.p.lerp(V(r.base.x, r.base.y + bob, r.base.z), 1 - Math.exp(-5 * dt)); r.q.slerp(this._idle(r, new THREE.Quaternion()), 1 - Math.exp(-6 * dt)) }
    else {
      const S = j.shot.S, w = S.w
      if (t < j.tc - w) {                                                          // over to where it will come down, then the racket goes back
        r.p.lerpVectors(j.p0, j.hand, ease(clamp01((t - j.t0) / j.move)))
        const k = clamp01((t - (j.tc - w - j.wind)) / j.wind), ready = clamp01((t - j.t0) / j.move)
        r.q.copy(j.qFrom).slerp(j.q0, ease(ready) * 0.55).slerp(j.back, ease(k))
        if (ready >= 1 && k <= 0) r.p.y += bob * 0.4
      } else if (t <= j.tc + w) {                                                  // through it: fastest as it meets the shuttle
        const u = (t - j.tc) / w, a = (u < 0 ? S.back : S.thru) * Math.sin(u * Math.PI / 2)
        r.q.setFromAxisAngle(j.axis, a).multiply(j.q0)
        r.p.copy(j.hand).addScaledVector(j.shot.out, 0.07 * u * Math.min(1, S.thru))
        j.pEnd = r.p.clone(); j.qEnd = r.q.clone()
      } else {                                                                     // and back to the middle of its side
        const k = clamp01((t - j.tc - w) / 0.55)
        if (!j.pEnd) { j.pEnd = r.p.clone(); j.qEnd = r.q.clone() }
        r.p.lerpVectors(j.pEnd, V(r.base.x, r.base.y + bob, r.base.z), ease(k))
        r.q.copy(j.qEnd).slerp(this._idle(r, new THREE.Quaternion()), ease(k))
        if (k >= 1) r.job = null
      }
    }
    r.mesh.position.copy(r.p); r.mesh.quaternion.copy(r.q)
  }
}
