// Base camp on Mountain, where the trail leaves the shore (Eric, 30 Dec 2026: "base camp lets do that - with all
// those and rope and stuff like professional mountain climber"). An expedition dome tent with its door rolled
// open, a lantern on a stone, a big pack with a mat and an ice axe strapped to it, a coil of rope with its
// hardware, a second axe and a pair of poles planted in the ground, boots by the door, a stove with a pot on.
// Awake only while he is on the island: the lantern burns, the pot steams, the door flap stirs.
//
// Everything is in the camp's space (`frame`): the ground under the tent's middle at 0, +z out of its door.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, stone, Dots } from './lowpoly.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
const UP = V(0, 1, 0)
const rnd = (a, b) => a + Math.random() * (b - a)
const bar = (k, a, b, r, colour, sides = 6, r2 = r) => k.add(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), sides), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), colour)
/** Skin over rings of points (each the same count, each a closed loop). `cap`: close its two ends. */
function loft(k, rings, colour, cap = true) {
  const tone = (i, j) => typeof colour === 'function' ? colour(i, j) : colour
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], n = a.length; for (let j = 0; j < n; j++) k.quad(a[j], a[(j + 1) % n], b[(j + 1) % n], b[j], tone(i, j)) }
  if (!cap) return
  for (const [ring, flip, i] of [[rings[0], true, 0], [rings[rings.length - 1], false, rings.length - 1]]) {
    const c = ring.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / ring.length)
    for (let j = 0; j < ring.length; j++) flip ? k.tri(c, ring[(j + 1) % ring.length], ring[j], tone(i, j)) : k.tri(c, ring[j], ring[(j + 1) % ring.length], tone(i, j))
  }
}
/** Everything in `part`, moved by `m`, into `k`. */
function put(k, part, m) {
  const v = V()
  for (let i = 0; i < part.p.length; i += 3) { v.set(part.p[i], part.p[i + 1], part.p[i + 2]).applyMatrix4(m); k.p.push(v.x, v.y, v.z) }
  for (const c of part.c) k.c.push(c)
}
const TENT = 0.98                                       // the dome's radius on the ground
const DOOR = Math.PI / 2                                // the bearing of its door (+z)

export class BaseCamp {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      the ground under the tent's middle (planet space)
   * @param {THREE.Vector3} o.faces   a point the tent's door looks at
   */
  constructor({ planet, ground, at, faces }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = faces.clone().sub(o).addScaledVector(up, -faces.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'mountain:camp'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    const low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : 0 }
    const k = new Kit()
    this._tent(k, low)
    this._pack(k, low)
    this._rope(k, low)
    this._tools(k, low)
    this._kitchen(k, low)
    this._mast(k, low)
    this.things = k.mesh(flatPaint({ roughness: 0.82, side: THREE.DoubleSide }))
    this.frame.add(this.things)
    this._lantern(low)
    this.steam = new Dots(26, V(0, -o.length(), 0), 0.35, 0.0)
    this.frame.add(this.steam.points)
    this.t = 0; this.steamT = 0; this.burn = 0
    // what he cannot walk through (main.js blocks them): [object, radius]
    this.posts = [[0, 0, TENT * 0.92], [this.packAt.x, this.packAt.z, 0.32]].map(([x, z, r]) => { const p = new THREE.Object3D(); p.position.set(x, 0, z); this.frame.add(p); return [p, r] })
    this.lit = [this.things, this.flap, this.lamp]
  }

