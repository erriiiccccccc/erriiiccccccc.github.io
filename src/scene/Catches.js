// What comes up through the ice on Arctic: five fish and a pair of boots, each a real low poly model.
// Every one hangs from its own top (0, 0, 0 is where the hook holds it), its back to +z and its sides to ±x.
import * as THREE from 'three'
import { V, M, Kit, flatPaint, hash, lerp, sstep, tint } from './lowpoly.js'

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t)

/** A smooth value out of a list of [at, value]. */
function along(list, t) {
  let i = 0
  while (i < list.length - 2 && t > list[i + 1][0]) i++
  const [a, u] = list[i], [b, v] = list[i + 1]
  return lerp(u, v, sstep(a, b, t))
}

/** A fin: a fan of rays from `root(u)` to `tip(u)`, u from 0 to 1, seen from both sides, darker toward its edge. */
function fin(kit, root, tip, n, inner, outer, thick = 0.0035) {
  for (let i = 0; i < n; i++) {
    const a = root(i / n), b = root((i + 1) / n), c = tip((i + 1) / n), d = tip(i / n)
    const m1 = a.clone().lerp(d, 0.55), m2 = b.clone().lerp(c, 0.55), side = b.clone().sub(a).cross(d.clone().sub(a)).normalize().multiplyScalar(thick)
    const light = i % 2 ? 0.94 : 1.04
    const paint = (hex) => new THREE.Color(hex).multiplyScalar(light).getHex()
    for (const s of [1, -1]) {
      const o = side.clone().multiplyScalar(s), p = (v, k = 1) => v.clone().addScaledVector(o, k)
      const q = (w, x, y, z, hex) => (s > 0 ? kit.quad(w, x, y, z, hex) : kit.quad(z, y, x, w, hex))
      q(p(a), p(b), p(m2, 0.6), p(m1, 0.6), paint(inner))
      q(p(m1, 0.6), p(m2, 0.6), p(c, 0.1), p(d, 0.1), paint(outer))
    }
  }
}

function eye(kit, x, y, z, r, iris = '#e8c65a') {
  const s = Math.sign(x)
  kit.add(new THREE.IcosahedronGeometry(r, 1), M(x, y, z, 0.55, 1, 1), iris)
  kit.add(new THREE.IcosahedronGeometry(r * 0.68, 1), M(x + s * r * 0.32, y, z, 0.5, 1, 1), '#14131a')
  kit.add(new THREE.IcosahedronGeometry(r * 0.2, 0), M(x + s * r * 0.62, y + r * 0.25, z + r * 0.25), '#ffffff')
}

/**
 * A fish's body: rings from its mouth to where its tail begins.
 * o: len, tall and wide ([along, half size] lists), belly (how much deeper it is below the middle), paint(t, up, side, i) -> colour
 */
function body(kit, o) {
  const rings = o.rings || 15, N = o.sides || 12
  const at = (i, k) => {
    const t = i / rings, a = (k / N) * Math.PI * 2, h = along(o.tall, t), w = along(o.wide, t), c = Math.cos(a), s = Math.sin(a)
    return V(w * Math.sign(s) * Math.abs(s) ** 0.9, -t * o.len, (c > 0 ? h : h * along(o.belly || [[0, 1], [1, 1]], t)) * Math.sign(c) * Math.abs(c) ** 0.92)
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < N; k++) {
    const mid = ((k + 0.5) / N) * Math.PI * 2, col = o.paint((i + 0.5) / rings, Math.cos(mid), Math.sin(mid), i * N + k)
    kit.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), col)
  }
  // its open mouth, and the stump the tail grows from
  for (let k = 0; k < N; k++) {
    kit.tri(at(0, k), at(0, k + 1), V(0, -0.028 * o.len / 0.4, 0), '#5b2b33')
    kit.tri(at(rings, k + 1), at(rings, k), V(0, -o.len, 0), o.paint(1, 0, 1, k))
  }
  return { back: (t) => V(0, -t * o.len, along(o.tall, t) * 0.94), below: (t) => V(0, -t * o.len, -along(o.tall, t) * along(o.belly || [[0, 1], [1, 1]], t) * 0.94), side: (t, up, s) => { const h = along(o.tall, t), w = along(o.wide, t); return V(s * w * Math.sqrt(Math.max(0, 1 - up * up)) * 0.97, -t * o.len, h * up) } }
}

