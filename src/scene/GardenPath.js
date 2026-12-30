// Meadow's garden path: stepping stones from where he lands to each thing on the island and down to the
// dock, flower beds planted along it, and a few shrubs at its bends. The grass is kept off the stones
// (MeadowLife is told where they lie) and the beds are planted by MeadowLife, so they sway with the rest.
//
// Built here. Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, lerp, standing } from './lowpoly.js'

const STONE = ['#d8d1c0', '#cdc5b2', '#c6bfad', '#ddd6c7', '#d2c9b4']          // pale limestone, warm against the grass
const LEAVES = ['#3f8f3a', '#4aa043', '#57ad4c', '#368634', '#62b653']
const BLOSSOM = ['#ffffff', '#ffd6e8', '#fff1a6']
const GAP = 0.44                                                               // from the middle of one stone to the next: a short stride

/** A flagstone: an uneven five or six sided slab, flat on top, its edge sloped where it was split. */
function flag(seed, r, tall) {
  const n = 5 + Math.floor(hash(seed * 1.7) * 3), turn = hash(seed * 2.9) * 6.283, k = new Kit(), top = [], foot = []
  const long = 1.05 + hash(seed * 6.1) * 0.4, cut = Math.floor(hash(seed * 8.7) * n)          // longer one way than the other, and one corner knocked off
  for (let i = 0; i < n; i++) {
    const a = turn + (i + (hash(seed + i * 3.1) - 0.5) * 0.62) / n * Math.PI * 2, far = r * (0.8 + hash(seed + i * 7.3) * 0.34) * (i === cut ? 0.8 : 1)
    const x = Math.cos(a - turn) * far * long, z = Math.sin(a - turn) * far / Math.sqrt(long), cs = Math.cos(turn), sn = Math.sin(turn)
    top.push(V((x * cs - z * sn) * 0.9, tall + (hash(seed + i * 5.9) - 0.5) * 0.01, (x * sn + z * cs) * 0.9))
    foot.push(V((x * cs - z * sn) * 1.05, -0.03, (x * sn + z * cs) * 1.05))
  }
  const mid = V(0, tall + 0.004, 0), base = new THREE.Color(STONE[Math.floor(hash(seed * 4.3) * STONE.length)]), c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    k.tri(mid, top[j], top[i], c.copy(base).offsetHSL(0, 0, (hash(seed + i * 11.1) - 0.5) * 0.035).getHex())
    k.quad(top[i], top[j], foot[j], foot[i], c.copy(base).offsetHSL(0, 0.02, -0.1 - hash(seed + i * 13.7) * 0.05).getHex())
  }
  return k.geometry()
}

/** A shrub: three or four rounded masses of leaf grown into each other, some in flower. */
function shrub(k, at, seed, size) {
  const F = standing(at, null, hash(seed) * 6.283), n = 3 + (hash(seed * 2.3) > 0.5 ? 1 : 0), flowers = hash(seed * 5.1) > 0.4
  const tint = BLOSSOM[Math.floor(hash(seed * 6.7) * BLOSSOM.length)]
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + hash(seed + i) * 0.9, far = i ? size * (0.3 + hash(seed + i * 3.3) * 0.2) : 0, r = size * (i ? 0.36 + hash(seed + i * 4.1) * 0.14 : 0.5)
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v), y = p.getY(v), z = p.getZ(v), q = 1 + (hash(seed * 9.1 + i * 31 + Math.round(x * 30) * 1.3 + Math.round(y * 30) * 7.1 + Math.round(z * 30) * 13.7) - 0.5) * 0.3
      p.setXYZ(v, x * q, Math.max(y * q * 0.82, -0.55), z * q)
    }
    const leaf = LEAVES[(i + Math.floor(hash(seed * 3.7) * LEAVES.length)) % LEAVES.length]
    k.add(g, new THREE.Matrix4().multiplyMatrices(F, M(Math.cos(a) * far, r * 0.62, Math.sin(a) * far, r, r, r, 0, hash(seed + i * 8.3) * 6.283, 0)), leaf,
      (c, _x, _y, _z, f) => c.offsetHSL((hash(f * 0.37 + seed) - 0.5) * 0.02, 0, (hash(f * 1.3 + seed * 2) - 0.5) * 0.07))
    if (!flowers) continue
    for (let b = 0; b < 5; b++) {
      const u = hash(seed + i * 17 + b * 5.3) * 6.283, w = 0.25 + hash(seed + i * 19 + b * 7.1) * 0.9, d = V(Math.cos(u) * Math.sin(w), Math.cos(w) * 0.82, Math.sin(u) * Math.sin(w))
      k.add(new THREE.OctahedronGeometry(size * 0.055, 0), new THREE.Matrix4().multiplyMatrices(F, M(Math.cos(a) * far + d.x * r * 1.02, r * 0.62 + d.y * r * 1.02, Math.sin(a) * far + d.z * r * 1.02)), tint)
    }
  }
}