  /** The dome: two tiers of yellow panels over crossed poles, a grey snow skirt, the door open on the dark inside, lines out to pegs. */
  _tent(k, low) {
    const N = 10, YELLOW = ['#f2b31f', '#e6a315', '#f7c033'], GREY = ['#4c5059', '#565b65']
    const ring = (r, h) => Array.from({ length: N }, (_, i) => { const a = DOOR + (i + 0.5) / N * Math.PI * 2; return V(Math.cos(a) * r, h, Math.sin(a) * r) })
    const base = ring(TENT, 0).map((p) => p.setY(low(p.x, p.z) - 0.02)), skirt = ring(TENT * 0.985, 0.16), mid = ring(TENT * 0.86, 0.5), high = ring(TENT * 0.52, 0.86), top = V(0, 1.0, 0)
    // the door is the panel between the last corner and the first (it straddles +z): left open up to the second tier
    const door = N - 1
    for (let j = 0; j < N; j++) {
      const n = (j + 1) % N
      k.quad(base[j], base[n], skirt[n], skirt[j], GREY[j % 2])
      if (j !== door) k.quad(skirt[j], skirt[n], mid[n], mid[j], YELLOW[j % 3])
      k.quad(mid[j], mid[n], high[n], high[j], YELLOW[(j + 1) % 3])
      k.tri(high[j], high[n], top, YELLOW[(j + 2) % 3])
    }
    // the poles, in their sleeves: five arcs over the top
    for (let j = 0; j < N; j++) { bar(k, skirt[j], mid[j], 0.012, '#2f3238'); bar(k, mid[j], high[j], 0.012, '#2f3238'); if (j % 2 === 0) bar(k, high[j], top, 0.012, '#2f3238') }
    k.add(new THREE.SphereGeometry(0.03, 6, 4), M(top.x, top.y + 0.005, top.z), '#2f3238')
    // inside: a dark floor and back wall, the foot of a blue sleeping bag, an orange mat
    const a = skirt[door], b = skirt[0], am = mid[door], bm = mid[0]
    const inA = a.clone().multiplyScalar(0.25).setY(0.03), inB = b.clone().multiplyScalar(0.25).setY(0.03)
    k.quad(a.clone().setY(0.03), b.clone().setY(0.03), V(b.x, 0.03, -0.6), V(a.x, 0.03, -0.6), '#1b1c22')
    k.quad(V(a.x * 1.4, 0.03, -0.3), V(b.x * 1.4, 0.03, -0.3), V(b.x * 1.4, 0.75, -0.3), V(a.x * 1.4, 0.75, -0.3), '#15161b')
    void inA; void inB
    k.add(new THREE.CapsuleGeometry(0.17, 0.62, 3, 8), M(-0.04, 0.12, 0.28, 1.25, 0.55, 1, Math.PI / 2, 0, 0.12), '#2f6fb0', (c, x, y, z) => { if (Math.floor(z * 9) % 2) c.offsetHSL(0, 0, 0.05) })
    k.box(0.58, 0.025, 0.9, -0.03, 0.035, 0.36, '#e2732a', undefined, 0, 0.12, 0)
    // the door's frame: an orange zip up each side and over, and a grey sill
    bar(k, a, am, 0.016, '#e2732a'); bar(k, b, bm, 0.016, '#e2732a'); bar(k, am, bm, 0.016, '#e2732a')
    bar(k, a.clone().setY(low(a.x, a.z) + 0.02), b.clone().setY(low(b.x, b.z) + 0.02), 0.02, '#3a3d45')
    this.doorTop = am.clone().lerp(bm, 0.5)
    // lines from every other corner of the first tier out to a peg
    for (let j = 1; j < N; j += 2) {
      if (j === door) continue
      const out = mid[j].clone().setY(0).normalize().multiplyScalar(TENT + 0.42); out.y = low(out.x, out.z)
      bar(k, mid[j], out, 0.005, '#e9e4d8', 4)
      bar(k, out.clone().add(V(0, -0.05, 0)), out.clone().add(V(0, 0.09, 0)).addScaledVector(out.clone().setY(0).normalize(), 0.04), 0.011, '#c9ced6', 5)
    }
    // the flap, rolled up over the door and tied: it is its own mesh, so it can stir
    const f = new Kit()
    const w = am.distanceTo(bm) * 0.5
    f.add(new THREE.CylinderGeometry(0.055, 0.055, w * 2 - 0.04, 8), M(0, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#e6a315')
    for (const s of [-0.5, 0.5]) f.add(new THREE.TorusGeometry(0.058, 0.01, 4, 8), M(s * w, 0, 0, 1, 1, 1, 0, Math.PI / 2, 0), '#e2732a')
    for (const s of [-0.5, 0.5]) f.quad(V(s * w - 0.012, -0.05, 0.01), V(s * w + 0.012, -0.05, 0.01), V(s * w + 0.02, -0.2, 0.03), V(s * w - 0.02, -0.2, 0.03), '#e2732a')      // the ties hang
    this.flap = f.mesh(flatPaint({ roughness: 0.85, side: THREE.DoubleSide }))
    this.flap.position.copy(this.doorTop).add(V(0, -0.03, 0.03))
    this.frame.add(this.flap)
  }

  /** The pack, leaning on a rock to the left of the door: red, a grey lid, pockets, a rolled mat on top, an axe and a helmet on it. */
  _pack(k, low) {
    const x = -1.2, z = 0.74, y = low(x, z), at = V(x, y, z); this.packAt = at
    k.add(stone(61, 0.32, 0.3, 0.26, 0.16), M(x - 0.2, y + 0.16, z - 0.22, 1, 1, 1, 0, 0.4, 0), '#7d7873')
    // it leans back on the stone a little: everything of it is built upright and tipped. Its front is +z; the
    // straps he wears it by are on its back, against the stone.
    const tip = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(0.5)).multiply(new THREE.Matrix4().makeRotationX(-0.2))
    const p = new Kit()
    const RED = ['#c8402f', '#bd3b2c', '#d0463a'], DEEP = ['#9c2f24', '#a53327'], BASE = '#33363e', WEB = '#1f2126', CLIP = '#d9dde3', GOLD = '#f2b31f'
    // one slice across it at height y: a rectangle with its corners well rounded, half as wide as w, half as deep as d
    const N = 14
    const sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55)
    const slice = (yy, w, d, zc = 0) => Array.from({ length: N }, (_, j) => { const a = j / N * Math.PI * 2 + Math.PI / N; return V(sq(Math.cos(a)) * w, yy, zc + sq(Math.sin(a)) * d) })
    // the sack: a hard base, full in the middle where it is stuffed, drawn in under the lid
    const sack = [[0, 0.15, 0.1, 0], [0.035, 0.185, 0.127, 0], [0.15, 0.2, 0.146, 0.004], [0.34, 0.206, 0.152, 0.01], [0.5, 0.2, 0.146, 0.008], [0.62, 0.186, 0.134, 0.002], [0.685, 0.165, 0.118, 0]]
    const side = (j) => { const a = j / N * Math.PI * 2 + Math.PI / N; return Math.abs(Math.cos(a)) > 0.75 }
    loft(p, sack.map(r => slice(...r)), (i, j) => i < 1 ? BASE : i === 5 ? WEB : side(j) ? DEEP[(i + j) % 2] : RED[(i * 2 + j) % 3])
    const front = (yy) => { let i = 0; while (i < sack.length - 2 && sack[i + 1][0] < yy) i++; const a = sack[i], b = sack[i + 1], u = Math.min(1, Math.max(0, (yy - a[0]) / (b[0] - a[0]))); return { w: a[1] + (b[1] - a[1]) * u, z: a[3] + (b[3] - a[3]) * u + (a[2] + (b[2] - a[2]) * u) } }
    // the lid: a pouch that sits over the top and hangs over the front, its zip along it
    loft(p, [[0.655, 0.196, 0.15, 0.012], [0.71, 0.206, 0.16, 0.016], [0.775, 0.196, 0.15, 0.012], [0.815, 0.15, 0.108, 0.006], [0.826, 0.08, 0.05, 0.004]].map(r => slice(...r)), (i, j) => ['#4a4e58', '#565b66', '#4f545f', '#5c616c'][Math.min(3, i)])
    p.box(0.26, 0.007, 0.006, 0, 0.742, 0.178, CLIP); p.box(0.022, 0.03, 0.008, 0.11, 0.728, 0.18, GOLD)                           // its zip, and the pull
    p.add(new THREE.TorusGeometry(0.03, 0.007, 4, 8, Math.PI), M(0, 0.815, -0.1, 1, 1, 1, 0, Math.PI / 2, 0), WEB)                  // the haul loop
    // the front pocket: a stretch panel, full of something, with a hem of elastic
    const G = 4, pocket = (u, v) => { const yy = 0.09 + v * 0.37, f = front(yy); return V((u - 0.5) * 0.27 * (0.9 + 0.1 * Math.sin(v * Math.PI)), yy, f.z + 0.004 + 0.045 * Math.sin(u * Math.PI) * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62)) }
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) p.quad(pocket(i / G, j / G), pocket((i + 1) / G, j / G), pocket((i + 1) / G, (j + 1) / G), pocket(i / G, (j + 1) / G), j === G - 1 ? WEB : ['#7f251d', '#8a2a20', '#912d23'][(i + j * 2) % 3])
    // a daisy chain down its middle
    for (let i = 0; i < 6; i++) { const a = pocket(0.5, 0.06 + i * 0.15), b = pocket(0.5, 0.17 + i * 0.15); p.quad(a.clone().add(V(-0.012, 0, 0.004)), a.clone().add(V(0.012, 0, 0.004)), b.clone().add(V(0.012, 0, 0.012)), b.clone().add(V(-0.012, 0, 0.012)), i % 2 ? GOLD : '#d99d16') }
    // two straps from the lid down to their buckles
    for (const sd of [-1, 1]) {
      const a = V(sd * 0.11, 0.7, 0.178), b = V(sd * 0.11, 0.52, front(0.52).z + 0.006), c = V(sd * 0.112, 0.41, front(0.41).z + 0.03)
      for (const [u, v] of [[a, b], [b, c]]) p.quad(u.clone().add(V(-0.013, 0, 0)), u.clone().add(V(0.013, 0, 0)), v.clone().add(V(0.013, 0, 0)), v.clone().add(V(-0.013, 0, 0)), WEB)
      p.box(0.036, 0.03, 0.012, b.x, b.y, b.z + 0.004, CLIP)
      // the side: a pocket at the bottom, two straps across to pull the load in, each to a buckle
      const f = (yy) => front(yy).w + 0.004
      loft(p, [[0.03, 0.062, 0.085], [0.12, 0.07, 0.1], [0.215, 0.064, 0.095]].map(([yy, w, d]) => Array.from({ length: 6 }, (_, j) => { const a2 = -Math.PI / 2 + j / 5 * Math.PI; return V(sd * (f(yy) - 0.03 + Math.cos(a2) * w), yy, 0.005 + Math.sin(a2) * d) })), (i) => (i ? WEB : '#2a2d34'), false)
      for (const yy of [0.33, 0.5]) { p.quad(V(sd * f(yy), yy - 0.011, -0.1), V(sd * f(yy), yy + 0.011, -0.1), V(sd * f(yy), yy + 0.011, 0.11), V(sd * f(yy), yy - 0.011, 0.11), WEB); p.box(0.012, 0.03, 0.034, sd * (f(yy) + 0.004), yy, 0.05, CLIP) }
      // the hip belt: a padded wing round from the back, its strap hanging with half a buckle
      const wing = [[-0.12, 0.17, 0.05], [-0.04, 0.215, 0.062], [0.06, 0.232, 0.05], [0.13, 0.225, 0.03]]
      for (let i = 0; i < wing.length - 1; i++) { const [z0, x0, h0] = wing[i], [z1, x1, h1] = wing[i + 1]; for (const out of [0, 0.022]) p.quad(V(sd * (x0 + out), 0.115 - h0, z0), V(sd * (x0 + out), 0.115 + h0, z0), V(sd * (x1 + out), 0.115 + h1, z1), V(sd * (x1 + out), 0.115 - h1, z1), out ? '#3f434c' : '#2c2f36'); p.quad(V(sd * x0, 0.115 + h0, z0), V(sd * (x0 + 0.022), 0.115 + h0, z0), V(sd * (x1 + 0.022), 0.115 + h1, z1), V(sd * x1, 0.115 + h1, z1), '#4a4e58') }
      p.quad(V(sd * 0.236, 0.103, 0.13), V(sd * 0.236, 0.127, 0.13), V(sd * 0.21, 0.07, 0.24), V(sd * 0.21, 0.046, 0.24), WEB); p.box(0.01, 0.036, 0.04, sd * 0.208, 0.056, 0.25, CLIP, undefined, 0, 0, 0.3 * sd)
      // a shoulder strap: padded, bowed out from the back panel, down to its webbing
      const strap = [[0.67, -0.11], [0.61, -0.185], [0.45, -0.21], [0.27, -0.19], [0.14, -0.135]]
      loft(p, strap.map(([yy, zz], i) => { const xx = sd * (0.07 + 0.022 * i), wide = 0.034 - 0.004 * Math.abs(i - 1.5), thick = 0.022; return [V(xx - wide, yy, zz), V(xx + wide, yy, zz), V(xx + wide, yy, zz - thick), V(xx - wide, yy, zz - thick)] }), (i) => (i % 2 ? '#3f434c' : '#34373f'))
      p.quad(V(sd * 0.15, 0.14, -0.14), V(sd * 0.166, 0.14, -0.14), V(sd * 0.19, 0.06, -0.1), V(sd * 0.174, 0.06, -0.1), WEB)
    }
    // a bottle in one side pocket
    p.add(new THREE.CylinderGeometry(0.042, 0.042, 0.2, 9), M(0.222, 0.2, 0.005), '#3d8fb8'); p.add(new THREE.CylinderGeometry(0.026, 0.04, 0.03, 9), M(0.222, 0.315, 0.005), '#3d8fb8'); p.add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 9), M(0.222, 0.343, 0.005), '#f1f1ee')
    // and the tent's spare poles in the other, folded, in their bag
    p.add(new THREE.CylinderGeometry(0.03, 0.034, 0.46, 7), M(-0.224, 0.3, 0.0, 1, 1, 1, 0, 0, 0.05), '#6d7a45'); p.add(new THREE.TorusGeometry(0.034, 0.006, 3, 8), M(-0.236, 0.5, 0.0, 1, 1, 1, Math.PI / 2, 0, 0), WEB)
    // the mat, rolled and strapped on top
    p.add(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 11), M(0, 0.9, -0.01, 1, 1, 1, 0, 0, Math.PI / 2), '#3d6f9a')
    for (const sx of [-0.16, 0.16]) p.add(new THREE.TorusGeometry(0.078, 0.008, 4, 11), M(sx, 0.9, -0.01, 1, 1, 1, 0, Math.PI / 2, 0), '#22242a')
    for (let i = 0; i < 6; i++) p.add(new THREE.TorusGeometry(0.02 + i * 0.011, 0.004, 3, 9), M(-0.251, 0.9, -0.01, 1, 1, 1, 0, Math.PI / 2, 0), '#2f587c')         // its rolled end
    // the ice axe, carried as they are: its head down through the loop, its shaft up under a strap
    axe(p, V(0.125, 0.69, 0.212), V(0.125, 0.1, 0.19), 0, '#e2732a')
    p.box(0.05, 0.022, 0.012, 0.125, 0.5, 0.215, WEB)
    // the helmet, clipped on by its chin strap: a shell with a rib down it, vents, a rim, the clips for a lamp
    const hm = new THREE.Matrix4().makeTranslation(-0.085, 0.57, 0.225).multiply(new THREE.Matrix4().makeRotationX(1.25)).multiply(new THREE.Matrix4().makeRotationZ(0.25))
    const hk = new Kit()
    hk.add(new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), M(0, 0, 0, 1, 0.86, 1.14), '#f1f1ee', (c, _x, yy) => { if (yy < 0.016) c.set('#e2732a'); else if (yy > 0.085) c.set('#fbfbf8'); else if (yy < 0.04) c.set('#e4e4df') })
    for (const sd of [-1, 1]) for (const zz of [-0.045, 0, 0.045]) hk.box(0.008, 0.008, 0.03, sd * 0.05, 0.083, zz, '#3a3c44', undefined, 0, 0, -sd * 0.5)
    hk.box(0.04, 0.028, 0.02, 0, 0.022, 0.128, '#22242a'); hk.add(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), M(0, 0.022, 0.14, 1, 1, 1, Math.PI / 2, 0, 0), '#f6f0c8')       // the lamp on its band
    put(p, hk, hm)
    put(k, p, tip)
  }

  /** Two coils of rope by a rock, and the rack: carabiners on a sling, a belay plate, quickdraws, two oxygen bottles. */
  _rope(k, low) {
    const x = -0.72, z = 1.66, y = low(x, z)
    k.add(stone(47, 0.3, 0.2, 0.24, 0.15), M(x - 0.12, y + 0.1, z - 0.16, 1, 1, 1, 0, 0.7, 0), '#807b75')
    // the first: laid flat, nine turns, tied round with its own tail
    const coil = (at, tilt, yaw, colours, turns = 9) => {
      const m = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(tilt))
      const c = new Kit()
      for (let i = 0; i < turns; i++) {
        const r = 0.2 - 0.012 * (i % 3) + 0.01 * hash(i * 3.1 + turns)
        c.add(new THREE.TorusGeometry(r, 0.021, 5, 18), M(0.012 * (hash(i * 7.7) - 0.5), 0.012 * (hash(i * 4.3) - 0.5), (i - turns / 2) * 0.019, 1, 1, 1, 0.07 * (hash(i * 9.9) - 0.5), 0.07 * (hash(i * 2.9) - 0.5), i), colours[i % colours.length])
      }
      for (let i = 0; i < 6; i++) c.add(new THREE.TorusGeometry(0.1, 0.02, 4, 10), M(0, 0.2, 0, 1, 1, 1, Math.PI / 2, 0, 0).multiply(M(0, 0, (i - 2.5) * 0.03, 0.42, 1, 1)), colours[(i + 1) % colours.length])     // the wraps
      put(k, c, m)
    }
    coil(V(x + 0.22, y + 0.1, z + 0.12), Math.PI / 2 - 0.1, 0.4, ['#1fa89a', '#23b8a8', '#198f84', '#e0559a'])
    coil(V(x - 0.02, y + 0.33, z - 0.02), 0.5, 0.7, ['#e8792b', '#f08a3a', '#d96c22', '#2c2e35'], 8)
    // the rack: a sling laid in a curve, with a carabiner every hand's width, and two quickdraws
    const biner = (bx, bz, yaw, colour) => {
      const by = low(bx, bz) + 0.012
      k.add(new THREE.TorusGeometry(0.05, 0.011, 4, 10), M(bx, by, bz, 0.68, 1.25, 1, Math.PI / 2, 0, yaw), colour)
      k.box(0.012, 0.012, 0.085, bx + Math.cos(yaw) * 0.028, by + 0.004, bz - Math.sin(yaw) * 0.028, '#f1f1ee', undefined, 0, yaw + Math.PI / 2, 0)      // the gate
    }
    const sx = x + 0.62, sz = z + 0.05
    for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36; bar(k, V(sx + Math.cos(a) * 0.3 - 0.3, low(sx, sz) + 0.01, sz + Math.sin(a) * 0.3), V(sx + Math.cos(a + 0.36) * 0.3 - 0.3, low(sx, sz) + 0.01, sz + Math.sin(a + 0.36) * 0.3), 0.012, '#f2b31f', 4) }
    ;[['#d9dde3', 0.3], ['#e2732a', 1.2], ['#4f8fd0', 2.2], ['#d9dde3', 0.8], ['#c94a8f', 1.7]].forEach(([c, yaw], i) => { const a = -0.8 + i * 0.42; biner(sx + Math.cos(a) * 0.37 - 0.3, sz + Math.sin(a) * 0.37, yaw, c) })
    for (const [dx, dz, c] of [[0.3, -0.32, '#e0559a'], [0.42, -0.26, '#4f8fd0']]) {
      const a = V(x + dx, low(x + dx, z + dz) + 0.012, z + dz), b = a.clone().add(V(0.2, 0, 0.07))
      bar(k, a, b, 0.014, c, 4); biner(a.x - 0.04, a.z - 0.014, 0.35, '#d9dde3'); biner(b.x + 0.04, b.z + 0.014, 0.35, '#8a8f99')
    }
    // two oxygen bottles, lying against the pack's rock
    for (const [bx, bz, yaw, c] of [[-1.5, 1.22, 0.5, '#e8792b'], [-1.38, 1.36, 0.62, '#f2b31f']]) {
      const by = low(bx, bz) + 0.075, m = M(bx, by, bz, 1, 1, 1, Math.PI / 2, 0, yaw), b = new Kit()
      b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 9), null, c)
      b.add(new THREE.SphereGeometry(0.07, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), M(0, 0.23, 0), c)
      b.add(new THREE.CylinderGeometry(0.022, 0.03, 0.06, 6), M(0, 0.32, 0), '#c9ced6'); b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 6), M(0, 0.36, 0), '#2c2e35')
      b.add(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 9), M(0, -0.05, 0), '#f1f1ee')
      put(k, b, m)
    }
  }

  /** The second axe and a pair of poles planted in the ground; boots by the door. */
  _tools(k, low) {
    const ax = 1.2, az = 1.0, ay = low(ax, az)
    axe(k, V(ax, ay - 0.06, az), V(ax + 0.1, ay + 0.6, az - 0.05), 1.2, '#2f6fb0')
    for (const [dx, lean] of [[0.2, 0.1], [0.29, -0.09]]) {
      const foot = V(ax + dx, low(ax + dx, az + 0.1) - 0.05, az + 0.1), head = foot.clone().add(V(lean, 1.12, 0.03))
      bar(k, foot, head, 0.009, '#b9bec7', 5)
      bar(k, head.clone().add(V(0, -0.15, 0)), head, 0.017, '#22242a', 6)                                    // the grip
      k.add(new THREE.CylinderGeometry(0.04, 0.045, 0.012, 8), M(foot.x + lean * 0.11, foot.y + 0.13, foot.z, 1, 1, 1), '#e2732a')     // the basket
      bar(k, head, head.clone().add(V(lean * 0.4, -0.2, 0.04)), 0.005, '#e2732a', 4)                         // the wrist strap
    }
    // crampons, one on the other, by the boots
    for (const s of [0, 1]) {
      const cx = 0.28 + s * 0.05, cz = 1.42 + s * 0.04, cy = low(cx, cz) + 0.03 + s * 0.035, c = new Kit()
      for (const [w, d, zz] of [[0.1, 0.11, 0.07], [0.085, 0.08, -0.08]]) { c.box(w, 0.008, 0.012, 0, 0, zz + d / 2, '#f2b31f'); c.box(w, 0.008, 0.012, 0, 0, zz - d / 2, '#f2b31f'); for (const sd of [-1, 1]) { c.box(0.012, 0.008, d, sd * w / 2, 0, zz, '#f2b31f'); for (const pz of [-d / 2, d / 2]) c.tri(V(sd * w / 2 - 0.012, 0, zz + pz), V(sd * w / 2 + 0.012, 0, zz + pz), V(sd * w / 2 * 1.15, -0.035, zz + pz), '#c9ced6') } }
      c.box(0.02, 0.006, 0.07, 0, 0, 0, '#2c2e35')
      for (const sd of [-0.03, 0.03]) c.tri(V(sd - 0.01, 0, 0.125), V(sd + 0.01, 0, 0.125), V(sd, -0.02, 0.165), '#c9ced6')      // the front points
      c.box(0.12, 0.012, 0.012, 0, 0.02, 0.02, '#e2732a')
      put(k, c, new THREE.Matrix4().makeTranslation(cx, cy, cz).multiply(new THREE.Matrix4().makeRotationY(0.9 - s * 0.5)).multiply(new THREE.Matrix4().makeRotationX(s ? Math.PI : 0)))
    }
    // his boots: one standing, the other fallen over against nothing, as they were kicked off
    const bx = 0.6, bz = 1.1
    boot(k, new THREE.Matrix4().makeTranslation(bx, low(bx, bz) + 0.009, bz).multiply(new THREE.Matrix4().makeRotationY(-0.3)), false)
    const cx2 = 0.82, cz2 = 1.24
    boot(k, new THREE.Matrix4().makeTranslation(cx2, low(cx2, cz2) + 0.058, cz2).multiply(new THREE.Matrix4().makeRotationY(0.5)).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 + 0.05)), true)
  }

  /** A bamboo mast behind the tent and two wands in front of it: the prayer flags are strung between their tops (main.js hangs them). */
  _mast(k, low) {
    const cane = (x, z, tall, lean, r) => {
      const foot = V(x, low(x, z) - 0.1, z), top = foot.clone().add(V(lean[0], tall + 0.1, lean[1]))
      const N = Math.round(tall / 0.5)
      for (let i = 0; i < N; i++) {
        const a = foot.clone().lerp(top, i / N), b = foot.clone().lerp(top, (i + 1) / N), r0 = r * (1 - 0.35 * i / N), r1 = r * (1 - 0.35 * (i + 1) / N)
        bar(k, a, b, r0, i % 2 ? '#c9b071' : '#bfa565', 6, r1)
        k.add(new THREE.CylinderGeometry(r1 * 1.22, r1 * 1.22, 0.02, 6), new THREE.Matrix4().compose(b, new THREE.Quaternion().setFromUnitVectors(UP, top.clone().sub(foot).normalize()), V(1, 1, 1)), '#a58d55')      // a joint
      }
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + x, s = 0.09 + 0.04 * hash(i * 3.3 + x); k.add(stone(31 + i + x * 7, s * 1.2, s * 0.75, s, 0.15), M(x + Math.cos(a) * 0.13, low(x, z) + s * 0.3, z + Math.sin(a) * 0.13, 1, 1, 1, 0, a, 0), i % 2 ? '#847f79' : '#77726d') }
      return top
    }
    const mast = cane(0.1, -1.32, 3.3, [0.05, -0.08], 0.032)
    const left = cane(-1.62, 1.95, 2.25, [-0.07, 0.06], 0.02), right = cane(1.58, 2.0, 2.25, [0.07, 0.06], 0.02)
    // strings, in the camp's own space: from the mast over the tent to each wand, and across between the wands
    this.strings = [[mast, left, 0.42], [mast, right, 0.42], [left, right, 0.3]]
  }

  /** The strings of flags, as ends in the planet's space. */
  flagLines() { return this.strings.map(([a, b, sag]) => ({ from: a.clone().applyMatrix4(this.inPlanet), to: b.clone().applyMatrix4(this.inPlanet), sag })) }

  /** A gas stove on a flat stone with a pot on, a mug beside it. */
  _kitchen(k, low) {
    const x = 0.95, z = 1.85, y = low(x, z)
    k.add(stone(88, 0.36, 0.2, 0.3, 0.12), M(x, y + 0.045, z, 1, 1, 1, 0, 0.3, 0), '#8b8680')
    const top = y + 0.145
    k.add(new THREE.CylinderGeometry(0.055, 0.06, 0.07, 8), M(x, top + 0.035, z), '#d0452f')                   // the gas can
    k.add(new THREE.CylinderGeometry(0.02, 0.03, 0.04, 6), M(x, top + 0.09, z), '#8a8f99')                     // the burner
    for (let i = 0; i < 3; i++) { const a = i * 2.094; bar(k, V(x, top + 0.1, z), V(x + Math.cos(a) * 0.07, top + 0.118, z + Math.sin(a) * 0.07), 0.005, '#8a8f99', 4) }
    k.add(new THREE.CylinderGeometry(0.085, 0.078, 0.1, 14), M(x, top + 0.17, z), '#aeb4be', (c, _x, yy) => { if (yy < top + 0.14) c.offsetHSL(0.02, 0.05, -0.16) })     // the pot, its foot blackened
    k.add(new THREE.TorusGeometry(0.086, 0.005, 4, 14), M(x, top + 0.221, z, 1, 1, 1, Math.PI / 2, 0, 0), '#c5cad3')
    k.add(new THREE.CylinderGeometry(0.06, 0.086, 0.016, 14), M(x, top + 0.232, z), '#8a8f99')
    k.add(new THREE.CylinderGeometry(0.012, 0.016, 0.02, 6), M(x, top + 0.248, z), '#22242a')
    bar(k, V(x + 0.085, top + 0.19, z), V(x + 0.19, top + 0.2, z + 0.02), 0.008, '#22242a', 4)                 // its handle
    k.add(new THREE.CylinderGeometry(0.035, 0.03, 0.065, 8), M(x - 0.17, top + 0.03, z + 0.08), '#2f6fb0')     // the mug
    k.add(new THREE.TorusGeometry(0.022, 0.006, 4, 8), M(x - 0.21, top + 0.032, z + 0.08), '#2f6fb0')
    this.potAt = V(x, top + 0.25, z); this.flameAt = V(x, top + 0.105, z)
    // the flame under it: blue, its own mesh so it can be put out
    const f = new Kit()
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; f.tri(V(Math.cos(a) * 0.028, 0, Math.sin(a) * 0.028), V(Math.cos(a + 1) * 0.028, 0, Math.sin(a + 1) * 0.028), V(Math.cos(a + 0.5) * 0.036, 0.022, Math.sin(a + 0.5) * 0.036), i % 2 ? '#7fc4ff' : '#4f9dff') }
    this.flame = f.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), false)
    this.flame.position.copy(this.flameAt)
    this.frame.add(this.flame)
  }

  /** The lantern, on a stone to the right of the door: a green tank, a glass with the light in it, a hood and a wire handle. */
  _lantern(low) {
    const x = 0.95, z = 0.72, y = low(x, z)
    const k = new Kit()
    k.add(stone(73, 0.2, 0.13, 0.17, 0.14), M(x, y + 0.07, z, 1, 1, 1, 0, 1.1, 0), '#847f79')
    const b = y + 0.17
    k.add(new THREE.CylinderGeometry(0.07, 0.08, 0.075, 10), M(x, b + 0.037, z), '#2e6b4a')
    k.add(new THREE.CylinderGeometry(0.05, 0.068, 0.02, 10), M(x, b + 0.085, z), '#c9ced6')
    k.add(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), M(x + 0.085, b + 0.04, z, 1, 1, 1, 0, 0, Math.PI / 2), '#22242a')            // the valve
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; bar(k, V(x + Math.cos(a) * 0.052, b + 0.09, z + Math.sin(a) * 0.052), V(x + Math.cos(a) * 0.052, b + 0.215, z + Math.sin(a) * 0.052), 0.004, '#c9ced6', 4) }
    k.add(new THREE.CylinderGeometry(0.075, 0.06, 0.03, 10), M(x, b + 0.23, z), '#2e6b4a')
    k.add(new THREE.CylinderGeometry(0.03, 0.06, 0.03, 10), M(x, b + 0.258, z), '#27583d')
    k.add(new THREE.TorusGeometry(0.075, 0.004, 3, 12, Math.PI), M(x, b + 0.25, z, 1, 1.25, 1, 0, 0.6, 0), '#c9ced6')                   // the handle
    this.lamp = k.mesh(flatPaint({ roughness: 0.6, metalness: 0.2 }))
    this.frame.add(this.lamp)
    // the glass and the light in it
    this.glassPaint = new THREE.MeshBasicMaterial({ color: '#ffd28a', toneMapped: false })
    this.glass = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.12, 10), this.glassPaint)
    this.glass.position.set(x, b + 0.155, z)
    this.frame.add(this.glass)
    this.lightAt = V(x, b + 0.16, z)
    const halo = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffc46a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })
    this.halo = new THREE.Sprite(halo); this.halo.position.copy(this.lightAt); this.halo.scale.setScalar(1.5)
    this.halo.raycast = () => {}
    this.frame.add(this.halo)
  }

  /** @param {{ on: boolean, calm: boolean, light: number }} o   `on`: somebody is on the island and the game has begun */
  update(dt, { on = true, calm = false, light = 1, camera = null, height = 600 } = {}) {
    if (camera) this.steam.update(dt, camera, height)
    this.burn += ((on ? 1 : 0) - this.burn) * Math.min(1, dt * 2.5)
    this.t += dt
    const flick = calm ? 1 : 0.92 + 0.08 * Math.sin(this.t * 11) * Math.sin(this.t * 3.7)
    this.glassPaint.color.set('#ffd28a').multiplyScalar((0.22 + 0.9 * this.burn * flick) * (0.6 + 0.4 * light))
    this.halo.material.opacity = 0.55 * this.burn * flick
    this.flame.visible = this.burn > 0.3
    if (!on || calm) { this.flap.rotation.x = 0; return }
    this.flame.scale.y = 0.8 + 0.4 * Math.abs(Math.sin(this.t * 17))
    this.flap.rotation.x = 0.07 * Math.sin(this.t * 1.9) + 0.03 * Math.sin(this.t * 4.3)                      // the wind has the flap
    if ((this.steamT -= dt) < 0) {
      this.steamT = rnd(0.18, 0.4)
      this.steam.spawn(this.potAt, V(rnd(0.05, 0.22), rnd(0.25, 0.45), rnd(-0.06, 0.06)), '#ffffff', rnd(0.07, 0.12), rnd(1.1, 1.9), 0, 0.3, 2.2)
    }
  }
}

