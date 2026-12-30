// What Eric keeps on the Typing Desk (he asked for them on 30 Dec 2026): his photos in frames, his small
// cactus in its highland cow pot, and a bottle of water. Each maker returns a group that stands on y = 0
// with its front to +z, built in the world's units like the desk itself (a frame is a hand tall).
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, grain, mat, reflection } from './propKit.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mesh = (geo, material, shadow = true) => { const o = new THREE.Mesh(geo, material); o.castShadow = shadow; o.receiveShadow = shadow; return o }

/** Several shapes as one: each keeps its own normals (and colours, if all have them); nothing else is kept. */
function join(list) {
  const flat = list.map(g => { const f = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(f.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') f.deleteAttribute(k); return f })
  if (!flat.every(f => f.attributes.color)) for (const f of flat) f.deleteAttribute('color')
  return mergeGeometries(flat)
}
function rect(w, h, r = 0) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2
  if (!r) { s.moveTo(x, y); s.lineTo(x + w, y); s.lineTo(x + w, y + h); s.lineTo(x, y + h); s.closePath(); return s }
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return s
}
/** A flat plate W by H with a window w by h cut in it, standing up: its back at z = 0, its face at z = deep. */
function plate(W, H, r, w, h, deep, soft) {
  const s = rect(W, H, r), hole = new THREE.Path()
  hole.moveTo(-w / 2, -h / 2); hole.lineTo(-w / 2, h / 2); hole.lineTo(w / 2, h / 2); hole.lineTo(w / 2, -h / 2); hole.closePath()
  s.holes.push(hole)
  const g = new THREE.ExtrudeGeometry(s, { depth: deep - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 6 })
  g.translate(0, 0, soft)
  return g
}
/** A flat board from `a` to `b`, `w0` wide at a and `w1` at b, its width along x. */
function board(a, b, w0, w1, thick) {
  const long = a.distanceTo(b), g = new THREE.BoxGeometry(1, long, thick, 1, 1, 1), p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) > 0 ? w0 : w1))
  const dir = a.clone().sub(b).normalize()
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  g.computeVertexNormals()
  return g
}

const FRAMES = {
  // a deep walnut moulding with a thin gilt slip inside it and a wide cream mount
  walnut: { wood: '#5a3920', rough: 0.5, grain: true, mould: 0.017, deep: 0.019, slip: '#d6ac58', mount: 0.02, card: '#f3eee2', round: 0.0025 },
  // pale oak, narrow, a thin mount
  oak: { wood: '#cfa069', rough: 0.6, grain: true, mould: 0.012, deep: 0.016, slip: null, mount: 0.013, card: '#f6f2e9', round: 0.002 },
  // white lacquer with soft corners, the picture right up to it
  white: { wood: '#f1efe9', rough: 0.35, grain: false, mould: 0.014, deep: 0.015, slip: null, mount: 0.007, card: '#ffffff', round: 0.005 },
}
let _paper = null
const paper = () => _paper || (_paper = canvasTexture(4, 4, (x, w, h) => { x.fillStyle = '#d9d2c4'; x.fillRect(0, 0, w, h) }))
const _loader = new THREE.TextureLoader()

/**
 * A photo in a standing frame. `w`, `h`: the picture's own size; `url`: the picture (it shows as blank card until
 * it has come); `style`: one of FRAMES; `lean`: how far it leans back.
 */
