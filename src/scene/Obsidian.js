// Obsidian on Lava (Eric, 30 Dec 2026: "lets do this obsidian shard - but no need keep showing my skill please -
// idw it to be like a flexing thing i want it to be nice"). Sprays of black volcanic glass standing out of the
// rock: they say nothing and do nothing but catch the light, glint, and ring softly like glass when he comes by.
import * as THREE from 'three'
import { V, Kit, flatPaint, hash, Dots } from './lowpoly.js'
import { reflection } from './propKit.js'

const GLASS = ['#35304e', '#1d1a2c', '#6a5c9c', '#141219', '#3a5478', '#9d8fd0', '#1c2434']
const rnd = (a, b) => a + Math.random() * (b - a)

/** One blade of glass from `foot` along `dir`: five-sided, widest low down, struck off to a slanted edge at its tip. */
function shard(k, foot, dir, len, wide, seed, tips) {
  const side = V().crossVectors(dir, Math.abs(dir.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), fore = V().crossVectors(side, dir).normalize()
  const turn = hash(seed) * 6.283, flat = 0.5 + 0.3 * hash(seed * 3.3)
  const ring = (t, r, twist, n = 5) => Array.from({ length: n }, (_, i) => {
    const a = turn + twist + i / n * Math.PI * 2 + 0.5 * (hash(seed + i * 7.1 + t * 13) - 0.5), w = r * (0.8 + 0.4 * hash(seed + i * 2.3 + t * 5))
    return foot.clone().addScaledVector(dir, t * len).addScaledVector(side, Math.cos(a) * w).addScaledVector(fore, Math.sin(a) * w * flat)
  })
  const rings = [ring(-0.12, wide * 1.05, 0), ring(0.3, wide, 0.12), ring(0.72, wide * 0.7, 0.3), ring(0.9, wide * 0.36, 0.42)]
  let f = Math.floor(hash(seed * 1.7) * 7)
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 5; i++) k.quad(rings[r][i], rings[r][(i + 1) % 5], rings[r + 1][(i + 1) % 5], rings[r + 1][i], GLASS[(f += 3) % 7])
  // the tip: an edge, higher at one end
  const top = rings[3], a = top[0].clone().lerp(top[1], 0.5).addScaledVector(dir, len * 0.1), b = top[2].clone().lerp(top[3], 0.5).lerp(top[4], 0.3).addScaledVector(dir, len * 0.04)
  k.tri(top[0], top[1], a, GLASS[(f += 3) % 7]); k.quad(top[1], top[2], b, a, GLASS[(f += 3) % 7]); k.tri(top[2], top[3], b, GLASS[(f += 3) % 7])
  k.tri(top[3], top[4], b, GLASS[(f += 3) % 7]); k.quad(top[4], top[0], a, b, GLASS[(f += 3) % 7])
  tips.push(a)
}

export class Obsidian {
  /**
   * @param {object} o
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point (planet space)
   * @param {{ at: THREE.Vector3, size?: number, seed?: number }[]} o.spots   where each spray stands (planet space)
   */
  constructor({ ground, spots }) {
    this.group = new THREE.Group(); this.group.name = 'lava:obsidian'
    const k = new Kit()
    this.at = []; this.tips = []; this.posts = []; this.near = spots.map(() => false)
    spots.forEach((s, n) => {
      const o = ground(s.at) || s.at, up = o.clone().normalize(), size = s.size ?? 1, seed = (s.seed ?? n) * 17.3 + 1
      const ex = V().crossVectors(up, V(0.3, 0.2, 1)).normalize(), ez = V().crossVectors(ex, up)
      const tips = []
      const lean = (a, tilt) => up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(ex, Math.cos(a) * Math.sin(tilt)).addScaledVector(ez, Math.sin(a) * Math.sin(tilt)).normalize()
      const foot = (a, r) => { const p = o.clone().addScaledVector(ex, Math.cos(a) * r).addScaledVector(ez, Math.sin(a) * r); return ground(p) || p }
      // one tall blade, two or three leaning off it, a ruff of short ones, and chips lying about
      shard(k, foot(0, 0), lean(seed, 0.07), 0.98 * size, 0.15 * size, seed, tips)
      const mid = 2 + Math.floor(hash(seed * 2.1) * 2)
      for (let i = 0; i < mid; i++) { const a = seed + i * 2.4 + 0.6; shard(k, foot(a, 0.12 * size), lean(a, 0.3 + 0.2 * hash(seed + i)), (0.5 + 0.2 * hash(seed + i * 3)) * size, 0.11 * size, seed + i * 5 + 1, tips) }
      for (let i = 0; i < 5; i++) { const a = seed * 2 + i * 1.26; shard(k, foot(a, (0.2 + 0.08 * hash(seed + i * 9)) * size), lean(a, 0.55 + 0.3 * hash(seed + i * 4)), (0.2 + 0.14 * hash(seed + i * 6)) * size, 0.068 * size, seed + i * 11 + 2, tips) }
      for (let i = 0; i < 6; i++) { const a = seed * 3 + i * 1.05, p = foot(a, (0.38 + 0.3 * hash(seed + i * 8)) * size); shard(k, p, lean(a + 1.5, 1.35), (0.07 + 0.06 * hash(seed + i * 2)) * size, 0.03 * size, seed + i * 13 + 3, []) }
      this.at.push(o); this.tips.push(tips)
      const post = new THREE.Object3D(); post.position.copy(o); this.group.add(post); this.posts.push(post)
    })
    this.paint = flatPaint({ roughness: 0.1, metalness: 0.7, envMap: reflection(), envMapIntensity: 2.1, emissive: '#241a44', emissiveIntensity: 0.35, side: THREE.DoubleSide })
    this.mesh = k.mesh(this.paint)
    this.group.add(this.mesh)
    this.glints = new Dots(40, V(), 1, 0.15)
    this.glints.material.blending = THREE.AdditiveBlending
    this.group.add(this.glints.points)
    this.glintT = 0
    this.events = []                                   // ['chime', which spray, 0..1 how near]
  }

  /** @param {{ on: boolean, him: THREE.Vector3 | null }} o   `him` in planet space */
  update(dt, { on = true, calm = false, him = null, camera = null, height = 600 } = {}) {
    if (camera) this.glints.update(dt, camera, height)
    if (!on) return
    let best = -1, far = Infinity
    if (him) this.at.forEach((p, i) => {
      const d = p.distanceTo(him)
      if (d < far) { far = d; best = i }
      if (d < 1.25 && !this.near[i]) { this.near[i] = true; this.events.push(['chime', i, 1]) } else if (d > 2.3) this.near[i] = false
    })
    if (calm) return
    // a glint off a tip now and then; more of them off the spray he is standing by
    if ((this.glintT -= dt) < 0) {
      const by = far < 2.2 && Math.random() < 0.75 ? best : Math.floor(Math.random() * this.at.length), tips = this.tips[by]
      this.glintT = far < 2.2 ? rnd(0.12, 0.4) : rnd(0.5, 1.4)
      const p = tips[Math.floor(Math.random() * tips.length)]
      this.glints.spawn(p, V(), ['#ffffff', '#d9c8ff', '#bfe3ff', '#ffe9c4'][Math.floor(Math.random() * 4)], rnd(0.05, 0.1), rnd(0.35, 0.7), 0, 0, 1.2)
    }
  }
}
