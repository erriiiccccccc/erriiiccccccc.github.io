// The forge on Lava: an anvil on an oak stump, a hearth of coals, a trough, and a hammer and tongs that work a
// blade with nobody holding them (Eric, 30 Dec 2026: "make the anvil and toosl keep striking, without pressing f
// ... sparks non stop sometiomes makuing the DING DING DING sound like professional movies ... abit creepy").
// It heats the blade, hammers it, turns it, hammers it, now and then quenches it, and starts again: it is never
// finished. When he comes close it stops, the hammer turns to him, and then it rings the bare anvil three times.
//
// Everything is in the anvil's space (`frame`): the ground under the stump at 0, +x along the anvil to its horn,
// +z to the side people come from. Whoever is not there stands at -z.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, lerp, stone, Dots } from './lowpoly.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
const UP = V(0, 1, 0)
const STUMP = 0.42, FACE = STUMP + 0.372                                    // the stump's top; the anvil's face
const TROUGH_H = 0.46
const HEARTH = V(-1.12, 0, -0.18), TROUGH = V(0.7, 0, -0.8)
const ease = (t) => t * t * (3 - 2 * t)
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp01 = (t) => Math.min(1, Math.max(0, t))
const HOT = [[0, '#000000'], [0.18, '#2a0603'], [0.4, '#a01f08'], [0.62, '#f2560c'], [0.82, '#ff8f1f'], [1, '#ffc24a']].map(([t, c]) => [t, new THREE.Color(c)])
/** The colour iron glows at `heat` (0 cold, 1 white hot). */
function glowAt(heat, out) {
  for (let i = 1; i < HOT.length; i++) if (heat <= HOT[i][0]) return out.copy(HOT[i - 1][1]).lerp(HOT[i][1], (heat - HOT[i - 1][0]) / (HOT[i][0] - HOT[i - 1][0]))
  return out.copy(HOT[HOT.length - 1][1])
}
/** A bar from `a` to `b`. */
const bar = (k, a, b, r, colour, sides = 6, r2 = r) => k.add(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), sides), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), colour)
/** Skin over rings of points (each the same count, each a closed loop), capped at both ends. */
function loft(k, rings, colour) {
  const tone = (i) => typeof colour === 'function' ? colour(i) : colour
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], n = a.length; for (let j = 0; j < n; j++) k.quad(a[j], a[(j + 1) % n], b[(j + 1) % n], b[j], tone(i)) }
  for (const [ring, flip, i] of [[rings[0], true, 0], [rings[rings.length - 1], false, rings.length - 1]]) {
    const c = ring.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / ring.length)
    for (let j = 0; j < ring.length; j++) flip ? k.tri(c, ring[(j + 1) % ring.length], ring[j], tone(i)) : k.tri(c, ring[j], ring[(j + 1) % ring.length], tone(i))
  }
}

/** The anvil: foot, waist, body, a face of bright steel with its two holes, the step and the horn. Its foot at 0, horn to +x. */
function anvil(k) {
  const IRON = ['#727783', '#676c78', '#7b808c', '#6d727e']
  const slab = (y, a, b, ox = 0, c = 0.018) => [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([x, z]) => V(x + ox, y, z))
  loft(k, [slab(0, 0.215, 0.125), slab(0.05, 0.215, 0.125), slab(0.085, 0.165, 0.09, 0, 0.03), slab(0.15, 0.115, 0.06, 0, 0.022), slab(0.215, 0.12, 0.062, 0, 0.022), slab(0.262, 0.185, 0.08), slab(0.275, 0.2, 0.086)], (i) => IRON[i % 4])
  loft(k, [slab(0.275, 0.26, 0.088, -0.05, 0.012), slab(0.36, 0.26, 0.088, -0.05, 0.012)], '#787d89')
  loft(k, [slab(0.36, 0.256, 0.085, -0.05, 0.01), slab(0.372, 0.254, 0.083, -0.05, 0.012)], '#cdd3dd')          // the face: worn bright
  // the step, a finger lower, and the horn drawn out to a point
  const round = (x, cy, ry, rz) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2 + Math.PI / 8; return V(x, cy + Math.sin(a) * ry, Math.cos(a) * rz) })
  loft(k, [round(0.2, 0.31, 0.052, 0.09), round(0.27, 0.308, 0.05, 0.078), round(0.36, 0.31, 0.04, 0.056), round(0.45, 0.315, 0.027, 0.034), round(0.53, 0.322, 0.013, 0.014), round(0.565, 0.326, 0.003, 0.003)], (i) => i > 1 ? '#9499a5' : '#7b808c')
  // the hardy hole (square) and the pritchel hole (round), in the heel
  k.box(0.034, 0.004, 0.034, -0.235, 0.3725, 0, '#0b0b0d')
  k.add(new THREE.CylinderGeometry(0.011, 0.011, 0.004, 8), M(-0.175, 0.3725, 0.04), '#0b0b0d')
  // hammer marks: a few bright nicks along the face's edge
  for (const [x, z] of [[-0.02, 0.07], [0.09, -0.066], [0.14, 0.05], [-0.1, -0.05]]) k.box(0.03, 0.003, 0.012, x, 0.3735, z, '#c9ced6')
}