/** Fins that stand up along its back or under it. */
const ridge = (kit, line, from, to, tall, lean, inner, outer, n = 7, dir = 1) =>
  fin(kit, u => line(lerp(from, to, u)), u => line(lerp(from, to, u)).add(V(0, -lean * (0.4 + u), dir * tall * Math.sin(Math.PI * (0.16 + 0.78 * u)) ** 0.7)), n, inner, outer)
/** A forked tail. */
const tail = (kit, len, reach, spread, fork, inner, outer, n = 8) =>
  fin(kit, u => V(0, -len * 0.985, (u - 0.5) * 0.05), u => { const a = (u - 0.5) * 2; return V(0, -len - reach * (1 - fork * (1 - Math.abs(a))), a * spread) }, n, inner, outer)
/** The pair of fins behind its gills. */
const arms = (kit, where, reach, drop, wide, inner, outer) => {
  for (const s of [1, -1]) { const p = where(s); fin(kit, u => p.clone().add(V(0, 0, (u - 0.5) * wide * 0.4)), u => p.clone().add(V(s * reach, -drop * (0.75 + 0.35 * Math.sin(u * Math.PI)), (u - 0.55) * wide)), 5, inner, outer) }
}
/** The line of its gills. */
const gills = (kit, b, t, hex) => { for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const u = lerp(0.55, -0.7, i / 6), w = lerp(0.55, -0.7, (i + 1) / 6), bow = (x) => t + 0.028 * (1 - x * x), o = V(s * 0.003, 0, 0), a = b.side(bow(u), u, s).add(o), c = b.side(bow(w), w, s).add(o), d = c.clone().add(V(0, -0.008, 0)), e = a.clone().add(V(0, -0.008, 0)); s > 0 ? kit.quad(a, e, d, c, hex).quad(c, d, e, a, hex) : kit.quad(c, d, e, a, hex).quad(a, e, d, c, hex) } }

