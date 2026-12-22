// What the Meadow's hand-built props share (the gramophone and the whiteboard): painted
// textures, one small reflection for their metal, a material maker, a way to fold their
// still parts into a few meshes, and a way to settle their feet onto the island.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

let _reflection = null
/**
 * A warm room for metal to reflect: cream above, amber at eye level, plum below, two soft lamps.
 * The world has no environment map, and metal with nothing to reflect reads as plastic. One
 * texture for every prop, so it's turned into a reflection map once.
 */
export function reflection() {
  if (_reflection) return _reflection
  _reflection = canvasTexture(256, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#fff4dc'); g.addColorStop(0.32, '#f3c46e'); g.addColorStop(0.5, '#a0663a'); g.addColorStop(0.62, '#4a3043'); g.addColorStop(1, '#17111f')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    for (const [cx, cy, r] of [[0.27, 0.24, 22], [0.72, 0.3, 16]]) {
      const b = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r)
      b.addColorStop(0, 'rgba(255,255,250,1)'); b.addColorStop(1, 'rgba(255,240,210,0)')
      x.fillStyle = b; x.fillRect(0, 0, w, h)
    }
  })
  _reflection.mapping = THREE.EquirectangularReflectionMapping
  return _reflection
}

let _grain = null
/** Wood grain, pale so the material's colour sets the tone. */
export function grain() {
  if (_grain) return _grain
  return (_grain = canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#ece4dc'; x.fillRect(0, 0, w, h)
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 46; i++) {
      const y0 = rnd() * h, amp = 2 + rnd() * 5, ph = rnd() * 6, wl = 60 + rnd() * 120
      x.strokeStyle = `rgba(70, 38, 20, ${0.08 + rnd() * 0.2})`; x.lineWidth = 0.6 + rnd() * 2.2
      x.beginPath()
      for (let px = 0; px <= w; px += 4) x.lineTo(px, y0 + Math.sin(px / wl * 6.283 + ph) * amp)
      x.stroke()
    }
  }))
}

export function mat(color, { emissive = null, intensity = 0, rough = 0.75, metal = 0, side = THREE.FrontSide, map = null, env = null } = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: metal, side, map, envMap: env,
    emissive: emissive ?? 0x000000, emissiveIntensity: intensity,
  })
}

/**
 * Fold a group's still meshes into one mesh per material, so the parts that never move cost one draw
 * (and one shadow draw) per material instead of one each. `keep` stays as it is.
 */
export function bake(parent, keep = []) {
  const byMat = new Map()
  for (const o of parent.children) {
    if (!o.isMesh || keep.includes(o)) continue
    if (!byMat.has(o.material)) byMat.set(o.material, [])
    byMat.get(o.material).push(o)
  }
  for (const [m, list] of byMat) {
    if (list.length < 2) continue
    const geos = list.map(o => { o.updateMatrix(); return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix) })
    const one = new THREE.Mesh(mergeGeometries(geos), m)
    one.castShadow = one.receiveShadow = true
    for (const o of list) parent.remove(o)
    parent.add(one)
  }
}

/**
 * Stand a prop on the ground under its feet. The island curves, and is never quite level, so a prop
 * set square on one point floats at some feet and sinks at others. This fits a plane through the
 * ground under the feet, tilts the prop to it and lowers it just enough that the ground's dips meet a foot:
 * every foot on the grass, none in the air. `feet` are [x, z] in the prop group's space;
 * `heightAt(x, z)` gives the ground's height there (or null). Sets `body`'s height and tilt.
 */
export function settle(body, feet, heightAt) {
  const pts = feet.map(([x, z]) => [x, z, heightAt(x, z)]).filter(p => p[2] != null)
  if (pts.length < 3) return
  // least squares for h = a x + b z + c
  let xx = 0, xz = 0, zz = 0, x1 = 0, z1 = 0, xh = 0, zh = 0, h1 = 0
  for (const [x, z, h] of pts) { xx += x * x; xz += x * z; zz += z * z; x1 += x; z1 += z; xh += x * h; zh += z * h; h1 += h }
  const n = pts.length
  const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
  const M = [xx, xz, x1, xz, zz, z1, x1, z1, n], D = det(M)
  if (Math.abs(D) < 1e-9) return
  const a = det([xh, xz, x1, zh, zz, z1, h1, z1, n]) / D
  const b = det([xx, xh, x1, xz, zh, z1, x1, h1, n]) / D
  const c = det([xx, xz, xh, xz, zz, zh, x1, z1, h1]) / D
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-a, 1, -b).normalize())
  body.position.y = c + Math.min(0, ...pts.map(([x, z, h]) => h - (a * x + b * z + c)))
}