/**
 * A trough hewn from one block of basalt: its rim at `h`, hollowed, to hold water. Its sides lean in a little to
 * a rim with a worn edge; chisel marks run down it; the hollow goes down dark to the water.
 * (Its rings run the other way round from `loft`'s other users here, so its faces are turned out: it was built
 * inside out and showed only the far wall's inside. Eric, 30 Dec 2026: "the water pot ... is also bugged".)
 */
function basin(k, at, rx, rz, h, seed) {
  const n = 12, ring = (r, y, wob, lift = 0) => Array.from({ length: n }, (_, q) => {
    const i = n - 1 - q, a = i / n * Math.PI * 2 + 0.2, w = 1 + wob * (hash(seed + i * 3.1) - 0.5)
    // a block with its corners knocked off, not a bowl
    const c = Math.cos(a), sn = Math.sin(a), sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.7)
    return V(at.x + sq(c) * rx * r * w, at.y + y + lift * (hash(seed + i * 7.7) - 0.5), at.z + sq(sn) * rz * r * w)
  })
  const TONE = [['#55575f', '#5d5f69', '#62646e'], ['#676973', '#6e707a', '#62646e'], ['#74767f', '#7c7e88', '#6c6e78'], ['#8a8c95', '#7f818a', '#93959e'], ['#4a4c54', '#43454c', '#50525a'], ['#17191d', '#1c1e23', '#141519']]
  loft(k, [ring(1.14, -0.12, 0.1), ring(1.17, h * 0.3, 0.1), ring(1.1, h * 0.8, 0.1), ring(1.04, h, 0.08, 0.035), ring(0.82, h, 0.05, 0.03), ring(0.77, h - 0.06, 0.05), ring(0.72, h - 0.16, 0.05)], (i, q) => TONE[Math.min(5, i)][(q * 2 + i) % 3])
}

/** The bellows: the nozzle at 0 pointing +x, the boards back along -x. The top board is hinged at the nozzle; the skin is built
 *  open to 45 degrees, so scaling its height by tan(angle) fits it between the boards at any angle. */
function bellows() {
  const OUT = [[-0.02, 0.04], [-0.1, 0.075], [-0.22, 0.15], [-0.36, 0.2], [-0.48, 0.185], [-0.57, 0.125], [-0.62, 0.05]]              // [x, half its width]
  const edge = [...OUT.map(([x, w]) => V(x, 0, w)), ...OUT.slice().reverse().map(([x, w]) => V(x, 0, -w))]
  const board = (k, y0, y1) => {
    loft(k, [edge.map((q) => q.clone().setY(y0)), edge.map((q) => q.clone().setY(y1))], '#7a5231')
    const y = y1 > 0 ? y1 + 0.001 : y0 - 0.001
    for (let i = 1; i < edge.length - 1; i++) if (i !== OUT.length - 1 && i !== OUT.length) k.add(new THREE.SphereGeometry(0.0085, 5, 4), M(edge[i].x * 0.95 - 0.012, y, edge[i].z * 0.9), '#c9a45a')      // brass tacks
    bar(k, V(-0.6, (y0 + y1) / 2, 0), V(-0.84, (y0 + y1) / 2, 0), 0.02, '#6a4528', 6, 0.016)                                          // its handle
  }
  const g = new THREE.Group(), base = new Kit(), top = new Kit(), skin = new Kit()
  board(base, -0.024, 0)
  bar(base, V(-0.06, -0.012, 0), V(0.3, -0.012, 0), 0.034, '#30323a', 8, 0.015)                                                       // the nozzle
  base.add(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), M(-0.03, -0.012, 0, 1, 1, 1, 0, 0, Math.PI / 2), '#565a63')              // its collar
  board(top, 0, 0.024)
  top.add(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 8), M(-0.36, 0.027, 0), '#2a1a10')                                           // the valve's leather flap
  // the skin: five rings from the bottom board to the top, the second and fourth folded in
  const FOLD = [1, 0.8, 0.97, 0.8, 1]
  const rings = FOLD.map((f, r) => edge.map((q) => V(q.x * (f < 1 ? 0.97 : 1), -q.x * r / 4, q.z * f)))
  for (let r = 0; r < 4; r++) for (let i = 0; i < edge.length - 1; i++) skin.quad(rings[r][i], rings[r][i + 1], rings[r + 1][i + 1], rings[r + 1][i], (r + i) % 2 ? '#4a2c1c' : '#3d2417')
  const wood = flatPaint({ roughness: 0.8 })
  const lid = new THREE.Group(); lid.add(top.mesh(wood))
  const hide = skin.mesh(flatPaint({ roughness: 0.95, side: THREE.DoubleSide }))
  g.add(base.mesh(wood), hide, lid)
  return { group: g, lid, hide }
}