/**
 * A high-altitude double boot, its toe to +z and its sole on the ground at 0: a lugged sole with a rocker at the
 * toe and a welt for a crampon at each end, a rubber rand, an insulated upper that rises over the instep into the
 * shaft, a tongue laced through hooks, a strap across the cuff, a padded collar and a loop to pull it on by.
 */
function boot(k, m, left) {
  const b = new Kit(), sd = left ? -1 : 1, N = 12
  const SOLE = '#1b1c20', MID = '#d8b12c', RAND = '#27282d', OR = ['#e2732a', '#d96a24', '#ea7d33'], CUFF = '#2c2e35', IN = '#131417'
  // one slice across it at height y, from its heel at z0 to its toe at z1, half as wide as w: a foot's shape,
  // fuller at the ball than the heel and swung a little to its outer side
  const slice = (y, z0, z1, w, lift = 0) => Array.from({ length: N }, (_, j) => {
    const a = j / N * Math.PI * 2 + Math.PI / N, c = Math.cos(a), sn = Math.sin(a), z = (z0 + z1) / 2 + (z1 - z0) / 2 * Math.sign(c) * Math.pow(Math.abs(c), 0.8)
    return V(sn * w * (0.84 + 0.16 * c) + sd * 0.007 * Math.max(0, c), y + lift * Math.max(0, (z - 0.06) / 0.1) ** 2, z)
  })
  const shape = [
    [0.0, -0.138, 0.15, 0.05, 0.016], [0.028, -0.147, 0.159, 0.058, 0.012], [0.04, -0.147, 0.159, 0.058, 0.01],      // the sole
    [0.05, -0.143, 0.155, 0.055, 0.008],                                                                           // the midsole's stripe
    [0.088, -0.139, 0.151, 0.0525, 0.003],                                                                         // the rand
    [0.12, -0.137, 0.137, 0.0505], [0.146, -0.135, 0.072, 0.0485], [0.19, -0.131, 0.014, 0.0465], [0.26, -0.129, 0.002, 0.0475], [0.325, -0.135, 0.014, 0.0515],   // the upper, over the instep and up the shaft
    [0.356, -0.139, 0.022, 0.0545],                                                                                // the collar
    [0.358, -0.125, 0.008, 0.041], [0.3, -0.12, 0.0, 0.037]]                                                       // and down inside it
  const tone = (i, j) => i < 2 ? SOLE : i === 2 ? MID : i === 3 ? RAND : i === 9 ? CUFF : i >= 10 ? IN : (i === 8 && (j < 2 || j > 9)) ? '#c95f1e' : OR[(i * 2 + j) % 3]
  loft(b, shape.map(r => slice(...r)), tone)
  // the tread: blocks of lug under the ball and the heel
  for (const [z, w] of [[-0.118, 0.03], [-0.086, 0.034], [-0.006, 0.036], [0.03, 0.04], [0.066, 0.04], [0.1, 0.036]]) for (const t of [-1, 1]) b.box(w, 0.012, 0.024, t * (w / 2 + 0.003), -0.004 + (z > 0.06 ? 0.016 * ((z - 0.06) / 0.1) ** 2 : 0), z, '#0f1012')
  b.box(0.056, 0.009, 0.012, 0, 0.056, -0.148, '#7d828c'); b.box(0.044, 0.008, 0.01, sd * 0.004, 0.064, 0.157, '#7d828c')        // the welts
  // the tongue up the front, and the lacing over it: through hooks, crossed, tied in a bow at the top
  const way = [[0.114, 0.139], [0.146, 0.075], [0.19, 0.017], [0.26, 0.005], [0.33, 0.017]], line = []
  for (let i = 0; i < way.length - 1; i++) for (let u = 0; u < 2; u++) line.push([way[i][0] + (way[i + 1][0] - way[i][0]) * u / 2, way[i][1] + (way[i + 1][1] - way[i][1]) * u / 2])
  line.push(way[way.length - 1])
  for (let i = 0; i < line.length - 1; i++) {
    const [y0, z0] = line[i], [y1, z1] = line[i + 1]
    b.quad(V(-0.014, y0, z0 + 0.001), V(0.014, y0, z0 + 0.001), V(0.014, y1, z1 + 0.001), V(-0.014, y1, z1 + 0.001), i % 2 ? '#3a3c44' : '#32343b')
    for (const t of [-1, 1]) { bar(b, V(t * 0.015, y0, z0 + 0.0035), V(-t * 0.015, y1, z1 + 0.0035), 0.0021, i % 2 ? '#e9d27c' : '#dcc26a', 4); b.box(0.006, 0.006, 0.006, t * 0.017, y0, z0, '#8a8f99') }
  }
  const [ty, tz] = line[line.length - 1]
  for (const t of [-1, 1]) { b.tri(V(0, ty, tz + 0.006), V(t * 0.028, ty + 0.01, tz + 0.01), V(t * 0.025, ty - 0.012, tz + 0.013), '#e9d27c'); bar(b, V(0, ty, tz + 0.006), V(t * 0.016, ty - 0.045, tz + 0.016), 0.002, '#dcc26a', 4) }
  // the strap across the cuff, to its buckle on the outer side
  const lo = slice(0.283, -0.131, 0.01, 0.0485), hi = slice(0.309, -0.133, 0.013, 0.05), out = (p) => V(p.x * 1.06, p.y, p.z + (p.z > -0.06 ? 0.004 : 0))
  for (let j = 0; j < N; j++) { const j1 = (j + 1) % N; if (lo[j].z < -0.1 && lo[j1].z < -0.1) continue; b.quad(out(lo[j]), out(lo[j1]), out(hi[j1]), out(hi[j]), '#17181b') }
  b.box(0.006, 0.024, 0.022, sd * 0.053, 0.296, -0.02, '#aeb4be')
  b.add(new THREE.TorusGeometry(0.015, 0.0045, 4, 8), M(0, 0.366, -0.136, 1, 1, 1, 0, Math.PI / 2, 0), '#17181b')                // the loop to pull it on by
  b.tri(V(sd * 0.053, 0.205, -0.08), V(sd * 0.052, 0.245, -0.05), V(sd * 0.051, 0.205, -0.02), MID)                             // its maker's mark
  put(k, b, m)
}

