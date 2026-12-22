// The meadow's Jukebox, as a gramophone.
//
// A wind-up gramophone on a little wooden cabinet: turned feet, mouldings, a
// raised front panel with a brass badge and a crank on the side. On top a
// platter with a grooved record turning under a tone arm, and behind it one
// brass horn, swept as a single piece: a swan neck rising from the arm's
// pivot that flares into a fluted bell with a rolled rim. No model file,
// nothing to load. The brass and the record shine with a small painted
// reflection of their own (the world has no environment map).
//
// Around it, a dotted circle on the grass marks where its music reaches. When
// music is playing and you're inside, the circle lights up gold with a light
// running round it in time with the beat, the bell glows, and notes drift up
// out of it. Each dash sits on the actual ground (see conformRing), so the
// circle follows the island's curve.
//
// Units: the character stands about 2.2 tall. The group's origin is the point
// it stands on; +Y is up, +Z is the front.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GroundRing } from './GroundRing.js'
import { coverCanvas, cleanCover } from '../jukebox/covers.js'

const NOTE_POOL = 18
const TOP = 0.95                 // the cabinet's lid
const REC_Y = TOP + 0.04, REC_Z = 0.04   // the record's centre on the platter
const PIVOT = new THREE.Vector3(0.43, TOP, -0.36)   // the tone arm's pivot, where the horn joins

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// A warm room for the brass to reflect: cream above, amber at eye level, plum below, two soft lamps.
const reflection = () => canvasTexture(256, 128, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#fff4dc'); g.addColorStop(0.32, '#f3c46e'); g.addColorStop(0.5, '#a0663a'); g.addColorStop(0.62, '#4a3043'); g.addColorStop(1, '#17111f')
  x.fillStyle = g; x.fillRect(0, 0, w, h)
  for (const [cx, cy, r] of [[0.27, 0.24, 22], [0.72, 0.3, 16]]) {
    const b = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r)
    b.addColorStop(0, 'rgba(255,255,250,1)'); b.addColorStop(1, 'rgba(255,240,210,0)')
    x.fillStyle = b; x.fillRect(0, 0, w, h)
  }
})

// Wood grain, pale so the material's colour sets the tone.
const grain = () => canvasTexture(256, 256, (x, w, h) => {
  x.fillStyle = '#ece4dc'; x.fillRect(0, 0, w, h)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 46; i++) {
    const y0 = rnd() * h, amp = 2 + rnd() * 5, ph = rnd() * 6, wl = 60 + rnd() * 120
    x.strokeStyle = `rgba(70, 38, 20, ${0.08 + rnd() * 0.2})`; x.lineWidth = 0.6 + rnd() * 2.2
    x.beginPath()
    for (let px = 0; px <= w; px += 4) x.lineTo(px, y0 + Math.sin(px / wl * 6.283 + ph) * amp)
    x.stroke()
  }
})

// Grooves: fine rings from the label out to the edge, with a smooth lead-in and run-out.
const grooves = () => canvasTexture(512, 512, (x, w) => {
  const c = w / 2
  x.fillStyle = '#16121b'; x.fillRect(0, 0, w, w)
  for (let r = c * 0.37; r < c * 0.97; r += 1.6) {
    x.strokeStyle = `rgba(120, 110, 140, ${0.1 + 0.12 * Math.abs(Math.sin(r * 0.37))})`; x.lineWidth = 0.7
    x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke()
  }
  for (const r of [c * 0.55, c * 0.74]) {    // the gaps between tracks
    x.strokeStyle = '#0d0a11'; x.lineWidth = 3
    x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke()
  }
})

function mat(color, { emissive = null, intensity = 0, rough = 0.75, metal = 0, side = THREE.FrontSide, map = null, env = null } = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal, side, map, envMap: env,
    emissive: emissive ?? 0x000000, emissiveIntensity: intensity,
  })
}

function noteTexture(ch, color) {
  return canvasTexture(128, 128, (x) => {
    x.font = '96px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.shadowColor = color; x.shadowBlur = 18; x.fillStyle = color; x.fillText(ch, 64, 70)
    x.shadowBlur = 0; x.globalAlpha = 0.55; x.fillStyle = '#fff8e8'; x.fillText(ch, 64, 70)
  })
}