export class Forge {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      the ground under the stump (planet space)
   * @param {THREE.Vector3} o.faces   a point on the side people come from: +z
   */
  constructor({ planet, ground, at, faces }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = faces.clone().sub(o).addScaledVector(up, -faces.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'lava:forge'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    const low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : 0 }
    this.hearthAt = HEARTH.clone().setY(low(HEARTH.x, HEARTH.z)); this.troughAt = TROUGH.clone().setY(low(TROUGH.x, TROUGH.z))
    // things he cannot walk through (main.js blocks them): [object, radius]
    this.posts = [[0, 0, 0.36], [this.hearthAt.x, this.hearthAt.z, 0.47], [this.troughAt.x, this.troughAt.z, 0.4]].map(([x, z, r]) => { const p = new THREE.Object3D(); p.position.set(x, 0, z); this.frame.add(p); return [p, r] })
    this._still(low)
    this._tools()
    // sparks off the blade, embers off the coals, steam off the trough: they fall to the planet's middle
    const down = V(0, -o.length(), 0)
    this.sparks = new Dots(260, down, 1, 0.25); this.embers = new Dots(60, down, 0.9, 0.3); this.steam = new Dots(70, down, 0.55, 0.75)
    for (const d of [this.sparks, this.embers, this.steam]) this.frame.add(d.points)
    this.sparks.material.blending = THREE.AdditiveBlending; this.embers.material.blending = THREE.AdditiveBlending
    this.heat = 0.2; this.fire = 0.4; this.t = 0; this.cycle = 0; this.pump = 0; this.pumpTo = 0; this.light = 1
    this.queue = []; this.seg = null; this.s = 0; this._was = 0
    this.events = []                                    // for main.js to sound: ['tink' | 'ting' | 'ding' | 'hiss' | 'fire', how loud 0..1]
    this.watching = 0; this.watchWait = 6; this.onWatch = null       // onWatch(): he has come close and it has turned to him
    this.look = V(0, 0, 1)
    this._pose = { ...this.onAnvil, roll: 0, rein: -0.5 }; this._hand = { at: V(0.06, FACE + 0.1, -0.42), yaw: Math.PI, lift: 0.5 }
    this.lit = [this.still, this.anvil, this.hammer, this.tongs, this.bellows.group, this.water]      // what takes the island's light (the blade and the coals glow by themselves)
    this._heatUp()
    this._step(0.0001)
  }

  /** What stands still: the stump and anvil, the hearth, the trough, a rack of tools. */
  _still(low) {
    const k = new Kit()
    // the stump: bark in strips, the cut top, two iron hoops with rivets
    const BARK = ['#4a3323', '#553a27', '#402b1d', '#5c4130', '#463020'], N = 18
    const wide = (i, y) => { const j = (i + N) % N, f = (y + 0.12) / (STUMP + 0.12); return lerp(0.36 + 0.07 * Math.max(0, Math.sin(j * 1.75 + 0.6)) ** 3, 0.305, Math.min(1, f * 2.2)) + 0.016 * (hash(j * 5.3 + Math.round(y * 40)) - 0.5) }      // roots flare at its foot
    const P = (i, y) => { const a = i / N * Math.PI * 2, r = wide(i, y); return V(Math.cos(a) * r, y, Math.sin(a) * r) }
    const LEVELS = [-0.12, 0.05, 0.2, STUMP]
    for (let i = 0; i < N; i++) {
      for (let l = 0; l < 3; l++) k.quad(P(i + 1, LEVELS[l]), P(i, LEVELS[l]), P(i, LEVELS[l + 1]), P(i + 1, LEVELS[l + 1]), BARK[Math.floor(hash(i * 3.7 + l * 11) * 5)])
      const a0 = P(i, STUMP), a1 = P(i + 1, STUMP), b0 = a0.clone().multiplyScalar(0.86).setY(STUMP), b1 = a1.clone().multiplyScalar(0.86).setY(STUMP)
      k.quad(a1, a0, b0, b1, '#d9b47c')                                                  // sapwood
      k.tri(V(0.02, STUMP, -0.01), b1, b0, i % 2 ? '#b98e58' : '#b0864f')                  // heartwood
    }
    for (const r of [0.08, 0.15, 0.21]) k.add(new THREE.TorusGeometry(r, 0.003, 3, 18), M(0.02, STUMP + 0.001, -0.01, 1, 1, 1, Math.PI / 2, 0, 0), '#8a6337')
    for (const y of [0.33]) {
      const r = 0.318
      k.add(new THREE.CylinderGeometry(r, r + 0.003, 0.04, 14, 1, true), M(0, y, 0), '#24262b')
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + y; k.add(new THREE.SphereGeometry(0.011, 5, 4), M(Math.cos(a) * (r + 0.004), y, Math.sin(a) * (r + 0.004)), '#5a5e66') }
    }
    const an = new Kit(); anvil(an)
    this.anvil = an.mesh(flatPaint({ roughness: 0.5, metalness: 0.12 })); this.anvil.position.y = STUMP
    this.frame.add(this.anvil)
    for (const [x, z] of [[-0.17, 0.1], [0.17, 0.1], [-0.17, -0.1], [0.17, -0.1]]) k.box(0.035, 0.03, 0.035, x, STUMP + 0.062, z, '#1f2126')      // the spikes that hold its foot down

