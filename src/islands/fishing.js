// Fishing on Arctic: a rest, not a game to win. F at the chair: he walks round to it, sits, lets the line down into the hole and
// waits, looking about. The float dips, F reels it in, and it is a fish or now and then a boot. Miss it and another
// comes. No timer, no score. Any step, a jump or Escape and he gets up.
//
// Every move he makes is his own clip (AnimationController.sit, seat, stand); scene/FishingSpot.js has the things.
import * as THREE from 'three'
import { sfx } from '../audio/sfx.js'
import { CATCHES, BAG } from '../data/catches.js'

const PACE = 1.7                                       // how fast he walks round to the chair
// He does not throw the line: the hole is at his feet, and a swing looked wrong for so short a way (Eric, 25 Dec 2026). He lets it
// down slowly, with the first of his own reeling clip played at half speed (the part before he lifts the rod).
const LOWER = { from: 4.75, speed: 0.55, takes: 2.7 }
const REEL = { from: 4.75, to: 8.6, speed: 1.25 }
const FIGHT = 1.25, SHOWN = 3.6                        // how long it pulls before it comes up; how long it hangs there
const BITES = 3.4                                      // how long the float stays under
const rnd = (a, b) => a + Math.random() * (b - a)
const _p = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _l = new THREE.Vector3()

