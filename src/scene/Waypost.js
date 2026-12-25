// The signpost on Meadow, where he lands: an arm for each of the other islands, painted in that island's colour and
// pointing the way to walk there, and a plate for the Meadow itself. F by it opens the Island Map.
//
// Built here, post and all. Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash } from './lowpoly.js'

const TALL = 0.25, THICK = 0.044
const TW = 1024, TH = 232                                                          // the picture on a board
const TOP = 2.62                                                                   // the post, from the grass up

/** A plank painted in `colour`, its grain showing through, and two lines of lettering. */
function paint(canvas, title, line, colour, seed) {
  canvas.width = TW; canvas.height = TH
  const c = canvas.getContext('2d'), base = new THREE.Color(colour), hsl = base.getHSL({})
  // paint for outdoors: the island's colour a little deeper and quieter, as if it had seen a few summers
  const shade = (l, s = 1) => '#' + new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.82 * s), l).getHexString()
  c.fillStyle = shade(Math.min(0.46, hsl.l * 0.86)); c.fillRect(0, 0, TW, TH)
  for (let i = 0; i < 44; i++) {                                                   // the grain runs its length, bending round two knots
    const y0 = (i + hash(seed + i)) / 44 * TH, k = [[TW * (0.14 + 0.1 * hash(seed)), TH * 0.3], [TW * (0.84 + 0.06 * hash(seed + 2)), TH * 0.7]]
    c.strokeStyle = hash(seed + i * 3) > 0.5 ? `rgba(30, 16, 10, ${0.1 + 0.16 * hash(i + seed)})` : `rgba(255, 244, 220, ${0.07 + 0.11 * hash(i * 2 + seed)})`
    c.lineWidth = 1 + 3.2 * hash(seed + i * 7)
    c.beginPath()
    for (let x = -10; x <= TW + 10; x += 16) { let y = y0 + Math.sin(x * 0.006 + i * 0.4 + seed) * 4; for (const [kx, ky] of k) { const q = Math.exp(-(((x - kx) / 52) ** 2)); y += q * Math.sign(y0 - ky || 1) * 17 * Math.exp(-Math.abs(y0 - ky) / 40) } c.lineTo(x, y) }
    c.stroke()
    if (i < 2) { c.fillStyle = 'rgba(34, 18, 12, .6)'; c.beginPath(); c.ellipse(k[i][0], k[i][1], 15, 9, 0, 0, 7); c.fill() }
  }
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'
  let size = 132
  do { c.font = `400 ${size}px 'Instrument Serif', Georgia, serif`; size -= 4 } while (c.measureText(title).width > TW * 0.88 && size > 60)
  const put = (text, y) => { c.fillStyle = 'rgba(24, 12, 8, .5)'; c.fillText(text, TW / 2 + 3, y + 4); c.fillStyle = '#fff6e2'; c.fillText(text, TW / 2, y) }
  put(title, 128)
  c.font = "600 50px Inter, 'Segoe UI', system-ui, sans-serif"
  try { c.letterSpacing = '6px' } catch { /* an older browser: the letters sit closer */ }
  put(line.toUpperCase(), 196)
  // where the weather has had the paint off, the bare wood shows
  c.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(124, 82, 50, ${0.3 + 0.4 * hash(seed + i * 5)})`; c.fillRect(hash(seed + i * 1.7) * TW, hash(seed + i * 2.9) * TH, 6 + 34 * hash(i + seed), 1 + 1.8 * hash(i * 3 + seed)) }
  c.globalCompositeOperation = 'source-over'
}

/** An arm (or, with no `point`, a plain plate): +x the way it points, its writing on both faces. */
class Board {
  constructor(long, point, seed) {
    this.seed = seed
    const x0 = point ? 0.035 : -long / 2, x1 = x0 + long, h = TALL / 2, s = new THREE.Shape(), j = (i) => (hash(seed + i) - 0.5) * 0.012
    // cut by hand: no two edges are quite straight
    const P = point ? [[x0, -h], [x0 + long * 0.3, -h + j(1)], [x0 + long * 0.62, -h + j(2)], [x1 - 0.15, -h], [x1, j(3)], [x1 - 0.15, h], [x0 + long * 0.7, h + j(4)], [x0 + long * 0.36, h + j(5)], [x0, h], [x0 + 0.06, j(6)]]
      : [[x0, -h * 0.9], [0, -h * 0.9 + j(1)], [x1, -h * 0.9], [x1 + 0.012, 0], [x1, h * 0.9], [0, h * 0.9 + j(4)], [x0, h * 0.9], [x0 - 0.012, 0]]
    P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: THICK - 0.014, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1, curveSegments: 1 })
    g.translate(0, 0, -(THICK - 0.014) / 2)
    // the picture lies on the part between the notch and the point, and reads the right way from either side
    const a = x0 + (point ? 0.09 : 0), b = x1 - (point ? 0.12 : 0), pos = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal
    for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) - a) / (b - a), v = (pos.getY(i) + h) / TALL; uv.setXY(i, n.getZ(i) < 0 ? 1 - u : u, v) }
    this.canvas = document.createElement('canvas')
    this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8
    this.mesh = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.86 }), new THREE.MeshStandardMaterial({ color: '#6a4426', roughness: 0.95, flatShading: true })])
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.group = new THREE.Group(); this.group.add(this.mesh)
    const k = new Kit()                                                            // an iron strap round the post holds an arm by its end, two bolts through it; a plate is bolted flat
    if (point) k.add(new THREE.CylinderGeometry(0.104, 0.104, TALL * 0.3, 8, 1, true), M(0, 0, 0, 1, 1, 1, 0, 0.2, 0), '#3c3638')
    for (const y of point ? [0.05, -0.05] : [0.09, -0.09]) for (const z of [1, -1]) k.add(new THREE.SphereGeometry(0.0125, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(z * Math.PI / 2), new THREE.Matrix4().makeTranslation(point ? 0.135 : 0, y, z * THICK / 2), '#3a3436')
    this.group.add(k.mesh(flatPaint({ metalness: 0.35, roughness: 0.5 })))
  }
  write(title, line, colour) { this.said = [title, line, colour]; paint(this.canvas, title, line, colour, this.seed); this.map.needsUpdate = true }
}

/** The post: an eight-sided timber that narrows as it rises, wedged in a ring of stones, an iron band and a turned cap on top. */
function post() {
  const k = new Kit(), wood = ['#7a5232', '#84593a', '#6f4a2c', '#8b6040']
  const grain = (c, x, y, z, i) => c.offsetHSL(0, 0, (hash(Math.floor(i / 2) * 3.1 + Math.floor(y * 5)) - 0.5) * 0.07 - (y < 0.3 ? 0.06 : 0))
  // three lengths, each a touch slimmer: the edges do not run dead straight
  let y = -0.25
  for (const [r0, r1, long] of [[0.105, 0.098, 1.05], [0.098, 0.09, 0.95], [0.09, 0.08, 0.87]]) {
    k.add(new THREE.CylinderGeometry(r1, r0, long, 8, 1), M(0, y + long / 2, 0, 1, 1, 1, 0, 0.2, 0), wood[Math.round(y * 3) & 3], grain)
    y += long
  }
  // the iron band and the cap: a shoulder, a neck, a ball
  k.add(new THREE.CylinderGeometry(0.094, 0.094, 0.05, 8), M(0, TOP - 0.16, 0, 1, 1, 1, 0, 0.2, 0), '#3c3638')
  k.add(new THREE.CylinderGeometry(0.06, 0.1, 0.07, 8), M(0, TOP + 0.03, 0, 1, 1, 1, 0, 0.2, 0), '#6f4a2c')
  k.add(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 8), M(0, TOP + 0.09, 0), '#7a5232')
  k.add(new THREE.IcosahedronGeometry(0.062, 1), M(0, TOP + 0.165, 0), '#8b6040', (c, x, yy, z, i) => c.offsetHSL(0, 0, (hash(i) - 0.5) * 0.05))
  // the stones it is wedged with
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * 6.283 + hash(i) * 0.5, r = 0.17 + hash(i + 9) * 0.07, s = 0.085 + hash(i + 4) * 0.05
    k.add(new THREE.DodecahedronGeometry(s, 0), M(Math.cos(a) * r, s * 0.35, Math.sin(a) * r, 1.15, 0.72, 1, hash(i) * 3, hash(i + 2) * 6, 0), ['#9a9a94', '#8a8b86', '#a8a69c'][i % 3], (c, x, yy, z, f) => c.offsetHSL(0, 0, (hash(f + i * 31) - 0.5) * 0.08))
  }
  return k.mesh(flatPaint({ roughness: 0.9 }))
}

export class Waypost {
  /**
   * @param {THREE.Vector3} foot                 where it stands on the grass
   * @param {{name: string, title: string, line: string, colour: string, dir: THREE.Vector3}[]} ways   the other islands: which way each lies from the planet's middle
   * @param {{title: string, line: string, colour: string}} here   the plate for the island it stands on
   * @param {THREE.Vector3} seen                 a point it is looked at from: the plate faces it
   */
  constructor(foot, ways, here, seen) {
    this.group = new THREE.Group(); this.group.name = 'meadow:signpost'
    this.foot = foot.clone(); this.up = foot.clone().normalize()
    const frame = new THREE.Group()                                                // the post's own space: y up from the grass
    frame.position.copy(foot); frame.quaternion.setFromUnitVectors(V(0, 1, 0), this.up)
    frame.add(post())
    this.group.add(frame)
    this.frame = frame
    this.boards = ways.map((w, i) => {
      const b = new Board(1.12 + (hash(i * 7.3) - 0.5) * 0.16, true, 5 + i * 13)
      // the way to walk there: along the ground, toward where the island lies
      const x = w.dir.clone().addScaledVector(this.up, -w.dir.dot(this.up))
      if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(this.up, -this.up.x)
      x.normalize()
      const tip = (hash(i * 3.7) - 0.5) * 0.09                                     // none hangs quite level
      const y = this.up.clone().addScaledVector(x, tip).normalize(), z = V().crossVectors(x, y).normalize()
      x.crossVectors(y, z)
      b.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
      b.group.position.copy(foot).addScaledVector(this.up, 2.36 - i * 0.272)
      b.write(w.title, w.line, w.colour)
      this.group.add(b.group)
      return b
    })
    this.plate = new Board(0.74, false, 71)
    const out = seen.clone().sub(foot); out.addScaledVector(this.up, -out.dot(this.up)).normalize()
    const px = V().crossVectors(this.up, out).normalize()
    this.plate.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(px, this.up, out))
    this.plate.group.position.copy(foot).addScaledVector(this.up, 0.9).addScaledVector(out, 0.1 + THICK / 2)
    this.plate.write(here.title, here.line, here.colour)
    this.group.add(this.plate.group)
    // the lettering is painted again once its typeface has arrived
    document.fonts?.load("400 1em 'Instrument Serif'").then(() => { for (const b of [...this.boards, this.plate]) b.write(...b.said) }).catch(() => {})
  }
}
