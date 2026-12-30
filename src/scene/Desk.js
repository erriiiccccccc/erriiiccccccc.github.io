// The Typing Desk on Meadow: a desk set up the way a keyboard person sets one up.
//
// An oak writing desk on tapered walnut legs with brass feet and one shallow drawer. On it a 27 inch
// monitor on a round foot, with a light bar along its top; a navy desk mat with space drawn on it; a
// black mouse; a plant, a mug on a cork coaster; and Eric's own keyboard, his Zoom65 V3 as it stands
// on his desk: a light blue aluminium case, 65 blank caps that fade from cream at the left to blue at
// the right, a knurled knob at the top right, a coiled cable. A chair is pushed back from it.
//
// Every cap goes down when its key is pressed (`press(code, down)`), with no hands: all 65 are one mesh,
// and the vertex shader lowers each by its own amount.
//
// Built by hand in the world's units (Eric is 1.65 tall; the desk top is at 0.73). The group's origin is
// on the ground under the desk's middle; +Y is up, +Z is where you would sit, +X is to your right.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, grain, mat, reflection, bake } from './propKit.js'

const TOP = 0.73                                   // the desk's top
const DESK_W = 1.4, DESK_D = 0.68
const LEGS = [[-0.58, -0.25], [0.58, -0.25], [-0.58, 0.25], [0.58, 0.25]]      // where they meet the ground
const U = 0.01905                                  // one key's pitch
const KB_W = 0.3185, KB_D = 0.114                  // the keyboard's case
const KB_AT = { x: -0.02, z: 0.2 }                 // its front edge, on the desk
const KB_TILT = 6.5 * Math.PI / 180
const PLATE = 0.0165, RIM = 0.0212, CAP_Y = 0.0204 // heights inside the case: the plate, the case's rim, the underside of a cap
const TRAVEL = 0.004                               // how far a key goes down
const SCREEN = { w: 0.598, h: 0.336, y: TOP + 0.262, z: -0.2, tilt: 8 * Math.PI / 180 }
const CHAIR_AT = { x: 0.16, z: 0.84, turn: -0.42 }
export const DESK_KEYS = 70                        // room in the shader for every cap

// The board, row by row from the top: [the key's code, how wide in key pitches]
const one = (...codes) => codes.map(c => [c, 1])
const letters = (s) => one(...[...s].map(c => 'Key' + c))
const ROWS = [
  [['Escape', 1], ...one('Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'), ['Backspace', 2], ['', 1]],   // (the knob stands in the last place)
  [['Tab', 1.5], ...letters('QWERTYUIOP'), ...one('BracketLeft', 'BracketRight'), ['Backslash', 1.5], ['Delete', 1]],
  [['CapsLock', 1.75], ...letters('ASDFGHJKL'), ...one('Semicolon', 'Quote'), ['Enter', 2.25], ['PageUp', 1]],
  [['ShiftLeft', 2.25], ...letters('ZXCVBNM'), ...one('Comma', 'Period', 'Slash'), ['ShiftRight', 1.75], ['ArrowUp', 1], ['PageDown', 1]],
  [['ControlLeft', 1.25], ['MetaLeft', 1.25], ['AltLeft', 1.25], ['Space', 6.25], ...one('AltRight', 'ContextMenu', 'ControlRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight')],
]
// each row of caps has its own height and lean, as a sculpted set does: [height at the front, at the back]
const PROFILE = [[0.0083, 0.0104], [0.0074, 0.0086], [0.0071, 0.0074], [0.0078, 0.007], [0.0079, 0.0071]]
// a key that is not on a 65: the one that stands where it would be
const STAND_IN = { Backquote: 'Escape', Home: 'Delete', End: 'PageDown', Insert: 'Delete', MetaRight: 'AltRight', NumpadEnter: 'Enter', IntlBackslash: 'ShiftLeft' }
const CHAR_CODE = { ' ': 'Space', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', ',': 'Comma', '.': 'Period', '/': 'Slash' }
/** The key a character is typed with, for a keyboard that only says which character came (a phone's). */
export function codeFor(ch) {
  if (/^[a-z]$/i.test(ch)) return 'Key' + ch.toUpperCase()
  if (/^[0-9]$/.test(ch)) return 'Digit' + ch
  return CHAR_CODE[ch] || ''
}

// the caps' colours, left to right
const FADE = [[0, '#f4efe3'], [0.07, '#f2eee4'], [0.2, '#dcebf3'], [0.45, '#b7d6f0'], [0.72, '#8bbcec'], [1, '#5a9de6']]
const _c = new THREE.Color(), _c2 = new THREE.Color()
function fade(t, out) {
  let i = 1
  while (i < FADE.length - 1 && t > FADE[i][0]) i++
  const [t0, a] = FADE[i - 1], [t1, b] = FADE[i]
  return out.set(a).lerp(_c2.set(b), THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1))
}

