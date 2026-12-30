// A line said by something in the world: a speech bubble that hangs off a point in the scene and types itself
// out, in the phone box's hand (its styles are `.phone-line` in overlay.css). Lava's forge and its stone use it.
// Nothing is pressed for it and it takes no key: it says its say and goes.
import * as THREE from 'three'

const SPEED = 15                                       // letters a second
const _p = new THREE.Vector3()

export class WorldLine {
  /** @param {{ cam: { camera: THREE.Camera }, calm: () => boolean }} o */
  constructor(o) {
    Object.assign(this, o)
    this.el = document.createElement('div')
    this.el.className = 'phone-line world-line'; this.el.hidden = true
    this.el.innerHTML = '<p aria-hidden="true"><span class="phone-said"></span><span class="phone-rest"></span></p><p class="sr-only" role="status"></p>'
    document.body.appendChild(this.el)
    ;[this.said, this.rest] = this.el.querySelectorAll('span'); this.spoken = this.el.querySelector('.sr-only')
    this.now = null
  }

  get isOpen() { return !!this.now }

  /**
   * @param {string} line
   * @param {(out: THREE.Vector3) => THREE.Vector3} at   where it hangs from, in the world
   * @param {object} [o]
   * @param {boolean} [o.eerie]              it shivers, as a live line on the phone does
   * @param {(n: number) => void} [o.voice]  a sound for every other letter
   * @param {number} [o.wait]                seconds before it shows
   */
  say(line, at, { eerie = false, voice = null, wait = 0 } = {}) {
    this.now = { line, at, n: 0, t: -wait, done: 0, fading: 0, voice }
    this.el.classList.toggle('is-live', eerie); this.el.classList.remove('is-open', 'is-dead'); this.el.hidden = true
    this.spoken.textContent = ''
    this._show()
  }

  end() {
    this.now = null
    this.el.classList.remove('is-open'); this.el.hidden = true
  }

  _show() {
    const c = this.now
    this.said.textContent = c.line.slice(0, Math.floor(c.n)); this.rest.textContent = c.line.slice(Math.floor(c.n))
  }

  update(dt) {
    const c = this.now
    if (!c) return
    c.t += dt
    if (c.t < 0) return
    if (this.el.hidden) { this.el.hidden = false; this.spoken.textContent = c.line; void this.el.offsetWidth; this.el.classList.add('is-open') }
    if (c.n < c.line.length) {
      const before = Math.floor(c.n), ch = c.line[before]
      c.n = this.calm() ? c.line.length : Math.min(c.line.length, c.n + dt * SPEED * (ch === '.' ? 0.28 : ch === ' ' ? 0.7 : 1))
      if (Math.floor(c.n) !== before) { this._show(); if (/[a-z]/i.test(ch) && before % 2 === 0) c.voice?.(before) }
      if (c.n >= c.line.length) c.done = c.t
    } else if (!c.fading) {
      if (c.t - c.done > Math.max(2, c.line.length * 0.055)) { c.fading = c.t; this.el.classList.remove('is-open') }
    } else if (c.t - c.fading > 0.3) { this.end(); return }
    this._place()
  }

  /** The words hang off their point, and stay inside the picture. */
  _place() {
    const w = window.innerWidth, h = window.innerHeight, b = this.el.firstChild.getBoundingClientRect()
    this.now.at(_p).project(this.cam.camera)
    const x = (_p.x * 0.5 + 0.5) * w, y = (-_p.y * 0.5 + 0.5) * h, aside = Math.min(90, w * 0.05), room = w - x > b.width + aside + 20
    const left = room ? x + aside : Math.min(w - b.width - 14, Math.max(14, x - b.width / 2)), top = Math.min(h - b.height - 14, Math.max(14, room ? y - b.height - 30 : y - b.height - 48))
    this.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    this.el.dataset.side = room ? 'right' : 'above'
    this.el.style.setProperty('--tx', `${Math.round(Math.min(b.width - 20, Math.max(20, x - left)))}px`)
  }
}
