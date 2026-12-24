// The red phone box on Desert: years in the dunes, leaning back into a drift, its door hanging ajar.
//
// The model is Eric's (public/desert/phonebox.glb, made by scripts/props/phonebox.py; credit in
// CREDITS.md). Round it, built here: the drift it stands in, fitted to the ground of the island, sand on
// its roof and blown in at its foot, the telephone on the back wall, the lit signs.
//
// `group` is the whole site: its origin is the sand under the box, +Y straight up from the planet, and
// everything in it is in box metres (the game's units come from the group's scale). It is also the stage
// the pigeon flies on (scene/MessageFlight.js), so the dust and the feathers live here too: +Z of the
// group is the side the camera watches from, and the door faces YAW round from it.
import * as THREE from 'three'
import { Dots, Kit, M, V, clamp, flatPaint, hash, lerp, rnd, sstep } from './lowpoly.js'
import { Feathers } from './Pigeon.js'
import { canvasTexture } from './propKit.js'

export const SITE_SCALE = 1.214      // site units to the game's: the box ends up 2.2 tall, about 1.5 of it above the sand
export const SIDE = -1                // which side of the stage the door, the camera and the pigeon's loop are on: away from the signpost
const YAW = 0.5 * SIDE
const BOX = 0.7                      // the model is in real metres; this brings it into the site
const SINK = 0.52                    // how many of its metres are under the sand
const DOOR_REST = -0.17              // the door never quite shuts
const RINGS_AT = [0, 0.24, 0.32, 0.54, 0.82, 1.09, 1.36, 1.63, 1.9]     // the drift: two rings inside the box's walls, the rest outside
const RINGS = RINGS_AT.length - 1, RD = RINGS_AT[RINGS], SEGS = 24

const _v = V(), _w = V()