/** A rectangle with round corners, as points going round: the same number whatever its size, so two can be joined. */
function ring(hw, hd, r) {
  const pts = [], C = 3
  const corner = (cx, cz, a0) => { for (let i = 0; i <= C; i++) { const a = a0 + i / C * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]) } }
  const along = (x0, x1, z) => { for (const t of [0.25, 0.5, 0.75]) pts.push([x0 + (x1 - x0) * t, z]) }
  corner(hw - r, hd - r, 0); along(hw - r, -hw + r, hd)                 // front right, then the front edge (toward +z)
  corner(-hw + r, hd - r, Math.PI / 2)
  corner(-hw + r, -hd + r, Math.PI); along(-hw + r, hw - r, -hd)        // back left, then the back edge
  corner(hw - r, -hd + r, Math.PI * 1.5)
  return pts
}

/**
 * One cap: a skirt that narrows upward, a soft shoulder, and a top dished from side to side (the spacebar
 * is crowned instead). One smooth surface, so its edge catches the light as a moulded cap's does.
 */
function capGeometry(wu, row) {
  const hw = wu * U / 2 - 0.0004, hd = U / 2 - 0.0004
  const [hf, hb] = PROFILE[row], space = wu > 3
  const tw = hw - 0.003, tf = hd - 0.0035, tb = hd - 0.0023             // the top is smaller, and sits toward the back
  const zc = (tf - tb) / 2, td = (tf + tb) / 2
  const topY = (x, z) => {
    const lean = hf + (hb - hf) * THREE.MathUtils.clamp((td - (z - zc)) / (2 * td), 0, 1)
    const across = Math.min(1, (x / tw) ** 2)
    return lean + (space ? -0.0007 * across - 0.0004 * Math.min(1, ((z - zc) / td) ** 2) : 0.0007 * across)
  }
  const p = [], idx = []
  const lay = (pts, y, dz = 0) => { for (const [x, z] of pts) p.push(x, typeof y === 'function' ? y(x, z + dz) : y, z + dz) }
  const base = ring(hw, hd, 0.0011)
  const n = base.length
  lay(base, 0)
  lay(ring(hw - 0.0002, hd - 0.0002, 0.0012), 0.0012)                                    // a short straight foot
  lay(ring(tw + 0.0007, td + 0.0007, 0.0024), (x, z) => topY(x, z) - 0.0008, zc)        // the shoulder
  lay(ring(tw, td, 0.0022), topY, zc)                                                   // the top's edge
  lay(ring(tw * 0.55, td * 0.55, 0.0016), topY, zc)                                     // inside the top, so the dish is a curve
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n) }
  p.push(0, topY(0, zc), zc)
  for (let i = 0; i < n; i++) idx.push(5 * n, 4 * n + (i + 1) % n, 4 * n + i)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

function roundRect(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2)
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI)
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return s
}
/** A flat slab with round corners and a softened edge, lying on y = 0. `hole`: a shape cut out of it. */
function slab(w, d, h, r, soft = 0.002, hole = null) {
  const s = roundRect(w, d, r)
  if (hole) s.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(s, { depth: h - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 3, curveSegments: 10 })
  g.rotateX(-Math.PI / 2); g.translate(0, soft, 0)
  return g
}
/** The same slab standing up, its face toward +z, its middle at the origin. */
function panel(w, h, thick, r, soft) { const g = slab(w, h, thick, r, soft); g.rotateX(Math.PI / 2); g.translate(0, 0, -thick); return g }
/** Something turned on a lathe: [radius, height] pairs from the bottom up. */
const turned = (profile, seg = 28) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg)