export function photoFrame({ w, h, url, style = 'walnut', lean = 0.2 }) {
  const f = FRAMES[style], env = reflection(), group = new THREE.Group(), tilt = new THREE.Group()
  group.name = 'desk:photo'
  const sightW = w + f.mount * 2, sightH = h + f.mount * 2, W = sightW + f.mould * 2 - 0.004, H = sightH + f.mould * 2 - 0.004
  const wood = f.grain ? grain().clone() : null
  if (wood) { wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(9, 9); wood.needsUpdate = true }
  const moulding = mat(f.wood, { rough: f.rough, map: wood, env })
  moulding.envMapIntensity = f.grain ? 0.25 : 0.5
  const parts = [plate(W, H, f.round, sightW - 0.004, sightH - 0.004, f.deep, 0.0022)]
  // the moulding steps down toward the picture: a second, lower lip inside the first
  const lip = plate(sightW + 0.002, sightH + 0.002, 0, sightW - 0.009, sightH - 0.009, f.deep * 0.62, 0.0012)
  if (f.slip) { const slip = mesh(lip, mat(f.slip, { rough: 0.3, metal: 0.9, env }), false); tilt.add(slip) } else parts.push(lip)
  tilt.add(mesh(join(parts), moulding))
  // the mount: card with a window, its cut edge a hair of white
  const card = mat(f.card, { rough: 0.92 })
  const mount = plate(sightW, sightH, 0, w, h, 0.0016, 0.0005); mount.translate(0, 0, 0.0052)
  tilt.add(mesh(mount, card, false))
  // the picture
  // (it gives a little light of its own, so the faces in it are not lost when the sun is behind the frame)
  const picture = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, map: paper(), emissive: '#ffffff', emissiveMap: paper(), emissiveIntensity: 0.32 })
  const photo = mesh(new THREE.PlaneGeometry(w + 0.002, h + 0.002), picture, false); photo.position.z = 0.0054
  tilt.add(photo)
  _loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; picture.map = picture.emissiveMap = t; picture.needsUpdate = true })
  // the glass over it: only its shine shows
  const glass = mesh(new THREE.PlaneGeometry(sightW - 0.004, sightH - 0.004), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.04, metalness: 1, envMap: env, envMapIntensity: 1.1, transparent: true, opacity: 0.07, depthWrite: false }), false)
  glass.position.z = 0.0078
  tilt.add(glass)
  // its back, and the strut it stands on
  const dark = mat('#2a2622', { rough: 0.85 })
  const back = new THREE.BoxGeometry(W - 0.006, H - 0.006, 0.004); back.translate(0, 0, 0.001)
  tilt.add(mesh(back, dark))
  for (const o of tilt.children) o.position.y += H / 2
  tilt.rotation.x = -lean
  group.add(tilt)
  const hinge = V(0, H * 0.72, -0.001).applyAxisAngle(V(1, 0, 0), -lean), foot = V(0, 0.0015, hinge.z - H * 0.34)
  group.add(mesh(board(hinge, foot, 0.034, 0.024, 0.003), dark))
  group.userData.picture = picture
  return group
}

/** A plain bottle of water: clear, a white cap, two thirds full. */
export function waterBottle() {
  const group = new THREE.Group(), env = reflection()
  group.name = 'desk:water'
  const R = 0.033, T = 0.215
  const wall = [[0, 0.004], [R * 0.72, 0.0015], [R * 0.95, 0.004], [R, 0.012], [R, 0.05], [R * 0.955, 0.058], [R, 0.066], [R, 0.128], [R * 0.955, 0.136], [R, 0.144], [R * 0.985, 0.156],
    [R * 0.84, 0.172], [R * 0.6, 0.184], [R * 0.47, 0.19], [R * 0.45, 0.2], [R * 0.45, T - 0.012]].map(([r, y]) => new THREE.Vector2(r, y))
  const shape = new THREE.LatheGeometry(wall, 40)
  // the far wall first, then the water, then the near wall and its shine
  const far = mesh(shape, new THREE.MeshStandardMaterial({ color: '#cfeaf8', roughness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.BackSide }), false)
  far.renderOrder = 3
  const inside = [[0, 0.006], [R * 0.9, 0.007], [R * 0.93, 0.014], [R * 0.93, 0.05], [R * 0.885, 0.058], [R * 0.93, 0.066], [R * 0.93, 0.128], [R * 0.885, 0.136], [R * 0.93, 0.142], [0, 0.142]].map(([r, y]) => new THREE.Vector2(r, y))
  const water = mesh(new THREE.LatheGeometry(inside, 40), new THREE.MeshStandardMaterial({ color: '#a8dcfb', emissive: '#3f9fd8', emissiveIntensity: 0.22, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }), false)
  water.renderOrder = 4
  const near = mesh(shape, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false }), false)
  near.renderOrder = 5
  // the cap: ribbed round its side, a ring below it
  const cap = new THREE.CylinderGeometry(R * 0.56, R * 0.58, 0.017, 26, 1), p = cap.attributes.position
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.035 * Math.cos(a * 26); if (Math.abs(p.getY(i)) < 0.0086 && Math.hypot(p.getX(i), p.getZ(i)) > 0.001) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } }
  cap.translate(0, T - 0.0085, 0)
  const ring = new THREE.TorusGeometry(R * 0.53, 0.0014, 8, 26); ring.rotateX(Math.PI / 2); ring.translate(0, T - 0.021, 0)
  const top = mesh(join([cap, ring]), mat('#f6f7f8', { rough: 0.45 }))
  // what it stands in: a soft shadow would be lost under glass, so a hint of its foot
  const shade = mesh(new THREE.CylinderGeometry(R * 0.94, R * 0.94, 0.0006, 30), new THREE.MeshStandardMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false }), false)
  shade.position.y = 0.0006; shade.renderOrder = 2
  // the light down its side: one long streak and a short one, as on any bottle in a drawing
  const streaks = []
  for (const [a, y0, y1, wide] of [[-0.75, 0.016, 0.05, 0.3], [-0.75, 0.146, 0.16, 0.3], [-0.34, 0.02, 0.046, 0.1], [0.7, 0.018, 0.04, 0.14]]) {
    const g = new THREE.CylinderGeometry(R * 1.012, R * 1.012, y1 - y0, 6, 1, true, a, wide); g.translate(0, (y0 + y1) / 2, 0); streaks.push(g)
  }
  const shine = mesh(join(streaks), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), false)
  shine.renderOrder = 6
  // the water's top: a bright ring where it meets the wall
  const brim = new THREE.TorusGeometry(R * 0.925, 0.0009, 6, 40); brim.rotateX(Math.PI / 2); brim.translate(0, 0.142, 0)
  const line = mesh(brim, new THREE.MeshBasicMaterial({ color: '#e9f7ff', transparent: true, opacity: 0.8, depthWrite: false }), false)
  line.renderOrder = 6
  // its label: a plain blue band with a white wave, no name on it
  const band = new THREE.CylinderGeometry(R * 1.006, R * 1.006, 0.056, 40, 1, true); band.translate(0, 0.097, 0)
  const label = mesh(band, new THREE.MeshStandardMaterial({ roughness: 0.55, map: canvasTexture(256, 64, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3f9ae6'); g.addColorStop(1, '#1f6fc4'); x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(0, h)
    for (let i = 0; i <= w; i += 4) x.lineTo(i, h * 0.7 + Math.sin(i / w * Math.PI * 8) * h * 0.1)
    x.lineTo(w, h); x.fill()
    x.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(w * (0.125 + i * 0.25), h * 0.36, h * 0.13, 0, 6.283); x.fill() }
  }) }))
  group.add(shade, far, water, near, label, shine, line, top)
  return group
}