export class GardenPath {
  /**
   * @param {object} o
   * @param {THREE.Vector3[][]} o.ways        each way as points on the ground, in the order it is walked
   * @param {THREE.Vector3} o.hub             where the ways meet: a ring of stones round it
   * @param {(dir: THREE.Vector3) => THREE.Vector3 | null} o.landAt   the island's ground along a line from the planet's middle
   * @param {{way: number, from: number, to: number, kind: number, tints: string[]}[]} [o.beds]   stretches of a way (0 to 1) planted on both sides
   * @param {{at: THREE.Vector3, size: number}[]} [o.shrubs]
   */
  constructor({ ways, hub, landAt, beds = [], shrubs = [] }) {
    this.group = new THREE.Group(); this.group.name = 'meadow:path'
    this.stones = []                                                           // where each lies, and how far it reaches: no grass there
    this.plants = []                                                           // what the beds hold: { p, kind, tint }
    const k = new Kit()
    const on = (p) => landAt(p.clone().normalize()) || p
    // Kit.add paints one colour over a shape; the flagstones bring their own, so they are added face by face
    const layOwn = (g, m) => { g.applyMatrix4(m); const p = g.attributes.position.array, c = g.attributes.color.array; for (let i = 0; i < p.length; i++) { k.p.push(p[i]); k.c.push(c[i]) } g.dispose() }
    const place = (at, toward, seed, r) => {
      const p = on(at)
      layOwn(flag(seed, r, 0.04), standing(p, toward))
      this.stones.push({ at: p, r: r * 1.05 })
    }
    // the ring where the ways meet
    const upHub = hub.clone().normalize(), ref = V().crossVectors(upHub, Math.abs(upHub.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), ref2 = V().crossVectors(upHub, ref)
    place(hub, hub.clone().add(ref), 11, 0.27)
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; place(hub.clone().addScaledVector(ref, Math.cos(a) * 0.52).addScaledVector(ref2, Math.sin(a) * 0.52), hub, 20 + i * 3, 0.15 + hash(i * 5.1) * 0.03) }
    // each way: a stone a stride, a little to one side and then the other
    this.lines = ways.map(pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal'))
    this.lines.forEach((line, w) => {
      const lead = line.getPointAt(0).distanceTo(hub) < 0.05 ? 0.75 : 0.42          // clear of the ring where the ways meet; a way that branches off another starts a stride on
      const long = line.getLength(), n = Math.max(2, Math.round((long - lead) / GAP))
      for (let i = 0; i <= n; i++) {
        const t = Math.min(1, (lead + (long - lead) * i / n) / long), p = line.getPointAt(t), tan = line.getTangentAt(t), up = p.clone().normalize(), side = V().crossVectors(tan, up).normalize(), seed = 100 + w * 97 + i * 7
        place(p.clone().addScaledVector(side, (i % 2 ? 1 : -1) * 0.045 + (hash(seed) - 0.5) * 0.05), p.clone().add(tan), seed, 0.185 + hash(seed * 2.1) * 0.04)
      }
    })
    this.paving = k.mesh(flatPaint({ roughness: 0.9 }))
    this.paving.raycast = () => {}
    this.group.add(this.paving)
    // the beds: flowers in rows down both sides of a stretch, close planted, each stretch a kind and two colours of its own
    for (const b of beds) {
      const line = this.lines[b.way], long = line.getLength()
      for (let s = b.from * long; s <= b.to * long; s += 0.17) {
        const t = s / long, p = line.getPointAt(t), tan = line.getTangentAt(t), up = p.clone().normalize(), side = V().crossVectors(tan, up).normalize()
        for (const d of [-1, 1]) for (const row of [0, 1]) {
          const seed = s * 31.7 + d * 5 + row * 13 + b.way * 101
          if (hash(seed) > 0.86) continue
          const at = p.clone().addScaledVector(side, d * (0.36 + row * 0.15 + (hash(seed * 1.9) - 0.5) * 0.07)).addScaledVector(tan, (hash(seed * 2.7) - 0.5) * 0.12)
          this.plants.push({ p: on(at), kind: b.kind, tint: b.tints[(Math.floor(s / 0.17) + row + (hash(seed * 4.1) > 0.8 ? 1 : 0)) % b.tints.length], tall: lerp(0.9, 1.15, hash(seed * 6.3)) * (row ? 1 : 0.86) })
        }
      }
    }
    // the shrubs
    const g = new Kit()
    shrubs.forEach((s, i) => shrub(g, on(s.at), 300 + i * 41, s.size))
    this.shrubsAt = shrubs.map(s => ({ at: on(s.at), r: s.size * 0.62 }))
    this.shrubPosts = this.shrubsAt.map(s => { const o = new THREE.Object3D(); o.position.copy(s.at); this.group.add(o); return o })   // one for each, for what must know where it stands
    this.shrubs = g.mesh(flatPaint({ roughness: 0.8 }))
    this.shrubs.raycast = () => {}
    this.group.add(this.shrubs)
  }
}
