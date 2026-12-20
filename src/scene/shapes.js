// Small low-poly helpers shared by the sky decor and the loading screen's fly-bys.
import * as THREE from 'three'

export const ROCK_COLORS = [0x6E6258, 0x7A6A5C, 0x5C5650, 0x83705F]

/** An icosahedron with its corners pushed in and out: an irregular rock. */
export function lumpGeo(radius) {
  const geo = new THREE.IcosahedronGeometry(radius, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const f = 0.7 + Math.random() * 0.6
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f)
  }
  geo.computeVertexNormals()
  return geo
}

/** Vertex colours: `base`, with about `amount` of the facets in `dark` (a cratered look, no extra geometry). */
export function speckle(geo, base, dark, amount) {
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const b = new THREE.Color(base), d = new THREE.Color(dark)
  for (let i = 0; i < pos.count; i++) (Math.random() < amount ? d : b).toArray(colors, i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** The point at radius `r`, longitude `theta`, angle from the top `phi` (y is up). */
export function spherePoint(r, theta, phi, out) {
  return out.set(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta))
}