/** An ice axe from the spike at `foot` to its head at `head`: a shaft, a pick and an adze, a leash. `yaw`: which way the pick points. */
function axe(k, foot, head, yaw, colour) {
  const dir = head.clone().sub(foot).normalize(), side = V(Math.cos(yaw), 0, Math.sin(yaw)).addScaledVector(dir, -V(Math.cos(yaw), 0, Math.sin(yaw)).dot(dir)).normalize()
  bar(k, foot.clone().addScaledVector(dir, 0.06), head, 0.012, colour, 6)
  bar(k, foot, foot.clone().addScaledVector(dir, 0.07), 0.003, '#c9ced6', 5, 0.012)                               // the spike
  bar(k, head.clone().addScaledVector(dir, -0.2), head.clone().addScaledVector(dir, -0.05), 0.0145, '#22242a', 6)   // the grip
  // the pick curves down to a point; the adze is a short flat blade the other way
  const h0 = head.clone().addScaledVector(dir, 0.012)
  const pick = [h0, h0.clone().addScaledVector(side, 0.09).addScaledVector(dir, -0.012), h0.clone().addScaledVector(side, 0.17).addScaledVector(dir, -0.06)]
  bar(k, pick[0], pick[1], 0.012, '#c9ced6', 4, 0.01); bar(k, pick[1], pick[2], 0.01, '#c9ced6', 4, 0.002)
  const adze = h0.clone().addScaledVector(side, -0.075)
  bar(k, h0, adze, 0.011, '#c9ced6', 4)
  const across = V().crossVectors(dir, side).normalize()
  k.quad(adze.clone().addScaledVector(across, 0.028), adze.clone().addScaledVector(across, -0.028), adze.clone().addScaledVector(side, -0.035).addScaledVector(across, -0.034).addScaledVector(dir, -0.02), adze.clone().addScaledVector(side, -0.035).addScaledVector(across, 0.034).addScaledVector(dir, -0.02), '#b9bec7')
  k.add(new THREE.SphereGeometry(0.018, 6, 4), M(h0.x, h0.y, h0.z), '#8a8f99')
}

let _glow = null
/** A soft round light, for the lantern's halo. */
function glowTexture() {
  if (_glow) return _glow
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  _glow = new THREE.CanvasTexture(c); _glow.colorSpace = THREE.SRGBColorSpace
  return _glow
}
