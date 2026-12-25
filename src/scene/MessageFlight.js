// The pigeon's part in "the message leaves": the phone box rattles, its door bangs open, and the pigeon
// carries the letter off: once round over the box, then away into the sky, shedding a few feathers,
// and out of it at lightspeed (scene/HyperJump.js). It never drops the letter.
//
// It plays on the phone box's site (scene/PhoneBox.js), in that group's own space: up is +Y, the camera
// watches from +Z. islands/messageLeaves.js runs it, after the letter has gone in at the door.
import * as THREE from 'three'
import { V, clamp, lerp, rnd, sstep } from './lowpoly.js'
import { SIDE } from './PhoneBox.js'
import { makePigeon } from './Pigeon.js'
import { HyperJump, GATHER, GO, FLASH } from './HyperJump.js'
import { sfx } from '../audio/sfx.js'

// (these are for SIDE 1; the other side is their mirror image)
const LOOP = [[1.9, 1.5, 0.9], [1.25, 2.3, -1.3], [-1.2, 2.7, -0.95], [-1.15, 2.6, 1.2], [0.6, 2.55, 1.55]]
const AWAY = [[2.3, 3.0, 0.2], [0.2, 4.9, -8.5], [-3, 6.6, -22]]     // away from the camera and up, so it grows small in the sky and never leaves by the edge of the picture
const EYE = [2.2, 1.45, 5.7], LOOK_UP = 1.05, FOV = 35               // where the camera stands
const OPEN = -1.95                                                    // how far round the door is thrown
const JUMP_AT = 0.5, JUMP_FAR = 42                                    // how far along its way out it jumps (0 to 1: near enough that it is still plainly a bird), and how far off the point it jumps to is

const _p = V(), _t = V(), _t2 = V(), _x = V(), _u = V(), _look = V(), _basis = new THREE.Matrix4(), _roll = new THREE.Quaternion()
const X = V(1, 0, 0), Z = V(0, 0, 1)

function makePath(start, first) {
  const pts = [start.clone(), first.clone(), ...LOOP.map(([x, y, z]) => V(x * SIDE, y, z))]
  const loopEnd = pts.length - 1
  pts.push(...AWAY.map(([x, y, z]) => V(x * SIDE, y, z)))
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = 900, P = [], S = [0]
  for (let i = 0; i <= N; i++) { P.push(curve.getPoint(i / N)); if (i) S.push(S[i - 1] + P[i].distanceTo(P[i - 1])) }
  return {
    length: S[N], loopEnd: S[Math.round(loopEnd / (pts.length - 1) * N)],
    at(s, out) {
      s = clamp(s, 0, S[N])
      let lo = 0, hi = N
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid] <= s) lo = mid; else hi = mid }
      return out.lerpVectors(P[lo], P[hi], (s - S[lo]) / Math.max(1e-6, S[hi] - S[lo]))
    },
  }
}

export class MessageFlight {
  /** @param {import('./PhoneBox.js').PhoneBox} box */
  constructor(box) {
    this.box = box
    this.pigeon = makePigeon()
    box.group.add(this.pigeon.group)
    this.jump = new HyperJump()
    box.group.add(this.jump.group)
    this.run = null
    this._clock = 0
    this._camLook = V(0, LOOK_UP, 0)
    this._view = { pos: V(), look: V(), up: V(), fov: FOV }
    /** Called once it is out of sight. */
    this.onGone = null
  }

  /** The letter is in: a breath, then something inside wants out. */
  start() {
    this.run = { t: -0.34, phase: 'rattle', s: 0, path: null, roll: 0, since: 0, flap: 0, feather: 0, heard: false }
    this.box.lampTo = 1
  }

  /** The letter drops in at the door: a little sand comes out. */
  swallow() {
    const at = this.box.doorway(), out = this.box.doorDir
    for (let i = 0; i < 9; i++) this.box.dots.spawn(_p.copy(at).add(V(rnd(-0.1, 0.1), rnd(-0.5, -0.2), rnd(-0.1, 0.1))), V(rnd(-0.3, 0.3), rnd(0.1, 0.5), rnd(-0.3, 0.3)).addScaledVector(out, rnd(0.2, 0.9)), '#ecc88e', rnd(0.05, 0.1), rnd(0.5, 1), 2.5, 1.5, 0.6)
  }

