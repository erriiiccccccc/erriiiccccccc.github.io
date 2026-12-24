// The signpost on Desert tells the truth: its arms point from where Eric is based to home, to the farthest place he
// has pinned and to the newest, each the right way round the compass, with the real distance on it (data/signs.js).
//
// The post, its lantern and its notice are the world file's. Its four blank arms are taken off and these go on.
import * as THREE from 'three'
import { V, Kit, flatPaint, hash } from './lowpoly.js'
import { HERE, HOME, FAR, NEWEST } from '../data/signs.js'

const TALL = 0.225, THICK = 0.042, HEIGHTS = [2.45, 2.195, 1.94], PLATE = 1.7      // of the arms, from the sand up
const R = Math.PI / 180
const TW = 1024, TH = 224                                                          // the picture on a board

/** How far it is, in km, and which way: degrees round from north, the shortest way over the globe. */
export function wayTo([lon, lat], [lon0, lat0] = HERE.at) {
  const a = lat0 * R, b = lat * R, d = (lon - lon0) * R
  const km = 6371 * 2 * Math.asin(Math.sqrt(Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(d / 2) ** 2))
  return { km, bearing: (Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) / R + 360) % 360 }
}
const kmText = (km) => `${Math.round(km).toLocaleString('en-GB')} km`

/** A plank with its grain, and two lines painted on it by hand. */
function paint(canvas, title, line, seed) {
  canvas.width = TW; canvas.height = TH
  const c = canvas.getContext('2d')
  c.fillStyle = '#8a5531'; c.fillRect(0, 0, TW, TH)
  for (let i = 0; i < 46; i++) {                                                   // the grain runs its length, bending round two knots
    const y0 = (i + hash(seed + i)) / 46 * TH, k = [[TW * (0.12 + 0.1 * hash(seed)), TH * 0.3], [TW * (0.86 + 0.06 * hash(seed + 2)), TH * 0.68]]
    c.strokeStyle = hash(seed + i * 3) > 0.5 ? `rgba(64, 32, 16, ${0.14 + 0.2 * hash(i + seed)})` : `rgba(196, 136, 86, ${0.12 + 0.16 * hash(i * 2 + seed)})`
    c.lineWidth = 1 + 3.2 * hash(seed + i * 7)
    c.beginPath()
    for (let x = -10; x <= TW + 10; x += 16) { let y = y0 + Math.sin(x * 0.006 + i * 0.4 + seed) * 4; for (const [kx, ky] of k) { const q = Math.exp(-(((x - kx) / 52) ** 2)); y += q * Math.sign(y0 - ky || 1) * 17 * Math.exp(-Math.abs(y0 - ky) / 40) } c.lineTo(x, y) }
    c.stroke()
    if (i < 2) { c.fillStyle = 'rgba(52, 26, 14, .75)'; c.beginPath(); c.ellipse(k[i][0], k[i][1], 15, 9, 0, 0, 7); c.fill() }
  }
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'
  let size = 128
  do { c.font = `400 ${size}px 'Instrument Serif', Georgia, serif`; size -= 4 } while (c.measureText(title).width > TW * 0.9 && size > 60)
  const put = (text, y) => { c.fillStyle = 'rgba(40, 18, 8, .55)'; c.fillText(text, TW / 2 + 3, y + 4); c.fillStyle = '#fbeccb'; c.fillText(text, TW / 2, y) }
  put(title, 124)
  c.font = "600 52px Inter, 'Segoe UI', system-ui, sans-serif"
  put(line, 190)
  // where the sun and the sand have got at the paint
  c.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(122, 74, 42, ${0.35 + 0.4 * hash(seed + i * 5)})`; c.fillRect(hash(seed + i * 1.7) * TW, hash(seed + i * 2.9) * TH, 5 + 30 * hash(i + seed), 1 + 1.6 * hash(i * 3 + seed)) }
  c.globalCompositeOperation = 'source-over'
}

/** An arm (or, with no `point`, a plain plate): +x the way it points, its writing on both faces. */
class Board {
  constructor(long, point, seed) {
    this.long = long; this.seed = seed
    const x0 = point ? -long * 0.3 : -long / 2, x1 = x0 + long, h = TALL / 2, s = new THREE.Shape(), j = (i) => (hash(seed + i) - 0.5) * 0.012
    // cut by hand: no two edges are quite straight
    const P = point ? [[x0, -h], [x0 + long * 0.3, -h + j(1)], [x0 + long * 0.62, -h + j(2)], [x1 - 0.13, -h], [x1, j(3)], [x1 - 0.13, h], [x0 + long * 0.7, h + j(4)], [x0 + long * 0.36, h + j(5)], [x0, h], [x0 + 0.06, j(6)]]
      : [[x0, -h * 0.86], [0, -h * 0.86 + j(1)], [x1, -h * 0.86], [x1 + 0.012, 0], [x1, h * 0.86], [0, h * 0.86 + j(4)], [x0, h * 0.86], [x0 - 0.012, 0]]
    P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: THICK - 0.014, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1, curveSegments: 1 })
    g.translate(0, 0, -(THICK - 0.014) / 2)
    // the picture lies on the part between the notch and the point, and reads the right way from either side
    const a = x0 + (point ? 0.05 : 0), b = x1 - (point ? 0.1 : 0), pos = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal
    for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) - a) / (b - a), v = (pos.getY(i) + h) / TALL; uv.setXY(i, n.getZ(i) < 0 ? 1 - u : u, v) }
    this.canvas = document.createElement('canvas')
    this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8
    this.mesh = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: '#5a3018', roughness: 0.95, flatShading: true })])
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.group = new THREE.Group(); this.group.add(this.mesh)
    const k = new Kit()                                                            // two iron bolts through it into the post
    for (const y of point ? [0.093, -0.093] : [0.082]) for (const z of [1, -1]) k.add(new THREE.SphereGeometry(0.0115, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(z * Math.PI / 2), new THREE.Matrix4().makeTranslation(0, y, z * THICK / 2), '#3a3436')
    this.group.add(k.mesh(flatPaint({ metalness: 0.35, roughness: 0.5 })))
  }
  write(title, line) { paint(this.canvas, title, line, this.seed); this.map.needsUpdate = true }
}

export class Signpost {
  /**
   * @param {THREE.Mesh} post    the world's `desert:signpost`
   * @param {THREE.Object3D} planet
   */
  constructor(post, planet) {
    planet.updateMatrixWorld(true); post.updateWorldMatrix(true, false)
    const g = post.geometry, p = g.attributes.position, m = planet.matrixWorld.clone().invert().multiply(post.matrixWorld), P = []
    for (let i = 0; i < p.count; i++) P.push(V().fromBufferAttribute(p, i).applyMatrix4(m))
    const mid = P.reduce((a, q) => a.add(q), V()).divideScalar(P.length)
    this.up = mid.clone().normalize()
    this.east = V(0, 1, 0).cross(this.up).normalize(); this.north = this.up.clone().cross(this.east)
    const h = P.map(q => q.dot(this.up)), lo = Math.min(...h)
    // its loose parts: the post is the one that goes from the sand to the top, its arms are the others that are up high
    const idx = g.index.array, same = new Map(), of = P.map(q => { const k = q.toArray().map(x => x.toFixed(3)).join(); if (!same.has(k)) same.set(k, same.size); return same.get(k) })
    const to = [...Array(same.size).keys()], root = (a) => { while (to[a] !== a) a = to[a] = to[to[a]]; return a }
    for (let i = 0; i < idx.length; i += 3) { const a = root(of[idx[i]]); to[root(of[idx[i + 1]])] = a; to[root(of[idx[i + 2]])] = a }
    const parts = new Map(); P.forEach((_, i) => { const k = root(of[i]); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(i) })
    const arms = new Set()
    let stake = null
    for (const [k, list] of parts) { const y = list.map(i => h[i] - lo), a = Math.min(...y), b = Math.max(...y); if (a < 0.3 && b > 2) stake = list; else if (a > 1.6) arms.add(k) }
    if (!stake || !arms.size) throw new Error('the signpost is not the one this was made for')
    g.setIndex([...idx].filter((_, i) => !arms.has(root(of[idx[i - (i % 3)]]))))
    // how it leans: from the middle of its foot to the middle of its top
    const end = (from, till) => { const L = stake.filter(i => h[i] - lo >= from && h[i] - lo <= till); return L.reduce((a, i) => a.add(P[i]), V()).divideScalar(L.length) }
    const foot = end(-1, 0.3), top = end(2.2, 9), ha = foot.dot(this.up) - lo, hb = top.dot(this.up) - lo
    this.at = (y) => foot.clone().lerp(top, (y - ha) / (hb - ha))
    this.lean = top.clone().sub(foot).normalize()
    this.foot = foot; this.half = 0.1

    this.group = new THREE.Group(); this.group.name = 'desert:signs'
    this.boards = [new Board(1.16, true, 3), new Board(1.02, true, 17), new Board(1.12, true, 31)]
    this.plate = new Board(0.62, false, 47)
    for (const b of [...this.boards, this.plate]) this.group.add(b.group)
    this.read({ far: FAR, newest: NEWEST })
    document.fonts?.load("400 1em 'Instrument Serif'").then(() => this.read()).catch(() => {})
  }

  /** What the arms say. `signs`: { far, newest } off his travel map. */
  read(signs) {
    if (signs?.far?.at && signs?.newest?.at) this.signs = signs
    const { far, newest } = this.signs, say = [[HOME, 'home'], [far, 'the farthest'], [newest, 'the latest']]
    this.ways = say.map(([p]) => wayTo(p.at))
    // from where all of them can be read at once (of the two sides, the one the notice is on)
    let best = -1
    for (let a = 0; a < 360; a += 5) { const k = Math.min(...this.ways.map(w => Math.abs(Math.sin((a - w.bearing) * R)))) + (a > 90 && a < 270 ? 0.0001 : 0); if (k > best) { best = k; this.from = a } }
    say.forEach(([p, what], i) => { this.boards[i].write(p.name, `${what}, ${kmText(this.ways[i].km)}`); this._hang(this.boards[i], HEIGHTS[i], this.ways[i].bearing) })
    this.plate.write(HERE.name, 'you are here')
    this._hang(this.plate, PLATE, this.from + 90)
  }
  /** Compass degrees to a way over the sand, planet space. */
  toward(deg) { return this.north.clone().multiplyScalar(Math.cos(deg * R)).addScaledVector(this.east, Math.sin(deg * R)) }
  _hang(b, y, bearing) {
    const x = this.toward(bearing); x.addScaledVector(this.lean, -x.dot(this.lean)).normalize()
    const z = V().crossVectors(x, this.lean), see = this.toward(this.from), s = Math.sign(z.dot(see)) || 1          // on the face of the post you read it from
    b.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, this.lean, z))
    b.group.position.copy(this.at(y)).addScaledVector(z, s * (this.half + THICK / 2 - 0.012))
  }
}
