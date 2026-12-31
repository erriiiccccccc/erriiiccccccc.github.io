// The tree at Meadow's middle, and the swing that hangs from it (Eric, 30 Dec 2026: "lets try ur tree with a
// swing idea and gives meadow a centre"). An old broad tree: a trunk that flares into roots, five limbs, a
// crown of leaf in ten masses, and one long low bough out to the side with a plank on two ropes under it.
// The swing goes to and fro by itself, with nobody on it, while he is on Meadow. There is nothing to press: he
// sat on it for a day and Eric found that "hella broken ... just have it keep swinging is cool, no F button".
//
// Everything is worked out in the space of the seat (`frame`): the ground under the seat at 0, +z the way
// the plank faces, +x to its left. The trunk stands off to -x and the bough runs
// along x over the seat, so the swing goes to and fro along z.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, lerp, sstep, clamp } from './lowpoly.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
const BARK = ['#6e4c30', '#614128', '#7b5837', '#583a24', '#70502f']
const LEAF_TOP = '#96d35c', LEAF_MID = '#5cab45', LEAF_LOW = '#377f39'
const ROPE = '#c9ae7c', PLANK = '#a8703f'
const TREE = 0.86                                   // the whole tree's size (the swing's seat stays at sitting height)
const TRUNK_X = -1.42                               // where the trunk stands, from the seat
const SEAT_H = 0.5                                  // the seat's top above the ground under it
const SWING_T = 2.6                                 // one swing there and back, in seconds: what a rope this long gives
const SWING = 0.3                                   // how far it swings each way, in radians
export const SEAT = { w: 0.6, d: 0.2, thick: 0.036 }

/** A limb: a tube through `pts` with a radius at each, in `sides` flat faces, each face its own bark colour. */
function limb(k, pts, radii, sides, seed, colours = BARK) {
  const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), steps = (pts.length - 1) * 3, rings = []
  let n = V(1, 0, 0)
  for (let j = 0; j <= steps; j++) {
    const t = j / steps, p = line.getPoint(t), tan = line.getTangent(t)
    n = n.clone().addScaledVector(tan, -n.dot(tan)).normalize()                     // carried along it, so it does not twist
    const b = V().crossVectors(tan, n), f = t * (radii.length - 1), i0 = Math.min(radii.length - 2, Math.floor(f)), r = lerp(radii[i0], radii[i0 + 1], f - i0)
    rings.push(Array.from({ length: sides }, (_, i) => { const a = i / sides * Math.PI * 2 + j * 0.13, q = r * (1 + (hash(seed + i * 3.1 + j * 7.7) - 0.5) * 0.22); return p.clone().addScaledVector(n, Math.cos(a) * q).addScaledVector(b, Math.sin(a) * q) }))
  }
  const c = new THREE.Color()
  for (let j = 0; j < steps; j++) for (let i = 0; i < sides; i++) {
    const a = rings[j][i], b = rings[j][(i + 1) % sides], d = rings[j + 1][i], e = rings[j + 1][(i + 1) % sides]
    c.set(colours[Math.floor(hash(seed * 1.3 + i * 5.9 + Math.floor(j / 2) * 11.3) * colours.length)]).offsetHSL(0, 0, (hash(seed + i + j * 17.1) - 0.5) * 0.04)
    k.tri(a, b, e, c.getHex()); k.tri(a, e, d, c.getHex())
  }
  const tip = line.getPoint(1)
  for (let i = 0; i < sides; i++) k.tri(rings[steps][i], rings[steps][(i + 1) % sides], tip, colours[0])
}

