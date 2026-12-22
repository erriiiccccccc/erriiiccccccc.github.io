// Hui Sin: Arctic's guide, standing outside the igloo.
//
// Her model is public/huisin/huisin.glb. It has a full skeleton, but she wears
// a skirt and long hair that a walk would tear, so only her head, neck, arms
// and hands ever turn, and anything bigger (a hop, a turn to face someone)
// moves her whole body in one piece. There are no clips: the moves are made
// here, by blending between a few arm poses and adding small turns of the head.
//
// She isn't standing there from the start: the first time Eric steps onto
// Arctic she arrives on a column of light, the same light she rises on when
// you dive in (`lift` and `glow`, driven from islands/arcticStage.js).
//
// The group's +Y is the surface normal and +Z points away from the igloo
// (main.js places it). `turn` is her own turn on the spot inside that.
import * as THREE from 'three'

// Eric is 2.2 tall. She comes up to about his nose.
const HEIGHT = 2.0

const D = Math.PI / 180
const ease = (cur, to, dt, k) => cur + (to - cur) * (1 - Math.exp(-dt * k))
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)

// Arm poses. Each step turns one bone about an axis of her own space (x to her left, y up, z the
// way she faces), in order, shoulder first: the model rests with its arms straight out to the sides.
const ARMS = {
  idle:  [['RightArm', Z, 72], ['LeftArm', Z, -72]],
  // one hand up in front of her, palm out; the second is the same hand a little lower and wider
  talkA: [['RightArm', Z, 62], ['LeftArm', Z, -72], ['RightForeArm', X, -95], ['RightHand', X, -15]],
  talkB: [['RightArm', Z, 54], ['LeftArm', Z, -72], ['RightForeArm', X, -72], ['RightHand', X, 8]],
  // both hands, for a longer answer
  bothA: [['RightArm', Z, 58], ['LeftArm', Z, -66], ['RightForeArm', X, -70], ['LeftForeArm', X, -60]],
  bothB: [['RightArm', Z, 62], ['LeftArm', Z, -60], ['RightForeArm', X, -86], ['LeftForeArm', X, -78]],
  // a hand up by her head, swinging at the elbow
  waveA: [['RightArm', Z, 25], ['LeftArm', Z, -72], ['RightForeArm', Z, -82]],
  waveB: [['RightArm', Z, 25], ['LeftArm', Z, -72], ['RightForeArm', Z, -118]],
}
const ARM_BONES = ['RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand']

const WAVE_TIME = 1.7
const HOP_TIME = 0.5
const NOD_TIME = 0.45
const SHAKE_TIME = 0.9
const ARRIVE_TIME = 1.5
const SELF_LIGHT = 0.38        // how brightly her own colours light her on stage

/** The column of light she comes and goes on: brightest at the snow, gone by the top. */
function makeBeam() {
  const c = document.createElement('canvas')
  c.width = 4; c.height = 128
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 128, 0, 0)
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.25, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 4, 128)
  const geo = new THREE.CylinderGeometry(0.95, 0.8, 11, 24, 1, true)
  geo.translate(0, 5.5, 0)
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xbfe9ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  const beam = new THREE.Mesh(geo, mat)
  beam.visible = false
  beam.raycast = () => {}
  beam.renderOrder = 3
  return beam
}

const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _w = new THREE.Quaternion()

export class HuiSin {
  constructor() {
    this.group = new THREE.Group()
    this.turn = new THREE.Group()
    this.group.add(this.turn)

    this.ready = false
    this.bones = {}
    this._rest = {}          // bone → { local, world } quaternions at rest (world: in her own space)
    this._arms = {}          // pose → bone → local quaternion
    this._mats = []
    this._t = Math.random() * 10
    this._yaw = 0
    this._headYaw = 0
    this._talking = false
    this._thinking = false
    this._listening = false
    this._talk = 0           // 0 arms down, 1 talking
    this._both = 0           // 0 one hand, 1 both
    this._think = 0
    this._listen = 0
    this._beat = 0           // a kick on each letter she says, fading
    this._waveT = -1
    this._hopT = -1
    this._nodT = -1
    this._shakeT = -1
    this._waved = false
    this._fade = 1
    /** How high she's floating above her spot, and how bright her light is (0 to 1). The stage drives both. */
    this.lift = 0
    this.glow = 0
    /** How much her own colours light her, 0 to 1. On stage it is 1, so no side of her sits in shadow. */
    this.light = 0
    this._lit = -1
    this._staged = false
    this._arrived = true     // she is simply there, outside her igloo, from the start
    this._arriveT = -1
    this._here = 1
    this._drop = 0
    this._arriveGlow = 0
    this._beam = makeBeam()
    this.group.add(this._beam)
  }

