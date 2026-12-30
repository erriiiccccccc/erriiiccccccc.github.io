// Paint laid on an island's ground: a court's coloured sheets and its lines, each following the ground under it.
// Used by Meadow's two courts (Hoop.js, Rally.js).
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
  return { P, sheet, line, rule }
}
