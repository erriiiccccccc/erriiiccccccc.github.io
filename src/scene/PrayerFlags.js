// Prayer flags on Mountain (Eric, 30 Dec 2026: "sure can do prayer flags"): strings of small square flags in the
// five colours, in their order (blue, white, red, green, yellow), sagging between two points and blown to one
// side by the wind. One mesh for all the cloth and one for the cords; the cloth is moved in its shader.
//
// Everything is in the planet's space: a string is given as its two ends.
import * as THREE from 'three'
import { V, Kit, flatPaint, hash } from './lowpoly.js'

const COLOURS = ['#2f6fd0', '#f3efe4', '#d23a30', '#2f9a55', '#f2c230']
const UP = V(0, 1, 0)

export class PrayerFlags {
  /**
   * @param {object} o
   * @param {{ from: THREE.Vector3, to: THREE.Vector3, sag?: number, size?: number }[]} o.lines   each string's two ends; `sag`: how far its middle hangs; `size`: a flag's width
   * @param {THREE.Vector3} o.wind    the way the wind blows, in the planet's space
   * @param {{ foot: THREE.Vector3, top: THREE.Vector3, thick?: number }[]} [o.canes]   bamboo wands a string is tied to
   */
  constructor({ lines, wind, canes = [] }) {
    this.group = new THREE.Group(); this.group.name = 'mountain:flags'
    const cord = new Kit()
    const pos = [], col = [], hang = [], phase = []
    const c = new THREE.Color(), a = V(), b = V(), p = V(), q = V(), down = V(), along = V()
    const rod = (from, to, r0, r1, colour, sides = 6) => cord.add(new THREE.CylinderGeometry(r1, r0, from.distanceTo(to), sides), new THREE.Matrix4().compose(p.addVectors(from, to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, q.subVectors(to, from).normalize()), V(1, 1, 1)), colour)
    for (const [ci, { foot, top, thick = 0.022 }] of canes.entries()) {
      const N = Math.max(1, Math.round(foot.distanceTo(top) / 0.5)), sunk = foot.clone().lerp(top, -0.12 / foot.distanceTo(top))
      for (let i = 0; i < N; i++) {
        const f = sunk.clone().lerp(top, i / N), t = sunk.clone().lerp(top, (i + 1) / N)
        rod(f, t, thick * (1 - 0.35 * i / N), thick * (1 - 0.35 * (i + 1) / N), (i + ci) % 2 ? '#c9b071' : '#bfa565')
        rod(t.clone().lerp(f, 0.02 / f.distanceTo(t)), t, thick * (1 - 0.35 * (i + 1) / N) * 1.25, thick * (1 - 0.35 * (i + 1) / N) * 1.25, '#a58d55')
      }
    }
    let n = 0
    for (const [li, line] of lines.entries()) {
      const { from, to, sag = 0.12 * from.distanceTo(to), size = 0.25 } = line
      const long = from.distanceTo(to), tall = size * 1.18, gap = size * 0.2, count = Math.max(1, Math.floor((long - gap) / (size + gap)))
      // the cord: a curve that hangs toward the planet's middle
      const at = (t, out) => { out.lerpVectors(from, to, t); return out.addScaledVector(down.copy(out).normalize(), -sag * 4 * t * (1 - t)) }
      const STEPS = Math.max(4, Math.ceil(long / 0.35))
      for (let i = 0; i < STEPS; i++) {
        at(i / STEPS, a); at((i + 1) / STEPS, b)
        cord.add(new THREE.CylinderGeometry(0.006, 0.006, a.distanceTo(b), 4), new THREE.Matrix4().compose(p.addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, q.subVectors(b, a).normalize()), V(1, 1, 1)), '#e9e2cf')
      }
      // the flags: each hangs by its top edge, two rows of faces so it can bend
      const lead = (long - count * (size + gap) + gap) / 2
      for (let f = 0; f < count; f++) {
        const t0 = (lead + f * (size + gap)) / long, t1 = t0 + size / long
        at(t0, a); at(t1, b)
        down.addVectors(a, b).normalize().negate()
        c.set(COLOURS[(f + li * 2) % 5]).offsetHSL(0, 0, (hash(n * 3.3) - 0.5) * 0.05)
        const ph = hash(n * 7.1 + li) * 6.283, worn = 0.86 + hash(n * 1.9) * 0.14
        const row = (k) => [a.clone().addScaledVector(down, tall * k * worn), b.clone().addScaledVector(down, tall * k * (k === 1 ? 0.9 + hash(n * 5.3) * 0.16 : 1) * worn)]
        const rows = [row(0), row(0.5), row(1)]
        for (let r = 0; r < 2; r++) {
          const [p0, p1] = rows[r], [p2, p3] = rows[r + 1], h0 = r * 0.5, h1 = h0 + 0.5
          for (const [pt, h] of [[p0, h0], [p1, h0], [p3, h1], [p0, h0], [p3, h1], [p2, h1]]) { pos.push(pt.x, pt.y, pt.z); col.push(c.r, c.g, c.b); hang.push(h * tall); phase.push(ph + (pt === p1 || pt === p3 ? 0.9 : 0)) }
        }
        n++
      }
      void along
    }
    this.count = n
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('aHang', new THREE.Float32BufferAttribute(hang, 1))
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
    geo.computeVertexNormals()
    const paint = this.paint = flatPaint({ roughness: 0.9, side: THREE.DoubleSide })
    this.uniforms = { uTime: { value: 0 }, uWind: { value: wind.clone().normalize() }, uBlow: { value: 0 } }
    paint.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHang; attribute float aPhase; uniform float uTime; uniform vec3 uWind; uniform float uBlow;')
        // blown out from its cord, more the further down the cloth, and never still
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float flap = sin(uTime * 5.3 + aPhase) * 0.55 + sin(uTime * 8.9 + aPhase * 1.7) * 0.25;
          transformed += uWind * aHang * uBlow * (0.34 + 0.3 * flap) + normalize(position) * aHang * uBlow * (0.1 + 0.12 * flap);`)
    }
    paint.customProgramCacheKey = () => 'prayer-flags'
    this.cloth = new THREE.Mesh(geo, paint)
    this.cloth.frustumCulled = false; this.cloth.receiveShadow = true
    this.cords = cord.mesh(flatPaint({ roughness: 1 }), false)
    this.group.add(this.cloth, this.cords)
    this.lit = [this.cloth, this.cords]
    this.blow = 0.45                                    // at rest until somebody is on the island: nothing moves before the game begins
    this.uniforms.uBlow.value = this.blow
  }

  /** @param {{ on: boolean, calm: boolean }} o   `on`: somebody is on the island (the wind only blows then) */
  update(dt, { on = true, calm = false } = {}) {
    this.blow += ((on ? 1 : 0.45) - this.blow) * Math.min(1, dt * 1.5)
    this.uniforms.uBlow.value = this.blow
    if (on && !calm) this.uniforms.uTime.value += dt
  }
}
