// Paint laid on an island's ground: a court's coloured sheets and its lines, each following the ground under it.
// Used by Meadow's badminton court (Rally.js), which is only lines brushed onto the grass.
import * as THREE from 'three'
import { V, hash } from './lowpoly.js'

/**
 * @param {import('./lowpoly.js').Kit} k   what the faces are baked into
 * @param {(x: number, z: number) => number | null} low   the ground's height at a place, in the court's own space
 */
export function laid(k, low) {
  const P = (x, z, lift) => { const y = low(x, z); return y === null ? null : V(x, y + lift, z) }
  /** A sheet: `at(u, v)` gives [x, z] for u across -1..1 and v along 0..1; laid in cells, each a shade of its own. */
  const sheet = (at, nu, nv, lift, colour, by = 0.025) => {
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const [x, z] = at(a / nu * 2 - 1, b / nv); return P(x, z, lift) })
      if (q.some(p => !p)) continue
      const c = new THREE.Color(colour).offsetHSL(0, 0, (hash(i * 7.3 + j * 13.1 + lift * 999) - 0.5) * by).getHex()
      k.tri(q[0], q[2], q[1], c); k.tri(q[0], q[3], q[2], c)
    }
  }
  /** A line `wide` across, along `at(t)` -> [x, z] for t 0..1, in `n` pieces. */
  const line = (at, n, wide = 0.045, lift = 0.042, colour = '#f4f6f7') => {
    for (let i = 0; i < n; i++) {
      const [x0, z0] = at(i / n), [x1, z1] = at((i + 1) / n), dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * wide / 2, nz = dx / l * wide / 2
      const q = [P(x0 - nx, z0 - nz, lift), P(x1 - nx, z1 - nz, lift), P(x1 + nx, z1 + nz, lift), P(x0 + nx, z0 + nz, lift)]
      if (q.some(p => !p)) continue
      k.tri(q[0], q[2], q[1], colour); k.tri(q[0], q[3], q[2], colour)
    }
  }
  /** A straight line from one place to another. */
  const rule = (x0, z0, x1, z1, wide, lift, colour) => line((t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3)), wide, lift, colour)
  /**
   * A line somebody painted by hand, with a brush and no tape: not quite the same width all along, not quite
   * straight, run a little past each end, and thin where the paint was running out.
   */
  const brushed = (x0, z0, x1, z1, wide = 0.045, lift = 0.014, colour = '#f3f4ee', seed = 0) => {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = -uz, nz = ux
    const over0 = 0.012 + 0.035 * hash(seed + 1.1), over1 = 0.012 + 0.035 * hash(seed + 2.3), all = L + over0 + over1
    const n = Math.max(2, Math.ceil(all / 0.1)), c = new THREE.Color()
    const across = (i) => {
      const d = -over0 + all * i / n, off = 0.007 * Math.sin(d * 2.3 + seed * 1.7) + 0.004 * (hash(seed * 3.1 + i * 7.7) - 0.5), w = wide / 2 * (0.8 + 0.4 * hash(seed * 1.7 + i * 3.3))
      const cx = x0 + ux * d + nx * off, cz = z0 + uz * d + nz * off
      return [P(cx - nx * w, cz - nz * w, lift), P(cx + nx * w, cz + nz * w, lift)]
    }
    let a = across(0)
    for (let i = 0; i < n; i++) {
      const b = across(i + 1)
      if (a[0] && a[1] && b[0] && b[1] && hash(seed * 5.3 + i * 1.9) > 0.04) {         // (a gap now and then: the brush ran dry)
        c.set(colour).offsetHSL(0, 0, -0.08 * hash(seed + i * 4.1))
        k.tri(a[0], b[1], b[0], c.getHex()); k.tri(a[0], a[1], b[1], c.getHex())
      }
      a = b
    }
  }
  return { P, sheet, line, rule, brushed }
}