let _matArt = null, _idle = null, _fabric = null
/** The desk mat: deep navy, the Earth, a few stars, a small lander drawn in white line. */
function matTexture() {
  if (_matArt) return _matArt
  return (_matArt = canvasTexture(1024, 456, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, '#1b2c58'); g.addColorStop(1, '#14224a')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(232, 240, 255, ${0.25 + rnd() * 0.65})`; const r = 0.8 + rnd() * 1.7; x.beginPath(); x.arc(rnd() * w, rnd() * h, r, 0, 7); x.fill() }
    // the Earth, low on the left: sea, a few landmasses, a thin ring of air
    const ex = 92, ey = 340, er = 156
    x.save(); x.beginPath(); x.arc(ex, ey, er, 0, 7); x.clip()
    x.fillStyle = '#42a0d4'; x.fillRect(ex - er, ey - er, er * 2, er * 2)
    x.fillStyle = '#93d8c4'
    for (const [dx, dy, rx, ry, a] of [[-60, -60, 62, 34, 0.5], [40, -20, 48, 60, -0.3], [-20, 60, 70, 30, 0.2], [95, 70, 40, 24, 0.9], [-110, 20, 30, 44, 0.1]]) { x.beginPath(); x.ellipse(ex + dx, ey + dy, rx, ry, a, 0, 7); x.fill() }
    x.restore()
    x.strokeStyle = 'rgba(190, 230, 255, 0.6)'; x.lineWidth = 5; x.beginPath(); x.arc(ex, ey, er + 6, 0, 7); x.stroke()
    // an orbit across the mat, and a little lander riding it
    x.strokeStyle = 'rgba(232, 240, 255, 0.55)'; x.lineWidth = 2.5; x.setLineDash([3, 13]); x.beginPath(); x.ellipse(ex + 330, ey - 10, 520, 256, -0.12, 3.75, 5.9); x.stroke(); x.setLineDash([])
    x.save(); x.translate(912, 112); x.rotate(-0.2); x.scale(0.78, 0.78)
    x.fillStyle = '#f4f1e8'; x.strokeStyle = '#14224a'; x.lineWidth = 5; x.lineJoin = 'round'
    const box = (bx, by, bw, bh) => { x.beginPath(); x.rect(bx, by, bw, bh); x.fill(); x.stroke() }
    box(-48, -34, 96, 60); box(-30, -62, 60, 28)
    x.beginPath(); x.moveTo(-48, 26); x.lineTo(-78, 64); x.moveTo(48, 26); x.lineTo(78, 64); x.moveTo(-92, 64); x.lineTo(-64, 64); x.moveTo(64, 64); x.lineTo(92, 64); x.strokeStyle = '#f4f1e8'; x.lineWidth = 6; x.stroke()
    x.fillStyle = '#5ec6d8'; x.strokeStyle = '#14224a'; x.lineWidth = 4; x.beginPath(); x.arc(0, -6, 15, 0, 7); x.fill(); x.stroke()
    x.restore()
    // its stitched edge
    x.strokeStyle = 'rgba(150, 178, 226, 0.6)'; x.lineWidth = 3; x.setLineDash([9, 7]); x.strokeRect(9, 9, w - 18, h - 18)
  }))
}
/** The monitor while nobody is at it: the test, waiting. */
function idleTexture() {
  if (_idle) return _idle
  return (_idle = canvasTexture(512, 288, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#16203f'); g.addColorStop(1, '#0c1227')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.fillStyle = '#fbbf24'; x.font = '600 34px ui-monospace, Consolas, monospace'; x.fillText('30', 44, 84)
    let seed = 4
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let row = 0; row < 3; row++) {
      let px = 44
      while (px < w - 80) { const ww = 22 + rnd() * 54; x.fillStyle = row === 0 && px < 190 ? 'rgba(244, 241, 232, 0.92)' : 'rgba(170, 184, 220, 0.38)'; x.fillRect(px, 118 + row * 40, ww, 13); px += ww + 16 }
    }
    x.fillStyle = '#fbbf24'; x.fillRect(196, 112, 3, 25)
  }))
}
/** A woven cloth, pale so the material's colour sets the tone: the chair's seat and back. */
function fabricTexture() {
  if (_fabric) return _fabric
  _fabric = canvasTexture(64, 64, (x, w, h) => {
    x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(0, 0, 0, 0.09)'; x.fillRect(i, 0, 1.4, h); x.fillStyle = 'rgba(0, 0, 0, 0.07)'; x.fillRect(0, i + 2, w, 1.2) }
  })
  _fabric.wrapS = _fabric.wrapT = THREE.RepeatWrapping; _fabric.repeat.set(26, 26)
  return _fabric
}

/** A tapered leg from `top` to `foot`, with a brass shoe: returns [the wood, the brass]. */
function leg(top, foot, r0, r1, shoe = 0.07) {
  const d = foot.clone().sub(top), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.clone().normalize())
  const rAt = (t) => r0 + (r1 - r0) * t, k = 1 - shoe / len
  const wood = new THREE.CylinderGeometry(r0, rAt(k), len * k, 14), brass = new THREE.CylinderGeometry(rAt(k) + 0.0012, r1 + 0.0012, shoe, 14)
  wood.translate(0, -len * k / 2, 0); brass.translate(0, -len * k - shoe / 2, 0)
  for (const g of [wood, brass]) { g.applyQuaternion(q); g.translate(top.x, top.y, top.z) }
  return [wood, brass]
}

/**
 * The mouse: one closed shell, drawn as a mouse is in plan (a soft oblong, a little narrower at the front),
 * low over the buttons and humped under the palm, with the seam between its two buttons and the line
 * where they end drawn into its colour.
 */
function mouseGeometry() {
  const N = 34, L = 0.058, WD = 0.031, HM = 0.037
  const pos = [], col = [], idx = [], body = new THREE.Color('#646876'), seam = new THREE.Color('#16171c'), side = new THREE.Color('#7d8291')   // (graphite, not black: black is lost on the navy mat)
  for (let i = 0; i <= N; i++) {
    const t = i / N * 2 - 1                                      // -1 at the front (toward the monitor), 1 under the wrist
    for (let j = 0; j <= N; j++) {
      const sx = j / N * 2 - 1
      const rim = Math.min(1, Math.pow(Math.pow(Math.abs(sx), 5) + Math.pow(Math.abs(t), 5), 0.2))
      // a square grid drawn in to a soft oblong
      const x = sx * Math.sqrt(1 - t * t * 0.42), z = t * Math.sqrt(1 - sx * sx * 0.42)
      const wide = WD * (0.9 + 0.1 * Math.cos((z - 0.25) * 1.6)), high = HM * (0.62 + 0.38 * Math.cos((z - 0.3) * 1.75))
      const y = high * Math.pow(Math.max(0, 1 - Math.pow(rim, 3.2)), 0.42)
      pos.push(x * wide, y, z * L)
      const top = rim < 0.8
      const c = (Math.abs(sx) < 0.045 && t < -0.12 && top) || (Math.abs(t + 0.1 - sx * sx * 0.1) < 0.035 && rim < 0.93) ? seam : (rim > 0.86 ? side : body)
      col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = i * (N + 1) + j, q = p + N + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** One leaf: a long blade that arches over, folded a little along its rib. */
function leafGeometry(len, wide, arch) {
  const N = 7, pos = [], idx = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = wide * Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - t * 0.25), y = t * len * Math.cos(t * arch), out = t * len * Math.sin(t * arch)
    pos.push(-w, y + w * 0.35, out, 0, y, out, w, y + w * 0.35, out)
  }
  for (let i = 0; i < N; i++) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

export class Desk {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'meadow:desk'
    this.frame = this.group
    /** Everything that stands on the ground: main.js settles this onto it (`feet`). */
    this.body = new THREE.Group()
    this.group.add(this.body)
    this.feet = [...LEGS]
    const env = reflection()
    const add = (geo, material, x = 0, y = 0, z = 0, parent = this.body) => {
      const o = new THREE.Mesh(geo, material)
      o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true
      parent.add(o)
      return o
    }
    const V = (x, y, z) => new THREE.Vector3(x, y, z)

    // ── the desk ──
    const wood = grain().clone()
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(1.05, 3.2); wood.needsUpdate = true
    const oak = mat('#d2a36a', { rough: 0.6, map: wood }), walnut = mat('#6b482a', { rough: 0.68 }), brass = mat('#d9ab52', { rough: 0.32, metal: 0.92, env })
    add(slab(DESK_W, DESK_D, 0.034, 0.05, 0.009), oak, 0, TOP - 0.034, 0)
    add(slab(DESK_W - 0.2, DESK_D - 0.14, 0.085, 0.012, 0.004), walnut, 0, TOP - 0.118, 0)                  // the case under the top
    // one shallow drawer in its front, with a brass pull
    add(panel(0.56, 0.062, 0.012, 0.006, 0.003), oak, 0, TOP - 0.077, DESK_D / 2 - 0.07 + 0.012)
    const pull = add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.11, 12), brass, 0, TOP - 0.077, DESK_D / 2 - 0.07 + 0.032)
    pull.rotation.z = Math.PI / 2
    for (const sx of [-1, 1]) { const post = add(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 10), brass, sx * 0.045, TOP - 0.077, DESK_D / 2 - 0.07 + 0.022); post.rotation.x = Math.PI / 2 }
    for (const [fx, fz] of LEGS) {
      const [w, b] = leg(V(fx * 0.9, TOP - 0.11, fz * 0.86), V(fx, 0, fz), 0.027, 0.014)
      add(w, walnut); add(b, brass)
    }
    add(new THREE.BoxGeometry(1.105, 0.03, 0.018), walnut, 0, 0.3, -0.2355)                                    // a rail between the back legs

    // ── the desk mat ──
    add(slab(0.9, 0.4, 0.003, 0.012, 0.001), mat('#16254c', { rough: 0.95 }), 0.03, TOP, 0.105).castShadow = false
    const art = add(new THREE.PlaneGeometry(0.896, 0.396), mat('#ffffff', { rough: 0.95, map: matTexture() }), 0.03, TOP + 0.0032, 0.105)
    art.rotation.x = -Math.PI / 2; art.castShadow = false
    const onMat = TOP + 0.0034

    // ── the monitor: a round foot, a slim neck, a 27 inch panel leaning back, a light bar along its top ──
    const graphite = mat('#1c1f26', { rough: 0.5, metal: 0.35, env }), satin = mat('#2b3038', { rough: 0.4, metal: 0.55, env })
    add(turned([[0, 0], [0.112, 0], [0.114, 0.003], [0.11, 0.0075], [0.03, 0.011], [0, 0.011]], 44), satin, 0, TOP, SCREEN.z - 0.05)
    const neckTop = V(0, SCREEN.y - 0.03, SCREEN.z - 0.035), neckFoot = V(0, TOP + 0.008, SCREEN.z - 0.06)
    const neck = add(new THREE.CylinderGeometry(0.015, 0.017, neckTop.distanceTo(neckFoot), 18), satin)
    neck.position.copy(neckTop).add(neckFoot).multiplyScalar(0.5)
    neck.quaternion.setFromUnitVectors(V(0, 1, 0), neckTop.clone().sub(neckFoot).normalize())
    const tidy = add(new THREE.TorusGeometry(0.024, 0.0038, 8, 22), graphite, 0, TOP + 0.1, SCREEN.z - 0.07)   // the ring the cables run through
    tidy.rotation.x = Math.PI / 2
    const head = new THREE.Group()
    head.position.set(0, SCREEN.y, SCREEN.z); head.rotation.x = -SCREEN.tilt
    this.body.add(head)
    add(panel(SCREEN.w + 0.012, SCREEN.h + 0.024, 0.011, 0.006, 0.003), graphite, 0, -0.006, 0, head)        // thin at the sides and top, a chin below
    add(panel(0.38, 0.21, 0.02, 0.04, 0.008), graphite, 0, -0.01, -0.011, head)
    add(new THREE.BoxGeometry(0.075, 0.06, 0.03), satin, 0, -0.03, -0.04, head)                              // where the neck holds it
    this.screenMat = new THREE.MeshStandardMaterial({ color: '#05070d', roughness: 0.25, emissive: '#ffffff', emissiveMap: idleTexture(), emissiveIntensity: 0.9 })
    this.screen = add(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), this.screenMat, 0, 0, 0.0006, head)
    this.screen.castShadow = false
    const lamp = mat('#ffe7bd', { emissive: '#ffd89a', intensity: 1.5, rough: 0.5 })
    add(new THREE.SphereGeometry(0.0022, 8, 6), lamp, SCREEN.w / 2 - 0.02, -SCREEN.h / 2 - 0.0085, 0.001, head).castShadow = false     // its power light
    // the light bar: a black tube across the top, hooked over the back, lit along its underside
    const bar = add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.46, 16), graphite, 0, SCREEN.h / 2 + 0.019, 0.016, head)
    bar.rotation.z = Math.PI / 2
    add(new THREE.BoxGeometry(0.44, 0.003, 0.009), lamp, 0, SCREEN.h / 2 + 0.0095, 0.02, head).castShadow = false
    add(new THREE.BoxGeometry(0.05, 0.016, 0.03), graphite, 0, SCREEN.h / 2 + 0.014, 0.002, head)
    add(new THREE.BoxGeometry(0.034, 0.05, 0.03), graphite, 0, SCREEN.h / 2 - 0.012, -0.03, head)

    // ── the mouse ──
    const mouse = new THREE.Group()
    mouse.position.set(0.31, onMat, 0.14); mouse.rotation.y = 0.14
    this.body.add(mouse)
    add(mouseGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 0, 0, 0, mouse)
    const wheel = add(new THREE.CylinderGeometry(0.0068, 0.0068, 0.0056, 16), mat('#5a5e68', { rough: 0.85 }), 0, 0.0188, -0.031, mouse)
    wheel.rotation.z = Math.PI / 2

    // ── the keyboard ──
    const kb = new THREE.Group()
    kb.position.set(KB_AT.x, onMat, KB_AT.z); kb.rotation.x = KB_TILT
    this.body.add(kb)
    this.keyboard = kb
    const blue = mat('#86b9ee', { rough: 0.36, metal: 0.62, env })
    const well = roundRect(16 * U + 0.0016, 5 * U + 0.0016, 0.002)
    add(slab(KB_W, KB_D, PLATE - 0.0052, 0.012, 0.003), blue, 0, 0, -KB_D / 2, kb)                           // the bottom half of the case
    add(slab(KB_W - 0.0014, KB_D - 0.0014, 0.0012, 0.0115, 0.0004), mat('#3d5f86', { rough: 0.5, metal: 0.5 }), 0, PLATE - 0.0054, -KB_D / 2, kb).castShadow = false   // the seam between the halves
    add(slab(KB_W, KB_D, RIM - PLATE + 0.0042, 0.012, 0.0022, well), blue, 0, PLATE - 0.0042, -KB_D / 2, kb) // the top half, open over the keys
    const plate = add(new THREE.PlaneGeometry(16 * U + 0.002, 5 * U + 0.002), mat('#1f232b', { rough: 0.8 }), 0, PLATE + 0.0002, -KB_D / 2, kb)
    plate.rotation.x = -Math.PI / 2; plate.castShadow = false
    // at the back: a mirror-polished weight, and the port the cable goes into
    add(new THREE.BoxGeometry(0.2, 0.0085, 0.0016), mat('#f1d9a0', { rough: 0.12, metal: 1, env }), 0.02, 0.0085, -KB_D - 0.0003, kb).castShadow = false
    add(new THREE.BoxGeometry(0.0125, 0.0058, 0.002), mat('#0d0f13', { rough: 0.6 }), -0.09, 0.0125, -KB_D - 0.0004, kb).castShadow = false

    // the caps: one mesh, each vertex knowing which key it is part of
    this.index = new Map()
    const geos = []
    const frontRow = -(KB_D - 5 * U) / 2
    let knobAt = null
    ROWS.forEach((keys, row) => {
      let xu = 0
      for (const [code, wu] of keys) {
        const x = (xu + wu / 2 - 8) * U, z = frontRow - (4.5 - row) * U
        xu += wu
        if (!code) { knobAt = [x, z]; continue }
        const k = this.index.size
        this.index.set(code, k)
        const g = capGeometry(wu, row)
        g.translate(x, CAP_Y, z)
        const n = g.attributes.position.count, col = new Float32Array(n * 3), key = new Float32Array(n).fill(k)
        // the fade runs across the whole board, so a wide cap is a little bluer at its right end
        for (let i = 0; i < n; i++) { fade((g.attributes.position.getX(i) / U + 8) / 16, _c); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aKey', new THREE.BufferAttribute(key, 1))
        geos.push(g)
      }
    })
    this.down = new Float32Array(DESK_KEYS)          // how far down each cap is, 0 to 1
    this.held = new Float32Array(DESK_KEYS)          // seconds each is still held for (Infinity: until its key comes up)
    this._moving = false
    const press = { value: this.down }
    const capMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, envMap: env, envMapIntensity: 0.25 })
    capMat.onBeforeCompile = (shader) => {
      shader.uniforms.uPress = press
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aKey;\nuniform float uPress[${DESK_KEYS}];`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.y -= uPress[int(aKey + 0.5)] * ${TRAVEL.toFixed(5)};`)
        // a key that is down sits in its neighbours' shade: without that it cannot be told from above
        .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb *= 1.0 - 0.3 * uPress[int(aKey + 0.5)];`)
    }
    capMat.customProgramCacheKey = () => 'desk-caps'
    this.caps = add(mergeGeometries(geos), capMat, 0, 0, 0, kb)
    this.caps.castShadow = false                     // (they stand in the case's own shadow; their real one would not follow a pressed key)
    for (const g of geos) g.dispose()

    // the knob, knurled, where the last key of the top row would be
    if (knobAt) {
      const steel = mat('#e3e9f0', { rough: 0.28, metal: 0.9, env })
      add(turned([[0, 0], [0.0084, 0], [0.0084, 0.0105], [0.0076, 0.0126], [0.0052, 0.013], [0, 0.0124]], 24), steel, knobAt[0], CAP_Y, knobAt[1], kb)
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2, rib = add(new THREE.BoxGeometry(0.0006, 0.0092, 0.0011), steel, knobAt[0] + Math.cos(a) * 0.0084, CAP_Y + 0.0056, knobAt[1] + Math.sin(a) * 0.0084, kb)
        rib.rotation.y = -a; rib.castShadow = false
      }
    }

    // its cable: out of the back of the case, a coil, and away behind the monitor
    const backY = onMat + Math.sin(KB_TILT) * KB_D + 0.011, backZ = KB_AT.z - Math.cos(KB_TILT) * KB_D
    const px = KB_AT.x - 0.09
    const lead = [V(px, backY, backZ + 0.002), V(px, backY, backZ - 0.022), V(px - 0.012, onMat + 0.012, backZ - 0.05), V(px - 0.04, onMat + 0.0085, backZ - 0.066)]
    const coil = []
    const c0 = V(px - 0.06, onMat + 0.0085, backZ - 0.074), c1 = V(px - 0.2, onMat + 0.0085, backZ - 0.112), dir = c1.clone().sub(c0), side = V(-dir.z, 0, dir.x).normalize()
    for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * Math.PI * 2 * 16; coil.push(c0.clone().addScaledVector(dir, t).addScaledVector(side, Math.cos(a) * 0.0062).add(V(0, Math.sin(a) * 0.0062, 0))) }
    const tail = [V(px - 0.24, TOP + 0.007, backZ - 0.13), V(px - 0.3, TOP + 0.005, SCREEN.z - 0.02), V(px - 0.2, TOP + 0.005, SCREEN.z - 0.1), V(-0.03, TOP + 0.02, SCREEN.z - 0.075), V(-0.012, TOP + 0.1, SCREEN.z - 0.072)]
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...lead, ...coil, ...tail], false, 'centripetal'), 460, 0.0021, 5), mat('#eaeff5', { rough: 0.6 })).castShadow = false
    add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.014, 10), mat('#cfd6de', { rough: 0.3, metal: 0.9, env }), px, backY, backZ - 0.006).rotation.x = Math.PI / 2   // the plug's metal sleeve

    // ── a plant at the back left: a turned clay pot, a dozen arching leaves ──
    const pot = V(-0.53, TOP, -0.19)
    add(turned([[0, 0], [0.036, 0], [0.047, 0.07], [0.051, 0.072], [0.051, 0.084], [0.045, 0.084], [0.043, 0.074], [0, 0.074]], 26), mat('#c8724a', { rough: 0.85, side: THREE.DoubleSide }), pot.x, pot.y, pot.z)
    add(turned([[0, 0.003], [0.058, 0.003], [0.06, 0.008], [0.05, 0.008], [0.048, 0.004], [0, 0.004]], 26), mat('#b9643f', { rough: 0.85 }), pot.x, pot.y - 0.003, pot.z)
    const leaves = []
    for (let i = 0; i < 13; i++) {
      const t = i / 13, inner = i % 3 === 0, g = leafGeometry(inner ? 0.2 : 0.15 + (i % 4) * 0.012, inner ? 0.02 : 0.024, inner ? 0.75 : 1.25 + (i % 5) * 0.09)
      g.rotateY(t * Math.PI * 2 + (i % 2) * 0.4); g.translate(pot.x, pot.y + 0.07, pot.z)
      const col = new Float32Array(g.attributes.position.count * 3)
      _c.set(inner ? '#58a05a' : i % 2 ? '#3f8a4c' : '#4b9655')
      for (let k = 0; k < col.length; k += 3) { col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      leaves.push(g.toNonIndexed())
    }
    add(mergeGeometries(leaves), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }))
    for (const g of leaves) g.dispose()

    // ── a mug on a cork coaster, at the back right ──
    const mug = V(0.52, TOP, -0.13), cream = mat('#f3ead9', { rough: 0.35, side: THREE.DoubleSide })
    add(new THREE.CylinderGeometry(0.052, 0.052, 0.005, 28), mat('#c49a6c', { rough: 0.95 }), mug.x, mug.y + 0.0025, mug.z)
    add(turned([[0, 0.002], [0.034, 0.002], [0.038, 0.006], [0.04, 0.085], [0.0375, 0.085], [0.0355, 0.012], [0, 0.012]], 30), cream, mug.x, mug.y + 0.005, mug.z)
    add(new THREE.CircleGeometry(0.0368, 26), mat('#4a2c19', { rough: 0.3 }), mug.x, mug.y + 0.078, mug.z).rotation.x = -Math.PI / 2
    const handle = add(new THREE.TorusGeometry(0.024, 0.0052, 10, 20, Math.PI * 1.15), cream, mug.x + 0.04, mug.y + 0.05, mug.z)
    handle.rotation.z = -Math.PI * 0.575

    // ── the chair, pushed back from the desk and turned a little, as he left it ──
    const chair = this.chair = new THREE.Group()
    chair.position.set(CHAIR_AT.x, 0, CHAIR_AT.z); chair.rotation.y = CHAIR_AT.turn
    this.body.add(chair)
    const cloth = mat('#2d7384', { rough: 0.92, map: fabricTexture() })
    add(slab(0.45, 0.43, 0.05, 0.07, 0.016), cloth, 0, 0.43, 0, chair)
    add(slab(0.4, 0.38, 0.02, 0.05, 0.004), walnut, 0, 0.412, 0, chair)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const [w, b] = leg(V(sx * 0.16, 0.415, sz * 0.15), V(sx * 0.215, 0, sz * 0.2), 0.02, 0.011, 0.05)
      add(w, walnut, 0, 0, 0, chair); add(b, brass, 0, 0, 0, chair)
    }
    // its back: two posts leaning away, and a padded rest curved round the sitter
    for (const sx of [-1, 1]) { const [w] = leg(V(sx * 0.165, 0.43, 0.17), V(sx * 0.175, 0.82, 0.235), 0.014, 0.011, 0.001); add(w, walnut, 0, 0, 0, chair) }
    const arc = new THREE.Shape(), R = 0.42, T = 0.032, A = 0.46
    arc.absarc(0, 0, R + T, Math.PI / 2 - A, Math.PI / 2 + A); arc.absarc(0, 0, R, Math.PI / 2 + A, Math.PI / 2 - A, true)
    const rest = new THREE.ExtrudeGeometry(arc, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 3, curveSegments: 16 })
    rest.rotateX(Math.PI / 2); rest.translate(0, 0.82, -R + 0.2)       // laid flat, the arc's bulge is toward +z: behind the sitter
    add(rest, cloth, 0, 0, 0, chair)

    // the parts that never move, folded into one mesh per material
    for (const g of [head, kb, chair, mouse]) bake(g, [this.screen, this.caps])
    bake(this.body)

    this._corners = [V(), V(), V(), V()]
  }

  get size() { return { w: DESK_W, d: DESK_D, top: TOP } }
  /** Where the chair stands, in the desk's own space, and how much room it takes (he walks round it). */
  get chairAt() { return { x: CHAIR_AT.x, z: CHAIR_AT.z, r: 0.3 } }

  /**
   * Where the camera stands and looks, in the desk's own space.
   *   keys:  from the chair, the monitor above and the keyboard below
   *   read:  square on to the monitor, as near as fits it (`aspect`: the picture's width over its height)
   *   whole: the whole desk from a few steps back (a phone, which types on its own keyboard)
   */
  view(kind, aspect = 1.8, out = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 }) {
    if (kind === 'read') {
      const fov = 30, t = Math.tan(fov * Math.PI / 360), fill = 0.86
      const d = Math.max(SCREEN.h / (2 * t * fill), SCREEN.w / (2 * t * aspect * fill))
      out.look.set(0, SCREEN.y, SCREEN.z)
      out.pos.set(0, Math.sin(SCREEN.tilt), Math.cos(SCREEN.tilt)).multiplyScalar(d).add(out.look)
      out.fov = fov
    } else if (kind === 'whole') {
      out.pos.set(0.1, 1.42, 1.9 / Math.min(1, aspect * 1.3)); out.look.set(0, 0.84, -0.05); out.fov = 36
    } else {
      out.pos.set(KB_AT.x * 0.5, 1.2, 0.66); out.look.set(KB_AT.x * 0.5, 0.92, -0.04); out.fov = 50
    }
    return out
  }

  /** The screen's four corners in the world: top left, top right, bottom right, bottom left. */
  screenCorners() {
    const w = SCREEN.w / 2, h = SCREEN.h / 2, c = this._corners
    this.screen.updateWorldMatrix(true, false)
    c[0].set(-w, h, 0); c[1].set(w, h, 0); c[2].set(w, -h, 0); c[3].set(-w, -h, 0)
    for (const p of c) p.applyMatrix4(this.screen.matrixWorld)
    return c
  }

  /** While someone is at the desk the page draws the test over the screen: the screen itself goes plain. */
  setScreen(live) {
    // (a plain dark picture, not no picture: taking the map away would build the screen's shader again, a long frame)
    this._plain ??= canvasTexture(4, 4, (x, w, h) => { x.fillStyle = '#0c1227'; x.fillRect(0, 0, w, h) })
    this.screenMat.emissiveMap = live ? this._plain : idleTexture()
  }

  /** A key goes down or comes up. `code`: KeyboardEvent.code. @returns {boolean} whether the board has that key */
  press(code, down = true) {
    const k = this.index.get(code) ?? this.index.get(STAND_IN[code])
    if (k === undefined) return false
    this.held[k] = down ? Infinity : 0
    this._moving = true
    return true
  }
  /** A key pressed and let go by itself (a phone's keyboard says only that a letter came). */
  tap(code, secs = 0.09) {
    const k = this.index.get(code)
    if (k === undefined) return
    this.held[k] = secs; this._moving = true
  }
  releaseAll() { this.held.fill(0); this._moving = true }

  update(dt) {
    if (!this._moving) return
    let moving = false
    for (let k = 0; k < this.index.size; k++) {
      if (this.held[k] > 0 && this.held[k] !== Infinity) this.held[k] = Math.max(0, this.held[k] - dt)
      const to = this.held[k] > 0 ? 1 : 0, d = this.down[k]
      if (d === to) { moving = moving || (to === 1 && this.held[k] !== Infinity); continue }
      // down fast, as a finger does; back up on the spring, a little slower
      const next = d + (to - d) * Math.min(1, dt * (to ? 46 : 26))
      this.down[k] = Math.abs(next - to) < 0.02 ? to : next
      moving = true
    }
    this._moving = moving
  }
}