  _pop(r) {
    const { box } = this, { dots } = box
    box.door.to = OPEN; box.door.v = -12; box.kick.v = -2.2
    sfx.bang(); sfx.coo(0.22, 1)
    const from = box.doorway(), out = box.doorDir, up = _u.copy(from).sub(box.down).normalize().clone()
    for (let i = 0; i < 46; i++) {
      const v = out.clone().multiplyScalar(rnd(0.6, 3.4)).addScaledVector(up, rnd(0.2, 2.2)).add(V(rnd(-0.9, 0.9), 0, rnd(-0.9, 0.9)))
      dots.spawn(from.clone().addScaledVector(up, rnd(-0.75, -0.2)).addScaledVector(out, rnd(0, 0.2)), v, i % 3 ? '#e8c084' : '#f3d9a6', rnd(0.07, 0.2), rnd(0.6, 1.5), 3.2, 1.6, 1.2)
    }
    box.shed(34)
    // a puff of down, and the feathers it knocks loose getting out
    for (let i = 0; i < 16; i++) dots.spawn(from.clone().add(V(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2))), out.clone().multiplyScalar(rnd(0.3, 1.8)).add(V(rnd(-0.7, 0.7), rnd(0.1, 1.2), rnd(-0.7, 0.7))), '#f4f5f8', rnd(0.035, 0.07), rnd(0.9, 1.9), 0.5, 2.2, 0.3)
    for (let i = 0; i < 4; i++) box.feathers.drop(from.clone().add(V(rnd(-0.2, 0.2), rnd(-0.15, 0.25), rnd(-0.2, 0.2))), out.clone().multiplyScalar(rnd(0.8, 2.6)).add(V(rnd(-1, 1), rnd(0.8, 2.2), rnd(-1, 1))))
    r.phase = 'fly'; r.since = 0; r.s = 0
    r.path = makePath(from.clone().addScaledVector(out, -0.2), from.clone().addScaledVector(out, 1.0).addScaledVector(up, 0.25))
    this.pigeon.group.visible = true; this.pigeon.group.scale.setScalar(0.01)
    sfx.flaps(16, 9.5, 1)
  }

  /** Point it along its way: beak along `tangent`, back to the sky, leaning into its turns, nose up by `pitch`. */
  _aim(pos, tangent, ahead, r, dt, pitch) {
    const g = this.pigeon.group
    _u.copy(pos).sub(this.box.down).normalize()
    _x.crossVectors(_u, tangent).normalize()
    const turn = _t2.copy(ahead).sub(tangent).dot(_x)
    r.roll += (clamp(-turn * 2.2, -1.05, 1.05) - r.roll) * Math.min(1, dt * 5)
    _u.crossVectors(tangent, _x)
    g.quaternion.setFromRotationMatrix(_basis.makeBasis(_x, _u, tangent)).multiply(_roll.setFromAxisAngle(Z, r.roll)).multiply(_roll.setFromAxisAngle(X, -pitch))
    g.position.copy(pos)
  }

  update(dt) {
    this._clock += dt
    this.jump.update(dt)
    const r = this.run, { box } = this
    if (!r) return
    r.t += dt
    if (r.phase === 'rattle') {
      if (r.t < 0) return                                                   // a breath after the letter drops in
      if (!r.heard) { r.heard = true; sfx.rattle(); sfx.coo(0.02, 0.4) }
      const e = (sstep(0.06, 0.12, r.t) - sstep(0.26, 0.32, r.t)) + (sstep(0.34, 0.38, r.t) - sstep(0.5, 0.55, r.t))
      box.rattle = { z: 0.035 * Math.sin(r.t * 71) * e, x: 0.025 * Math.sin(r.t * 83 + 1) * e }
      box.lampTo = (r.t > 0.1 && Math.sin(r.t * 60) > -0.3) ? 1 : 0.15
      if (r.t >= 0.58) { box.rattle = null; box.lampTo = 1; this._pop(r) }
      return
    }
    if (r.phase === 'fly') {
      const path = r.path, loop = path.loopEnd
      const speed = r.s < loop * 0.5 ? lerp(4.8, 3.7, sstep(0, loop * 0.5, r.s)) : r.s < loop ? lerp(3.7, 5.2, sstep(loop * 0.5, loop, r.s)) : lerp(5.2, 15, sstep(loop - 1, loop + (path.length - loop) * 0.5, r.s))
      r.s += speed * dt; r.since += dt
      path.at(r.s, _p); path.at(r.s + 0.12, _t).sub(_p).normalize()
      const ahead = path.at(r.s + 0.9, V()).sub(path.at(r.s + 0.78, _look)).normalize()
      const away = sstep(loop + (path.length - loop) * 0.35, path.length, r.s)                   // growing small in the sky
      const coast = r.s > loop * 0.5 && r.s < loop * 0.64                                         // one short glide at the top of its loop
      const rate = lerp(9.6, 6.6, sstep(0.2, 1.6, r.since))                                       // hard at first, to get up
      const nose = lerp(0.34, 0.06, sstep(0.1, loop * 0.45, r.s)) + 0.14 * sstep(loop, loop + 5, r.s)
      this.pigeon.fly(dt, rate, coast ? 0 : 1, nose, 0.9 * (1 - sstep(0.15, 0.8, r.since)))
      this._aim(_p, _t, ahead, r, dt, nose)
      this.pigeon.group.scale.setScalar(Math.max(0.01, sstep(0, 0.2, r.since) * (1 - away * 0.72)))
      if (!coast && r.since - r.flap > 0.62) { r.flap = r.since; sfx.flaps(4, rate, 0.4 * (1 - away)) }
      // a feather now and then, never the letter
      for (const [at, n] of [[loop * 0.34, 1], [loop * 0.9, 2], [loop + 3.5, 3]]) if (r.s > at && r.feather < n) { r.feather = n; box.feathers.drop(_p, V(rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)).addScaledVector(_t, 0.8), 8) }
      if (r.s >= loop + (path.length - loop) * JUMP_AT) {
        // far enough off: it jumps. Straight on from here, to a point far along its way
        r.phase = 'jump'; r.since = 0; r.size = this.pigeon.group.scale.x
        r.from = _p.clone(); r.way = _t.clone(); r.to = _p.clone().addScaledVector(_t, JUMP_FAR)
        this.jump.begin(r.from, r.to)
        sfx.hyperjump()
      }
      return
    }
    if (r.phase === 'jump') {
      r.since += dt
      // it gathers itself: wings held out, slowing, drawn back a little like a spring. Then it is drawn out long and is gone
      const j = r.since, hold = Math.min(j, GATHER), go = clamp((j - GATHER) / GO, 0, 1)
      _p.copy(r.from).addScaledVector(r.way, 3.4 * hold - 5 * hold * hold).lerp(r.to, this.jump.head)
      this.pigeon.fly(dt, 6, 0, 0.05, 0)
      this._aim(_p, r.way, r.way, r, dt, 0.05)
      const back = Math.sin(Math.PI * clamp(j / GATHER, 0, 1)) * 0.22, thin = r.size * (1 - 0.55 * go)
      this.pigeon.group.scale.set(thin, thin, r.size * (1 - back + 16 * go * go))
      if (j >= FLASH) { r.phase = 'gone'; r.since = 0; this.pigeon.group.visible = false; sfx.sent() }
      return
    }
    r.since += dt
    if (r.since > 0.5 && !r.shut) { r.shut = true; box.still(); box.lampTo = 1; sfx.creak() }
    if (r.since > 0.9) box.lampTo = 0
    if (r.since > 0.55 && !r.told) { r.told = true; this.onGone?.() }
    if (r.since > 1.2) this.run = null
  }

  /** The camera: by the box, turning a little to watch it go. Call once a frame while it has the picture. */
  look(dt) {
    const to = _look.set(0, LOOK_UP, 0), r = this.run
    if (r?.phase === 'fly' || r?.phase === 'jump') {
      to.lerp(this.pigeon.group.position, 0.36)
      _t2.copy(to).sub(_t.set(0, 0, 0))
      const l = _t2.length()                                                  // never so far that the box leaves the picture
      if (l > 2.3) to.multiplyScalar(2.3 / l)
    }
    this._camLook.lerp(to, 1 - Math.exp(-dt * 4.5))
  }

  /** The shot, in the world. A tall screen stands a little further back and sees wider, so the loop fits across it. */
  view(aspect) {
    const g = this.box.group, v = this._view, want = Math.max(1, 1.2 / aspect), back = Math.min(want, 1.45)
    g.updateWorldMatrix(true, false)
    v.pos.set(EYE[0] * SIDE, EYE[1], EYE[2]).multiplyScalar(back).applyAxisAngle(_u.set(0, 1, 0), 0.05 * Math.sin(this._clock * 0.23))
    g.localToWorld(v.pos)
    g.localToWorld(v.look.copy(this._camLook))
    v.up.set(0, 1, 0).transformDirection(g.matrixWorld)
    v.fov = 2 * Math.atan(Math.tan(FOV * Math.PI / 360) * want / back) * 180 / Math.PI
    return v
  }

  /** Is someone standing at `p` (site space, his feet) between the camera and the box, or in the pigeon's way? */
  inTheWay(p) {
    const ex = EYE[0] * SIDE, ez = EYE[2], k = clamp((p.x * ex + p.z * ez) / (ex * ex + ez * ez), 0.05, 1.1)
    return Math.hypot(p.x - ex * k, p.z - ez * k) < 0.85
  }
}