/**
 * The horn as one swept surface along `path`: a thin neck, then from `flareAt` (0 to 1 along the path)
 * an exponential flare out to `mouth`, fluted into `petals` panels that deepen towards the rim.
 * Returns the geometry (outward-facing; its vertex colours darken down into the throat, for the inside) and the rim's points.
 */
function hornGeometry(path, { throat, neck, mouth, flareAt, petals, rings = 110, seg = 48 }) {
  const frames = path.computeFrenetFrames(rings, false)
  const pos = [], col = [], rim = [], idx = []
  const p = new THREE.Vector3(), d = new THREE.Vector3()
  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    path.getPointAt(u, p)
    const v = Math.max(0, (u - flareAt) / (1 - flareAt))
    const base = u < flareAt ? throat + (neck - throat) * (u / flareAt) : neck * Math.pow(mouth / neck, Math.pow(v, 1.55))
    const N = frames.normals[i], B = frames.binormals[i]
    const shade = 0.12 + 0.88 * Math.pow(v, 1.6)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const r = base * (1 + 0.028 * v * v * v * Math.cos(a * petals))
      d.copy(N).multiplyScalar(Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r)
      pos.push(p.x + d.x, p.y + d.y, p.z + d.z)
      col.push(shade, shade * 0.97, shade * 0.92)
      if (i === rings) rim.push(new THREE.Vector3(p.x + d.x, p.y + d.y, p.z + d.z))
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = (i + 1) * seg + j, c = (i + 1) * seg + (j + 1) % seg, e = i * seg + (j + 1) % seg
      idx.push(a, b, e, e, b, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return { geometry: g, rim }
}

/**
 * Fold a group's still meshes into one mesh per material, so the parts that never move cost one draw
 * (and one shadow draw) per material instead of one each. `keep` stays as it is.
 */
function bake(parent, keep = []) {
  const byMat = new Map()
  for (const o of parent.children) {
    if (!o.isMesh || keep.includes(o)) continue
    if (!byMat.has(o.material)) byMat.set(o.material, [])
    byMat.get(o.material).push(o)
  }
  for (const [m, list] of byMat) {
    if (list.length < 2) continue
    const geos = list.map(o => { o.updateMatrix(); return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix) })
    const one = new THREE.Mesh(mergeGeometries(geos), m)
    one.castShadow = one.receiveShadow = true
    for (const o of list) parent.remove(o)
    parent.add(one)
  }
}