  /** Fetch the model. Nothing shows until it's in. */
  load(loader, url) {
    return new Promise((resolve, reject) => {
      loader.load(url, (gltf) => {
        const model = gltf.scene
        model.updateMatrixWorld(true)
        const box = new THREE.Box3()
        model.traverse((o) => {
          if (o.isBone) {
            const name = o.name.replace(/^mixamorig:?/, '')
            this.bones[name] = o
            this._rest[name] = { local: o.quaternion.clone(), world: o.getWorldQuaternion(new THREE.Quaternion()) }
            box.expandByPoint(o.getWorldPosition(new THREE.Vector3()))
          }
          if (o.isMesh) {
            o.castShadow = true
            o.frustumCulled = false
            o.raycast = () => {}             // never ground, never an obstacle
            this._mats.push(o.material)
            // her own colours can light her (see `light`)
            if (o.material.emissive) {
              if (o.material.map) { o.material.emissive.set(0xffffff); o.material.emissiveMap = o.material.map }
              else o.material.emissive.copy(o.material.color)
              o.material.emissiveIntensity = 0
            }
          }
        })
        this._bakeArms(model)
        // the skeleton runs from her soles to the top of her head
        model.scale.setScalar(HEIGHT / (box.max.y - Math.min(0, box.min.y)))
        this.turn.add(model)
        this.ready = true
        this._applyFade()
        this._pose(0)
        resolve(this)
      }, undefined, reject)
    })
  }

  /** Work each arm pose out once: turn the bones in order, as if posing her by hand, and keep the result. */
  _bakeArms(model) {
    for (const [pose, steps] of Object.entries(ARMS)) {
      for (const b of ARM_BONES) this.bones[b]?.quaternion.copy(this._rest[b].local)
      for (const [name, axis, deg] of steps) {
        const b = this.bones[name]
        if (!b) continue
        model.updateMatrixWorld(true)
        b.getWorldQuaternion(_w)
        // a turn about one of her axes, said in the bone's own terms
        _r.setFromAxisAngle(axis, deg * D)
        b.quaternion.multiply(_q.copy(_w).invert().multiply(_r).multiply(_w))
      }
      this._arms[pose] = Object.fromEntries(ARM_BONES.filter(b => this.bones[b]).map(b => [b, this.bones[b].quaternion.clone()]))
    }
    for (const b of ARM_BONES) this.bones[b]?.quaternion.copy(this._arms.idle[b])
  }

  /** On stage she turns to the camera, `yaw` round from straight out, and holds still for it (false: back to watching Eric). */
  stage(on, yaw = 0) { this._staged = on; this._stageYaw = on ? yaw : 0; if (on) this._waved = true }
  /** True once she's arrived and can be talked to. */
  get here() { return this.ready && this._arrived }
  /** Where her head is, in the world: its middle and its top. */
  headAt(mid, top) {
    this.bones.Head.getWorldPosition(mid)
    this.bones.HeadTop_End.getWorldPosition(top)
    mid.lerp(top, 0.45)
    return mid
  }
  /** A wave, once. */
  wave() { if (this._waveT < 0) this._waveT = 0 }
  /** One happy hop: her whole body, in one piece. */
  hop() { if (this._hopT < 0) this._hopT = 0 }
  /** A nod: the end of a sentence, or yes. */
  nod() { this._nodT = 0 }
  /** A small shake of the head: she can't answer that. */
  shake() { this._shakeT = 0 }
  /** She's saying something (her hands come up) or has finished. `both`: both hands, for a longer answer. */
  talk(on, both = false) { this._talking = on; if (on) this._bothWant = both ? 1 : 0 }
  /** A letter just typed out: her hand gives a little with it. */
  beat() { this._beat = 1 }
  /** Head tilted, working it out. */
  think(on) { this._thinking = on }
  /** Someone's typing to her: she leans her head toward them. */
  listen(on) { this._listening = on }
  setFade(f) {
    if (f === this._fade) return
    this._fade = f
    this._applyFade()
  }
  _applyFade() {
    const f = this._fade * this._here
    for (const m of this._mats) { m.transparent = f < 1; m.opacity = f; m.depthWrite = f > 0.6 }
    this.turn.visible = f > 0.02
  }