const MAKE = {
  // Arctic char: olive back, pale spots, a belly the colour of a sunset, white edges to the fins below
  char(kit) {
    const len = 0.44, b = body(kit, {
      len, tall: [[0, 0.013], [0.1, 0.038], [0.36, 0.072], [0.62, 0.056], [0.9, 0.022], [1, 0.024]], wide: [[0, 0.011], [0.12, 0.028], [0.36, 0.042], [0.7, 0.028], [1, 0.008]],
      paint: (t, up, side, i) => { if (t < 0.06) return '#6d6a4c'; const c = up > 0.45 ? mix('#4b5a45', '#5f6d4e', hash(i)) : up > -0.15 ? mix('#c9743f', '#8b7a4a', sstep(-0.15, 0.45, up)) : mix('#e2512c', '#f07a3a', hash(i + 5)); return (hash(i * 3.3) > 0.76 && up > -0.2 && up < 0.85 && t > 0.2 ? mix(c, '#f6d9b0', 0.72) : c).getHex() },
    })
    ridge(kit, b.back, 0.42, 0.58, 0.058, 0.03, '#6f6a46', '#55583f'); ridge(kit, b.back, 0.82, 0.87, 0.022, 0.02, '#c9743f', '#b5562e', 3)
    ridge(kit, b.below, 0.68, 0.8, 0.045, 0.025, '#e2512c', '#f7e8d8', 5, -1); ridge(kit, b.below, 0.48, 0.56, 0.045, 0.03, '#e2512c', '#f7e8d8', 4, -1)
    tail(kit, len, 0.095, 0.075, 0.42, '#8b6a42', '#d9562f'); arms(kit, s => b.side(0.24, -0.45, s), 0.05, 0.07, 0.05, '#e2512c', '#f7e8d8')
    gills(kit, b, 0.19, '#7a3b28'); for (const s of [1, -1]) eye(kit, s * 0.024, -0.05, 0.014, 0.0115)
  },
  // Cod: a big head, a pot belly, three fins along its back and one whisker
  cod(kit) {
    const len = 0.52, b = body(kit, {
      len, tall: [[0, 0.02], [0.1, 0.052], [0.3, 0.08], [0.55, 0.06], [0.88, 0.02], [1, 0.022]], wide: [[0, 0.02], [0.12, 0.042], [0.3, 0.056], [0.65, 0.032], [1, 0.008]], belly: [[0, 0.9], [0.3, 1.22], [0.6, 1], [1, 1]],
      paint: (t, up, side, i) => { const c = mix('#f1e8d2', '#8d8a5c', sstep(-0.5, 0.35, up)).lerp(new THREE.Color('#6a6a45'), sstep(0.3, 1, up) * 0.8); if (Math.abs(up - 0.22 + (t < 0.4 ? (0.4 - t) * -0.9 : 0)) < 0.13 && t > 0.2) return mix(c, '#f4eedb', 0.75).getHex(); return (hash(i * 5.1) > 0.62 && up > -0.05 ? mix(c, '#5b4a2c', 0.5) : c).getHex() },
    })
    ridge(kit, b.back, 0.27, 0.4, 0.062, 0.02, '#8d8a5c', '#66633f', 6); ridge(kit, b.back, 0.45, 0.62, 0.046, 0.022, '#8d8a5c', '#66633f', 6); ridge(kit, b.back, 0.68, 0.84, 0.038, 0.022, '#8d8a5c', '#66633f', 5)
    ridge(kit, b.below, 0.48, 0.63, 0.042, 0.02, '#c9c094', '#8d8a5c', 5, -1); ridge(kit, b.below, 0.69, 0.84, 0.034, 0.02, '#c9c094', '#8d8a5c', 5, -1)
    tail(kit, len, 0.075, 0.068, 0.12, '#8d8a5c', '#66633f'); arms(kit, s => b.side(0.27, -0.2, s), 0.058, 0.075, 0.055, '#a39f70', '#6f6b45')
    gills(kit, b, 0.215, '#5b4a2c'); for (const s of [1, -1]) eye(kit, s * 0.036, -0.062, 0.026, 0.016, '#e9dca4')
    kit.add(new THREE.ConeGeometry(0.0045, 0.045, 5), M(0, -0.034, -0.046, 1, 1, 1, 2.3), '#efe4c8')                          // the whisker on its chin
  },
  // Halibut: flat as a plate, stone brown above, white below, both eyes on the brown side
  halibut(kit) {
    const len = 0.46, spots = [[0.3, 0.3], [0.45, -0.35], [0.6, 0.25], [0.38, 0], [0.7, -0.15], [0.55, 0.6], [0.28, -0.4]]
    const b = body(kit, {
      len, rings: 17, sides: 16, tall: [[0, 0.018], [0.12, 0.062], [0.42, 0.135], [0.7, 0.088], [0.92, 0.024], [1, 0.028]], wide: [[0, 0.011], [0.15, 0.02], [0.42, 0.027], [0.75, 0.017], [1, 0.007]],
      paint: (t, up, side, i) => { if (side < 0) return mix('#f3ece0', '#e0d5c6', hash(i)).getHex(); const c = mix('#6b5a45', '#7f6c50', hash(i)); for (const [a, u] of spots) if (Math.hypot((t - a) * 3.2, up - u) < 0.24) return mix(c, '#c9b48a', 0.62).getHex(); return c.getHex() },
    })
    ridge(kit, b.back, 0.16, 0.86, 0.042, 0.012, '#6b5a45', '#4f4233', 15); ridge(kit, b.below, 0.24, 0.86, 0.042, 0.012, '#6b5a45', '#4f4233', 14, -1)
    tail(kit, len, 0.08, 0.075, 0.14, '#6b5a45', '#4f4233')
    { const p = b.side(0.27, 0.05, 1); fin(kit, u => p.clone().add(V(0.002, 0, (u - 0.5) * 0.02)), u => p.clone().add(V(0.03, -0.06, (u - 0.5) * 0.05)), 4, '#7f6c50', '#5c4c39') }
    eye(kit, 0.018, -0.052, 0.026, 0.0135, '#d9a941'); eye(kit, 0.018, -0.068, -0.008, 0.0135, '#d9a941')
  },
  // Lumpfish: a round, solemn, sea-green thing covered in knobs, with a sucker for a belly
  lumpfish(kit) {
    const len = 0.24, b = body(kit, {
      len, rings: 13, sides: 14, tall: [[0, 0.026], [0.14, 0.066], [0.42, 0.1], [0.72, 0.068], [0.93, 0.022], [1, 0.022]], wide: [[0, 0.026], [0.16, 0.062], [0.42, 0.082], [0.75, 0.045], [1, 0.01]],
      paint: (t, up, side, i) => mix('#d8c98f', '#3f9c93', sstep(-0.75, -0.05, up)).lerp(new THREE.Color('#2b7480'), sstep(0.25, 1, up) * 0.75).offsetHSL(0, 0, (hash(i) - 0.5) * 0.05).getHex(),
    })
    for (const up of [0.62, 0.1, -0.42]) for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const t = 0.2 + i * 0.105, p = b.side(t, up, s); kit.add(new THREE.ConeGeometry(0.0085 - i * 0.0006, 0.013, 5), new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(s * Math.sqrt(1 - up * up), 0, up).normalize()), V(1, 1, 1)), tint('#8fd3bd', i + up * 10, 0.08)) }
    for (let i = 0; i < 6; i++) { const p = b.back(0.2 + i * 0.09); kit.add(new THREE.ConeGeometry(0.012, 0.024, 5), M(0, p.y, p.z + 0.006, 1, 1, 1, Math.PI / 2), '#8fd3bd') }
    ridge(kit, b.back, 0.76, 0.92, 0.036, 0.016, '#3f9c93', '#e0a24a', 5); ridge(kit, b.below, 0.76, 0.92, 0.034, 0.016, '#3f9c93', '#e0a24a', 5, -1)
    tail(kit, len, 0.056, 0.046, 0.05, '#3f9c93', '#e0a24a', 6); arms(kit, s => b.side(0.34, -0.3, s), 0.05, 0.036, 0.075, '#4fae9f', '#e0a24a')
    kit.add(new THREE.TorusGeometry(0.026, 0.008, 6, 12), M(0, -0.085, -0.085, 1, 1, 1, 0.12), '#e8dcae')
    for (const s of [1, -1]) eye(kit, s * 0.057, -0.044, 0.03, 0.0165, '#f2d480')
  },
  // Herring: a sliver of silver
  herring(kit) {
    const len = 0.17, b = body(kit, {
      len, rings: 11, sides: 10, tall: [[0, 0.006], [0.14, 0.017], [0.42, 0.027], [0.72, 0.019], [0.94, 0.008], [1, 0.009]], wide: [[0, 0.005], [0.16, 0.011], [0.42, 0.0145], [1, 0.0035]],
      paint: (t, up, side, i) => mix('#eef4f8', '#5f8fb0', sstep(0.05, 0.6, up)).lerp(new THREE.Color('#2f5573'), sstep(0.6, 1, up) * 0.8).offsetHSL(0, 0, (hash(i) - 0.5) * 0.06).getHex(),
    })
    ridge(kit, b.back, 0.42, 0.56, 0.022, 0.012, '#9fb9c9', '#6d8da3', 4); ridge(kit, b.below, 0.66, 0.82, 0.013, 0.008, '#c6d6e0', '#9fb9c9', 4, -1)
    tail(kit, len, 0.042, 0.032, 0.6, '#9fb9c9', '#5f7f95', 6); arms(kit, s => b.side(0.25, -0.5, s), 0.016, 0.025, 0.016, '#c6d6e0', '#9fb9c9')
    gills(kit, b, 0.2, '#8ba6b8'); for (const s of [1, -1]) eye(kit, s * 0.0098, -0.02, 0.004, 0.0062, '#f4f1dc')
  },
}

