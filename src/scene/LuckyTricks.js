// What Lucky's tricks are made of: the snowball he digs up and brings back, the snow that flies while
// he digs for it, and the little hearts that come off him when he is patted.
import * as THREE from 'three'
import { canvasTexture } from './propKit.js'

const REST = 16                      // seconds a dropped snowball lies there
const MELT = 5                       // and how long it takes to melt away after that
const FALL = 0.2, ROLL = 0.65        // dropped: the fall to the snow, then a short roll
const ROLL_FAR = 2.6                 // how far it rolls, in its own widths

const _v = new THREE.Vector3(), _axis = new THREE.Vector3()
const easeOut = (k) => 1 - (1 - k) * (1 - k)

/** A snowball packed by a dog: not quite round, flat little faces where the snow was pressed. */
export class Snowball {
  constructor(radius = 0.085) {
    this.radius = radius
    const geo = new THREE.IcosahedronGeometry(1, 2)
    // lumps: every corner pushed in or out a little, the same way whichever face it belongs to
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i)
      const n = Math.sin(_v.x * 5.1 + 1.3) * Math.sin(_v.y * 4.3 + 0.4) * Math.sin(_v.z * 4.7 + 2.2) + 0.5 * Math.sin(_v.x * 9.7 + _v.y * 8.3 - _v.z * 7.9)
      _v.multiplyScalar(1 + 0.07 * n)
      _v.y *= 0.93                                             // a touch squashed, the way a carried one is
      pos.setXYZ(i, _v.x, _v.y, _v.z)
    }
    geo.computeVertexNormals()
    // snow is white where the light is and blue in its own shadow
    const mat = new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.92, metalness: 0, flatShading: true, emissive: 0x7fa6d8, emissiveIntensity: 0.16 })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.name = 'snowball'
    this.mesh.castShadow = true
    this.mesh.raycast = () => {}                               // never ground, never an obstacle
    this.mesh.visible = false
    this.carried = false
    this._t = -1                                               // seconds since it was dropped (-1: not lying anywhere)
    this._from = new THREE.Vector3(); this._at = new THREE.Vector3(); this._up = new THREE.Vector3(); this._roll = new THREE.Vector3()
  }

  /** In his mouth: it rides on `mouth` (an empty at the front of his jaws) at its true size. */
  hold(mouth) {
    mouth.add(this.mesh)
    mouth.updateWorldMatrix(true, false)
    this.mesh.position.set(0, 0, 0)
    this.mesh.quaternion.identity()
    this.mesh.scale.setScalar(this.radius / mouth.getWorldScale(_v).x)
    this.mesh.visible = true
    this.carried = true
    this._t = -1
  }

  /**
   * Let go: it falls to the snow, rolls a little way and lies there until it melts.
   * @param {THREE.Object3D} planet  what it lies on from now (it turns with the planet)
   * @param {THREE.Vector3} at       the snow under it, in the planet's space
   * @param {THREE.Vector3} up       which way the snow faces there
   * @param {THREE.Vector3} toward   which way it rolls (flat on the snow)
   */
  drop(planet, at, up, toward) {
    planet.attach(this.mesh)                                   // keeps where it is, changes what it rides on
    this.mesh.scale.setScalar(this.radius / planet.getWorldScale(_v).x)
    this._from.copy(this.mesh.position)
    this._up.copy(up).normalize()
    this._at.copy(at).addScaledVector(this._up, this.radius * 0.86)
    this._roll.copy(toward).addScaledVector(this._up, -toward.dot(this._up)).normalize()
    this._size = this.mesh.scale.x
    this.carried = false
    this._t = 0
  }

  /** Gone at once (he has gone for another, or the game is off). */
  clear() { this.mesh.visible = false; this.mesh.removeFromParent(); this.carried = false; this._t = -1 }

  get lying() { return this._t >= 0 }

  update(dt) {
    if (this._t < 0) return
    const t = (this._t += dt), m = this.mesh
    if (t < FALL) {
      const k = t / FALL
      m.position.lerpVectors(this._from, this._at, k * k)      // falling: faster as it goes
    } else if (t < FALL + ROLL) {
      const k = easeOut((t - FALL) / ROLL), far = this.radius * ROLL_FAR
      m.position.copy(this._at).addScaledVector(this._roll, far * k)
      // a small bounce off the snow at the start of the roll
      m.position.addScaledVector(this._up, this.radius * 0.5 * Math.sin(Math.min(1, (t - FALL) / 0.22) * Math.PI))
      // it turns as far as it travels
      _axis.crossVectors(this._up, this._roll).normalize()
      m.quaternion.setFromAxisAngle(_axis, (far * k) / this.radius)
    } else if (t > FALL + ROLL + REST) {
      // melting: smaller, and sinking so it never hangs in the air
      const k = Math.min(1, (t - FALL - ROLL - REST) / MELT), s = 1 - k * k
      if (k >= 1) { this.clear(); return }
      m.scale.setScalar(this._size * s)
      m.position.copy(this._at).addScaledVector(this._roll, this.radius * ROLL_FAR).addScaledVector(this._up, -this.radius * 0.86 * (1 - s))
    }
  }
}