/** A mass of leaf: a ball knocked about and pressed down a little, lit from above face by face. */
function leafMass(k, at, r, seed) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v), y = p.getY(v), z = p.getZ(v)
    const q = 1 + (hash(seed * 9.1 + Math.round(x * 20) * 1.3 + Math.round(y * 20) * 7.1 + Math.round(z * 20) * 13.7) - 0.5) * 0.34
    p.setXYZ(v, x * q, Math.max(y * q * 0.74, -0.5), z * q)
  }
  const top = new THREE.Color(LEAF_TOP), mid = new THREE.Color(LEAF_MID), low = new THREE.Color(LEAF_LOW)
  k.add(g, M(at.x, at.y, at.z, r, r, r, 0, hash(seed) * 6.283, 0), LEAF_MID, (c, x, y, z, f) => {
    const h = clamp((y - at.y) / (r * 0.74), -1, 1)                                  // how high on the mass this face is
    if (h > 0) c.copy(mid).lerp(top, sstep(0, 0.85, h)); else c.copy(mid).lerp(low, sstep(0, 0.6, -h))
    c.offsetHSL((hash(f * 0.37 + seed) - 0.5) * 0.03, 0, (hash(f * 1.3 + seed * 2) - 0.5) * 0.06)
  })
}

export class SwingTree {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      where the seat hangs, on the ground (planet space)
   * @param {THREE.Vector3} o.faces   a point he faces when he sits on it
   */
  constructor({ planet, ground, at, faces }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = faces.clone().sub(o).addScaledVector(up, -faces.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'meadow:tree'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    const low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : 0 }

    // ── the tree, in its own space: the trunk's foot at 0, the swing's bough out along +x ──
    const tree = new THREE.Group()
    tree.position.set(TRUNK_X, Math.min(low(TRUNK_X, 0), low(TRUNK_X + 0.4, 0.3), low(TRUNK_X - 0.4, -0.3)) - 0.06, 0)
    tree.scale.setScalar(TREE)
    this.frame.add(tree)
    this.tree = tree
    const wood = new Kit()
    limb(wood, [V(0, -0.2, 0), V(0.03, 0.5, 0.02), V(0, 1.2, -0.02), V(-0.05, 1.9, 0), V(-0.04, 2.2, 0)], [0.52, 0.37, 0.32, 0.3, 0.27], 9, 1)
    for (let i = 0; i < 6; i++) {                                                   // its roots, out and down into the grass
      const a = i / 6 * Math.PI * 2 + 0.4 + (hash(i * 3.3) - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), far = 0.85 + hash(i * 7.1) * 0.35
      limb(wood, [V(c * 0.26, 0.42, s * 0.26), V(c * 0.58, 0.1, s * 0.58), V(c * far, -0.16, s * far)], [0.17, 0.12, 0.05], 5, 20 + i)
    }
    const BOUGH = [V(0.02, 2.0, 0), V(0.75, 2.5, 0.03), V(TRUNK_X * -1 / TREE, 2.68, 0), V(2.45, 2.82, -0.05), V(2.95, 3.05, -0.1)]
    limb(wood, BOUGH, [0.21, 0.17, 0.14, 0.1, 0.05], 7, 40)
    limb(wood, [V(-0.1, 2.1, 0), V(-0.6, 2.9, 0.3), V(-1.0, 3.6, 0.5)], [0.2, 0.14, 0.07], 6, 50)
    limb(wood, [V(0, 2.1, -0.05), V(0.1, 3.0, -0.6), V(0.3, 3.8, -0.9)], [0.2, 0.13, 0.07], 6, 60)
    limb(wood, [V(-0.05, 2.1, 0.05), V(0, 2.9, 0.6), V(-0.2, 3.7, 1.0)], [0.2, 0.13, 0.07], 6, 70)
    limb(wood, [V(-0.05, 2.15, 0), V(0.2, 3.1, 0.1), V(0.3, 4.0, 0)], [0.22, 0.15, 0.08], 6, 80)
    limb(wood, [V(0.9, 2.56, 0.02), V(1.2, 3.0, 0.35), V(1.4, 3.4, 0.5)], [0.09, 0.07, 0.04], 5, 90)           // two smaller ones off the bough
    limb(wood, [V(1.3, 2.64, -0.02), V(1.5, 3.1, -0.45), V(1.6, 3.5, -0.65)], [0.09, 0.07, 0.04], 5, 95)
    // a knot where a limb came off long ago, and moss up its north side
    wood.add(new THREE.CylinderGeometry(0.085, 0.11, 0.06, 7), M(0.31, 1.25, 0.1, 1, 1, 1, 0, 0, -Math.PI / 2 + 0.25), '#4a3220')
    wood.add(new THREE.CylinderGeometry(0.05, 0.05, 0.065, 7), M(0.315, 1.25, 0.1, 1, 1, 1, 0, 0, -Math.PI / 2 + 0.25), '#2c1d13')
    for (let i = 0; i < 9; i++) { const a = 2.4 + hash(i * 2.1) * 1.3, h = 0.1 + hash(i * 5.7) * 0.75, r = 0.35 + (1 - h) * 0.1; wood.add(new THREE.IcosahedronGeometry(0.07 + hash(i) * 0.05, 0), M(Math.cos(a) * r, h, Math.sin(a) * r, 1, 0.5, 1, 0, i, 0), ['#6f9a45', '#84ad4f', '#5d8a3f'][i % 3]) }
    this.wood = wood.mesh(flatPaint({ roughness: 0.92 }))
    tree.add(this.wood)

    // its crown
    const leaf = new Kit()
    const CROWN = [[0.3, 4.2, 0, 1.25], [-1.1, 3.8, 0.6, 1.0], [0.4, 3.9, -1.1, 1.05], [-0.3, 3.9, 1.2, 1.0], [1.5, 3.7, 0.6, 0.95], [1.6, 3.8, -0.8, 0.9], [-1.0, 3.5, -0.8, 0.95], [2.85, 3.35, -0.1, 0.72], [0.9, 4.55, 0.6, 0.8], [-0.4, 4.65, -0.4, 0.85], [2.1, 3.9, 0.1, 0.8]]
    CROWN.forEach(([x, y, z, r], i) => leafMass(leaf, V(x, y, z), r, 7 + i * 13))
    this.leafPaint = flatPaint({ roughness: 0.82 })
    this.leaves = leaf.mesh(this.leafPaint)
    tree.add(this.leaves)
    // When the crown comes between the camera and him, a round window opens in it over him (and only in the
    // leaves nearer than he is): the tree stays a tree, and he is seen through the hole.
    this.hole = { at: new THREE.Vector4(0, 0, 0.2, 1), look: new THREE.Vector2(1, 0) }           // at: where he is on screen, how wide the hole, how far he is; look: the screen's shape, how open
    this.leafPaint.onBeforeCompile = (sh) => {
      sh.uniforms.uHole = { value: this.hole.at }; sh.uniforms.uLook = { value: this.hole.look }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vClipAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvClipAt = gl_Position;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vClipAt; uniform vec4 uHole; uniform vec2 uLook;
        float holeGrain(vec2 p) { vec2 q = floor(mod(p, 4.0)); return (mod(q.x * 2.0 + q.y * 3.0 + mod(q.x, 2.0) * mod(q.y, 2.0) * 8.0 + q.y * q.x, 16.0) + 0.5) / 16.0; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uLook.y > 0.004 && vClipAt.w < uHole.w) {
          float d = length((vClipAt.xy / vClipAt.w - uHole.xy) * vec2(uLook.x, 1.0)) / (uHole.z * uLook.y);
          if (1.0 - smoothstep(0.82, 1.0, d) > holeGrain(gl_FragCoord.xy)) discard;
        }`)
    }
    // the crown as a ball pressed flat (in the seat's space): when it comes between the camera and him, main.js thins it
    this.crown = { mid: V(TRUNK_X + 0.75 * TREE, tree.position.y + 3.95 * TREE, 0), r: 2.75 * TREE, squash: 2.1 }

    // a few things in the grass at its foot: toadstools between two roots, leaves that have come down
    const small = new Kit()
    for (const [x, z, s] of [[0.62, 0.42, 1], [0.74, 0.3, 0.7], [0.55, 0.58, 0.55]]) {
      small.add(new THREE.CylinderGeometry(0.018 * s, 0.026 * s, 0.11 * s, 6), M(x, 0.02 + 0.055 * s, z), '#f3ead8')
      small.add(new THREE.ConeGeometry(0.075 * s, 0.07 * s, 8), M(x, 0.02 + 0.13 * s, z), '#d8493a', (c, _x, y) => { if (y < 0.02 + 0.11 * s) c.set('#f1dcc8') })
    }
    for (let i = 0; i < 14; i++) { const a = hash(i * 1.7) * 6.283, r = 0.9 + hash(i * 4.3) * 1.6; small.add(new THREE.CircleGeometry(0.05 + hash(i) * 0.03, 5), M(Math.cos(a) * r, 0.045, Math.sin(a) * r, 1, 1, 1, -Math.PI / 2 + (hash(i * 9) - 0.5) * 0.4, i, 0), ['#e0b24a', '#c98a3a', '#9cc25a'][i % 3]) }
    this.small = small.mesh(flatPaint({ side: THREE.DoubleSide }), false)
    tree.add(this.small)
    this.trunk = new THREE.Object3D(); this.trunk.position.copy(tree.position); this.frame.add(this.trunk)      // for what must know where it stands

    // ── the swing: hung from the bough right over the seat ──
    const boughY = tree.position.y + 2.68 * TREE - 0.1 * TREE                        // the bough's underside there
    this.rope = boughY - SEAT_H
    this.swing = new THREE.Group()
    this.swing.position.set(0, boughY, 0)
    this.frame.add(this.swing)
    const sw = new Kit(), L = this.rope
    for (const s of [-1, 1]) {
      const x = s * (SEAT.w / 2 - 0.06)
      // the rope, in a few lengths so its lay shows; the turns it takes round the bough; the knot under the plank
      for (let i = 0; i < 6; i++) sw.add(new THREE.CylinderGeometry(0.019, 0.019, L / 6 + 0.002, 5), M(x, -L * (i + 0.5) / 6 + 0.02, 0, 1, 1, 1, 0, i * 0.9, 0), i % 2 ? ROPE : '#bda06c')
      for (let i = 0; i < 3; i++) sw.add(new THREE.TorusGeometry(0.135 * TREE, 0.016, 5, 10), M(x + (i - 1) * 0.03, 0.1 * TREE, 0, 1, 1, 1, 0, Math.PI / 2, 0), i % 2 ? '#bda06c' : ROPE)
      sw.add(new THREE.IcosahedronGeometry(0.03, 0), M(x, -L - SEAT.thick - 0.012, 0), '#bda06c')
    }
    // the plank: three boards' worth of one, its ends rounded off by years of hands
    sw.add(new THREE.BoxGeometry(SEAT.w, SEAT.thick, SEAT.d), M(0, -L - SEAT.thick / 2, 0), PLANK, (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(f * 2.3) - 0.5) * 0.05 + (y > -L - 0.01 ? 0.03 : -0.03)))
    for (const s of [-1, 1]) sw.add(new THREE.CylinderGeometry(SEAT.d / 2, SEAT.d / 2, SEAT.thick, 8, 1, false, 0, Math.PI), M(s * SEAT.w / 2, -L - SEAT.thick / 2, 0, 1, 1, 1, 0, s > 0 ? 0 : Math.PI, 0), '#9a6436')
    this.swingMesh = sw.mesh(flatPaint({ roughness: 0.85 }))
    this.swing.add(this.swingMesh)

    this.theta = 0; this._amp = 0; this._ph = 0; this._thin = 0                       // (it hangs still until the game begins: the loading picture shows it so)
  }

  /**
   * Each frame. `on`: he is on Meadow and the game has begun (it comes to rest otherwise); `calm`: reduced
   * motion, and it hangs still; `under`: how far the crown is between the camera and him, 0 to 1: the window in
   * the leaves opens by it (main.js keeps `hole.at` and `hole.look.x` to where he is on the screen).
   */
  update(dt, { on = true, calm = false, under = 0 } = {}) {
    const want = on && !calm ? SWING : 0
    this._amp += (want - this._amp) * (1 - Math.exp(-dt * (want ? 0.5 : 0.9)))
    this._ph += dt * Math.PI * 2 / SWING_T
    this.theta = this._amp * Math.sin(this._ph)
    this.swing.rotation.x = this.theta
    this.swing.rotation.y = 0.05 * (this._amp / SWING) * Math.sin(this._ph * 0.37 + 1)        // the ropes twist a little as it goes
    this._thin += (under - this._thin) * (1 - Math.exp(-dt * 5))
    this.hole.look.y = this._thin * this._thin * (3 - 2 * this._thin)
  }
}