function signTexture() {
  return canvasTexture(512, 80, (g, w, h) => {
    g.fillStyle = '#efe4cb'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#3a2f2c'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = "600 58px 'Gill Sans', 'Gill Sans MT', Optima, Georgia, serif"
    const word = 'TELEPHONE', step = 49
    for (let i = 0; i < word.length; i++) g.fillText(word[i], w / 2 + (i - (word.length - 1) / 2) * step, h / 2 + 3)
    // the sand has been at it for years
    let s = 11
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(232, 208, 164, ${0.25 + r() * 0.5})`; g.beginPath(); g.ellipse(r() * w, r() * h, 1 + r() * 7, 0.7 + r() * 2, r() * 3, 0, 7); g.fill() }
  })
}

export class PhoneBox {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'phonebox'
    this.group.scale.setScalar(SITE_SCALE)
    this.ready = false

    const yaw = this.yaw = new THREE.Group(); yaw.rotation.y = YAW; this.group.add(yaw)
    const lean = new THREE.Group(); lean.rotation.set(-0.19, 0, 0.07 * -SIDE); yaw.add(lean)     // it has settled backwards into the dune
    this.shake = new THREE.Group(); lean.add(this.shake)
    this.model = new THREE.Group(); this.model.scale.setScalar(BOX); this.model.position.y = -SINK * BOX; this.shake.add(this.model)
    this.doorPivot = new THREE.Group(); this.model.add(this.doorPivot)

    this.door = { a: DOOR_REST, v: 0, to: DOOR_REST }
    this.kick = { a: 0, v: 0 }
    this.lamp = 0; this.lampTo = 0
    this.ringing = false
    this._ringT = 0; this._trickle = 0
    /** How bright its lamp is on the sand this frame, and where (site space): main.js lends it a light. */
    this.glow = 0
    this.lampAt = V(0, 1.75, 0)

    this.down = V(0, -13.3 / SITE_SCALE, 0)                 // the middle of the planet (set properly in settle)
    this.dots = new Dots(420, this.down)
    this.feathers = new Feathers(10, this.down, (p) => this.groundAt(p.x, p.z))
    this.group.add(this.dots.points, this.feathers.group)
    this._ground = null
  }

  /** Where the way in is: site space. */
  doorway(out = V()) {
    this.model.updateWorldMatrix(true, false)
    return this.group.worldToLocal(this.model.localToWorld(out.set(0, 1.25, 0.5)))
  }
  /** Which way the door faces: site space. */
  get doorDir() { return _w.set(Math.sin(YAW), 0, Math.cos(YAW)).clone() }

  // ── the ground ────────────────────────────────────────────────────────────
  /**
   * Fit the drift to the island. `heightAt(x, z)`: how high the ground is there, or null off the island;
   * site space, like everything here. High behind the box (the windward side), low at the door.
   * `sand`: the island's own material, so that the two wake and sleep as one.
   */
  settle(heightAt, radius, sand) {
    this.down.set(0, -radius / SITE_SCALE, 0)
    const wind = YAW + Math.PI, curve = (r) => -r * r / (2 * radius / SITE_SCALE)
    const base = (x, z) => heightAt(x, z) ?? curve(Math.hypot(x, z)) - 0.25
    const mound = (r, a) => {
      if (r < 0.3) return 0.06                                // the floor of the box: the dune leans on its back wall, it has not come through
      const lee = Math.pow(Math.max(0, Math.cos(a - (Math.PI / 2 - wind))), 1.1)
      return (0.1 + 0.5 * lee) * Math.pow(1 - sstep(0.16, 1, r / RD), 1.5) + 0.02 * Math.sin(a * 5 + r * 4) * sstep(0, 0.5, r) - 0.07 * sstep(0.7, 1, r / RD)
    }
    const mid = base(0, 0)
    const H = [], at = (i, j) => { const r = RINGS_AT[i], a = (j % SEGS) / SEGS * Math.PI * 2; return V(Math.cos(a) * r, H[i][j % SEGS], Math.sin(a) * r) }
    for (let i = 0; i <= RINGS; i++) {
      H.push([])
      for (let j = 0; j < SEGS; j++) {
        const r = RINGS_AT[i], a = j / SEGS * Math.PI * 2, g = base(Math.cos(a) * r, Math.sin(a) * r)
        // sand lies smooth over a step in the ground near the box, and follows it further out
        H[i].push(lerp(Math.max(mid + curve(r), g), g, sstep(0.45, 0.95, r / RD)) + mound(r, a))
      }
    }
    this._ground = H
    const k = new Kit()
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEGS; j++) {
      const p = at(i, j), q = at(i + 1, j), s = at(i + 1, j + 1), t = at(i, j + 1)
      if (i === 0) k.tri(p, s, q, 0xffffff); else k.quad(p, t, s, q, 0xffffff)
    }
    this.drift = k.mesh(sand, false)
    this.drift.geometry.deleteAttribute('color')
    this.drift.geometry.computeVertexNormals()
    this.drift.name = 'drift'
    this.group.add(this.drift)
  }

  /** How high the sand is at x z (site space). */
  groundAt(x, z) {
    const H = this._ground, r = Math.hypot(x, z)
    if (!H) return 0
    let i = 0
    while (i < RINGS - 1 && RINGS_AT[i + 1] <= r) i++
    const fu = clamp((r - RINGS_AT[i]) / (RINGS_AT[i + 1] - RINGS_AT[i]), 0, 1), w = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1 * SEGS
    const j = Math.floor(w) % SEGS, fw = w - Math.floor(w), n = (j + 1) % SEGS
    const edge = lerp(lerp(H[i][j], H[i][n], fw), lerp(H[i + 1][j], H[i + 1][n], fw), fu)
    return r <= RD ? edge : edge - (r * r - RD * RD) / (2 * -this.down.y)
  }

  // ── the box ───────────────────────────────────────────────────────────────
  /** `compile` makes its shaders ready; the box shows once they are. */
  async load(loader, url, compile) {
    const gltf = await loader.loadAsync(url)
    this.model.visible = false
    this._build(gltf.scene)
    try { await compile?.(this.model) } catch { /* it compiles when first seen */ }
    this.model.visible = true
    this.ready = true
  }

  _build(scene) {
    const part = {}
    scene.updateMatrixWorld(true)
    scene.traverse(o => { if (o.isMesh) part[(o.name || o.parent?.name).replace(/\W.*$/, '')] = o })
    const paint = flatPaint({ roughness: 0.78 })
    this.glass = new THREE.MeshStandardMaterial({ color: '#16222c', emissive: '#ffc878', emissiveIntensity: 0, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.82, side: THREE.DoubleSide, flatShading: true, depthWrite: false })
    this.sign = new THREE.MeshStandardMaterial({ color: '#ffffff', map: signTexture(), emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.6 })
    this.sign.emissiveMap = this.sign.map
    // the file's own scale and place (meshopt packs positions small) go into the shapes
    const put = (mesh, parent, material, off = null) => {
      const from = mesh.geometry, pos = from.attributes.position, list = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) _v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray(list, i * 3)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(list, 3))
      if (from.attributes.color) g.setAttribute('color', from.attributes.color)
      if (from.index) g.setIndex(from.index)
      g.computeVertexNormals()
      if (off) g.translate(-off.x, -off.y, -off.z)
      const m = new THREE.Mesh(g, material)
      m.castShadow = material === paint                      // (it takes no shadow: the world's one is too coarse for mouldings this fine, and stripes them)
      parent.add(m)
      return m
    }
    const hinge = V(-0.322, 0, 0.45)
    this.doorPivot.position.copy(hinge)
    put(part.shell, this.model, paint)
    put(part.shell_glass, this.model, this.glass)
    put(part.door, this.doorPivot, paint, hinge)
    this.doorGlass = this.glass.clone()
    put(part.door_glass, this.doorPivot, this.doorGlass, hinge)

    // the four signs, sunk into their frames under the roof
    const board = new THREE.PlaneGeometry(0.7, 0.098)
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(board, this.sign), a = i * Math.PI / 2, out = i % 2 ? 0.443 : 0.429
      s.position.set(-0.012 + Math.sin(a) * out, 2.149, -0.017 + Math.cos(a) * out); s.rotation.y = a
      this.model.add(s)
    }

    const k = new Kit(), sandy = (c, _x, _y, _z, i) => c.offsetHSL(0, 0, (hash(i) - 0.5) * 0.05)
    // sand that has settled on the roof, and a heap blown in at its foot
    k.add(new THREE.IcosahedronGeometry(1, 1), M(-0.1, 2.5, -0.17, 0.4, 0.125, 0.33, 0.1, 0.4, 0.06), '#e4b874', sandy)
    k.add(new THREE.IcosahedronGeometry(1, 1), M(0.05, 0.56, -0.12, 0.5, 0.15, 0.46, 0.16, 0.5, 0.1), '#dcae6c', sandy)
    // the telephone on the back wall: a black set, its dial, the coin box under it, and the shelf
    const INK = '#24222c', SHINE = '#3b3946', STEEL = '#8f8d97'
    k.box(0.44, 0.74, 0.03, 0, 1.36, -0.405, '#4a4350')
    k.box(0.32, 0.3, 0.12, 0, 1.44, -0.34, INK)
    k.box(0.32, 0.24, 0.15, 0, 1.15, -0.325, SHINE)
    k.box(0.07, 0.012, 0.01, -0.07, 1.22, -0.246, STEEL); k.box(0.05, 0.05, 0.012, 0.09, 1.13, -0.246, STEEL)
    k.add(new THREE.CylinderGeometry(0.088, 0.092, 0.022, 12), M(0.03, 1.42, -0.274, 1, 1, 1, Math.PI / 2, 0, 0), '#d9d2c2')
    k.add(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 8), M(0.03, 1.42, -0.268, 1, 1, 1, Math.PI / 2, 0, 0), INK)
    k.box(0.56, 0.025, 0.2, 0, 0.98, -0.32, '#6d3a30')
    this.model.add(k.mesh(flatPaint()))
    // the receiver on its hook, on its own so that it can jump while the bell goes
    const r = new Kit()
    r.box(0.045, 0.2, 0.045, 0, 0, 0, INK)
    for (const s of [-1, 1]) r.add(new THREE.CylinderGeometry(0.042, 0.05, 0.05, 8), M(0, s * 0.1, 0.03, 1, 1, 1, Math.PI / 2, 0, 0), SHINE)
    this.receiver = r.mesh(flatPaint({ roughness: 0.5 }))
    this.receiver.position.set(-0.205, 1.46, -0.3)
    this.model.add(this.receiver)

    this.model.traverse(o => { o.raycast = () => {} })
    this._pose(0)
  }

  // ── what happens to it ────────────────────────────────────────────────────
  /** Sand off the roof, as much as `n` grains; `hard`: thrown, or only trickling down the front. */
  shed(n, hard = true) {
    this.group.updateWorldMatrix(true, true)
    const at = (x, y, z, o) => this.group.worldToLocal(this.model.localToWorld(o.set(x, y, z)))
    const front = this.doorDir
    for (let i = 0; i < n; i++) {
      if (hard) this.dots.spawn(at(rnd(-0.45, 0.45), 2.45, rnd(-0.45, 0.45), _v), V(rnd(-0.5, 0.5), rnd(0.2, 1.1), rnd(-0.5, 0.5)).addScaledVector(front, -rnd(0, 0.8)), '#ecc88e', rnd(0.05, 0.11), rnd(0.7, 1.4), 4.5, 0.8, 0.4)
      else this.dots.spawn(at(rnd(-0.44, 0.44), 2.3, 0.5, _v), V(rnd(-0.05, 0.05), 0, rnd(-0.05, 0.05)).addScaledVector(front, rnd(0.02, 0.14)), '#ecc88e', rnd(0.022, 0.045), rnd(0.55, 0.8), 3.4, 0.2, 0.2)
    }
  }

  ring(on) { this.ringing = on; this._ringT = 0; if (!on) this.lampTo = 0 }

  update(dt, camera, height, calm = false) {
    this.dots.update(dt, camera, height)
    this.feathers.update(dt)
    const d = this.door, open = d.to < DOOR_REST - 0.01
    if (this.ringing) {
      // ring ring, a breath, ring ring: the light inside shivers with the bell
      this._ringT += dt
      const t = this._ringT % 3, bell = (t < 0.42 || (t > 0.62 && t < 1.04)) ? 1 : 0
      this.lampTo = bell ? (calm ? 0.8 : 0.55 + 0.45 * Math.sin(this._ringT * 47)) : 0.22
      this._bell = calm ? 0 : bell
      if (bell && !calm) { this._trickle += dt * 26; while (this._trickle > 1) { this._trickle--; this.shed(1, false) } }
    } else this._bell = 0
    // the door on its spring, the box rocking back from the bang, the lamp
    d.v += ((d.to - d.a) * (open ? 220 : 26) - d.v * (open ? 14 : 6.5)) * dt; d.a += d.v * dt
    if (d.a < -2.5) { d.a = -2.5; d.v = -d.v * 0.3 }                               // it slams against the side of the box
    if (d.a > 0) { d.a = 0; d.v = -d.v * 0.25 }
    this.kick.v += (-this.kick.a * 150 - this.kick.v * 9) * dt; this.kick.a += this.kick.v * dt
    this.lamp += (this.lampTo - this.lamp) * Math.min(1, dt * (this.lampTo > this.lamp ? 30 : 6))
    if (this.lamp < 0.002) this.lamp = 0
    this._pose(this._ringT)
  }

  _pose(t) {
    this.doorPivot.rotation.y = this.door.a
    const b = this._bell || 0
    this.shake.rotation.x = (this.rattle?.x || 0) + this.kick.a * 0.07 + b * 0.004 * Math.sin(t * 88)
    this.shake.rotation.z = (this.rattle?.z || 0) + b * 0.004 * Math.sin(t * 97)
    if (!this.receiver) return
    this.receiver.rotation.z = b * 0.09 * Math.sin(t * 91)
    this.receiver.position.y = 1.46 + b * 0.008 * Math.abs(Math.sin(t * 70))
    this.glass.emissiveIntensity = this.lamp * 1.5
    this.doorGlass.emissiveIntensity = this.lamp * 1.5 * (1 - sstep(0.25, 0.9, -this.door.a))     // swung open, it has no lamp behind it
    this.sign.emissiveIntensity = this.lamp * 1.1
    this.glow = this.lamp
  }

  /** Back to how it stands when nobody is about. */
  still() {
    this.door.to = DOOR_REST; this.lampTo = 0; this.rattle = null; this.ringing = false
  }
}