export class Gramophone {
  /**
   * @param {number} zoneRadius  radius of the music circle, world units
   * @param {number} size        how big the gramophone itself is (the circle doesn't scale)
   */
  constructor(zoneRadius = 3.3, size = 1) {
    this.group = new THREE.Group()
    this.group.name = 'jukebox'
    this._t = 0
    this._lit = 0
    this._noteClock = 0
    this._swap = null      // a record change in progress (see swapTo)

    const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m)
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz)
      o.castShadow = true; o.receiveShadow = true
      parent.add(o)
      return o
    }
    const box = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r)
    const cyl = (r0, r1, h, n = 32) => new THREE.CylinderGeometry(r0, r1, h, n)
    // a rod from a to b
    const rod = (parent, a, b, r, m) => {
      const o = add(parent, cyl(r, r, a.distanceTo(b), 12), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
      return o
    }

    this._body = new THREE.Group()
    this._body.scale.setScalar(size)
    this.group.add(this._body)

    const env = reflection()
    env.mapping = THREE.EquirectangularReflectionMapping
    const woodTex = grain()
    const wood = mat(0xa8683f, { map: woodTex, rough: 0.55 })
    const woodD = mat(0x6a3d22, { map: woodTex, rough: 0.5 })
    const brass = mat(0xd9a04a, { rough: 0.28, metal: 0.92, env })
    brass.shadowSide = THREE.DoubleSide     // the horn is an open surface: both faces cast
    const felt = mat(0x6a2232, { rough: 1 })
    const vinyl = mat(0xffffff, { map: grooves(), rough: 0.3, metal: 0.35, env })
    this._inner = mat(0xf0bd66, { emissive: 0xffb347, intensity: 0.2, side: THREE.BackSide, rough: 0.35, metal: 0.6, env })
    this._inner.vertexColors = true

    // ── the cabinet ──
    const feet = new THREE.LatheGeometry([[0.001, 0], [0.07, 0], [0.085, 0.03], [0.06, 0.065], [0.075, 0.1], [0.001, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 20)
    for (const [x, z] of [[-0.56, -0.44], [0.56, -0.44], [-0.56, 0.44], [0.56, 0.44]]) add(this._body, feet, woodD, x, 0, z)
    add(this._body, box(1.42, 0.08, 1.2), woodD, 0, 0.14, 0)               // plinth
    add(this._body, box(1.3, 0.72, 1.08, 0.04), wood, 0, 0.52, 0)          // the case
    add(this._body, box(1.42, 0.08, 1.2), woodD, 0, TOP - 0.04, 0)         // lid
    add(this._body, box(1.36, 0.03, 1.14, 0.012), brass, 0, TOP - 0.085, 0) // a brass line under the lid
    for (const x of [-0.64, 0.64]) for (const z of [-0.53, 0.53]) add(this._body, cyl(0.035, 0.035, 0.72, 12), woodD, x, 0.52, z)   // corner posts
    add(this._body, box(0.9, 0.46, 0.03, 0.012), woodD, 0, 0.52, 0.545)     // the front panel, raised
    add(this._body, box(0.8, 0.36, 0.02, 0.01), wood, 0, 0.52, 0.565)
    const badge = add(this._body, cyl(0.09, 0.09, 0.015, 32), brass, 0, 0.52, 0.58, Math.PI / 2)
    badge.scale.set(1.4, 1, 0.8)
    // the crank, out of the right side
    add(this._body, cyl(0.055, 0.055, 0.012, 24), brass, 0.655, 0.56, 0.12, 0, 0, Math.PI / 2)
    add(this._body, cyl(0.016, 0.016, 0.12, 12), brass, 0.71, 0.56, 0.12, 0, 0, Math.PI / 2)
    add(this._body, box(0.025, 0.2, 0.035, 0.01), brass, 0.77, 0.48, 0.12)
    add(this._body, cyl(0.028, 0.028, 0.11, 16), woodD, 0.82, 0.39, 0.12, 0, 0, Math.PI / 2)

    // ── the turntable ──
    add(this._body, cyl(0.52, 0.52, 0.02, 48), brass, 0, TOP + 0.005, REC_Z)
    add(this._body, cyl(0.5, 0.5, 0.02, 48), felt, 0, TOP + 0.02, REC_Z)
    add(this._body, cyl(0.012, 0.012, 0.07, 10), brass, 0, TOP + 0.05, REC_Z)   // the spindle stays when the record lifts
    this._record = add(this._body, cyl(0.47, 0.47, 0.02, 64), vinyl, 0, REC_Y, REC_Z)
    // the label carries the playing record's sleeve
    this._labelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })
    this._labelTex = new Map()
    add(this._record, cyl(0.16, 0.16, 0.012, 40), this._labelMat, 0, 0.006, 0)
    // the same label underneath, so the record looks right while it flips over
    add(this._record, cyl(0.16, 0.16, 0.012, 40), this._labelMat, 0, -0.006, 0)
    this.setCover('meadow')

    // ── the tone arm: swings off the record while it's changed ──
    add(this._body, cyl(0.1, 0.11, 0.025, 32), brass, PIVOT.x, TOP + 0.012, PIVOT.z)
    add(this._body, cyl(0.055, 0.065, 0.12, 24), brass, PIVOT.x, TOP + 0.08, PIVOT.z)
    this._arm = new THREE.Group()
    this._arm.position.set(PIVOT.x, TOP + 0.13, PIVOT.z)
    this._body.add(this._arm)
    const armPath = new THREE.CatmullRomCurve3([[0, 0, 0], [-0.02, 0.02, 0.22], [-0.11, 0.01, 0.42], [-0.19, -0.03, 0.5]].map(v => new THREE.Vector3(...v)))
    add(this._arm, new THREE.TubeGeometry(armPath, 24, 0.022, 12), brass, 0, 0, 0)
    add(this._arm, new THREE.SphereGeometry(0.045, 20, 14), brass, 0, 0, 0)
    // the soundbox: a brass drum on edge with the needle under it
    const sb = new THREE.Vector3(-0.22, -0.06, 0.53)
    add(this._arm, cyl(0.075, 0.075, 0.035, 32), brass, sb.x, sb.y, sb.z, 0, -0.55, Math.PI / 2)
    add(this._arm, cyl(0.06, 0.06, 0.04, 32), mat(0x2a2230, { rough: 0.4 }), sb.x, sb.y, sb.z, 0, -0.55, Math.PI / 2)
    add(this._arm, new THREE.ConeGeometry(0.008, 0.06, 8), brass, sb.x, sb.y - 0.08, sb.z, Math.PI)

    // ── the horn: one piece from the pivot, a swan neck into a fluted bell ──
    const mouthAt = new THREE.Vector3(-0.22, 2.34, 0.2), axis = new THREE.Vector3(-0.22, 0.6, 0.77).normalize(), bellLen = 1.1
    const flareStart = mouthAt.clone().addScaledVector(axis, -bellLen)
    const neckFrom = new THREE.Vector3(PIVOT.x, TOP + 0.13, PIVOT.z)
    const path = new THREE.CurvePath()
    path.add(new THREE.CubicBezierCurve3(neckFrom, neckFrom.clone().add(new THREE.Vector3(0, 0.42, -0.1)), flareStart.clone().addScaledVector(axis, -0.42), flareStart))
    path.add(new THREE.LineCurve3(flareStart, mouthAt))
    const neckShare = path.getCurveLengths()[0] / path.getLength()
    // the horn hangs from the pivot, so it breathes from there
    this._bell = new THREE.Group()
    this._bell.position.copy(neckFrom)
    this._body.add(this._bell)
    const { geometry: horn, rim } = hornGeometry(path, { throat: 0.05, neck: 0.068, mouth: 0.8, flareAt: neckShare, petals: 12 })
    horn.translate(-neckFrom.x, -neckFrom.y, -neckFrom.z)
    const outer = add(this._bell, horn, brass, 0, 0, 0)
    outer.receiveShadow = false
    add(this._bell, horn, this._inner, 0, 0, 0).castShadow = false
    const lip = new THREE.CatmullRomCurve3(rim.map(v => v.sub(neckFrom)), true)
    add(this._bell, new THREE.TubeGeometry(lip, 120, 0.024, 10, true), brass, 0, 0, 0)
    // a brass stay from the back of the lid up to the neck
    rod(this._body, new THREE.Vector3(-0.05, TOP, -0.52), path.getPointAt(neckShare * 0.62), 0.014, brass)
    bake(this._body, [this._record])
    bake(this._arm)
    this._source = new THREE.Object3D()
    this._source.position.copy(mouthAt).addScaledVector(axis, -0.2).sub(neckFrom)
    this._bell.add(this._source)

    // the music circle
    this.ring = new GroundRing(zoneRadius)
    this.group.add(this.ring.group)

    // notes in the air
    const noteTex = [noteTexture('♪', '#FBBF24'), noteTexture('♫', '#A78BFA'), noteTexture('♩', '#FBBF24'), noteTexture('♬', '#C4B5FD')]
    this._notes = []
    for (let i = 0; i < NOTE_POOL; i++) {
      const m = new THREE.SpriteMaterial({ map: noteTex[i % 4], transparent: true, depthWrite: false, opacity: 0 })
      const s = new THREE.Sprite(m)
      s.visible = false
      this.group.add(s)
      this._notes.push({ s, life: 0, vx: 0, vz: 0, ph: 0, dur: 2.4 })
    }
    this._v = new THREE.Vector3()
  }

  /** A sleeve's texture, made once per sleeve. */
  _coverTexture(key) {
    const k = cleanCover(key)
    if (!this._labelTex.has(k)) {
      const t = new THREE.CanvasTexture(coverCanvas(k, 256))
      t.colorSpace = THREE.SRGBColorSpace
      this._labelTex.set(k, t)
    }
    return this._labelTex.get(k)
  }

  /** Put a sleeve on the platter record's label. */
  setCover(key) { this._labelMat.map = this._coverTexture(key); this._labelMat.needsUpdate = true }

  /**
   * Change the record: it lifts a little off the platter, flips over like
   * turning to side B (still spinning), and settles back down with the new
   * sleeve on its label. The label changes at the halfway point, when the
   * record is edge-on, so the switch is never seen. Then done() runs.
   */
  swapTo(key, done) {
    if (this._swap) { this.setCover(this._swap.key); this._swap.done?.() }   // a swap mid-flight finishes now
    this._swap = { t: 0, key, done, labelled: false }
  }

  _tickSwap(dt, reducedMotion) {
    const sw = this._swap
    if (!sw) return
    const DUR = 0.66
    sw.t += reducedMotion ? DUR : dt
    const rec = this._record, k = Math.min(1, sw.t / DUR)
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
    rec.position.set(0, REC_Y + Math.sin(k * Math.PI) * 0.3, REC_Z)
    rec.rotation.x = e * Math.PI
    this._arm.rotation.y = 0.95 * Math.min(1, Math.sin(k * Math.PI) * 2.5)     // off the record, quickly, and back at the end
    if (!sw.labelled && k >= 0.5) { this.setCover(sw.key); sw.labelled = true }
    if (k >= 1) {
      if (!sw.labelled) this.setCover(sw.key)
      rec.position.set(0, REC_Y, REC_Z)
      this._arm.rotation.y = 0
      // Flipped over at spin θ looks exactly like upright at spin π − θ (both faces
      // carry the label), so this hand-back is invisible.
      rec.rotation.x = 0
      rec.rotation.y = Math.PI - rec.rotation.y
      this._swap = null
      sw.done?.()
    }
  }

  /** The gramophone's own box (not its ring or notes) in this group's space, for framing a close-up. */
  localBounds() {
    if (this._bounds) return this._bounds
    this.group.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert(), m = new THREE.Matrix4()
    const box = new THREE.Box3(), b = new THREE.Box3()
    this._body.traverse(o => {
      if (!o.isMesh) return
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      box.union(b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)))
    })
    return (this._bounds = box)
  }

  /**
   * @param {number} dt
   * @param {{ playing: boolean, inZone: boolean, near: boolean, reducedMotion: boolean, bpm?: number }} s
   */
  update(dt, { playing = false, inZone = false, near = false, reducedMotion = false, bpm = 96 } = {}) {
    this._t += dt
    const lit = playing && inZone
    const k = Math.min(1, dt * 4)
    this._lit += ((lit ? 1 : 0) - this._lit) * k

    this.ring.update(dt, { lit, near, reducedMotion, bpm })

    this._tickSwap(dt, reducedMotion)
    // the gramophone itself: the record turns, the horn glows and pulses
    // upside down, local spin runs the other way, so the turn reads the same on screen
    const way = Math.cos(this._record.rotation.x) < 0 ? -1 : 1
    if (!reducedMotion) this._record.rotation.y += way * dt * (playing ? 3.0 : 0.25)
    this._inner.emissiveIntensity = 0.2 + this._lit * (0.35 + 0.2 * Math.sin(this._t * 6))
    this._bell.scale.setScalar(reducedMotion ? 1 : 1 + this._lit * 0.02 * Math.sin(this._t * 9))

    // notes drift up out of the bell while lit
    if (lit && !reducedMotion) {
      this._noteClock -= dt
      if (this._noteClock <= 0) { this._spawnNote(); this._noteClock = 0.32 + Math.random() * 0.25 }
    }
    for (const n of this._notes) {
      if (n.life <= 0) continue
      n.life -= dt / n.dur
      const age = 1 - n.life
      n.s.position.x += (n.vx + Math.sin(this._t * 2 + n.ph) * 0.25) * dt
      n.s.position.z += n.vz * dt
      n.s.position.y += dt * 1.1
      n.s.material.opacity = Math.min(1, age * 5) * Math.min(1, n.life * 2.5)
      n.s.material.rotation = Math.sin(this._t * 3 + n.ph) * 0.3
      n.s.scale.setScalar(0.25 + age * 0.3)
      if (n.life <= 0) n.s.visible = false
    }
  }

  /**
   * Sit every dash on the real ground. `heightAt(x, z)` gets a point in this
   * group's space and returns the ground's height there (same space), or null.
   */
  conformRing(heightAt) { this.ring.conform(heightAt) }

  _spawnNote() {
    const n = this._notes.find(x => x.life <= 0)
    if (!n) return
    this._source.updateWorldMatrix(true, false)
    this._v.setFromMatrixPosition(this._source.matrixWorld)
    this.group.worldToLocal(this._v)
    n.s.position.set(this._v.x + (Math.random() - 0.5) * 0.4, this._v.y, this._v.z + (Math.random() - 0.5) * 0.4)
    n.vx = (Math.random() - 0.5) * 0.5
    n.vz = (Math.random() - 0.5) * 0.5 + 0.15
    n.ph = Math.random() * 6
    n.life = 1
    n.dur = 2.2 + Math.random() * 0.8
    n.s.visible = true
    n.s.scale.setScalar(0.01)
  }

}