/** An old lace-up boot, hung by the loop at its heel. `left` or right. */
function boot(kit, left) {
  const s = left ? 1 : -1, LEATHER = '#7a4a2b', DARK = '#51301d', N = 12
  // the leg and the foot, one tube bent at the ankle: [height, forward, half long, half wide]
  const R = [[-0.02, 0, 0.056, 0.046], [-0.07, 0, 0.058, 0.047], [-0.13, 0.002, 0.056, 0.044], [-0.175, 0.01, 0.06, 0.042], [-0.215, 0.034, 0.088, 0.045], [-0.245, 0.055, 0.112, 0.049], [-0.27, 0.06, 0.118, 0.05]]
  const p = (i, k) => { const [y, f, l, w] = R[i], a = (k / N) * Math.PI * 2, c = Math.cos(a), toe = i > 3 && c > 0 ? 1 - 0.12 * c * (6 - i) : 1; return V(Math.sin(a) * w * (c > 0.3 && i > 3 ? 1.06 : 1) + s * (c > 0 && i > 3 ? c * 0.012 : 0), y, f + c * l * toe) }
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) {
    const c = Math.cos(((k + 0.5) / N) * Math.PI * 2), hex = i > 3 && c > 0.55 ? '#8d5a35' : (i > 3 && c < -0.6 ? DARK : LEATHER)
    kit.quad(p(i, k + 1), p(i, k), p(i + 1, k), p(i + 1, k + 1), tint(hex, i * N + k, 0.045))
  }
  for (let k = 0; k < N; k++) { const a = p(0, k), b = p(0, k + 1), c = (v) => V(v.x * 0.84, v.y, v.z * 0.84), d = (v) => V(v.x * 0.8, v.y - 0.07, v.z * 0.8); kit.quad(b, a, c(a), c(b), '#a5734a').quad(c(b), c(a), d(a), d(b), '#2c1b14').tri(d(a), d(b), V(0, -0.09, 0), '#1d120e') }
  // the cuff, turned over
  for (let k = 0; k < N; k++) { const g = (v, o, y) => V(v.x * o, y, v.z * o), a = p(0, k), b = p(0, k + 1); kit.quad(g(b, 1.09, -0.018), g(a, 1.09, -0.018), g(a, 1.11, -0.045), g(b, 1.11, -0.045), tint('#93613c', k, 0.05)).quad(b, a, g(a, 1.09, -0.018), g(b, 1.09, -0.018), '#a5734a').quad(g(b, 1.11, -0.045), g(a, 1.11, -0.045), g(a, 1.0, -0.047), g(b, 1.0, -0.047), DARK) }
  // the welt, the sole and a heel
  const sole = (y0, y1, grow, hex, from = -2, to = 2) => { for (let k = 0; k < N; k++) { const g = (v, y) => V(v.x * grow, y, 0.06 + (v.z - 0.06) * grow), a = p(6, k), b = p(6, k + 1); if ((a.z + b.z) / 2 < from || (a.z + b.z) / 2 > to) continue; kit.quad(g(b, y0), g(a, y0), g(a, y1), g(b, y1), hex).tri(g(b, y0), V(0, y0, 0.06), g(a, y0), hex).tri(g(a, y1), V(0, y1, 0.06), g(b, y1), hex) } }
  sole(-0.268, -0.28, 1.08, '#c79a62'); sole(-0.28, -0.296, 1.06, '#2a2122')
  kit.box(0.086, 0.022, 0.07, 0, -0.306, -0.018, '#2a2122')
  // the tongue, the laces crossed over it, and brass eyelets
  kit.box(0.044, 0.15, 0.01, 0, -0.1, 0.058, '#93613c', null, -0.05)
  for (let i = 0; i < 5; i++) {
    const y = -0.062 - i * 0.027, z = 0.063 + (i > 3 ? 0.012 : 0)
    for (const q of [1, -1]) { kit.add(new THREE.TorusGeometry(0.0052, 0.0022, 5, 8), M(q * 0.026, y, z - 0.004, 1, 1, 1, 0, q * 0.5), '#d9ac4e'); if (i < 4) kit.add(new THREE.CylinderGeometry(0.0028, 0.0028, 0.06, 5), M(0, y - 0.013, z + 0.004 + (q > 0 ? 0.002 : 0), 1, 1, 1, 0, 0, q * 1.09), '#e8dcc0') }
  }
  for (const q of [1, -1]) { kit.add(new THREE.TorusGeometry(0.014, 0.0028, 5, 10), M(q * 0.015, -0.052, 0.072, 1, 1, 0.8, 0.2, 0, q * 0.7), '#e8dcc0'); kit.add(new THREE.CylinderGeometry(0.0026, 0.0026, 0.055, 5), M(q * 0.019, -0.082, 0.072, 1, 1, 1, 0.1, 0, q * 0.35), '#e8dcc0') }
  // the pull loop it is hooked by, and a strand of weed that came along
  kit.add(new THREE.TorusGeometry(0.016, 0.0045, 5, 10, Math.PI), M(0, -0.022, -0.054, 1, 1.4, 1, 0, Math.PI / 2), '#c79a62')
  for (let i = 0; i < 6; i++) { const y = -0.02 - i * 0.03, sway = Math.sin(i * 1.3) * 0.012; kit.box(0.011, 0.032, 0.004, s * 0.052 + sway * 0.4, y, 0.012 + sway, tint('#4f8a4a', i, 0.09), null, Math.cos(i * 1.3) * 0.35, 0.4, 0) }
}