/**
 * A tube that tapers along a bent line. `radius(t)`, `bump(a, t)` (added to the radius) and `tint(a, t, out)` are
 * asked at every point: `t` runs from its foot to its tip, `a` round it.
 */
function stalk(points, radius, { sides = 10, rings = 20, bump = null, tint = null, cap = 0.12 } = {}) {
  const line = new THREE.CatmullRomCurve3(points), pos = [], col = [], idx = [], c = new THREE.Color()
  const ref = V(0.31, 0.2, 0.93).normalize()
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, p = line.getPoint(t), tan = line.getTangent(t), n = V().crossVectors(ref, tan).normalize(), b = V().crossVectors(tan, n)
    const round = t > 1 - cap ? Math.sqrt(Math.max(0, 1 - ((t - (1 - cap)) / cap) ** 2)) : 1
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, r = (radius(t) + (bump ? bump(a, t) : 0)) * round
      pos.push(p.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, p.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r, p.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r)
      if (tint) { tint(a, t, c); col.push(c.r, c.g, c.b) }
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx); g.computeVertexNormals()
  return g
}

const GLAZE = '#c4551d', GLAZE_DEEP = '#7d2d0c', GLAZE_HIGH = '#df7836'
/**
 * Eric's cactus in its highland cow pot: glazed orange earthenware, a shaggy coat cut into it in locks, a
 * fringe down over the eyes, a broad smooth muzzle and two horns. The cow looks along +x; the pot is open on top.
 */
