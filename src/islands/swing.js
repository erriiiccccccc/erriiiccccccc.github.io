// The swing under Meadow's tree: a rest. F at it: he walks round to the front of the plank, sits, and it swings
// with him on it while the camera stands back far enough to show the tree and the curve of the world. Any step,
// a jump, F or Escape and it slows, and he gets off.
//
// He sits with his own clips (AnimationController.sit, seat, stand), as at the fishing chair; the swing carries
// him as a jump does (main.js adds `lift` to where he stands and leans him by `lean`). scene/SwingTree.js has the things.
import * as THREE from 'three'

const PACE = 1.7                                       // how fast he walks round to it
const _f = new THREE.Vector3(), _p = new THREE.Vector3()

export class Swinging {
  /**
   * @param {object} o
   * @param {import('../scene/SwingTree.js').SwingTree} o.tree
   * @param {import('../character/AnimationController.js').AnimationController} o.anim
   * @param {import('../scene/Camera.js').Camera} o.cam
   * @param {(p: THREE.Vector3, d: number) => number} o.stepTo  bring a point of the planet up to `d` nearer under him; what is left
   * @param {(way: THREE.Vector3, dt: number, quick?: number) => number} o.turnTo  turn him to a way in the world; the angle left
   * @param {(p: THREE.Vector3) => THREE.Vector3} o.where    from him to a point of the planet, in the world
   * @param {() => boolean} o.calm                           reduced motion
   */
  constructor(o) {
    Object.assign(this, o)
    this.state = null; this.t = 0
    this.lift = new THREE.Vector3(); this.lean = 0
    this.el = document.createElement('div')
    this.el.className = 'fishing swinging'; this.el.hidden = true
    this.el.innerHTML = '<button type="button" class="fishing-up"><span>Hop off</span></button><p class="sr-only" role="status"></p>'
    document.body.appendChild(this.el)
    this.el.querySelector('.fishing-up').addEventListener('click', () => this.stand())
    this._shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 42 }
    this._view = () => this._look()
  }

  /** He is on his way to the swing, on it, or getting off. */
  get on() { return !!this.state }
  get walking() { return this.state === 'come' && !this._turning }
  get pace() { return PACE }

  /** F at the swing. */
  sit() {
    if (this.on || !this.anim.canSit) return
    this.state = 'come'; this.t = 0; this._turning = false
    const { tree } = this, at = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(tree.inPlanet)
    // from behind the plank he goes round its free end (the trunk is at the other), then to in front of it
    const me = _p.copy(this.where(at(0, 0))).negate().applyQuaternion(tree.frame.getWorldQuaternion(new THREE.Quaternion()).invert())
    const front = at(0, 0.4)
    this.path = me.z < 0.15 && Math.abs(me.x) < 0.75 ? [at(0.72, Math.min(me.z, -0.1)), at(0.6, 0.45), front] : [front]
    this.seat = at(0, 0)
    tree.still = true; tree.ride = false
    this.cam.setShot(this._view, this.calm() ? 0.01 : 2.2)
    document.body.classList.add('is-fishing')
    this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('is-open')
    this.el.querySelector('.sr-only').textContent = 'On the swing. Any step and he hops off.'
  }

  /** F while he swings: he gets off. */
  press() { if (this.state === 'swing' && this.t > 0.8) this.stand() }

  /** He gets off: the swing slows first. `quick`: something else has him now (a warp, a panel). */
  stand(quick = false) {
    if (!this.on) return
    if (!quick && this.state === 'swing' && Math.abs(this.tree.theta) > 0.05) { this.state = 'slow'; this.t = 0; this.tree.still = true; this.tree.ride = false; return }
    const sat = this.state !== 'come'
    this.state = null
    this.tree.still = false; this.tree.ride = false
    this.lift.set(0, 0, 0); this.lean = 0
    if (sat) this.anim.stand(quick ? 0.01 : 0.4)
    this.el.classList.remove('is-open'); clearTimeout(this._gone)
    this._gone = setTimeout(() => { if (!this.on) this.el.hidden = true }, 350)
    document.body.classList.remove('is-fishing')
    if (this.cam._shot?.getShot === this._view) this.cam.clearShot(this.calm() || quick ? 0.01 : 1.1)
  }

  /** From in front of him and off to one side, far enough back for the whole tree and the sky behind it. */
  _look() {
    const s = this._shot, tall = this.cam.camera.aspect < 0.8, f = this.tree.frame, v = this.view
    f.localToWorld(s.pos.set(...(tall ? v.tallPos : v.pos))); f.localToWorld(s.look.set(...(tall ? v.tallLook : v.look)))
    s.up.set(0, 1, 0).transformDirection(f.matrixWorld)
    s.fov = tall ? v.tallFov : v.fov
    return s
  }
  view = { pos: [-1.7, 2.3, 6.8], look: [-0.7, 1.8, 0], fov: 40, tallPos: [-2.8, 3.4, 10.5], tallLook: [-0.6, 1.9, 0], tallFov: 46 }

  /** @param {boolean} busy something else is open, or he is no longer on Meadow */
  update(dt, busy) {
    if (!this.on) return
    if (busy || this.cam._shot?.getShot !== this._view) { this.stand(true); return }
    this.t += dt
    const { tree, anim } = this
    const ahead = () => _f.set(0, 0, 1).transformDirection(tree.frame.matrixWorld)
    switch (this.state) {
      case 'come': {
        const goal = this.path[0]
        if (goal) {
          const left = this.stepTo(goal, PACE * dt)
          if (left > 0.05) this.turnTo(this.where(goal), dt)
          else this.path.shift()
          return
        }
        this._turning = true
        if (this.turnTo(ahead(), dt, 6) < 0.12 && Math.abs(tree.theta) < 0.02) { anim.sit(0.55); this.state = 'down'; this.t = 0 }
        return
      }
      case 'down':                                                    // back onto the plank as his legs fold
        this.stepTo(this.seat, dt * 0.95)
        this.turnTo(ahead(), dt, 8)
        if (this.t > 1.35) { anim.seat('look', { fade: 0.8 }); tree.still = false; tree.ride = true; this.state = 'swing'; this.t = 0 }
        return
      case 'swing':
        this._carry()
        return
      case 'slow':
        this._carry()
        if (Math.abs(tree.theta) < 0.03 && this.t > 0.35 || this.t > 2.2) { this.state = 'swing'; tree.theta = 0; this._carry(); this.stand() }
        return
    }
  }
  _carry() {
    this.lift.copy(this.tree.seatOffset())
    this.lean = this.tree.theta
  }
}