// ── Puffs: small things that fly up and fade ────────────────────────────────

function heartTexture() {
  return canvasTexture(96, 96, (g) => {
    g.clearRect(0, 0, 96, 96)
    const path = () => {
      g.beginPath()
      g.moveTo(48, 82)
      g.bezierCurveTo(10, 56, 6, 30, 26, 20)
      g.bezierCurveTo(38, 14, 46, 22, 48, 32)
      g.bezierCurveTo(50, 22, 58, 14, 70, 20)
      g.bezierCurveTo(90, 30, 86, 56, 48, 82)
      g.closePath()
    }
    const fill = g.createLinearGradient(0, 16, 0, 84)
    fill.addColorStop(0, '#ff9db2'); fill.addColorStop(1, '#f2577b')
    path(); g.fillStyle = fill; g.fill()
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineJoin = 'round'; path(); g.stroke()
    // a glint
    g.beginPath(); g.ellipse(33, 33, 7, 4.5, -0.7, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill()
  })
}

function snowTexture() {
  return canvasTexture(48, 48, (g) => {
    g.clearRect(0, 0, 48, 48)
    const r = g.createRadialGradient(24, 24, 2, 24, 24, 22)
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(244,249,255,0.95)'); r.addColorStop(1, 'rgba(230,240,255,0)')
    g.fillStyle = r
    // not a perfect dot: a clump
    g.beginPath(); g.ellipse(22, 25, 17, 14, 0.5, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(29, 20, 12, 10, -0.4, 0, Math.PI * 2); g.fill()
  })
}

const MAX = 20

/** A handful of sprites shared by every puff. Lives in the scene (the world's own space). */
export class Puffs {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'puffs'
    const maps = { heart: heartTexture(), snow: snowTexture() }
    this._maps = maps
    this._bits = []
    for (let i = 0; i < MAX; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps.snow, transparent: true, depthWrite: false, opacity: 0 }))
      sprite.visible = false
      sprite.raycast = () => {}
      this.group.add(sprite)
      this._bits.push({ sprite, t: 0, life: 0, v: new THREE.Vector3(), g: 0, size: 0, sway: 0, grow: 0 })
    }
    this._next = 0
    this._live = 0
  }

  _one(kind) {
    const b = this._bits[this._next]
    this._next = (this._next + 1) % MAX
    b.sprite.material.map = this._maps[kind]
    b.sprite.visible = true
    b.t = 0
    this._live++
    return b
  }

  /** Three hearts drift up from `at` (world). Reduced motion: one, that only fades. */
  hearts(at, calm = false) {
    for (let i = 0; i < (calm ? 1 : 3); i++) {
      const b = this._one('heart')
      b.sprite.position.copy(at).add(_v.set((i - 1) * 0.07, i === 1 ? 0.03 : 0, (Math.random() - 0.5) * 0.06))
      b.v.set((i - 1) * 0.05, calm ? 0 : 0.26 + Math.random() * 0.08, 0)
      b.g = 0; b.life = 1.25 + i * 0.12; b.size = 0.085 + (i === 1 ? 0.02 : 0); b.sway = calm ? 0 : 1; b.grow = 1
      b.t = -i * 0.11                                          // one after another
    }
  }

  /** A few clumps of snow thrown up and back from `at` (world), away from `from` (the way he faces). */
  snow(at, n = 3, back = null) {
    for (let i = 0; i < n; i++) {
      const b = this._one('snow')
      b.sprite.position.copy(at)
      b.v.set((Math.random() - 0.5) * 0.9, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 0.9)
      if (back) b.v.addScaledVector(back, 0.7 + Math.random() * 0.6)
      b.g = 4.6; b.life = 0.5 + Math.random() * 0.25; b.size = 0.035 + Math.random() * 0.035; b.sway = 0; b.grow = 0
    }
  }

  update(dt) {
    if (!this._live) return
    let live = 0
    for (const b of this._bits) {
      if (!b.sprite.visible) continue
      b.t += dt
      if (b.t >= b.life) { b.sprite.visible = false; b.sprite.material.opacity = 0; continue }
      live++
      if (b.t < 0) { b.sprite.material.opacity = 0; continue }
      const k = b.t / b.life
      b.v.y -= b.g * dt
      b.sprite.position.addScaledVector(b.v, dt)
      if (b.sway) b.sprite.position.x += Math.sin(b.t * 5 + b.life * 20) * 0.05 * dt
      // a heart pops up to size and holds; snow just flies
      const pop = b.grow ? Math.min(1, b.t / 0.16) * (1 + 0.18 * Math.sin(Math.min(1, b.t / 0.3) * Math.PI)) : 1
      b.sprite.scale.setScalar(b.size * pop)
      b.sprite.material.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4
    }
    this._live = live
  }
}
