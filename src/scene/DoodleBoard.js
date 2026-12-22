// The Doodle Wall's whiteboard, standing on Meadow where the telescope was.
//
// A wooden easel holding a whiteboard, built from primitives like the
// gramophone, so it loads nothing: turned legs with brass hinge and wing nuts,
// a clamp with a brass knob holding the board's top, a metal frame with
// corner caps, and a tray with real markers and a felt eraser. Its three feet
// settle onto the island's curve (see conformRing).
// The board shows the approved drawings one at a time: every few seconds the
// eraser scrubs across and the next drawing appears behind it.
//
// The board's face is one small canvas texture. It's only repainted while
// the eraser is moving (about a second in every five), so it costs nothing
// the rest of the time.
//
// Up close (the Doodle Wall's close-up), the cycling pauses: show() wipes any
// drawing onto it, and startDrawing() turns the face into a canvas you draw
// on directly (strokes come in as face UVs from a raycast). Ink goes on its
// own layer, so the eraser only lifts marker, never the board; strokes are
// smoothed through their midpoints and drawn a segment at a time.
//
// Units: the character stands about 2.2 tall. The group's origin is the point
// it stands on and the board faces +Z, so a caller drops it onto a surface
// point, turns +Y to the surface normal and then +Z towards the viewer.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GroundRing } from './GroundRing.js'
import { grain, reflection, mat, bake, settle } from './propKit.js'

const BW = 2.0, BH = 1.5          // drawing surface, 4:3 like the drawings
export const FACE_W = 768
const FACE_H = 576
const HOLD = 4.5                  // seconds a drawing stays up
const WIPE = 1.1                  // seconds the eraser takes to cross
/** The markers on the tray, left to right. The close-up's colour swatches use these. */
export const MARKERS = ['#222222', '#1e88e5', '#e53935', '#43a047', '#7c3aed']
export const ERASER_SIZE = 34     // face pixels
const GLOW_FAR = 0.3, GLOW_NEAR = 0.72   // the face's own light, out in the world / in the close-up

const FEET = [[-1.0, 0.1], [1.0, 0.1], [0, -1.15]]    // the two front legs and the back one

/** One mesh from several parts, each its own colour (a marker, the eraser): one draw, one material. */
function painted(parts) {
  return mergeGeometries(parts.map(([geo, hex]) => {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    return g
  }))
}
const along = (g, y) => g.translate(0, y, 0)

/** A whiteboard marker lying along Y: rounded end, coloured barrel, white label band, darker cap. */
function markerGeometry(hex) {
  const dark = new THREE.Color(hex).multiplyScalar(0.55).getHex()
  return painted([
    [along(new THREE.SphereGeometry(0.032, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).rotateX(Math.PI), -0.1), hex],
    [along(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 16), -0.06), hex],
    [along(new THREE.CylinderGeometry(0.0325, 0.0325, 0.05, 16), 0.005), 0xf3f1ea],
    [along(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 16), 0.07), dark],
    [along(new THREE.SphereGeometry(0.036, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), 0.11), dark],
  ])
}

