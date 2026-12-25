// Lucky: Eric's boxer. He waits in the snow on Arctic Island, sitting, tail going.
// Walk up and he's on his feet; press F (or tap the prompt) to say hello and he
// comes with you from then on.
//
// The model is public/lucky/lucky.glb (see CREDITS.md): a low-poly boxer with a
// small skeleton. There are no clips: every move is made here by turning bones,
// so walking, sitting and the tail can blend into each other freely. Each bone's
// local X is the world's side-to-side axis, so one number per bone ("rx", in
// degrees) does nearly everything: positive tips a nose down or swings a leg back.
//
// The group's +Y is the surface normal while he waits (main.js places it); as a
// friend he's re-parented to the scene and main.js moves him along beside Eric.
// His moves for Eric's big moments: a hop a beat after his jump, sitting and
// looking up while he floats for About, two happy hops when he's back, crouching
// while the planet turns in a warp, and a fade with him for the close-ups.
// main.js decides when; these are only the moves.
import * as THREE from 'three'

// Eric is 2.2 tall: this puts the top of Lucky's head about at his hip.
const SIZE = 1.1

const D = Math.PI / 180
const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.exp(-dt * k))
const smooth = (x) => x * x * (3 - 2 * x)

// sitting: the rump drops, the body tips up, the front legs stay straight, the hind legs fold
const SIT = { hips: -48, upperarm: 48, thigh: -37, shin: 71, foot: -56, neck: 22, head: 24, tail: -20 }
const SIT_DROP = 0.36
const SIT_AFTER = 2.2        // seconds of Eric standing still before he sits

const LEAP_DELAY = 0.09, LEAP_TIME = 0.42, LEAP_HEIGHT = 0.3
const CHEER_TIME = 0.7       // two quick hops
const PAT_TIME   = 1.5       // sitting up on his haunches, paws paddling, after a pat
const LAND_TIME  = 0.35

const _e = new THREE.Euler(0, 0, 0, 'ZYX')
const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()

export class Lucky {
  constructor() {
    this.group = new THREE.Group()
    this.root = new THREE.Group()          // size
    this.body = new THREE.Group()          // the turn to face someone, and the air under a hop
    this.root.scale.setScalar(SIZE)
    this.root.add(this.body)
    this.group.add(this.root)

    this.ready = false
    this.friend = false
    this.bones = {}
    this._mats = []
    this._t = Math.random() * 10
    this._face = 0
    this._sit = 1            // 0 standing, 1 sitting
    this._walk = 0           // 0 still, 1 walking
    this._gait = 0
    this._idle = 0           // seconds Eric has stood still
    this._happy = 0          // a faster, wider wag
    this._leapT = -1
    this._cheerT = -1
    this._landT = -1
    this._helloT = -1        // just been said hello to
    this._watching = false
    this._look = 0
    this._bracing = false
    this._brace = 0
    this._fade = 1
    this._patT = -1          // being patted
    this._beg = 0            // 0 all four paws down, 1 sat up with the front two in the air
    this._digging = false
    this._dig = 0
    this._bowing = false     // head down to put something on the ground
    this._bow = 0
    /** An empty at the front of his mouth: what he carries hangs from it (set once the model is in). */
    this.mouth = new THREE.Object3D()
    /** Called as two paws come down in a trot: `true` for the front-left and hind-right pair. */
    this.onPaws = null
  }

  /** Fetch the model. Nothing shows until it's in. */
  load(loader, url) {
    return new Promise((resolve, reject) => {
      loader.load(url, (gltf) => {
        const model = gltf.scene
        model.traverse((o) => {
          if (o.isBone) { this.bones[o.name] = o; o.userData.rest = o.quaternion.clone(); o.userData.restY = o.position.y }
          if (o.isMesh) {
            o.castShadow = true
            o.raycast = () => {}            // never ground, never an obstacle
            o.frustumCulled = false          // the bones move it well outside its resting box
            o.material.flatShading = true
            this._mats.push(o.material)
          }
        })
        this.body.add(model)
        this._findMouth(model)
        this.ready = true
        this._applyFade()
        this._pose(0, 0, 0, 0, true)
        resolve(this)
      }, undefined, reject)
    })
  }

