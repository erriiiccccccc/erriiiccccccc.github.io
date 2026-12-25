// A dotted circle on the ground around a prop: where you can use it.
//
// Dashes lying on the grass, each with a soft glow. At rest it's a quiet
// white; when lit it turns gold, a light runs round it (one lap every two
// beats) and the dashes breathe. The dashes don't spin: each one sits on the
// real ground (see conform), so the circle follows the island's curve.
//
// Lives in the prop's own space: add `ring.group` to the prop's group.
import * as THREE from 'three'

let _glowTex = null
function glowTexture() {
  if (_glowTex) return _glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.4, 'rgba(251,191,36,.45)'); g.addColorStop(1, 'rgba(167,139,250,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  _glowTex = new THREE.CanvasTexture(c)
  return _glowTex
}

// One dash: a white bar with a soft dark edge round it, so it reads on snow and pale sand as well as on grass.
const BAR = { w: 0.28, h: 0.085, px: [128, 64], bar: [100, 30] }
let _dashTex = null
function dashTexture() {
  if (_dashTex) return _dashTex
  const c = document.createElement('canvas'), [W, H] = BAR.px, [bw, bh] = BAR.bar
  c.width = W; c.height = H
  const x = c.getContext('2d')
  x.shadowColor = 'rgba(14, 10, 34, .6)'; x.shadowBlur = 10
  x.fillStyle = '#fff'
  x.beginPath(); x.roundRect((W - bw) / 2, (H - bh) / 2, bw, bh, 5); x.fill()
  _dashTex = new THREE.CanvasTexture(c)
  _dashTex.colorSpace = THREE.SRGBColorSpace
  return _dashTex
}

export class GroundRing {
  /**
   * @param {number} radius  world units
   * @param {object} [o]
   * @param {number} [o.dashes]  how many dashes round the circle
   */
  constructor(radius, { dashes = Math.round(radius * 12) } = {}) {
    this.radius = radius
    this.group = new THREE.Group()
    this._t = 0
    this._lit = 0
    this._show = 1
    const dash = new THREE.PlaneGeometry(BAR.w * BAR.px[0] / BAR.bar[0], BAR.h * BAR.px[1] / BAR.bar[1])
    this._dashes = []
    for (let i = 0; i < dashes; i++) {
      const a = (i / dashes) * Math.PI * 2
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, map: dashTexture(), transparent: true, opacity: 0.6, depthWrite: false })
      const d = new THREE.Mesh(dash, m)
      d.rotation.set(-Math.PI / 2, 0, -a)
      d.position.set(Math.cos(a) * radius, 0.06, Math.sin(a) * radius)
      d.renderOrder = 2
      const gm = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
      const g = new THREE.Sprite(gm)
      g.position.copy(d.position)
      g.scale.setScalar(0.9)
      this.group.add(d, g)
      this._dashes.push({ d, g, a, off: false })
    }
  }

  /**
   * @param {number}  dt
   * @param {{ lit: boolean, near: boolean, reducedMotion: boolean, bpm?: number, show?: boolean }} s
   *        show: false fades the whole circle out (the thing is not on offer just now)
   */
  update(dt, { lit = false, near = false, reducedMotion = false, bpm = 96, show = true } = {}) {
    this._t += dt
    this._lit += ((lit ? 1 : 0) - this._lit) * Math.min(1, dt * 4)
    this._show += ((show ? 1 : 0) - this._show) * Math.min(1, dt * 5)
    this.group.visible = this._show > 0.012
    if (!this.group.visible) return
    const base = lit ? 0.75 : near ? 0.85 : 0.6
    const lap = reducedMotion ? 0 : this._t * (bpm / 60) / 2
    const breathe = reducedMotion ? 1 : 1 + this._lit * 0.25 * Math.max(0, Math.sin(this._t * Math.PI * (bpm / 60)))
    for (const { d, g, a, off } of this._dashes) {
      if (off) continue
      const chase = Math.pow(Math.max(0, Math.cos(((a / (Math.PI * 2) - lap) % 1) * Math.PI * 2)), 6)
      const m = d.material
      m.opacity += (Math.min(1, base + this._lit * chase * 0.5) * this._show - m.opacity) * Math.min(1, dt * 8)
      m.color.setRGB(1, 1 - this._lit * 0.17, 1 - this._lit * 0.45)
      d.scale.set(breathe, breathe, 1)
      g.material.opacity = this._lit * (0.25 + chase * 0.75) * this._show
      g.visible = g.material.opacity > 0.004            // an unlit circle draws its dashes only
    }
  }

  /** Out of sight at once (it is about to be moved somewhere else). */
  hide() { this._show = 0; this.group.visible = false; for (const { d } of this._dashes) d.material.opacity = 0 }
  get shown() { return this._show }

  /**
   * Sit every dash on the real ground. `heightAt(x, z)` takes a point in the
   * ring's space and returns the ground height there (same space), or null.
   * `step`: a dash whose ground is further than this above or below most of the circle's is left out, so a
   * circle on a ledge or a deck is drawn only where he can stand in it (and not up a rock or down a cliff).
   */
  conform(heightAt, { step = Infinity } = {}) {
    const hs = this._dashes.map(({ d }) => heightAt(d.position.x, d.position.z))
    const got = hs.filter(h => h != null).sort((p, q) => p - q), mid = got.length ? got[got.length >> 1] : 0
    this._dashes.forEach((e, i) => {
      const h = hs[i]
      e.off = h == null || Math.abs(h - mid) > step
      e.d.visible = !e.off; e.g.visible = false
      if (e.off) return
      e.d.position.y = h + 0.06
      e.g.position.y = h + 0.12
    })
  }
}