export class Fishing {
  /**
   * @param {object} o
   * @param {import('../scene/FishingSpot.js').FishingSpot} o.spot
   * @param {import('../character/AnimationController.js').AnimationController} o.anim
   * @param {import('../scene/Camera.js').Camera} o.cam
   * @param {() => THREE.Bone} o.hand                        his left hand
   * @param {(p: THREE.Vector3, d: number) => number} o.stepTo  bring a point of the planet up to `d` nearer under him; what is left
   * @param {(way: THREE.Vector3, dt: number, quick?: number) => number} o.turnTo  turn him to a way in the world; the angle left
   * @param {(p: THREE.Vector3) => THREE.Vector3} o.where    from him to a point of the planet, in the world
   * @param {() => boolean} o.calm                           reduced motion
   */
  constructor(o) {
    Object.assign(this, o)
    this.state = null; this.t = 0; this.bag = []; this.caught = 0; this.missed = 0; this.boots = 0
    this.el = document.createElement('div')
    this.el.className = 'fishing'; this.el.hidden = true
    this.el.innerHTML = `<p class="fishing-word" aria-hidden="true"><b></b><span></span></p>
      <button type="button" class="fishing-reel" tabindex="-1"><span>Reel it in</span><kbd>${matchMedia('(hover: none)').matches ? 'Tap' : 'F'}</kbd></button>
      <button type="button" class="fishing-up"><span>Get up</span></button><p class="sr-only" role="status"></p>`
    document.body.appendChild(this.el)
    this.word = this.el.querySelector('.fishing-word'); this.reelKey = this.el.querySelector('.fishing-reel'); this.live = this.el.querySelector('.sr-only')
    this.reelKey.addEventListener('click', () => { this.press(); this.reelKey.blur() })
    this.el.querySelector('.fishing-up').addEventListener('click', () => this.stand())
    this._shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 40 }
    this._view = () => this._look()
  }

  /** He is on his way to the chair, or in it. */
  get on() { return !!this.state }
  get walking() { return this.state === 'come' && !this._turning }
  get pace() { return PACE }

  /** F at the chair. */
  sit() {
    if (this.on || !this.anim.canSit) return
    this.state = 'come'; this.t = 0; this._turning = false
    // round the side of the chair he is on if he is behind it, then to in front of it
    const { spot } = this, at = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(spot.inPlanet)
    const me = _p.copy(this.where(at(0, 0))).negate().applyQuaternion(spot.frame.getWorldQuaternion(new THREE.Quaternion()).invert())
    const front = at(0, 0.42), side = me.x > 0 ? 1 : -1
    this.path = me.z < 0.3 && Math.abs(me.x) < 0.9 ? [at(side * 0.72, me.z < -0.3 ? -0.3 : 0.05), at(side * 0.55, 0.5), front] : [front]
    this.seat = at(0, 0)
    this.cam.setShot(this._view, this.calm() ? 0.01 : 1.9)
    document.body.classList.add('is-fishing')
    this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('is-open')
  }

  /** F while he sits. */
  press() {
    if (this.state === 'bite') this._reel()
    else if (this.state === 'wait' && this.t > 0.6 && !this._tug) { this._tug = 0.35; this.spot.ring(); sfx.fishNibble() }      // a tug on the line, for the pleasure of it
    else if (this.state === 'show' && this.t > 1) this.t = SHOWN
  }

  /** He gets up. `quick`: something else has him now (a warp, a panel). */
  stand(quick = false) {
    if (!this.on) return
    const sat = this.state !== 'come'
    this.state = null
    this.spot.reset()
    if (sat) this.anim.stand(quick ? 0.01 : 0.4)
    this._say(null); this._ask(false)
    this.el.classList.remove('is-open'); clearTimeout(this._gone)
    this._gone = setTimeout(() => { if (!this.on) this.el.hidden = true }, 350)
    document.body.classList.remove('is-fishing')
    if (this.cam._shot?.getShot === this._view) this.cam.clearShot(this.calm() || quick ? 0.01 : 0.9)
  }

  /** From in front of him, off to his right, so the hole, his face and the lit doorway are all in it. */
  _look() {
    const s = this._shot, tall = this.cam.camera.aspect < 0.8, low = !tall && window.innerHeight < 460, f = this.spot.frame
    const v = this.view
    f.localToWorld(s.pos.set(...(tall ? v.tallPos : v.pos))); f.localToWorld(s.look.set(...(tall ? v.tallLook : v.look)))
    s.up.set(0, 1, 0).transformDirection(f.matrixWorld)
    s.fov = tall ? v.tallFov : low ? v.fov * 1.06 : v.fov
    return s
  }
  view = { pos: [-1.7, 1.95, 5.1], look: [-0.3, 0.33, 0.35], fov: 41, tallPos: [-1.9, 2.3, 5.6], tallLook: [-0.35, 0.55, 0.4], tallFov: 48 }

  _next() {
    if (!this.bag.length) {
      this.bag = [...BAG]
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]] }
      if (!this.caught && this.bag[this.bag.length - 1] === 'boot') this.bag.unshift(this.bag.pop())      // the first is always a fish
    }
    let k = this.bag.pop()
    if (k === this._last) { this.bag.unshift(k); k = this.bag.pop() }
    if (k === 'boot') { if (this.boots >= 2) return this._next(); k = this.boots ? 'boot_right' : 'boot'; this.boots++ }
    return (this._last = k)
  }

  _go(state) { this.state = state; this.t = 0 }

  _cast() {
    this._go('cast'); this._in = false; this._said = false
    this.anim.seat('cast', { from: LOWER.from, speed: LOWER.speed, once: true, fade: 0.45 })
    this.spot.lowerIn(() => { this._in = true; sfx.fishPlop() }, LOWER.takes)
    sfx.fishLower(LOWER.takes - 0.25)
  }
  _wait(first) {
    this._go('wait'); this._idle = rnd(1.5, 4); this._tug = 0; this._nib = false
    this.until = first ? rnd(4.5, 7) : rnd(6, 13)
  }
  _reel() {
    this._ask(false); this._go('reel'); this._up = false
    this.kind = this._next()
    this.anim.seat('cast', { from: REEL.from, speed: REEL.speed, once: true, fade: 0.25 })
    this.spot.dipTo = 0.075
    sfx.fishReel(FIGHT + 0.7)
  }

  /** @param {boolean} busy something else is open, or he is no longer on Arctic */
  update(dt, busy) {
    if (!this.on) return
    if (busy || this.cam._shot?.getShot !== this._view) { this.stand(true); return }
    this.t += dt
    const { spot, anim } = this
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
        const off = this.turnTo(_f.set(0, 0, 1).transformDirection(spot.frame.matrixWorld), dt, 6)
        if (off < 0.12) { anim.sit(0.55); spot.take(true); this._go('down') }
        return
      }
      case 'down':                                                    // back onto the seat as his legs fold
        this.stepTo(this.seat, dt * 0.95)
        this.turnTo(_f.set(0, 0, 1).transformDirection(spot.frame.matrixWorld), dt, 8)
        if (this.t > 1.35) { this._cast(); if (!this.caught && !this.missed) this._say('Fishing', 'Reel it in when the float goes under.') }
        return
      case 'cast':                                                    // (the line going down: the name is from when he threw it)
        if (this._in) { anim.seat('wait', { fade: 0.7 }); this._wait(!this.caught && !this.missed) }
        return
      case 'wait': {
        if (this.t > 3) this._say(null)
        if ((this._idle -= dt) < 0) { this._about = !this._about; this._idle = this._about ? rnd(3.5, 5.5) : rnd(3, 7); anim.seat(this._about ? 'look' : 'wait', { fade: 0.9, from: this._about ? rnd(0, 3) : 0 }) }
        if (this._tug > 0 && (this._tug -= dt) <= 0) this._tug = 0
        spot.dipTo = this._tug > 0.15 ? 0.018 : 0
        // it noses at the hook before it takes it
        if (!this._nib && this.t > this.until - 1.4) { this._nib = true; if (Math.random() < 0.6) { this._tug = 0.3; spot.ring(); sfx.fishNibble() } }
        if (this.t > this.until) {
          this._go('bite'); spot.dipTo = 0.085; spot.splash(false); sfx.fishBite()
          if (this._about) { this._about = false; anim.seat('wait', { fade: 0.35 }) }
          this._say(null); this._ask(true)
        }
        return
      }
      case 'bite':
        if (this.t % 0.8 < dt) spot.ring()
        if (this.t > BITES * (this.calm() ? 1.6 : 1)) { this.missed++; this._ask(false); this._wait(false); spot.dipTo = 0; this._say('It got away', 'Another will come.') }
        return
      case 'reel':
        if (this.t < FIGHT) { if (this.t % 0.42 < dt) spot.splash(false) }
        else if (!this._up) { this._up = true; spot.splash(true); spot.bringUp(this.kind); sfx.splash(true) }
        if (this.t > FIGHT + 0.75) {
          this.caught++; const c = CATCHES[this.kind]
          this._go('show'); this._say(c.name, c.says); sfx.fishUp(this.kind.startsWith('boot'))
        }
        return
      case 'show':
        if (anim.seatTime('cast') >= REEL.to - 0.05 && !this._back) { this._back = true; anim.seat('wait', { fade: 0.6 }) }
        if (this.t > SHOWN) { this._go('back'); this._back = false; this._say(null); spot.letGo((fish) => (fish ? sfx.fishPlop(true) : sfx.phoneDown())) }
        return
      case 'back':
        if (this.t > 1.5) { anim.seat('wait', { fade: 0.3 }); this._cast() }
    }
  }

  _ask(on) {
    this.el.classList.toggle('has-bite', on); this.reelKey.tabIndex = on ? 0 : -1
    if (on) this.live.textContent = 'A bite. Reel it in.'
  }
  _say(name, says = '') {
    if (!name) { this.word.classList.remove('is-up'); return }
    const [b, s] = this.word.children
    b.textContent = name; s.textContent = says
    this.word.classList.add('is-up'); this.live.textContent = `${name}. ${says}`
  }
}