  /** True for a moment after hello, while he's busy being pleased. */
  get busy() { return this._helloT >= 0 }
  /** Sat down beside Eric (he sits once Eric has stood still a moment). */
  get sitting() { return this.friend && this._sit > 0.85 }
  /** Still enjoying the last pat. */
  get patting() { return this._patT >= 0 }

  /** A pat: he sits up on his haunches, front paws paddling, tail going like mad. */
  pat() { this._patT = 0; this._happy = 1 }
  /** Nose down, front paws scrabbling at the snow (false: up again). */
  dig(on) { this._digging = on }
  /** Head down to the ground, to put down what he carries (false: up again). */
  bow(on) { this._bowing = on }
  /** Where the tip of his nose is, in the world. */
  nose(out) { this.mouth.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.mouth.matrixWorld) }

  /**
   * The front of his mouth: the point of his head farthest forward, found from the model itself so a
   * rebuilt Lucky still carries things in the right place.
   */
  _findMouth(model) {
    const head = this.bones.head
    if (!head) return
    model.updateWorldMatrix(true, true)
    let far = -Infinity
    const at = new THREE.Vector3(), v = new THREE.Vector3(), headAt = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld)
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(this.body.matrixWorld)       // he is built facing +Z
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return
      const hi = o.skeleton.bones.indexOf(head), pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight
      if (hi < 0 || !si) return
      for (let i = 0; i < pos.count; i++) {
        let w = 0
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k)
        if (w < 0.6) continue
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)        // where the skeleton really puts it
        const d = v.clone().sub(headAt).dot(fwd)
        if (d > far) { far = d; at.copy(v) }
      }
    })
    if (far === -Infinity) { far = 0.12; at.copy(headAt).addScaledVector(fwd, far) }
    // his jaws are a little back from the tip of his nose, and under it
    at.addScaledVector(fwd, -far * 0.2).addScaledVector(_v.set(0, 1, 0).transformDirection(this.body.matrixWorld), -far * 0.3)
    head.add(this.mouth)
    this.mouth.position.copy(head.worldToLocal(at))
  }

  /** Someone said hello: two happy hops. */
  hello() { this._helloT = 0; this._cheerT = 0; this._happy = 1 }
  /** He jumped: a hop of his own, a beat later. */
  leap() { if (this._leapT < 0) this._leapT = 0 }
  /** He's back on the ground beside him (after About): two happy hops. */
  cheer() { this._cheerT = 0; this._happy = 1 }
  /** He's gone up for About: sit and look up at him (false: look ahead again). */
  watch(on) { this._watching = on }
  /** The planet is turning under them (a warp): he crouches. */
  brace(on) { this._bracing = on }
  /** The warp is over: a dip as he settles. */
  land() { this._landT = 0 }
  /** Fade with him (the Meadow close-ups fade him out): 1 shown, 0 gone. */
  /** The materials that fade with him (see precompileFaded in loading/gpuPrep.js). */
  get fadeMaterials() { return this._mats }
  setFade(f) {
    if (f === this._fade) return
    this._fade = f
    this._applyFade()
  }
  _applyFade() {
    const f = this._fade
    for (const m of this._mats) { m.transparent = f < 1; m.opacity = f; m.depthWrite = f > 0.6 }
  }

  /** He follows Eric from now on. */
  setFriend() {
    this.friend = true
    this.body.rotation.y = 0
    this._face = 0
    this._idle = 0
  }

  /** Back to waiting at his place (he went home). */
  setWaiting() {
    this.friend = false
    this._face = 0
    this._idle = 0
    this._watching = false; this._bracing = false
  }

  /**
   * @param {number} dt
   * @param {object} o
   * @param {boolean} o.awake    (waiting) the player is on his island
   * @param {boolean} o.near     (waiting) the player is close enough to say hello: he's up on his feet
   * @param {boolean} o.moving   (friend) Eric is walking, so he trots along
   * @param {boolean} o.fast     (friend) Eric is sprinting
   * @param {boolean} o.calm     reduced motion: poses only, no wag, bob or hops
   * @param {number}  o.face     (waiting) the turn, in his own space, that points him at Eric
   */
  update(dt, { awake = false, near = false, moving = false, fast = false, calm = false, face = 0 } = {}) {
    if (!this.ready) return
    this._t += dt

    // the moves: each one a 0..1 curve while it plays (reduced motion: none of them)
    const play = (key, len, curve) => {
      if (this[key] < 0) return 0
      if (calm) { this[key] = -1; return 0 }
      this[key] += dt
      const k = this[key] / len
      if (k >= 1) { this[key] = -1; return 0 }
      return curve(k)
    }
    const leap  = play('_leapT', LEAP_DELAY + LEAP_TIME, k => { const u = (k * (LEAP_DELAY + LEAP_TIME) - LEAP_DELAY) / LEAP_TIME; return u > 0 ? Math.sin(u * Math.PI) : 0 })
    const cheer = play('_cheerT', CHEER_TIME, k => Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k * 0.4))
    const land  = play('_landT', LAND_TIME, k => Math.sin(k * Math.PI) * (1 - k))
    if (this._helloT >= 0 && (this._helloT += dt) > 1) this._helloT = -1
    if (this._patT >= 0 && (this._patT += dt) > PAT_TIME) this._patT = -1

    let wantSit, wantWalk
    if (this.friend) {
      this._idle = moving ? 0 : this._idle + dt
      wantSit = (this._watching || this._idle > SIT_AFTER || this._patT >= 0) && !this._bracing && !this._digging ? 1 : 0
      wantWalk = moving ? 1 : 0
      this.body.rotation.y = 0
    } else {
      // waiting: sitting until someone's close, then up on his feet, turned to them
      wantSit = near || this._helloT >= 0 ? 0 : 1
      wantWalk = 0
      let d = face - this._face
      d = Math.atan2(Math.sin(d), Math.cos(d))
      this._face = calm ? face : this._face + (awake ? d * (1 - Math.exp(-dt * 4)) : 0)
      this.body.rotation.y = this._face
      if (near) this._happy = Math.max(this._happy, 0.7)
    }
    this._sit   = calm ? wantSit : ease(this._sit, wantSit, dt, wantSit ? 5 : 9)
    this._walk  = calm ? 0 : ease(this._walk, wantWalk, dt, 10)
    this._look  = calm ? (this._watching ? 1 : 0) : ease(this._look, this._watching ? 1 : 0, dt, 6)
    this._brace = calm ? 0 : ease(this._brace, this._bracing ? 1 : 0, dt, 10)
    const begging = this._patT >= 0 && this._patT < PAT_TIME - 0.35 ? 1 : 0
    this._beg = calm ? 0 : ease(this._beg, begging, dt, begging ? 11 : 7)
    this._dig = calm ? 0 : ease(this._dig, this._digging ? 1 : 0, dt, 12)
    this._bow = calm ? (this._bowing ? 1 : 0) : ease(this._bow, this._bowing ? 1 : 0, dt, 12)
    this._happy = ease(this._happy, 0, dt, 0.8)
    if (this._walk > 0.02) {
      const was = this._gait
      this._gait = (was + dt * (fast ? 17 : 11.5)) % (Math.PI * 2)
      // a trot lands its paws in pairs, each front paw with the hind paw on the other side
      if (this._walk > 0.5 && this.friend && this.onPaws) {
        if (was < Math.PI * 0.5 && this._gait >= Math.PI * 0.5) this.onPaws(false)
        else if (was < Math.PI * 1.5 && this._gait >= Math.PI * 1.5) this.onPaws(true)
      }
    }

    this.body.position.y = (leap * LEAP_HEIGHT + cheer * 0.2) / 1
    this.body.visible = this._fade > 0.02
    this._pose(leap + cheer * 0.7, land, fast ? 1.25 : 1, calm ? 0 : 1)
  }

  _set(name, rx, ry = 0, rz = 0) {
    const b = this.bones[name]
    if (!b) return
    _e.set(rx * D, ry * D, rz * D)
    b.quaternion.copy(b.userData.rest).multiply(_q.setFromEuler(_e))
  }

  /** air: 0..1 off the ground (legs tuck). land: 0..1 the dip after a warp. alive: 0 for reduced motion. */
  _pose(air, land, stride, alive, first = false) {
    const s = smooth(Math.min(1, Math.max(0, this._sit)))
    const up = 1 - s
    const w = this._walk * up
    const t = this._t
    const crouch = Math.min(1, this._brace + land)
    const tuck = Math.min(1, air)
    const beg = this._beg, dig = this._dig * up, bow = this._bow

    // legs: a trot, so each front leg moves with the hind leg on the other side
    for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
      const a = this._gait + off, h = a + Math.PI
      const fSwing = Math.sin(a), fLift = Math.max(0, -Math.cos(a))
      const hSwing = Math.sin(h), hLift = Math.max(0, -Math.cos(h))
      // sat up after a pat: the front paws leave the ground and paddle. Digging: they scrabble, one then the other
      const paddle = alive * Math.sin(t * 15 + off), scratch = Math.sin(t * 26 + off)
      this._set('upperarm' + side, (w * 24 * stride * fSwing - tuck * 30 - crouch * 24) * up + SIT.upperarm * s - beg * (116 + 9 * paddle) + dig * (-34 + 22 * scratch))
      this._set('forearm' + side,  (w * 36 * fLift + tuck * 55 + crouch * 46) * up + beg * (104 + 14 * paddle) + dig * (58 + 20 * Math.max(0, -scratch)))
      this._set('paw' + side,      (w * 14 * fLift - crouch * 22) * up + beg * 34 + dig * (-20 + 14 * scratch))
      this._set('thigh' + side,    (w * 22 * stride * hSwing - tuck * 12 - crouch * 20) * up + SIT.thigh * s - dig * 20)
      this._set('shin' + side,     (w * 30 * hLift + tuck * 34 + crouch * 38) * up + SIT.shin * s)
      this._set('foot' + side,     (-w * 18 * hLift - tuck * 20 - crouch * 18) * up + SIT.foot * s)
      // ears lie back in the air, and flick now and then
      const flick = alive * Math.max(0, Math.sin(t * 2.3 + (side === 'L' ? 0 : 1.7))) * Math.max(0, Math.sin(t * 0.61)) * 10
      this._set('ear' + side, tuck * 28 + crouch * 14 - flick)
    }

    const root = this.bones.root
    if (root) {
      const bob = alive * (w * 0.018 * Math.abs(Math.sin(this._gait)) + (1 - w) * 0.004 * Math.sin(t * 2.2))
      root.position.y = root.userData.restY - SIT_DROP * s - crouch * 0.1 * up + bob - dig * 0.05
    }
    this._set('hips', SIT.hips * s - beg * 3 + dig * 20, 0, alive * w * 3 * Math.sin(this._gait) + alive * dig * 2.5 * Math.sin(t * 26))
    this._set('spine', alive * (1 - w) * 0.8 * Math.sin(t * 2.2))
    // the head: level when he sits, tipped back to look up at Eric, a nod in the trot, a slow look around when still
    const glance = alive * (1 - w) * (1 - this._look) * 13 * Math.sin(t * 0.55) * Math.max(0, Math.sin(t * 0.23 + 1))
    this._set('neck', SIT.neck * s - this._look * 24 + crouch * 14 + alive * w * 3 * Math.sin(this._gait * 2) - beg * 12 + dig * (30 + alive * 4 * Math.sin(t * 13)) + bow * 30 * (1 - s * 0.4))
    this._set('head', SIT.head * s - this._look * 26 + crouch * 6 - beg * 16 + dig * 24 + bow * 34, glance * (1 - beg) * (1 - dig))
    // the tail never really stops
    const wag = alive * Math.sin(t * (9 + this._happy * 9 + w * 3)) * (20 + this._happy * 22)
    this._set('tail', SIT.tail * s - tuck * 10, 0, wag)
    if (first) this.body.updateMatrixWorld(true)
  }
}