export function cowPot() {
  const group = new THREE.Group(), env = reflection()
  group.name = 'desk:cowpot'
  const glaze = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMap: env, envMapIntensity: 0.7 })
  const base = new THREE.Color(GLAZE), deep = new THREE.Color(GLAZE_DEEP), high = new THREE.Color(GLAZE_HIGH), c = new THREE.Color()
  // glaze runs thin and pale over a ridge and pools dark in a groove
  const paint = (ridge, out = c) => ridge < 0.5 ? out.copy(deep).lerp(base, ridge * 2) : out.copy(base).lerp(high, (ridge - 0.5) * 0.9)
  const parts = []

  // ── its body: a soft-cornered box, a little fuller at the middle, the coat falling down it in locks ──
  const L = 0.06, D = 0.041, TALL = 0.068, NA = 96, NY = 26, SQ = 3.3
  const lock = (a, t) => 0.5 + 0.5 * Math.sin(a * 30 + 2.1 * Math.sin(t * 6.5 + a * 4) + 0.9 * Math.sin(t * 15 + a * 9))
  {
    const pos = [], col = [], idx = []
    const ringAt = (a, y, grow, fur, shade) => {
      const cs = Math.cos(a), sn = Math.sin(a), x = Math.sign(cs) * Math.abs(cs) ** (2 / SQ) * L, z = Math.sign(sn) * Math.abs(sn) ** (2 / SQ) * D, n = Math.hypot(x / L, z / D) || 1
      pos.push(x * grow + x / L / n * fur, y, z * grow + z / D / n * fur)
      paint(shade); col.push(c.r, c.g, c.b)
    }
    const rows = []
    for (let j = 0; j <= NY; j++) { const t = j / NY; rows.push({ y: 0.0025 + t * (TALL - 0.0025), grow: 0.94 + 0.075 * Math.sin(t * Math.PI * 0.94) + 0.02 * t, fur: 0.0019 * smooth(0, 0.12, t) * (1 - 0.6 * smooth(0.9, 1, t)), t }) }
    // the foot it stands on, then the wall, then the rim rolled over and the inside going down
    const all = [{ y: 0, grow: 0.86, fur: 0, t: -1, flat: 0.35 }, ...rows,
      { y: TALL + 0.0022, grow: 1.0, fur: 0, t: -1, flat: 0.7 }, { y: TALL + 0.0026, grow: 0.955, fur: 0, t: -1, flat: 0.75 }, { y: TALL + 0.0008, grow: 0.915, fur: 0, t: -1, flat: 0.6 }, { y: TALL - 0.014, grow: 0.9, fur: 0, t: -1, flat: 0.3 }]
    for (const r of all) for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2; ringAt(a, r.y, r.grow, r.t < 0 ? 0 : r.fur * lock(a, r.t), r.t < 0 ? r.flat : 0.2 + 0.8 * lock(a, r.t)) }
    for (let j = 0; j < all.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA; idx.push(a, a + NA, b, b, a + NA, b + NA) }
    const mid = pos.length / 3; pos.push(0, 0, 0); paint(0.3); col.push(c.r, c.g, c.b)
    for (let i = 0; i < NA; i++) idx.push(mid, i, (i + 1) % NA)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals()
    parts.push(g)
  }

  // ── its head: round, the coat combed down from the crown, a heavy fringe over where its eyes would be ──
  const HX = L + 0.012, HY = 0.05
  {
    const g = new THREE.SphereGeometry(1, 56, 36), p = g.attributes.position, col = []
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), lon = Math.atan2(z, x), lat = Math.acos(Math.max(-1, Math.min(1, y)))        // lat: 0 at the crown
      const comb = 0.5 + 0.5 * Math.sin(lon * 17 + 2.4 * Math.sin(lat * 4.2 + lon * 3) + 0.8 * Math.sin(lat * 11))
      const coat = smooth(0.12, 0.5, lat) * (1 - 0.75 * smooth(2.3, 2.9, lat))
      const fringe = smooth(0.25, 0.9, x) * smooth(-0.55, 0.25, y)                                 // forward of the ears, above the muzzle
      const r = 1 + 0.075 * comb * coat + 0.16 * fringe * (0.75 + 0.25 * comb)
      p.setXYZ(i, HX + x * r * 0.031, HY + y * r * 0.03 - 0.006 * fringe, z * r * 0.034)
      paint(0.18 + 0.82 * (coat > 0.05 ? comb : 0.6)); col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
    parts.push(g.toNonIndexed())
  }
  // its muzzle: broad and smooth, pushed out under the fringe
  const _m = V(), muzzleAt = (x, y, z, out = 1, to = V()) => to.set(HX + 0.024 + x * 0.0185 * out, HY - 0.019 + y * 0.0165 * (1 - 0.12 * x) * out, z * 0.0245 * (1 - 0.1 * y) * out)
  const onMuzzle = (y, z, out = 1) => muzzleAt(Math.sqrt(Math.max(0, 1 - y * y - z * z)), y, z, out)
  {
    const g = new THREE.SphereGeometry(1, 36, 24), p = g.attributes.position, col = []
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      muzzleAt(x, y, z, 1, _m); p.setXYZ(i, _m.x, _m.y, _m.z)
      paint(0.62 + 0.3 * smooth(-0.2, 0.9, y)); col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
    parts.push(g.toNonIndexed())
  }
  // its horns: out from under the coat, then up and a little forward
  for (const s of [-1, 1]) {
    const g = stalk([V(HX - 0.004, HY + 0.012, s * 0.022), V(HX - 0.004, HY + 0.021, s * 0.039), V(HX - 0.002, HY + 0.037, s * 0.05), V(HX + 0.002, HY + 0.054, s * 0.049)],
      (t) => 0.0088 * (1 - t) ** 0.8 + 0.0022, { sides: 16, rings: 22, cap: 0.16, tint: (_a, t, out) => paint(0.66 + 0.3 * t, out) })
    parts.push(g.toNonIndexed())
  }
  const body = mesh(join(parts), glaze)
  group.add(body)

  // its nostrils and the line of its mouth, where the glaze has run dark
  const line = mat('#5a1f08', { rough: 0.35 }), marks = []
  for (const s of [-1, 1]) {
    const n = new THREE.SphereGeometry(0.0027, 12, 8); n.scale(0.45, 0.8, 1.2); n.rotateY(s * 0.42)
    const at = onMuzzle(0.3, s * 0.36, 0.99); n.translate(at.x, at.y, at.z)
    marks.push(n)
  }
  marks.push(stalk([-0.62, -0.32, 0, 0.32, 0.62].map(z => onMuzzle(-0.5 + 0.2 * z * z, z, 1.005)), () => 0.00065, { sides: 6, rings: 16, cap: 0.3 }))
  group.add(mesh(join(marks), line, false))

  // ── the soil, and what grows in it: a small cactus, a clump of knobbly green fingers ──
  const soilG = new THREE.CircleGeometry(1, 40); soilG.rotateX(-Math.PI / 2); soilG.scale(L * 0.905, 1, D * 0.905); soilG.translate(0, TALL - 0.011, 0)
  const grit = [soilG.toNonIndexed()]
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, far = 0.25 + (i * 0.618 % 1) * 0.6, s = new THREE.IcosahedronGeometry(0.0026 + (i % 3) * 0.0008, 0)
    s.scale(1, 0.6, 1); s.rotateY(i); s.translate(Math.cos(a) * far * L * 0.8, TALL - 0.0105, Math.sin(a) * far * D * 0.8); grit.push(s)
  }
  const soil = mesh(join(grit), mat('#4a3526', { rough: 0.95 }), false)
  soil.material.flatShading = true
  group.add(soil)
  const green = new THREE.Color('#6d8f56'), pale = new THREE.Color('#9dbb78'), dusk = new THREE.Color('#4f6f45'), stems = []
  const STEMS = [[-0.012, 0.0, 0.088, -0.1, 0.05], [0.004, 0.008, 0.074, 0.22, 1.2], [-0.026, -0.006, 0.066, -0.38, 3.3], [0.016, -0.009, 0.06, 0.42, 5.2], [-0.004, 0.014, 0.05, 0.1, 1.9],
    [-0.02, 0.011, 0.058, -0.3, 2.5], [0.024, 0.004, 0.047, 0.5, 0.4], [-0.034, 0.004, 0.044, -0.55, 3.0], [0.006, -0.015, 0.04, 0.15, 4.6]]
  STEMS.forEach(([x, z, tall, lean, turn], i) => {
    const y0 = TALL - 0.012, dx = Math.sin(lean) * Math.cos(turn * 0.3), dz = Math.sin(lean) * Math.sin(turn) * 0.5
    const pts = [V(x, y0, z), V(x + dx * tall * 0.3, y0 + tall * 0.36, z + dz * tall * 0.3), V(x + dx * tall * 0.72, y0 + tall * 0.72, z + dz * tall * 0.8), V(x + dx * tall * 1.02, y0 + tall, z + dz * tall * 1.15)]
    stems.push(stalk(pts, (t) => 0.0052 - 0.0017 * t, {
      sides: 12, rings: 30, cap: 0.1,
      // rows of small knobs up it, each row a turn round from the last
      bump: (a, t) => 0.00105 * Math.max(0, Math.sin(a * 6 + t * 40 + i)) * Math.max(0, Math.sin(t * 74 + i * 2)),
      tint: (a, t, out) => out.copy(dusk).lerp(green, 0.35 + 0.65 * t).lerp(pale, 0.55 * Math.max(0, Math.sin(a * 6 + t * 40 + i)) * Math.max(0, Math.sin(t * 74 + i * 2)) + 0.25 * smooth(0.82, 1, t)),
    }).toNonIndexed())
  })
  group.add(mesh(join(stems), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })))
  return group
}
