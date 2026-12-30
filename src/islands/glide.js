// The flight down from the top of Mountain. F at the wing: he walks to the harness and turns to the way out, the
// wing comes up over him, he takes a few steps down the slope and it lifts him off: once round the peak, the whole
// island going by under him, and down onto the field by base camp. Any step, F or Escape and he comes down faster.
//
// He sits in the harness with his own sitting clips (AnimationController.sit, seat, stand), as on the swing; the
// game carries him: main.js puts him at `y` and banks him by `bank`, and the wing follows him (scene/Paraglider.js).
import * as THREE from 'three'

const PACE = 1.7                    // walking to the harness
const RUN = 2.9                     // down the slope under the wing
const RISE = 1.5                    // seconds for the wing to come up
const RUNS = 0.62                   // seconds of running before it has him
const FLIGHT = 11                   // seconds in the air
const DOWN = 1.4                    // seconds for the wing to come down behind him
const RUSH = 3.2                    // how much faster once he asks to come down
const _f = new THREE.Vector3()
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export class Gliding {
  /**
   * @param {object} o
   * @param {import('../scene/Paraglider.js').Paraglider} o.glider
   * @param {import('../character/AnimationController.js').AnimationController} o.anim
   * @param {import('../scene/Camera.js').Camera} o.cam
   * @param {(p: THREE.Vector3, d: number) => number} o.stepTo  bring a point of the planet up to `d` nearer under him; what is left
   * @param {(way: THREE.Vector3, dt: number, quick?: number) => number} o.turnTo  turn him to a way in the world; the angle left
   * @param {(p: THREE.Vector3) => THREE.Vector3} o.where    from him to a point of the planet, in the world
   * @param {() => boolean} o.calm                           reduced motion
   * @param {() => number} o.feet                            how high the ground under him is, in the world
   * @param {() => number} o.heading                         which way he faces
   * @param {{ at: (s: number) => THREE.Vector3, run: THREE.Vector3, land: THREE.Vector3, landY: number }} o.route
   *        the way down, 0 to 1, as points of the planet; where he runs to under the wing; where he comes down, and how high the ground is there
   * @param {(what: 'lift'|'off'|'wind'|'land'|'done') => void} o.say
   */
  constructor(o) {
    Object.assign(this, o)
    this.state = null; this.t = 0; this.s = 0
    this.y = null                    // how high his feet are while the wing has him (null: he is on the ground)
    this.bank = 0
    this.el = document.createElement('div')
    this.el.className = 'fishing gliding'; this.el.hidden = true
    this.el.innerHTML = '<button type="button" class="fishing-up"><span>Come down</span></button><p class="sr-only" role="status"></p>'
    document.body.appendChild(this.el)
    this.el.querySelector('.fishing-up').addEventListener('click', () => this.stand())
    this._shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 50 }
    this._view = () => this._look()
    this._shotOn = false
  }

  /** He is on his way to the wing, under it, or in the air. */
  get on() { return !!this.state }
  get walking() { return (this.state === 'come' && !this._turning) || this.state === 'run' }
  get pace() { return this.state === 'run' ? RUN : PACE }

  /** F at the wing. */
  launch() {
    if (this.on || !this.anim.canSit) return
    if (this.calm()) {                                   // no flight for one who asked for less motion: he is simply down there
      this.stepTo(this.route.land, 1e9)
      this.turnTo(this.where(this.route.at(1.02)), 1, 99)
      this.say('done')
      return
    }
    this.state = 'come'; this.t = 0; this.s = 0; this._turning = false; this._rush = false; this._wind = 0
    document.body.classList.add('is-fishing')
  }

  /** F once he is on his way: the same as a step. */
  press() { if (this.t > 0.5 || this.state !== 'come') this.stand() }

  /** A step, F or Escape. Before he is off the ground it calls the flight off; in the air it brings him down sooner. `quick`: something else has him now (a warp, a panel). */
  stand(quick = false) {
    if (!this.on) return
    if (!quick && this.state === 'fly') {
      if (!this._rush) { this._rush = true; this.el.classList.remove('is-open') }
      return
    }
    if (!quick && this.state === 'down') return
    this._end(quick)
  }

  _end(quick = false) {
    const sat = this.state === 'fly'
    this.state = null; this.y = null; this.bank = 0
    this.glider.fly(false); this.glider.pose(0)
    if (sat) this.anim.stand(quick ? 0.01 : 0.35)
    this.el.classList.remove('is-open'); clearTimeout(this._gone)
    this._gone = setTimeout(() => { if (!this.on) this.el.hidden = true }, 350)
    document.body.classList.remove('is-fishing')
    if (this._shotOn && this.cam._shot?.getShot === this._view) this.cam.clearShot(this.calm() || quick ? 0.01 : 1.6)
    this._shotOn = false
  }

  /** From behind him and a little to the outside of his turn, far enough back for the whole wing. */
  _look() {
    const s = this._shot, tall = this.cam.camera.aspect < 0.8, h = this.heading()
    const y = this.y ?? this.feet(), fx = Math.sin(h), fz = -Math.cos(h)
    const back = tall ? 11.5 : 8.6, up = tall ? 4.4 : 3.3, side = tall ? 1.4 : 2.4
    s.pos.set(-fx * back + fz * -side, y + up, -fz * back + fx * side)        // (his right is (cos h, 0, sin h))
    s.look.set(fx * 1.2, y + 2.3, fz * 1.2)
    s.fov = tall ? 58 : 50
    return s
  }

  /** @param {boolean} busy something else is open, or he is no longer on Mountain */
  update(dt, busy) {
    if (!this.on) return
    if (busy || (this._shotOn && this.cam._shot?.getShot !== this._view)) { this.stand(true); return }
    this.t += dt
    const { glider, anim, route } = this
    const ahead = () => _f.set(0, 0, 1).transformDirection(glider.frame.matrixWorld)
    switch (this.state) {
      case 'come': {
        if (!this._turning) {
          const left = this.stepTo(glider.foot, PACE * dt)
          if (left > 0.06) { this.turnTo(this.where(glider.foot), dt); return }
          this._turning = true
        }
        if (this.turnTo(ahead(), dt, 6) < 0.1) {
          this.state = 'rise'; this.t = 0
          glider.fly(true); glider.pose(0)
          this.cam.setShot(this._view, 1.5); this._shotOn = true
          this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('is-open')
          this.el.querySelector('.sr-only').textContent = 'The wing is coming up. Any step and he comes down.'
          this.say('lift')
        }
        return
      }
      case 'rise': {                                                   // up over his head, a little past, and back
        this.turnTo(ahead(), dt, 8)
        const k = this.t / RISE
        glider.pose(Math.min(1, k * 1.08), Math.sin(Math.min(1, k) * Math.PI) * 0.1 + (k > 0.8 ? Math.sin((k - 0.8) * 14) * 0.05 * Math.max(0, 1.3 - k) : 0))
        if (k >= 1.15) { this.state = 'run'; this.t = 0 }
        return
      }
      case 'run':
        this.stepTo(route.run, RUN * dt)
        this.turnTo(this.where(route.run), dt, 6)
        glider.pose(1, 0.06)
        if (this.t >= RUNS) {
          anim.sit(0.45)
          this.state = 'fly'; this.t = 0; this.s = 0
          this.y = this._y0 = this.feet()
          this.say('off')
        }
        return
      case 'fly': {
        if (this.t > 0.7 && !this._looked) { anim.seat('look', { fade: 0.8 }); this._looked = true }
        this.s = Math.min(1, this.s + dt / FLIGHT * (this._rush ? RUSH : 1))
        const s = this.s
        this.stepTo(route.at(s), 14 * dt)
        this.turnTo(this.where(route.at(Math.min(1.02, s + 0.015))), dt, 4.5)
        // down all the way, gently at first (the mountain falls away under him faster than he sinks)
        this.y = route.landY + (this._y0 - route.landY) * (1 - Math.pow(s, 1.6))
        const lean = sstep(0.02, 0.16, s) * (1 - sstep(0.84, 0.97, s))
        this.bank += ((route.bank ?? 0.2) * lean + Math.sin(this.t * 0.9) * 0.025 - this.bank) * Math.min(1, dt * 2.5)
        glider.pose(1, -0.34 * sstep(0.9, 1, s) + Math.sin(this.t * 1.7) * 0.012)      // the wing tips back as he brakes to land
        if ((this._wind -= dt) <= 0) { this._wind = 0.75; this.say('wind') }
        if (s >= 1 || (s > 0.85 && this.y <= this.feet() + 0.02)) {
          anim.stand(0.35)
          this.y = null; this.bank = 0; this._looked = false
          this.state = 'down'; this.t = 0
          this.el.classList.remove('is-open')
          this.say('land')
        }
        return
      }
      case 'down': {                                                   // the wing sinks to the ground behind him
        const k = Math.min(1, this.t / DOWN)
        glider.pose(1 - k * k, -0.34 * (1 - k))
        if (k >= 1) { this._end(); this.say('done') }
        return
      }
    }
  }
}