const _v = V()
/** One thing off the hook. `sway(t, k)` has it flap as hard as `k`. */
export class Catch {
  constructor(kind) {
    this.kind = kind
    this.alive = !kind.startsWith('boot')
    const kit = new Kit()
    if (this.alive) MAKE[kind](kit); else boot(kit, kind === 'boot')
    this.mesh = kit.mesh(flatPaint({ roughness: this.alive ? 0.42 : 0.8 }))
    this.mesh.name = 'arctic:catch_' + kind
    this.group = new THREE.Group()
    this.group.add(this.mesh)
    this.hold = this.alive ? 0 : 0.054                // a boot hangs by its heel, not by its middle
    if (this.alive) this.mesh.position.y = 0.008; else { this.mesh.rotation.x = 0.5; this.mesh.position.set(0, 0.03, 0.045) }
    const g = this.mesh.geometry
    g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.3
    this.long = -g.boundingBox.min.y
    this.rest = this.alive ? g.attributes.position.array.slice() : null
    this.t = 0
  }

  /** It bends from the head down, hardest at the tail. */
  flap(dt, k) {
    if (!this.rest) return
    this.t += dt * (7 + 13 * k)
    const p = this.mesh.geometry.attributes.position, a = p.array, r = this.rest, A = this.long * (0.02 + 0.24 * k)
    for (let i = 0; i < a.length; i += 3) { const u = -r[i + 1] / this.long; a[i] = r[i] + A * u * u * Math.sin(this.t - u * 2.4) }
    p.needsUpdate = true
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.group.removeFromParent() }
}
export const KINDS = [...Object.keys(MAKE), 'boot', 'boot_right']
