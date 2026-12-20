import * as THREE from 'three'
import { ROCK_COLORS, lumpGeo, speckle } from './shapes.js'

// ─── Space junk for the loading screen ───────────────────────────────────────
//
// Cheap, fully procedural things to fly past on the way in: a satellite, a stray little planet, a
// clump of asteroids. Code only (no assets), so they cost nothing to load. Styles mirror
// the in-game decor (CelestialBodies / Asteroids) so they read as the same universe.
// LoaderApproach places them along the camera's path; each builder returns { obj }.

// A few "stray world" palettes [base, dark] — red (matches the in-game accent
// world), sandy, icy, grey — picked at random so no two drift-bys look alike.
const WORLD_PALETTES = [
  [0xE0683C, 0xA8401E], // warm red — the "red planet"
  [0xD9A05E, 0xB07840], // sandy gold
  [0x7FA6C8, 0x4E6E8E], // icy blue
  [0xBFC4CC, 0x7C828C], // cratered grey
]

const pick = (arr) => arr[(Math.random() * arr.length) | 0]

// ── Builders: each returns { obj } ──
export function buildSatellite() {
  const g = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xC9CDD6, flatShading: true, roughness: 0.55, metalness: 0.35,
    emissive: 0x1A1D26, emissiveIntensity: 0.6,
  })
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 2.2), bodyMat))
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x2B6CFF, flatShading: true, roughness: 0.4, metalness: 0.2,
    emissive: 0x0A1840, emissiveIntensity: 0.9,
  })
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.7), panelMat)
    panel.position.x = s * 2.6
    g.add(panel)
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), bodyMat)
    strut.position.x = s * 1.2
    g.add(strut)
  }
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.55, 10, 1, true), bodyMat)
  dish.rotation.x = Math.PI / 2
  dish.position.z = 1.5
  g.add(dish)
  return { obj: g }
}

export function buildStrayWorld() {
  const radius = 3.4 + Math.random() * 3
  const [base, dark] = pick(WORLD_PALETTES)
  const geo = new THREE.IcosahedronGeometry(radius, 2)
  speckle(geo, base, dark, 0.22)
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0,
    emissive: 0x180A04, emissiveIntensity: 0.45,
  }))
  return { obj: mesh }
}

export function buildAsteroidCluster() {
  const g = new THREE.Group()
  const n = 4 + ((Math.random() * 3) | 0)
  for (let i = 0; i < n; i++) {
    const r = 0.6 + Math.random() * 1.3
    const m = new THREE.Mesh(lumpGeo(r), new THREE.MeshStandardMaterial({
      color: ROCK_COLORS[i % ROCK_COLORS.length], flatShading: true,
      roughness: 1, metalness: 0, emissive: 0x0A0A0E, emissiveIntensity: 0.5,
    }))
    m.position.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 7)
    g.add(m)
  }
  return { obj: g }
}