  /**
   * @param {number} dt
   * @param {object} o
   * @param {boolean} o.awake   the player is on her island
   * @param {number}  o.dist    how far Eric is from her
   * @param {number}  o.face    the turn, in her own space, that points her at whoever she's looking at
   * @param {boolean} o.calm    reduced motion: poses only
   */
  update(dt, { awake = false, dist = Infinity, face = 0, calm = false } = {}) {
    if (!this.ready) return
    this._t += dt
    const play = (key, len) => {
      if (this[key] < 0) return -1
      if (calm) { this[key] = -1; return -1 }
      this[key] += dt
      if (this[key] >= len) { this[key] = -1; return -1 }
      return this[key] / len
    }
    // she arrives the first time Eric is on her island: down a column of light, fading in as she comes
    if (!this._arrived && (awake || this._staged)) {
      if (this._arriveT < 0) this._arriveT = 0
      this._arriveT += dt
      const k = calm ? 1 : Math.min(1, this._arriveT / ARRIVE_TIME)
      this._here = Math.min(1, k / 0.55)
      this._drop = (1 - k) * (1 - k) * 1.1
      this._arriveGlow = Math.sin(k * Math.PI)
      if (k >= 1) { this._arrived = true; this._here = 1; this._drop = 0; this._arriveGlow = 0 }
      this._applyFade()
    }
    if (this.light !== this._lit) {
      this._lit = this.light
      for (const m of this._mats) if (m.emissive) m.emissiveIntensity = this.light * SELF_LIGHT
    }
    const light = Math.max(this.glow, this._arriveGlow)
    this._beam.visible = light > 0.01
    this._beam.material.opacity = light * 0.55
    const wave = play('_waveT', WAVE_TIME), hop = play('_hopT', HOP_TIME)
    const nod = play('_nodT', NOD_TIME), shake = play('_shakeT', SHAKE_TIME)

    // she turns to Eric when he's about: her body most of the way, her head the rest
    const near = awake && dist < 9 && !this._staged
    const want = near ? face : (this._staged ? this._stageYaw || 0 : 0)
    let d = want - this._yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    const bodyWant = this._yaw + d * 0.75
    this._yaw = calm ? bodyWant : ease(this._yaw, bodyWant, dt, 3)
    let left = want - this._yaw
    left = clamp(Math.atan2(Math.sin(left), Math.cos(left)), -0.7, 0.7)
    this._headYaw = calm ? left : ease(this._headYaw, near ? left : 0, dt, 5)
    this.turn.rotation.y = this._yaw
    if (near && dist < 4.5 && !this._waved && this._arrived) { this._waved = true; this.wave() }
    if (!this._staged && (!awake || dist > 10)) this._waved = false

    this._talk   = calm ? +this._talking : ease(this._talk, +this._talking, dt, 8)
    this._both   = ease(this._both, this._bothWant || 0, dt, 5)
    this._think  = calm ? +this._thinking : ease(this._think, +this._thinking, dt, 6)
    this._listen = calm ? +this._listening : ease(this._listen, +this._listening, dt, 6)
    this._beat   = ease(this._beat, 0, dt, 9)

    // floating, she bobs a little
    const float = calm ? 0 : Math.min(1, this.lift) * Math.sin(this._t * 1.3) * 0.07
    this.turn.position.y = this.lift + this._drop + float + (hop >= 0 ? Math.sin(hop * Math.PI) * 0.32 : 0)
    this._pose(calm ? 0 : 1, wave, nod, shake)
  }

  /** Turn `name` from its rest by a rotation said in her own space (x to her left, y up, z ahead). */
  _lean(name, rx, ry, rz) {
    const b = this.bones[name], rest = this._rest[name]
    if (!b) return
    _r.setFromEuler(_e.set(rx * D, ry * D, rz * D))
    b.quaternion.copy(rest.local).multiply(_q.copy(rest.world).invert().multiply(_r).multiply(rest.world))
  }

  _pose(alive, wave = -1, nod = -1, shake = -1) {
    const t = this._t
    // arms: down at rest, up to talk (swinging between two shapes as she speaks), over to a wave
    const swing = 0.5 + 0.5 * Math.sin(t * 5.2) * alive
    const mix = clamp(swing * 0.7 + this._beat * 0.5, 0, 1)
    const waveIn = wave < 0 ? 0 : Math.min(1, wave * 6, (1 - wave) * 5)
    const waveSwing = 0.5 + 0.5 * Math.sin(t * 13)
    for (const name of ARM_BONES) {
      const b = this.bones[name]
      if (!b) continue
      _q.copy(this._arms.talkA[name]).slerp(this._arms.talkB[name], mix)
      _w.copy(this._arms.bothA[name]).slerp(this._arms.bothB[name], mix)
      _q.slerp(_w, this._both)
      b.quaternion.copy(this._arms.idle[name]).slerp(_q, this._talk)
      if (waveIn > 0) b.quaternion.slerp(_w.copy(this._arms.waveA[name]).slerp(this._arms.waveB[name], waveSwing), waveIn)
    }
    // breathing, and the arms hanging a little loose
    this._lean('Spine2', Math.sin(t * 1.9) * 0.9 * alive, 0, 0)
    // the head: where she's looking, a slow look around, a tilt to think or listen, a nod, a shake
    const glance = alive * (1 - this._talk) * (1 - this._think) * 9 * Math.sin(t * 0.5) * Math.max(0, Math.sin(t * 0.21 + 1))
    const nodDown = nod < 0 ? 0 : Math.sin(nod * Math.PI) * 13
    const shakeTurn = shake < 0 ? 0 : Math.sin(shake * Math.PI * 4) * 14 * (1 - shake)
    const talkBob = alive * this._talk * (Math.sin(t * 5.2 + 1) * 2 + this._beat * 1.5)
    const yaw = this._headYaw / D
    this._lean('Neck', nodDown * 0.4 + this._listen * 3, yaw * 0.4, 0)
    this._lean('Head',
      nodDown + talkBob - this._think * 7,
      yaw * 0.6 + glance + shakeTurn + this._think * 12,
      this._think * 11 - this._listen * 7 + alive * Math.sin(t * 0.8) * 1.2)
  }
}
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