    // the hearth: a ring of basalt blocks round a bed of coals
    const H = this.hearthAt
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, r = 0.36, h = 0.3 + 0.07 * Math.sin(i * 2.9)
      if (i === 0) continue                                                              // the gap the blade goes in by
      k.add(stone(31 + i * 7, 0.15, h, 0.13, 0.18), M(H.x + Math.cos(a) * r, H.y + h * 0.42, H.z + Math.sin(a) * r, 1, 1, 1, 0, -a, 0), ['#3b3c44', '#45464e', '#33343b'][i % 3])
    }
    k.add(new THREE.CylinderGeometry(0.33, 0.36, 0.2, 10), M(H.x, H.y + 0.1, H.z), '#1a1716')
    // the trough: a block of basalt hollowed out
    const T = this.troughAt
    basin(k, T, 0.36, 0.27, TROUGH_H, 77)
    // the bellows' rest: a block under its boards
    k.add(stone(52, 0.2, 0.19, 0.17, 0.12), M(H.x - 0.86, H.y + 0.1, H.z), '#3b3c44')
    // the rack behind: two posts and a rail, with a pair of tongs, a small hammer and a punch hung on it
    const R = V(-0.25, low(-0.25, -1.0), -1.02), RAIL = 0.98, WOOD = '#5a3d27', DARK = '#26282e'
    for (const x of [-0.42, 0.42]) { bar(k, V(R.x + x, R.y - 0.1, R.z), V(R.x + x, R.y + RAIL + 0.05, R.z), 0.032, WOOD, 6, 0.027) }
    bar(k, V(R.x - 0.5, R.y + RAIL, R.z), V(R.x + 0.5, R.y + RAIL, R.z), 0.022, '#6a4a30')
    const hang = (x, make) => { k.add(new THREE.TorusGeometry(0.018, 0.005, 4, 8), M(R.x + x, R.y + RAIL - 0.03, R.z + 0.02), '#6c7078'); make(V(R.x + x, R.y + RAIL - 0.05, R.z + 0.03)) }
    hang(-0.27, (p) => { for (const s of [-1, 1]) { bar(k, p.clone().add(V(s * 0.012, 0, 0)), p.clone().add(V(-s * 0.02, -0.42, 0)), 0.0075, DARK); bar(k, p.clone().add(V(-s * 0.02, -0.42, 0)), p.clone().add(V(-s * 0.008, -0.56, 0)), 0.009, DARK) } })
    hang(0.0, (p) => { bar(k, p, p.clone().add(V(0, -0.36, 0)), 0.012, '#7a5632'); k.box(0.1, 0.05, 0.045, p.x, p.y - 0.385, p.z, '#2d2f36') })
    hang(0.26, (p) => { bar(k, p, p.clone().add(V(0, -0.3, 0)), 0.011, DARK, 6, 0.004) })
    // the coals: lumps that glow, brighter when the fire is blown; the water in the trough
    const c = new Kit()
    const EMBER = ['#ff8a1e', '#ffb53a', '#e8420c', '#b3210a', '#ffd76a', '#f25c0f']
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.03 + (i % 6) * 0.045; c.add(stone(5 + i, 0.058, 0.04, 0.05, 0.3), M(H.x + Math.cos(a) * r, H.y + 0.2 + (i % 3) * 0.014 - r * 0.08, H.z + Math.sin(a) * r, 1, 1, 1, i, i * 2, 0), EMBER[i % 6]) }
    this.coalPaint = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    this.coals = c.mesh(this.coalPaint, false)
    this.frame.add(this.coals)
    for (let i = 0; i < 9; i++) { const a = i * 2.1 + 0.5, r = 0.17 + (i % 3) * 0.05; k.add(stone(90 + i, 0.05, 0.035, 0.045, 0.3), M(H.x + Math.cos(a) * r, H.y + 0.225 + (i % 2) * 0.012, H.z + Math.sin(a) * r, 1, 1, 1, i, i, 0), i % 3 ? '#16130f' : '#2a2520') }      // charcoal not yet caught
    this.still = k.mesh(flatPaint({ roughness: 0.82 }))
    this.frame.add(this.still)
    this.water = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14).rotateX(-Math.PI / 2).scale(1.52, 1, 1.14), new THREE.MeshStandardMaterial({ color: '#2c4a57', roughness: 0.1, metalness: 0.2 }))
    this.water.position.set(T.x, T.y + TROUGH_H - 0.085, T.z)             // (its edge is inside the stone all the way round)
    this.frame.add(this.water)
    // the bellows, its nozzle between two of the hearth's stones
    this.bellows = bellows()
    this.bellows.group.position.set(H.x - 0.58, H.y + 0.3, H.z); this.bellows.group.rotation.z = -0.13
    this.frame.add(this.bellows.group)
  }

  /** What moves: the hammer; the tongs and the blade they hold. */
  _tools() {
    // the hammer: a cross-peen head on an ash handle. The hand is at 0, the head out along -z, its face down.
    const h = new Kit(), L = 0.42
    bar(h, V(0, 0, 0.09), V(0, 0, -L - 0.03), 0.0155, '#b98a55', 7, 0.0135)
    h.add(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 7), M(0, 0, 0.085, 1, 1, 1, Math.PI / 2, 0, 0), '#8a6337')            // the handle's swell at its end
    const head = (y0, y1, a, b, colour) => loft(h, [[[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => V(x, y0, z - L)), [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => V(x, y1, z - L))], colour)
    head(-0.062, -0.05, 0.03, 0.03, '#b7bcc5')                                          // its face, bright from work
    head(-0.05, 0.022, 0.034, 0.034, '#4d515b')
    loft(h, [[[-0.034, -0.034], [0.034, -0.034], [0.034, 0.034], [-0.034, 0.034]].map(([x, z]) => V(x, 0.022, z - L)), [[-0.034, -0.007], [0.034, -0.007], [0.034, 0.007], [-0.034, 0.007]].map(([x, z]) => V(x, 0.082, z - L))], '#5a5e69')      // the peen
    for (const s of [-1, 1]) h.box(0.006, 0.04, 0.03, s * 0.036, -0.014, -L, '#565a63')                                           // the cheeks
    this.hammer = new THREE.Group(); this.swing = new THREE.Group()
    const hm = h.mesh(flatPaint({ roughness: 0.45, metalness: 0.4 }))
    this.swing.add(hm); this.hammer.add(this.swing); this.frame.add(this.hammer)
    this.reach = L

    // the tongs and the blade: the grip at 0, the blade out along +x, the reins back along -x
    this.held = new THREE.Group(); this.frame.add(this.held)
    const t = new Kit(), IRON = '#292b31'
    for (const s of [-1, 1]) {
      bar(t, V(0.035, 0.004 * s, s * 0.011), V(-0.085, 0, -s * 0.004), 0.0085, IRON)                    // jaw
      bar(t, V(-0.085, 0, -s * 0.004), V(-0.5, 0, -s * 0.034), 0.0075, IRON, 6, 0.006)                  // rein
    }
    t.add(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 8), M(-0.085, 0, 0), '#4a4e57')                // the rivet
    this.tongs = t.mesh(flatPaint({ roughness: 0.5, metalness: 0.45 }))
    this.tongs.rotation.y = -0.5                                                                          // the reins go back to where a left hand would be (`rein`)
    this.held.add(this.tongs)
    // the blade: a tang, and a leaf of steel drawn to a point. It is one colour, and it glows by its heat.
    const b = new Kit(), half = 0.006
    const outline = [[-0.03, 0.009], [0.09, 0.011], [0.115, 0.03], [0.5, 0.027], [0.6, 0.016], [0.66, 0]]
    for (let i = 0; i < outline.length - 1; i++) {
      const [x0, w0] = outline[i], [x1, w1] = outline[i + 1]
      for (const s of [-1, 1]) {
        const a = V(x0, 0, 0), c = V(x1, 0, 0), e0 = V(x0, 0, s * w0), e1 = V(x1, 0, s * w1), t0 = V(x0, half, s * w0 * 0.25), t1 = V(x1, half, s * w1 * 0.25), u0 = V(x0, -half, s * w0 * 0.25), u1 = V(x1, -half, s * w1 * 0.25)
        void a; void c
        const q = (p0, p1, p2, p3) => s > 0 ? b.quad(p0, p1, p2, p3, '#ffffff') : b.quad(p3, p2, p1, p0, '#ffffff')
        q(V(x0, half, 0), t0, t1, V(x1, half, 0)); q(t0, e0, e1, t1); q(e0, u0, u1, e1); q(u0, V(x0, -half, 0), V(x1, -half, 0), u1)
      }
    }
    this.bladePaint = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, color: '#4b4e56', roughness: 0.42, metalness: 0.7, emissive: '#000000', emissiveIntensity: 1 })
    this.blade = b.mesh(this.bladePaint)
    this.held.add(this.blade)
  }

  /** Where the hammer's head is, in the world. */
  headAt(out) { return this.swing.localToWorld(out.set(0, 0.05, -this.reach)) }

  // ── what it does ──────────────────────────────────────────────────────────────
  _push(T, run, begin = null) { this.queue.push({ T, run, begin }) }

  /** The blade is carried to a place: the hand that holds the tongs goes there over `T`. `to`: { grip, yaw, tilt, roll }. */
  _carry(T, to, lift = 0.16) {
    let from
    this._push(T, (s) => {
      const e = ease(s), p = this._pose
      p.grip.lerpVectors(from.grip, to.grip, e); p.grip.y += Math.sin(s * Math.PI) * lift
      p.yaw = lerp(from.yaw, to.yaw, e); p.tilt = lerp(from.tilt, to.tilt, e); p.roll = lerp(from.roll, to.roll ?? from.roll, e); p.rein = lerp(from.rein, to.rein ?? -0.5, e)
      this._rest(Math.min(1, s * 3))
    }, () => { from = { ...this._pose, grip: this._pose.grip.clone() } })
  }
  get onAnvil() { return { grip: V(-0.21, FACE + 0.011, 0.0), yaw: 0, tilt: 0 } }
  get inFire() { const h = this.hearthAt; return { grip: V(h.x + 0.64, h.y + 0.31, h.z + 0.02), yaw: Math.PI, tilt: -0.08, rein: 0.5 } }
  get inWater() { const t = this.troughAt; return { grip: V(t.x - 0.02, t.y + 1.2, t.z + 0.02), yaw: 0.2, tilt: -1.45 } }

  /** The hammer waits a hand's breadth over the anvil's heel. `k`: how far it has got there. */
  _rest(k) {
    const h = this._hand
    h.at.lerp(V(-0.02, FACE + 0.1, -this.reach), k * 0.2); h.lift += (0.34 - h.lift) * k * 0.2; h.yaw += (Math.PI - h.yaw) * k * 0.2
  }

  /** One blow: up, down, and off the work. `on`: 'blade' or 'anvil'; `big`: a full swing that rings. */
  _blow(on, big = false, x = rnd(-0.02, 0.2), T = big ? 0.86 : rnd(0.5, 0.58)) {
    const top = big ? 1.5 : rnd(1.0, 1.25), hitAt = big ? 0.7 : 0.72
    let from
    this._push(T, (s, c) => {
      const h = this._hand, y = FACE + 0.062 + (on === 'blade' ? 0.014 : 0.003)
      h.at.lerpVectors(from, V(x, y, -this.reach), Math.min(1, s * 2.5)); h.yaw += (Math.PI - h.yaw) * 0.25
      if (s < hitAt * 0.72) h.lift = lerp(this._lift0, top, ease(s / (hitAt * 0.72)))
      else if (s < hitAt) h.lift = top * (1 - ((s - hitAt * 0.72) / (hitAt * 0.28)) ** 2)
      else h.lift = 0.3 * Math.sin((s - hitAt) / (1 - hitAt) * Math.PI * 0.5) ** 0.7
      if (c.crossed(hitAt)) this._hit(on, big, V(x, FACE + (on === 'blade' ? 0.02 : 0.004), 0))
    }, () => { from = this._hand.at.clone(); this._lift0 = this._hand.lift })
  }

  _hit(on, big, at) {
    const hot = on === 'blade' ? this.heat : 0
    this.events.push([big ? 'ding' : on === 'blade' ? 'tink' : 'ting', big ? 1 : on === 'blade' ? 0.55 + 0.3 * Math.random() : 0.4])
    this._jolt = 1
    if (on === 'blade') this.heat = Math.max(0.08, this.heat - 0.085)
    // sparks: a fan of them off a hot blade, a few off bare steel
    const n = on === 'blade' ? Math.round(8 + 26 * hot) : big ? 10 : 3
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, out = rnd(0.5, 2.6) * (0.5 + hot), upv = rnd(0.3, 2.2)
      this.sparks.spawn(at, V(Math.cos(a) * out, upv, Math.sin(a) * out * 0.8 + 0.25), ['#fff3c4', '#ffd166', '#ff9a2e', '#ffffff'][i % 4], rnd(0.016, 0.034), rnd(0.25, 0.75), 6.5, 0.6, -0.6)
    }
  }

  /** A set of blows on the blade, in a smith's rhythm: some followed by a light one on the bare face. */
  _work(n) {
    for (let i = 0; i < n; i++) {
      this._blow('blade')
      if (Math.random() < 0.34) this._blow('anvil', false, rnd(-0.16, -0.06), 0.3)
    }
  }
  /** The tongs turn the blade over. */
  _turn() {
    let r0
    this._push(0.42, (s) => { const p = this._pose; p.roll = r0 + Math.PI * ease(s); p.grip.y = FACE + 0.011 + 0.05 * Math.sin(s * Math.PI); this._rest(s) }, () => { r0 = this._pose.roll })
  }
  /** Three slow blows on the bare anvil, the blade held aside. It rings. */
  _toll() {
    this._carry(0.5, { grip: V(-0.36, FACE + 0.2, 0.08), yaw: -0.5, tilt: 0.3 }, 0.05)
    for (let i = 0; i < 3; i++) this._blow('anvil', true, 0.02)
    this._carry(0.45, this.onAnvil, 0.04)
  }
  /** Into the coals, the fire blown up, and back out bright. */
  _heatUp() {
    this._carry(0.9, this.inFire)
    this._push(2.3, (s, c) => {
      const k = clamp01((s - 0.06) / 0.8) * 3                                           // three pushes of the bellows
      this.pumpTo = Math.sin(k * Math.PI) ** 2
      for (const at of [0.06, 0.06 + 0.8 / 3, 0.06 + 1.6 / 3]) if (c.crossed(at + 0.05)) this.events.push(['puff', 0.7])
      this.fire = Math.max(this.fire, 0.45 + 0.55 * this.pumpTo)
      this.heat = Math.max(this.heat, clamp01(s * 1.25))
      this._pose.grip.x = this.inFire.grip.x + 0.012 * Math.sin(s * 14)                 // it is worked about in the coals
      this._rest(1)
      // while it waits the hammer taps the bare face, as a smith keeps time
      this._hand.lift = 0.34 + 0.2 * Math.abs(Math.sin(s * Math.PI * 3)) * (s > 0.2 && s < 0.85 ? 1 : 0)
      if (c.crossed(0.37) || c.crossed(0.7)) { this.events.push(['ting', 0.22]); this._jolt = 0.4 }
    })
    this._carry(0.85, this.onAnvil)
  }
  /** Into the trough: it hisses and steams; then it is held up and looked at. */
  _quench() {
    this._carry(0.8, this.inWater, 0.3)
    this._push(1.5, (s, c) => {
      const p = this._pose, w = this.inWater
      p.grip.y = w.grip.y - 0.5 * Math.sin(Math.min(1, s * 2.2) * Math.PI * 0.5) + 0.5 * clamp01((s - 0.72) / 0.28)
      if (c.crossed(0.16)) this.events.push(['hiss', 0.4 + 0.6 * this.heat])
      if (s > 0.16 && s < 0.75) {
        this.heat = Math.max(0.03, this.heat - 0.05)
        const t = this.troughAt
        for (let i = 0; i < 2; i++) this.steam.spawn(V(t.x + rnd(-0.12, 0.12), t.y + TROUGH_H, t.z + rnd(-0.08, 0.08)), V(rnd(-0.15, 0.15), rnd(0.5, 1.1), rnd(-0.15, 0.15)), i ? '#ffffff' : '#e8e4df', rnd(0.12, 0.2), rnd(1.2, 2.2), 0, 0.5, 2.2)
      }
      this._rest(1)
    })
    this._carry(0.7, { grip: V(-0.3, FACE + 0.42, 0.12), yaw: 0.25, tilt: 0.55 }, 0.1)     // held up to the light
    this._push(1.3, (s) => { this._pose.roll += 0.02 * Math.sin(s * Math.PI * 2); this._rest(1) })
  }

  /** What comes next: it has no end. */
  _plan() {
    this.cycle++
    this._work(4 + Math.floor(Math.random() * 3))
    this._turn()
    this._work(3 + Math.floor(Math.random() * 3))
    if (this.cycle % 2 === 0) this._toll()
    if (this.cycle % 3 === 0) this._quench()
    this._heatUp()
  }

  /**
   * Each frame.
   * @param {object} o
   * @param {boolean} o.on        somebody is on the island, and the game has begun
   * @param {THREE.Vector3 | null} o.him   where he is, in the world
   */
  update(dt, { on = true, calm = false, him = null, camera = null, height = 600, light = 1 } = {}) {
    this.light = light
    if (camera) { this.sparks.update(dt, camera, height); this.embers.update(dt, camera, height); this.steam.update(dt, camera, height) }
    if (!on || calm) { this.events.length = 0; this._paint(dt); return }
    dt = Math.min(dt, 0.05)
    // he has come close: it stops, turns to him, and tolls
    this.watchWait -= dt
    if (him && this.watching === 0) {
      const d = this.frame.worldToLocal(_v.copy(him)); d.y = 0
      if (d.length() < 1.75 && this.watchWait < 0) { this.events.push(['stare', 1]); this.watching = 0.0001; this.queue.length = 0; this.seg = null; this._lift0 = this._hand.lift }
    }
    if (this.watching > 0) this._watch(dt, him)
    else this._step(dt)
    // embers off the coals, more when the fire is blown
    if ((this._emberT = (this._emberT ?? 0) - dt) < 0) {
      this._emberT = lerp(0.55, 0.04, clamp01((this.fire - 0.4) / 0.6))
      const h = this.hearthAt
      this.embers.spawn(V(h.x + rnd(-0.18, 0.18), h.y + 0.26, h.z + rnd(-0.18, 0.18)), V(rnd(-0.12, 0.12), rnd(0.5, 1.3), rnd(-0.12, 0.12)), ['#ffb347', '#ff7a1e', '#ffe08a'][Math.floor(Math.random() * 3)], rnd(0.014, 0.03), rnd(0.8, 1.7), -0.25, 0.5, -0.5)
    }
    this.fire += (0.4 - this.fire) * (1 - Math.exp(-dt * 0.9)); this.heat = Math.max(0.05, this.heat - dt * 0.012)
    this._paint(dt)
  }

  /** It has stopped for him. 0..0.7 the hammer comes up; to 2.6 it turns to him and holds; then it tolls, and goes on. */
  _watch(dt, him) {
    this.watching += dt
    const w = this.watching, h = this._hand
    if (w < 2.7) {
      h.lift += (0.95 - h.lift) * (1 - Math.exp(-dt * 4))
      h.at.lerp(V(0.02, FACE + 0.36, -0.2), 1 - Math.exp(-dt * 3))
      if (him && w > 0.55) {                                              // its face comes round to him, slowly
        const d = this.frame.worldToLocal(_v.copy(him)).sub(h.at), to = Math.atan2(-d.x, -d.z), off = Math.atan2(Math.sin(to - h.yaw), Math.cos(to - h.yaw))
        h.yaw += off * (1 - Math.exp(-dt * 2.2))
      }
      if (w > 1.5 && !this._told) { this._told = true; this.onWatch?.() }
    } else if (!this._tolling) {
      this._tolling = true
      for (let i = 0; i < 3; i++) this._blow('anvil', true, 0.02, 0.95)
      this._carry(0.5, this.onAnvil, 0.04)
    } else {
      this._step(dt)
      if (!this.seg && !this.queue.length) { this.watching = 0; this._tolling = false; this._told = false; this.watchWait = 28 }
    }
  }

  _step(dt) {
    this.t += dt
    let left = dt
    for (let guard = 0; guard < 6; guard++) {
      if (!this.seg) {
        if (!this.queue.length) { if (this.watching > 0) return; this._plan() }
        this.seg = this.queue.shift(); this.s = 0; this.seg.begin?.()
      }
      const T = this.seg.T, room = (1 - this.s) * T, was = this.s
      const go = Math.min(left, room); this.s = Math.min(1, this.s + go / T)
      this.seg.run(this.s, { crossed: (k) => was < k && this.s >= k })
      left -= go
      if (this.s >= 1) this.seg = null
      if (left <= 1e-6) break
    }
  }

  /** Put everything where it is, and colour what glows. */
  _paint(dt) {
    const p = this._pose, h = this._hand
    this._jolt = Math.max(0, (this._jolt ?? 0) - dt * 9)
    this.held.position.copy(p.grip); this.held.position.y -= 0.004 * this._jolt
    this.held.rotation.set(p.roll, p.yaw, p.tilt, 'YZX')
    this.hammer.position.copy(h.at); this.hammer.rotation.y = h.yaw
    this.swing.rotation.x = h.lift
    this.anvil.position.y = STUMP - 0.003 * this._jolt
    this.tongs.rotation.y = p.rein
    glowAt(this.heat, this.bladePaint.emissive); this.bladePaint.emissiveIntensity = 0.75 + 0.55 * this.heat
    this.bladePaint.color.set('#5a5e68').multiplyScalar(this.light)
    this.coalPaint.color.setScalar((0.42 + 0.7 * this.fire + 0.05 * Math.sin(this.t * 9) * this.fire) * (0.6 + 0.4 * this.light))
    this.pump += (this.pumpTo - this.pump) * Math.min(1, dt * 14); this.pumpTo = 0
    const open = 0.4 + 0.022 * Math.sin(this.t * 1.5) - 0.27 * this.pump                  // it breathes a little even at rest
    this.bellows.lid.rotation.z = -open; this.bellows.hide.scale.y = Math.tan(open)
  }
}
const _v = new THREE.Vector3()