export class DoodleBoard {
  /** @param {number} zoneRadius  radius of the circle you stand in to use it */
  constructor(zoneRadius = 1.5) {
    this.group = new THREE.Group()
    this.group.name = 'doodle-board'

    this._imgs = []
    this._cur = 0
    this._shown = null        // the image on the board right now
    this._wipe = null         // { from: Image, to: Image, p }
    this._wait = 2.5
    this._held = false        // close-up: no cycling
    this._drawing = false
    this._strokes = []
    this._cache = new Map()
    this._ghosts = Array.from({ length: 8 }, (_, i) => ({
      x: ((i * 197) % 100) / 100 * FACE_W, y: ((i * 61) % 100) / 100 * FACE_H, r: 30 + (i * 37) % 70, a: i * 0.8,
    }))

    // the face, the clean board behind it, and the ink on its own layer
    this._cv = document.createElement('canvas')
    this._cv.width = FACE_W; this._cv.height = FACE_H
    this._ctx = this._cv.getContext('2d')
    this._bgCv = document.createElement('canvas')
    this._bgCv.width = FACE_W; this._bgCv.height = FACE_H
    this._inkCv = document.createElement('canvas')
    this._inkCv.width = FACE_W; this._inkCv.height = FACE_H
    this._ink = this._inkCv.getContext('2d')
    this._tex = new THREE.CanvasTexture(this._cv)
    this._tex.colorSpace = THREE.SRGBColorSpace
    this._tex.anisotropy = 4
    this._paint()

    const woodTex = grain(), env = reflection()
    // the legs' grain runs along them, not round them
    const legTex = woodTex.clone()
    legTex.center.set(0.5, 0.5); legTex.rotation = Math.PI / 2
    const wood = mat(0xb27b4b, { map: legTex, rough: 0.55 }), woodDark = mat(0x7a5134, { map: legTex, rough: 0.5 })
    const woodFlat = mat(0xa8713f, { map: woodTex, rough: 0.55 })
    const brass = mat(0xd9a04a, { rough: 0.28, metal: 0.92, env })
    const frame = mat(0xc4cad4, { rough: 0.32, metal: 0.35, env }), caps = mat(0x3a3f4a, { rough: 0.45 })
    const backing = mat(0xb8bdc6, { rough: 0.6 })
    const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m)
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz)
      o.castShadow = true; o.receiveShadow = true
      parent.add(o)
      return o
    }
    const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r)
    const V = (x, y, z) => new THREE.Vector3(x, y, z)

    // Everything but the ring, so it can settle onto the ground as one.
    this._body = new THREE.Group()
    this.group.add(this._body)

    // The easel, every piece running between two real joints so it stands up:
    // two front legs splayed at the floor and leaning in towards the top,
    // a back leg hinged just behind their tops and angled down to the ground
    // behind, a cross bar between the front legs and a stay from that bar
    // back to the rear leg. All of it sits behind the board.
    // a turned post from a (radius r0) to b (radius r1)
    const post = (a, b, r0, r1, m) => {
      const dir = b.clone().sub(a), o = add(this._body, new THREE.CylinderGeometry(r1, r0, dir.length(), 14), m, 0, 0, 0)
      o.position.copy(a).add(b).multiplyScalar(0.5)
      o.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
      return o
    }
    const legAt = (side, y) => V(side * (1.0 - (y / 2.95) * 0.82), y, 0.1 - (y / 2.95) * 0.24)   // on a front leg at height y
    for (const side of [-1, 1]) {
      post(legAt(side, 0), legAt(side, 2.95), 0.055, 0.04, wood)
      add(this._body, new THREE.SphereGeometry(0.05, 16, 10), wood, ...legAt(side, 2.97).toArray())     // a turned top
      add(this._body, new THREE.CylinderGeometry(0.062, 0.066, 0.06, 16), brass, ...legAt(side, 0.03).toArray())   // a brass shoe
      const nut = legAt(side, 0.55)
      add(this._body, new THREE.SphereGeometry(0.034, 14, 10), brass, nut.x, nut.y, nut.z + 0.05)       // a wing nut on the cross bar
    }
    const hinge = V(0, 2.8, -0.16), foot = V(0, 0, -1.15)
    post(foot, hinge, 0.05, 0.038, woodDark)
    add(this._body, new THREE.CylinderGeometry(0.03, 0.03, 0.22, 14), brass, hinge.x, hinge.y, hinge.z, 0, 0, Math.PI / 2)
    add(this._body, new THREE.CylinderGeometry(0.058, 0.062, 0.05, 16), brass, foot.x, 0.025, foot.z)
    post(legAt(-1, 2.8), legAt(1, 2.8), 0.03, 0.03, woodDark)                         // top bar the back leg hangs from
    post(legAt(-1, 0.55), legAt(1, 0.55), 0.034, 0.034, woodDark)                     // cross bar
    const rearAt = (y) => hinge.clone().lerp(foot, (2.8 - y) / 2.8)
    post(V(0, 0.55, legAt(1, 0.55).z), rearAt(0.55), 0.024, 0.024, woodDark)          // stay to the back leg

    // the board: backing, face, metal frame with corner caps, leaning back a touch
    const cy = 1.78, tilt = -0.09
    const panel = new THREE.Group()
    panel.position.set(0, cy, 0.12)
    panel.rotation.x = tilt
    this._body.add(panel)
    add(panel, box(BW + 0.1, BH + 0.1, 0.05, 0.015), backing, 0, 0, -0.025)
    // The board faces away from the sun much of the time, so the face lights
    // itself a little (more up close) to read as a white board, not a grey one.
    this._faceMat = new THREE.MeshStandardMaterial({ map: this._tex, roughness: 0.35, metalness: 0, emissive: 0xffffff, emissiveMap: this._tex, emissiveIntensity: GLOW_FAR })
    this._glow = GLOW_FAR
    const face = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), this._faceMat)
    face.position.z = 0.012; face.receiveShadow = true
    panel.add(face)
    /** The drawing surface, for raycasts and for framing a close-up. */
    this.face = face
    const fw = 0.07, ex = BW / 2 + fw / 2, ey = BH / 2 + fw / 2
    add(panel, box(BW + fw * 2, fw, 0.08), frame, 0, ey, 0)
    add(panel, box(BW + fw * 2, fw, 0.08), frame, 0, -ey, 0)
    add(panel, box(fw, BH, 0.08), frame, -ex, 0, 0)
    add(panel, box(fw, BH, 0.08), frame, ex, 0, 0)
    for (const x of [-ex, ex]) for (const y of [-ey, ey]) add(panel, box(0.11, 0.11, 0.1, 0.03), caps, x, y, 0)
    // the clamp that holds the board's top to the easel, tightened with a brass knob
    add(panel, box(0.66, 0.09, 0.34, 0.025), woodFlat, 0, ey + 0.075, -0.1)
    add(panel, new THREE.CylinderGeometry(0.014, 0.014, 0.07, 10), brass, 0, ey + 0.075, 0.1, Math.PI / 2)
    add(panel, new THREE.SphereGeometry(0.042, 16, 12), brass, 0, ey + 0.075, 0.14)
    // the tray along the bottom, with a lip at the front, on two pegs from the legs
    const ty = -BH / 2 - 0.135
    add(panel, box(2.3, 0.06, 0.26, 0.02), woodFlat, 0, ty, 0.1)
    add(panel, box(2.3, 0.07, 0.025, 0.01), woodFlat, 0, ty + 0.045, 0.22)
    for (const side of [-1, 1]) {
      const at = legAt(side, 0.92)
      post(V(at.x, at.y, at.z), V(at.x, at.y, 0.2), 0.022, 0.022, woodDark)
    }

    // markers on the tray, one per colour; the one in your hand lifts a little
    this._pens = MARKERS.map((c, i) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })
      const pen = add(panel, markerGeometry(c), m, -0.98 + i * 0.27, -BH / 2 - 0.07, 0.1, 0, 0, Math.PI / 2)
      pen.castShadow = false
      return pen
    })

    // the eraser, resting on the tray until it's time to wipe: felt against the board, a blue grip
    this._eraser = new THREE.Mesh(painted([
      [box(0.32, 0.12, 0.05, 0.015), 0x3a3a46],
      [box(0.3, 0.1, 0.07, 0.025).translate(0, 0, 0.05), 0x1e88e5],
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))
    this._eraser.castShadow = true
    this._rest = new THREE.Vector3(0.55, -BH / 2 - 0.04, 0.1)
    this._eraser.position.copy(this._rest)
    panel.add(this._eraser)

    bake(this._body)
    bake(panel, [face, this._eraser, ...this._pens])

    // the circle you stand in to open the Doodle Wall
    this.ring = new GroundRing(zoneRadius)
    this.group.add(this.ring.group)
  }

  /** Sit the circle's dashes on the real ground, and the easel on it, all three feet. */
  conformRing(heightAt) {
    this.ring.conform(heightAt)
    settle(this._body, FEET, heightAt)
  }

  _load(src) {
    if (this._cache.has(src)) return this._cache.get(src)
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.decoding = 'async'
    im.src = src
    const p = im.decode().then(() => im, () => null)
    this._cache.set(src, p)
    return p
  }

  /** The drawings to cycle through, as image URLs (CORS-enabled). */
  setDrawings(urls) {
    Promise.all(urls.map(u => this._load(u))).then(ok => {
      this._imgs = ok.filter(Boolean)
      this._cur = 0
      if (!this._held) { this._shown = this._imgs[0] || null; this._wipe = null; this._paint() }
    })
  }

  // ── Close-up ──────────────────────────────────────────────────────────────
  /** Pause (true) or resume (false) the cycling, for the close-up. */
  hold(on) {
    this._held = !!on
    if (!on) { this.stopDrawing(); this._wait = HOLD }
  }

  /** Wipe a drawing onto the board. */
  async show(src) {
    const im = await this._load(src)
    if (!im || im === this._shown || this._drawing) return
    this._wipe = { from: this._shown, to: im, p: 0 }
  }

  get isDrawing() { return this._drawing }
  get hasInk() { return this._strokes.some(s => !s.erase) }

  get canUndo() { return this._strokes.length > 0 }

  startDrawing() { this._drawing = true; this._strokes = []; this._wipe = null; this._redrawInk(); this._paint() }
  stopDrawing() { if (!this._drawing) return; this._drawing = false; this._strokes = []; this._redrawInk(); this.liftTool(null); this._paint() }
  clearDrawing() { this._strokes = []; this._redrawInk(); this._paint() }
  undo() { if (!this._strokes.length) return; this._strokes.pop(); this._redrawInk(); this._paint() }

  /**
   * Add a point at face UV (u, v), starting a new stroke when `fresh`.
   * @param {{ color: string, size: number, erase?: boolean }} tool
   */
  ink(u, v, fresh, tool) {
    if (!this._drawing) return
    const pt = [u * FACE_W, (1 - v) * FACE_H]
    let s = this._strokes[this._strokes.length - 1]
    if (fresh || !s) {
      s = { color: tool.color, size: tool.erase ? ERASER_SIZE : tool.size, erase: !!tool.erase, pts: [pt] }
      this._strokes.push(s)
      this._dot(this._ink, s, 1)
    } else {
      const last = s.pts[s.pts.length - 1]
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 1.5) return   // jitter
      s.pts.push(pt)
      this._segment(this._ink, s, s.pts.length - 1, 1)
    }
    this._paint()
  }

  /** The stroke's last stretch (midpoint to the pen), drawn when the pen lifts. */
  endStroke() {
    const s = this._strokes[this._strokes.length - 1]
    if (!s || s.pts.length < 2) return
    this._tail(this._ink, s, 1)
    this._paint()
  }

  /** Lift what's in your hand on the tray: { pen: index } | { erase: true } | null. */
  liftTool(tool) {
    this._pens.forEach((p, i) => { p.position.y = -BH / 2 - 0.07 + (tool && !tool.erase && tool.pen === i ? 0.06 : 0) })
    if (!this._wipe) { this._eraser.position.copy(this._rest); if (tool?.erase) this._eraser.position.y += 0.06 }
  }

  /** The drawing as a PNG data URL (transparent, 900 x 675, like the wall's). */
  drawingDataUrl() {
    const c = document.createElement('canvas')
    c.width = 900; c.height = 675
    this._inkOnto(c.getContext('2d'), 900 / FACE_W)
    return c.toDataURL('image/png')
  }

  // A stroke runs through the midpoints of its points, each point the control
  // of a curve, so quick wobbly input still comes out as a smooth line.
  _style(ctx, s, k) {
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    ctx.strokeStyle = ctx.fillStyle = s.erase ? '#000' : s.color
    ctx.lineWidth = s.size * k; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  }
  _dot(ctx, s, k) {
    this._style(ctx, s, k)
    const [x, y] = s.pts[0]
    ctx.beginPath(); ctx.arc(x * k, y * k, (s.size * k) / 2, 0, Math.PI * 2); ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
  }
  _segment(ctx, s, i, k) {          // the curve that point i finishes
    const p = s.pts, b = p[i - 1], c = p[i]
    const m0 = i >= 2 ? [(p[i - 2][0] + b[0]) / 2, (p[i - 2][1] + b[1]) / 2] : b
    const m1 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]
    this._style(ctx, s, k)
    ctx.beginPath(); ctx.moveTo(m0[0] * k, m0[1] * k)
    ctx.quadraticCurveTo(b[0] * k, b[1] * k, m1[0] * k, m1[1] * k)
    ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
  }
  _tail(ctx, s, k) {
    const p = s.pts, b = p[p.length - 2], c = p[p.length - 1]
    this._style(ctx, s, k)
    ctx.beginPath(); ctx.moveTo(((b[0] + c[0]) / 2) * k, ((b[1] + c[1]) / 2) * k); ctx.lineTo(c[0] * k, c[1] * k); ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
  }
  _inkOnto(ctx, k = 1) {
    for (const s of this._strokes) {
      this._dot(ctx, s, k)
      for (let i = 1; i < s.pts.length; i++) this._segment(ctx, s, i, k)
      if (s.pts.length > 1) this._tail(ctx, s, k)
    }
  }
  _redrawInk() {
    this._ink.clearRect(0, 0, FACE_W, FACE_H)
    this._inkOnto(this._ink)
  }

  // ── painting ──────────────────────────────────────────────────────────────
  _bg() {
    if (this._bgReady) { this._ctx.drawImage(this._bgCv, 0, 0); return }
    const c = this._bgCv.getContext('2d')
    c.fillStyle = '#f6f7f4'; c.fillRect(0, 0, FACE_W, FACE_H)
    // faint ghosts of old marker, so it reads as a used whiteboard
    c.strokeStyle = 'rgba(120,130,150,.07)'; c.lineWidth = 11; c.lineCap = 'round'
    for (const g of this._ghosts) { c.beginPath(); c.arc(g.x, g.y, g.r, g.a, g.a + 2.2); c.stroke() }
    const sheen = c.createLinearGradient(0, 0, FACE_W, FACE_H)
    sheen.addColorStop(0, 'rgba(255,255,255,.5)'); sheen.addColorStop(0.4, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(200,210,225,.18)')
    c.fillStyle = sheen; c.fillRect(0, 0, FACE_W, FACE_H)
    this._bgReady = true
    this._ctx.drawImage(this._bgCv, 0, 0)
  }

  _pic(im) {
    if (!im) return
    const pad = 34, w = FACE_W - pad * 2, h = FACE_H - pad * 2
    const s = Math.min(w / im.naturalWidth, h / im.naturalHeight)
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s, x = (FACE_W - dw) / 2, y = (FACE_H - dh) / 2
    // stamped a few times a pixel apart, so thin pen lines read as marker from across the island
    for (const [ox, oy] of [[0, 0], [1.4, 0], [0, 1.4], [1.4, 1.4]]) this._ctx.drawImage(im, x + ox, y + oy, dw, dh)
  }

  _paint() {
    const c = this._ctx
    this._bg()
    const w = this._wipe
    if (this._drawing) {
      c.drawImage(this._inkCv, 0, 0)
    } else if (!w) {
      this._pic(this._shown)
    } else {
      // the eraser has cleared everything left of it; the next drawing comes up behind it
      const ex = w.p * FACE_W
      c.save(); c.beginPath(); c.rect(ex, 0, FACE_W - ex, FACE_H); c.clip()
      this._pic(w.from); c.restore()
      if (w.p > 0.5) {
        c.save(); c.globalAlpha = (w.p - 0.5) * 2
        c.beginPath(); c.rect(0, 0, ex, FACE_H); c.clip()
        this._pic(w.to); c.restore()
      }
    }
    this._tex.needsUpdate = true
  }

  /**
   * @param {number}  dt
   * @param {boolean} reducedMotion  swaps instead of wiping
   */
  update(dt, reducedMotion = false, inZone = false) {
    this.ring.update(dt, { lit: inZone, near: inZone, reducedMotion, bpm: 70 })
    const glow = this._held ? GLOW_NEAR : GLOW_FAR
    if (this._glow !== glow) {
      this._glow += (glow - this._glow) * Math.min(1, dt * 4)
      if (Math.abs(glow - this._glow) < 0.005) this._glow = glow
      this._faceMat.emissiveIntensity = this._glow
    }
    // the cycling, unless the close-up is holding the board
    if (!this._wipe && !this._held && this._imgs.length > 1) {
      this._wait -= dt
      if (this._wait <= 0) {
        this._cur = (this._cur + 1) % this._imgs.length
        this._wipe = { from: this._shown, to: this._imgs[this._cur], p: 0 }
      }
    }
    const w = this._wipe
    if (!w) return
    if (reducedMotion) w.p = 1
    w.p = Math.min(1, w.p + dt / WIPE)
    this._eraser.position.set(-BW / 2 + 0.16 + w.p * (BW - 0.32), Math.sin(w.p * 40) * 0.2, 0.045)
    if (w.p >= 1) {
      this._shown = w.to
      this._wipe = null
      this._wait = HOLD
      this._eraser.position.copy(this._rest)
    }
    this._paint()
  }
}
