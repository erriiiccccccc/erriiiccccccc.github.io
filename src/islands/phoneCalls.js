// The phone box in Desert's dunes rings now and then, with nobody there (scene/PhoneBox.js has the box, the
// bell's light and the sand; data/phoneLines.js the lines). F picks it up: the camera leans in, the door
// swings open by itself, a click, static, then one line out of the receiver, typed slowly. Then the line goes
// dead and the light goes out. Eric stands where he is: he has no clip for holding a receiver.
import * as THREE from 'three'
import { sfx } from '../audio/sfx.js'
import { FIRST, PHONE_LINES, DEAD } from '../data/phoneLines.js'

const FIRST_RING = [13, 20], NEXT_RING = [52, 75]      // seconds until it rings: after he steps on, and from then on
const RINGS = 4, RING_LASTS = 3
const SPEED = 15                                       // letters a second
const between = ([a, b]) => a + Math.random() * (b - a)
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _s = new THREE.Vector3()

export class PhoneCalls {
  /**
   * @param {object} o
   * @param {import('../scene/PhoneBox.js').PhoneBox} o.box
   * @param {import('../scene/Camera.js').Camera} o.cam
   * @param {() => THREE.Vector3} o.him       where he is, in the world
   * @param {() => object} o.now              what the lines may know
   * @param {() => boolean} o.calm            reduced motion
   * @param {(on: boolean) => void} o.onRing  it started or stopped ringing
   * @param {(hide: boolean) => void} o.fade  he is between the camera and the box
   */
  constructor(o) {
    Object.assign(this, o)
    this.wait = between(FIRST_RING); this.ringing = 0; this.call = null
    this.bag = []; this.first = true
    this.el = document.createElement('div')
    this.el.className = 'phone-line'; this.el.hidden = true
    this.el.innerHTML = '<p aria-hidden="true"><span class="phone-said"></span><span class="phone-rest"></span></p><p class="sr-only" role="status"></p>'
    document.body.appendChild(this.el)
    ;[this.said, this.rest] = this.el.querySelectorAll('span'); this.spoken = this.el.querySelector('.sr-only')
    this._key = (e) => {
      if (e.key !== 'Escape' && e.key.toLowerCase() !== 'f') return
      e.preventDefault(); e.stopImmediatePropagation()
      if (!e.repeat) this._skip()
    }
    this._tap = () => this._skip()
    this._shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 }
    this._view = () => this._look()
  }

  get isOpen() { return !!this.call }

  _line() {
    if (this.first) { this.first = false; return FIRST }
    const now = this.now(), fits = (l) => !l.when || l.when(now)
    if (!this.bag.some(fits)) this.bag = PHONE_LINES.filter(l => l !== this._last)
    const some = this.bag.filter(fits), l = some[Math.floor(Math.random() * some.length)]
    this.bag.splice(this.bag.indexOf(l), 1); this._last = l
    return typeof l.say === 'function' ? l.say(now) : l.say
  }

  /** From in front of the door, a little to the side the receiver shows from. */
  _look() {
    const { box, cam, _shot: s } = this, tall = cam.camera.aspect < 0.8
    box.receiver.getWorldPosition(_p)
    _d.copy(box.doorDir).applyQuaternion(box.group.getWorldQuaternion(_q)); _u.set(0, 1, 0).applyQuaternion(_q)
    _s.crossVectors(_u, _d)
    s.pos.copy(_p).addScaledVector(_d, tall ? 3.4 : 2.7).addScaledVector(_s, tall ? 0.75 : 0.62).addScaledVector(_u, 0.18)
    s.look.copy(_p).addScaledVector(_u, tall ? 0.15 : 0.04).addScaledVector(_s, tall ? 0.1 : 0.28)
    s.fov = tall ? 46 : 38; s.up = _up2.copy(_u)
    return s
  }

  /** F at the box. */
  answer() {
    if (this.call) return
    const live = this.ringing > 0
    this._hush()
    this.wait = between(NEXT_RING)
    this.call = { t: 0, line: live ? this._line() : DEAD, live, n: 0, ended: 0, spoke: 0 }
    // if he is right in the way, he steps out of the picture
    const { box } = this
    box.receiver.getWorldPosition(_p); _d.copy(box.doorDir).applyQuaternion(box.group.getWorldQuaternion(_q)); _u.set(0, 1, 0).applyQuaternion(_q); _s.crossVectors(_u, _d)
    const off = _p.clone().sub(this.him()).negate(), out = off.dot(_d), aside = off.dot(_s)
    if (out > 0.2 && out < 3.4 && aside > -0.7 && aside < 1.3) this.fade(true)
    this.cam.setShot(this._view, this.calm() ? 0.01 : 1.0)
    this.el.classList.toggle('is-live', live); this.el.classList.remove('is-dead')
    sfx.phonePick(live)
    if (live) box.lampTo = 0.75
    window.addEventListener('keydown', this._key, true)
    window.addEventListener('pointerdown', this._tap)
  }

  _skip() {
    const c = this.call
    if (!c || c.t < 0.5) return
    if (c.n < c.line.length && c.t > 1.15) { c.n = c.line.length; this._show() } else this.end()
  }

  _show() {
    const c = this.call
    this.said.textContent = c.line.slice(0, Math.floor(c.n)); this.rest.textContent = c.line.slice(Math.floor(c.n))
  }

  /** The line is dropped (he walked off, something else opened, or it has said its say). */
  end() {
    if (!this.call) return
    this.call = null
    this.el.classList.remove('is-open'); clearTimeout(this._gone)
    this._gone = setTimeout(() => { if (!this.call) this.el.hidden = true }, 260)
    this.box.still(); this.fade(false)
    if (this.cam._shot?.getShot === this._view) this.cam.clearShot(this.calm() ? 0.01 : 0.9)
    window.removeEventListener('keydown', this._key, true)
    window.removeEventListener('pointerdown', this._tap)
  }

  _hush() {
    if (!this.ringing) return
    this.ringing = 0; this.box.ring(false); this.onRing(false)
  }
  /** Ring now (dev, and tests). */
  ringNow() { if (!this.call && !this.ringing) this.wait = 0 }

  /**
   * @param {boolean} awake  he is on the island
   * @param {boolean} busy   a panel is open, a message is leaving: it keeps quiet
   * @param {boolean} moving he has started to walk
   */
  update(dt, awake, busy, moving) {
    if (!awake || busy) { this._hush(); this.end(); if (!awake) this.wait = Math.max(this.wait, FIRST_RING[0]); return }
    const c = this.call
    if (c) { this._talk(dt, c, moving); return }
    if (this.ringing) {
      const was = Math.ceil(this.ringing / RING_LASTS)
      this.ringing -= dt
      if (this.ringing <= 0) { this.ringing = 1; this._hush(); this.wait = between(NEXT_RING) } else if (Math.ceil(this.ringing / RING_LASTS) !== was) this._bell()
    } else if ((this.wait -= dt) <= 0) {
      this.ringing = RINGS * RING_LASTS
      this.box.ring(true); this._bell(); this.onRing(true)
    }
  }

  _bell() {
    const far = this.box.group.getWorldPosition(_p).distanceTo(this.him())
    sfx.phoneRing(Math.max(0.16, 1 - far / 11))
  }

  _talk(dt, c, moving) {
    c.t += dt
    if (moving && c.t > 0.4) { sfx.phoneDown(); this.end(); return }
    const { box, el } = this
    if (this.cam._shot?.getShot !== this._view) { this.end(); return }          // something else has the camera
    if (!this.calm()) box.door.to = -0.17 - 2.2 * Math.min(1, c.t / 1.2) ** 2      // it swings open by itself
    if (c.live && !c.ended) box.lampTo = this.calm() ? 0.75 : 0.62 + 0.16 * Math.sin(c.t * 31) * Math.sin(c.t * 7.3)
    if (c.t > 1.15 && !el.classList.contains('is-open')) {
      this._show(); this.spoken.textContent = c.line
      el.hidden = false; void el.offsetWidth; el.classList.add('is-open')
    }
    if (c.t > 1.35 && c.n < c.line.length) {
      const before = Math.floor(c.n), ch = c.line[before]
      c.n = this.calm() ? c.line.length : Math.min(c.line.length, c.n + dt * SPEED * (ch === '.' ? 0.28 : ch === ' ' ? 0.7 : 1))
      if (Math.floor(c.n) !== before) { this._show(); if (c.live && /[a-z]/i.test(ch) && before % 2 === 0) sfx.phoneVoice(before) }
      if (c.n >= c.line.length) c.done = c.t
    } else if (c.n >= c.line.length) {
      c.done ??= c.t
      const rest = Math.max(1.5, c.line.length * 0.045)
      if (!c.ended && c.t - c.done > rest) { c.ended = c.t; if (c.live) sfx.phoneDead(); box.lampTo = 0; el.classList.add('is-dead') }
      if (c.ended && c.t - c.ended > (c.live ? 1.3 : 0.2)) { this.end(); return }
    }
    this._place()
  }

  /** The words hang off the receiver, and stay inside the picture. */
  _place() {
    if (this.el.hidden) return
    const w = window.innerWidth, h = window.innerHeight, b = this.el.firstChild.getBoundingClientRect()
    this.box.receiver.getWorldPosition(_p).project(this.cam.camera)
    const x = (_p.x * 0.5 + 0.5) * w, y = (-_p.y * 0.5 + 0.5) * h, aside = Math.min(150, w * 0.07), room = w - x > b.width + aside + 20
    const left = room ? x + aside : Math.min(w - b.width - 14, Math.max(14, x - b.width / 2)), top = Math.max(14, room ? y - b.height - 34 : y - b.height - 54)
    this.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    this.el.dataset.side = room ? 'right' : 'above'
    this.el.style.setProperty('--tx', `${Math.round(Math.min(b.width - 20, Math.max(20, x - left)))}px`)
  }
}
const _q = new THREE.Quaternion(), _up2 = new THREE.Vector3()
