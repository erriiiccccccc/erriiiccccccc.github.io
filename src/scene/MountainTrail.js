// Mountain's trail: a small stack of stones for each project, each with a tag in that project's colour that
// glows, and the flagpole at the top. The first time he reaches the pole the Jalur Gemilang runs up it.
//
// Built here, stones and all. Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, clamp, lerp, sstep, stone, speckle, standing } from './lowpoly.js'
import { clothMaterial, malaysiaFlagTexture } from './Cloth.js'

const STONE = ['#8f9096', '#a9a6a1', '#84858b', '#bab5ac', '#96928c', '#7e7b80']

// ── The cairns ────────────────────────────────────────────────────────────────────────────────────────────
const TAG_VERT = /* glsl */`
  attribute vec3 aColor, aPivot, aAxis; attribute float aIdx; attribute vec2 aAt;
  uniform float uTime, uWind, uLit[16];
  varying vec3 vC; varying vec2 vAt; varying float vLit, vFace;
  void main() {
    vC = aColor; vAt = aAt; vLit = uLit[int(aIdx + 0.5)];
    // it hangs by its string and the wind turns it a little
    float a = (sin(uTime * 1.7 + aIdx * 2.4) * 0.26 + sin(uTime * 3.1 + aIdx * 5.1) * 0.09) * uWind;
    vec3 r = position - aPivot, k = aAxis;
    vec3 p = aPivot + r * cos(a) + cross(k, r) * sin(a) + k * dot(k, r) * (1.0 - cos(a));
    vec3 n = normal * cos(a) + cross(k, normal) * sin(a);
    vFace = abs(dot(normalize(normalMatrix * n), vec3(0.0, 0.0, 1.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const TAG_FRAG = /* glsl */`
  uniform float uTime, uLight;
  varying vec3 vC; varying vec2 vAt; varying float vLit, vFace;
  void main() {
    // a painted tag: a paler line inside its edge, a brass eyelet where the string goes through
    float edge = min(min(vAt.x, 1.0 - vAt.x) * 0.62, min(vAt.y, 1.0 - vAt.y));
    float line = smoothstep(0.05, 0.062, edge) * smoothstep(0.1, 0.085, edge);
    float eye = length((vAt - vec2(0.5, 0.86)) * vec2(0.62, 1.0));
    vec3 c = mix(vC, vec3(1.0), line * 0.55);
    c = mix(c, vec3(0.95, 0.8, 0.42), smoothstep(0.075, 0.06, eye));
    c = mix(c, vec3(0.1, 0.07, 0.06), smoothstep(0.036, 0.026, eye));
    float glow = 1.05 + 0.14 * sin(uTime * 2.1) + vLit * 0.7;
    gl_FragColor = vec4(c * glow * (0.62 + 0.38 * vFace) * uLight, 1.0);
    #include <colorspace_fragment>
  }`
const HALO_VERT = /* glsl */`
  attribute vec3 aColor; attribute float aIdx;
  uniform float uScale, uTime, uLit[16];
  varying vec3 vC; varying float vA;
  void main() {
    float lit = uLit[int(aIdx + 0.5)];
    vC = aColor; vA = 0.26 + 0.07 * sin(uTime * 2.1 + aIdx) + lit * 0.5;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (0.2 + lit * 0.2) * length(modelMatrix[0].xyz) * uScale / max(-mv.z, 0.1);
    gl_Position = projectionMatrix * mv;
  }`
const HALO_FRAG = /* glsl */`
  uniform float uLight;
  varying vec3 vC; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0, a = pow(max(0.0, 1.0 - d), 2.2) * vA * uLight;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vC * a, a);
    #include <colorspace_fragment>
  }`

export class Cairns {
  /** @param {{at: THREE.Vector3, colour: string, face?: THREE.Vector3}[]} spots   where each stands (on the ground), its tag's colour, and where it is seen from */
  constructor(spots) {
    this.group = new THREE.Group(); this.group.name = 'mountain:cairns'
    this.at = spots.map(s => s.at.clone())
    this.near = -1; this.dist = Infinity
    this.lit = new Float32Array(16)
    const k = new Kit(), tag = { p: [], n: [], c: [], piv: [], ax: [], idx: [], at: [] }, halo = { p: [], c: [], idx: [] }
    const cord = new Kit()
    this.tops = []
    this.posts = spots.map(s => { const o = new THREE.Object3D(); o.position.copy(s.at); this.group.add(o); return o })   // one for each, for whatever needs to know where it stands
    spots.forEach((s, i) => {
      const F = standing(s.at, null, hash(i * 9.1) * 6.283), seed = 40 + i * 17
      const put = (geo, m, colour, shade) => k.add(geo, new THREE.Matrix4().multiplyMatrices(F, m), colour, shade)
      // five or six stones, each smaller than the one it sits on, none quite square on the last
      const n = 5 + (hash(i * 3.3) > 0.55 ? 1 : 0), r0 = 0.3 + hash(seed) * 0.05
      let y = -0.03, neck = null, ox = 0, oz = 0
      for (let j = 0; j < n; j++) {
        const t = j / (n - 1), r = lerp(r0, 0.085, Math.pow(t, 0.9)) * (0.9 + hash(seed + j * 3) * 0.2), h = Math.max(0.07, r * (0.62 + hash(seed + j * 5) * 0.26))
        ox += (hash(seed + j * 7) - 0.5) * r * 0.26; oz += (hash(seed + j * 11) - 0.5) * r * 0.26
        const rx = r * (1 + (hash(seed + j * 13) - 0.5) * 0.24), rz = r * (1 + (hash(seed + j * 17) - 0.5) * 0.24)
        put(stone(seed + j * 19, rx, h, rz), M(ox, y + h * 0.5, oz, 1, 1, 1, (hash(seed + j * 23) - 0.5) * 0.1, hash(seed + j * 29) * 6.283, (hash(seed + j * 31) - 0.5) * 0.1), STONE[(i + j * 2 + Math.floor(hash(seed + j) * 3)) % STONE.length], speckle(seed + j))
        if (j === n - 1) neck = { y: y + 0.004, r: Math.max(rx, rz), x: ox, z: oz }
        y += h * 0.96
      }
      // what rolled off it, lying round its foot
      for (let j = 0; j < 4; j++) {
        const a = hash(seed + j * 41) * 6.283, d = r0 * (1.25 + hash(seed + j * 43) * 0.7), r = 0.04 + hash(seed + j * 47) * 0.045
        put(stone(seed + j * 53, r * 1.2, r * 0.7, r), M(Math.cos(a) * d, r * 0.3, Math.sin(a) * d, 1, 1, 1, 0, a, 0), STONE[(i + j) % STONE.length], speckle(seed + j * 3))
      }
      this.tops.push(V(ox, y, oz).applyMatrix4(F))
      // the tag: hung by a string from a twig wedged under the top stone, on the side he comes by
      let side = 0
      if (s.face) { const l = s.face.clone().applyMatrix4(new THREE.Matrix4().copy(F).invert()); side = Math.atan2(l.x, l.z) }
      const T = new THREE.Matrix4().multiplyMatrices(F, M(neck.x, neck.y, neck.z, 1, 1, 1, 0, side, 0))
      const reach = neck.r + 0.19, mul = (m) => new THREE.Matrix4().multiplyMatrices(T, m)
      cord.add(new THREE.CylinderGeometry(0.006, 0.011, reach + 0.04, 5), mul(M(0, 0.012, (reach - 0.04) / 2, 1, 1, 1, Math.PI / 2 - 0.1, 0, 0)), '#6b4a2e', speckle(seed, 0.1))
      cord.add(new THREE.CylinderGeometry(0.004, 0.007, 0.07, 4), mul(M(0.012, 0.035, reach * 0.62, 1, 1, 1, 0.7, 0, -0.5)), '#6b4a2e')   // a side shoot
      cord.add(new THREE.TorusGeometry(0.011, 0.005, 4, 8), mul(M(0, 0.024, reach - 0.035, 1, 1, 1, 0, 0, 0)), '#e2d2a8')
      cord.add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.05, 4), mul(M(0, 0, reach - 0.035)), '#e2d2a8')
      const W = 0.13, H = 0.21, D = 0.012, sh = new THREE.Shape()
      ;[[-W / 2, -H], [W / 2, -H], [W / 2, -H * 0.24], [W * 0.22, 0], [-W * 0.22, 0], [-W / 2, -H * 0.24]].forEach(([x, yy], q) => (q ? sh.lineTo(x, yy) : sh.moveTo(x, yy)))
      const g = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2).toNonIndexed()
      const hang = mul(M(0, -0.004, reach - 0.035, 1, 1, 1, 0.1, 0.35, 0))
      const pivot = V(0, 0, 0).applyMatrix4(hang), axis = V(1, 0, 0).transformDirection(hang)
      const pos = g.attributes.position, nor = g.attributes.normal, col = new THREE.Color(s.colour), p = V(), nn = V()
      for (let q = 0; q < pos.count; q++) {
        p.fromBufferAttribute(pos, q); nn.fromBufferAttribute(nor, q)
        tag.at.push(p.x / W + 0.5, 1 + p.y / H)
        p.applyMatrix4(hang); nn.transformDirection(hang)
        tag.p.push(p.x, p.y, p.z); tag.n.push(nn.x, nn.y, nn.z); tag.c.push(col.r, col.g, col.b)
        tag.piv.push(pivot.x, pivot.y, pivot.z); tag.ax.push(axis.x, axis.y, axis.z); tag.idx.push(i)
      }
      g.dispose()
      const mid = V(0, -H * 0.55, 0).applyMatrix4(hang)
      halo.p.push(mid.x, mid.y, mid.z); halo.c.push(col.r, col.g, col.b); halo.idx.push(i)
    })
    this.stones = k.mesh(flatPaint({ roughness: 0.94 }))
    this.group.add(this.stones, cord.mesh(flatPaint({ roughness: 1 }), false))
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 1 }, uLight: { value: 1 }, uLit: { value: this.lit }, uScale: { value: 600 } }
    const tg = new THREE.BufferGeometry()
    for (const [name, list, size] of [['position', tag.p, 3], ['normal', tag.n, 3], ['aColor', tag.c, 3], ['aPivot', tag.piv, 3], ['aAxis', tag.ax, 3], ['aIdx', tag.idx, 1], ['aAt', tag.at, 2]]) tg.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
    this.tags = new THREE.Mesh(tg, new THREE.ShaderMaterial({ name: 'cairn-tags', uniforms: this.uniforms, vertexShader: TAG_VERT, fragmentShader: TAG_FRAG, side: THREE.DoubleSide, toneMapped: false }))
    const hg = new THREE.BufferGeometry()
    for (const [name, list, size] of [['position', halo.p, 3], ['aColor', halo.c, 3], ['aIdx', halo.idx, 1]]) hg.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
    this.halos = new THREE.Points(hg, new THREE.ShaderMaterial({ name: 'cairn-glow', uniforms: this.uniforms, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false }))
    for (const o of [this.tags, this.halos]) { o.frustumCulled = false; o.raycast = () => {} }
    this.group.add(this.tags, this.halos)
  }

  /** `him`: where he stands, planet space (or null when he is not on Mountain). Sets `near` (which cairn, or -1) and `dist`. */
  update(dt, { him, calm, light, camera, height, reach = 1.2 }) {
    const u = this.uniforms
    u.uTime.value += dt; u.uWind.value = calm ? 0 : 1; u.uLight.value = light
    u.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360))
    let best = -1, d = Infinity
    if (him) for (let i = 0; i < this.at.length; i++) { const q = this.at[i].distanceTo(him); if (q < d) { d = q; best = i } }
    this.dist = d; this.near = d < reach ? best : -1; this.best = best
    const k = 1 - Math.exp(-dt * 6)
    for (let i = 0; i < this.at.length; i++) this.lit[i] += ((i === this.near ? 1 : 0) - this.lit[i]) * k
  }
}

// ── The flagpole at the top ───────────────────────────────────────────────────────────────────────────────
const POLE = 4.5, FLY = 1.9, HOIST = 0.95                                        // the pole; the flag, 2:1 as the Jalur Gemilang is
const CONFETTI = ['#cc0001', '#ffffff', '#1b2ec4', '#ffcc00']                     // its four colours (the blue a shade lighter, to show against the night)

const UP_Y = new THREE.Vector3(0, 1, 0)
export class Summit {
  /**
   * @param {THREE.Vector3} foot   where the pole stands, planet space
   * @param {THREE.Vector3} seen   where it is first seen from: the flag flies across that view, its front toward it
   * @param {boolean} raised       the flag is up already
   */
  constructor(foot, seen, raised = false) {
    this.group = new THREE.Group(); this.group.name = 'mountain:summit'
    this.foot = foot.clone(); this.up = foot.clone().normalize()
    const frame = this.frame = new THREE.Group()
    standing(foot, seen).decompose(frame.position, frame.quaternion, frame.scale)
    this.group.add(frame)

    const k = new Kit()
    // a mound of stones the pole is wedged into: a wide course, a tighter one, and a few jammed in at the top
    const course = (n, r, y, size, lift) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + hash(n * 3 + i) * 0.5, d = r * (0.9 + hash(n + i * 5) * 0.22), s = size * (0.8 + hash(n * 7 + i) * 0.45)
        k.add(stone(n * 100 + i * 7, s * 1.15, s * 0.72, s), M(Math.cos(a) * d, y + s * lift, Math.sin(a) * d, 1, 1, 1, (hash(i + n) - 0.5) * 0.4, a + hash(i * 3 + n) * 2, (hash(i * 7 + n) - 0.5) * 0.4), STONE[(i * 2 + n) % STONE.length], speckle(n * 10 + i))
      }
    }
    course(9, 0.52, 0, 0.21, 0.28); course(7, 0.33, 0.17, 0.17, 0.3); course(5, 0.17, 0.32, 0.12, 0.3)
    for (let i = 0; i < 9; i++) { const a = hash(i * 5.7) * 6.283, d = 0.8 + hash(i * 3.1) * 0.5, s = 0.04 + hash(i * 2.3) * 0.05; k.add(stone(700 + i, s * 1.2, s * 0.7, s), M(Math.cos(a) * d, s * 0.3, Math.sin(a) * d, 1, 1, 1, 0, a, 0), STONE[i % STONE.length], speckle(i)) }
    // the pole: a peeled trunk in three lengths, narrowing, a little out of straight
    const wood = ['#b99c78', '#c2a682', '#ad9070'], grain = (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(Math.floor(f / 2) * 2.3 + Math.floor(y * 4)) - 0.5) * 0.06 - (y < 0.7 ? 0.07 : 0))
    let y = -0.2
    for (const [r0, r1, long, i] of [[0.075, 0.066, 1.7, 0], [0.066, 0.056, 1.55, 1], [0.056, 0.044, POLE + 0.2 - 3.25, 2]]) { k.add(new THREE.CylinderGeometry(r1, r0, long, 9, 1), M(0, y + long / 2, 0, 1, 1, 1, 0, i * 0.4, 0), wood[i], grain); y += long }
    // two iron bands, the truck and its ball, gilded
    for (const [h, r] of [[1.5, 0.07], [3.05, 0.06]]) k.add(new THREE.CylinderGeometry(r, r, 0.045, 9), M(0, h, 0), '#3c3638')
    k.add(new THREE.CylinderGeometry(0.07, 0.05, 0.035, 10), M(0, POLE + 0.015, 0), '#8a6a3c')
    // the bell's bracket: an iron arm out toward the way he comes up, braced from below, curled at its end
    const BY = 2.62, BZ = 0.44
    k.box(0.034, 0.034, BZ + 0.06, 0, BY, BZ / 2 + 0.02, '#3c3638')
    k.add(new THREE.CylinderGeometry(0.013, 0.013, 0.45, 5), M(0, BY - 0.175, 0.205, 1, 1, 1, 0.785, 0, 0), '#3c3638')
    k.add(new THREE.TorusGeometry(0.036, 0.012, 4, 9, Math.PI * 1.6), M(0, BY + 0.03, BZ + 0.05, 1, 1, 1, 0, Math.PI / 2, 0), '#3c3638')
    for (const y of [BY - 0.35, BY + 0.01]) k.add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 9), M(0, y, 0), '#3c3638')
    this.pole = k.mesh(flatPaint({ roughness: 0.9 }))
    const gold = new Kit()
    gold.add(new THREE.CylinderGeometry(0.02, 0.03, 0.05, 8), M(0, POLE + 0.055, 0), '#d9a938')
    gold.add(new THREE.IcosahedronGeometry(0.08, 2), M(0, POLE + 0.145, 0), '#e8bb45', speckle(3, 0.05))
    // the block the halyard runs through, the halyard itself (up one side, down the other) and the cleat it is made fast to
    gold.add(new THREE.BoxGeometry(0.03, 0.06, 0.05), M(0.058, POLE - 0.06, 0), '#6b5a3a')
    // the flag, its halyard and the truck it runs through turn about the pole together (see `face`)
    this.turn = new THREE.Group()
    frame.add(this.pole, this.turn)
    this.turn.add(gold.mesh(flatPaint({ roughness: 0.35, metalness: 0.7 })))
    const rope = new Kit()
    for (const z of [0.014, -0.014]) rope.add(new THREE.CylinderGeometry(0.0055, 0.0055, POLE - 1.2, 4), M(0.078, (POLE + 1.08) / 2, z, 1, 1, 1, 0, 0, 0.004), '#e6dcc2')
    rope.add(new THREE.BoxGeometry(0.03, 0.03, 0.03), M(0.08, 1.12, 0), '#3c3638')
    rope.add(new THREE.CylinderGeometry(0.009, 0.012, 0.16, 5), M(0.098, 1.12, 0, 1, 1, 1, Math.PI / 2, 0, 0), '#3c3638')
    for (let i = 0; i < 5; i++) rope.add(new THREE.TorusGeometry(0.02, 0.0055, 4, 8), M(0.098, 1.12, 0, 1, 1, 1, Math.PI / 2 + (i - 2) * 0.25, 0, (i - 2) * 0.3), '#e6dcc2')
    this.turn.add(rope.mesh(flatPaint({ roughness: 1 }), false))

    // the bell (Eric, 30 Dec 2026: "a bell to ring together with the flag"): bronze, hung by its crown from the arm,
    // a clapper inside it and a rope down from the clapper to his hand
    this.bell = new THREE.Group(); this.bell.position.set(0, BY - 0.035, BZ)
    const bk = new Kit()
    const prof = [[0.176, 0], [0.171, 0.02], [0.136, 0.062], [0.112, 0.13], [0.1, 0.21], [0.092, 0.27], [0.068, 0.315], [0.032, 0.336], [0.0001, 0.34]].map(([r, y]) => new THREE.Vector2(r, y))
    bk.add(new THREE.LatheGeometry(prof, 12), M(0, -0.44, 0), '#c2913f', (c, x, y) => c.offsetHSL(0, 0, (y < -0.4 ? 0.07 : 0) + (hash(Math.floor(y * 40)) - 0.5) * 0.04))
    for (const [y, r] of [[-0.385, 0.146], [-0.2, 0.103]]) bk.add(new THREE.TorusGeometry(r, 0.007, 4, 12), M(0, y, 0, 1, 1, 1, Math.PI / 2, 0, 0), '#9a7230')
    bk.add(new THREE.TorusGeometry(0.03, 0.011, 4, 8), M(0, -0.075, 0), '#8a6a3c')
    bk.add(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 4), M(0, -0.025, 0), '#3c3638')
    this.bell.add(bk.mesh(flatPaint({ roughness: 0.3, metalness: 0.72, side: THREE.DoubleSide })))
    this.clapper = new THREE.Group(); this.clapper.position.y = -0.13
    const ck = new Kit()
    ck.add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), M(0, -0.15, 0), '#3c3638')
    ck.add(new THREE.IcosahedronGeometry(0.032, 0), M(0, -0.3, 0), '#3c3638')
    ck.add(new THREE.CylinderGeometry(0.008, 0.008, 0.92, 4), M(0, -0.78, 0), '#e6dcc2')
    ck.add(new THREE.IcosahedronGeometry(0.026, 0), M(0, -1.25, 0), '#e6dcc2')
    ck.add(new THREE.ConeGeometry(0.03, 0.1, 6), M(0, -1.32, 0, 1, 1, 1, Math.PI, 0, 0), '#d23a30')
    this.clapper.add(ck.mesh(flatPaint({ roughness: 0.9 }), false))
    this.bell.add(this.clapper)
    frame.add(this.bell)
    this.swing = 0; this.swingV = 0; this.clap = 0; this.clapV = 0; this.strikes = []; this.rang = []; this._side = 1

    // the flag: hauled up by its hoist, two toggles holding it to the halyard
    this.hoist = new THREE.Group()
    const cloth = new THREE.PlaneGeometry(FLY, HOIST, 30, 10).translate(FLY / 2, 0, 0)
    this.cloth = clothMaterial({ map: malaysiaFlagTexture(), kind: 'flag', amp: 0.11, seed: 2.1 })
    this.flag = new THREE.Mesh(cloth, this.cloth)
    this.flag.position.x = 0.09; this.flag.castShadow = true; this.flag.frustumCulled = false
    const tog = new Kit()
    for (const yy of [HOIST / 2 - 0.02, -HOIST / 2 + 0.02]) tog.add(new THREE.TorusGeometry(0.014, 0.005, 4, 8), M(0.084, yy, 0, 1, 1, 1, Math.PI / 2, 0, 0), '#e6dcc2')
    this.hoist.add(this.flag, tog.mesh(flatPaint({ roughness: 1 }), false))
    this.turn.add(this.hoist)
    this.yTop = POLE - 0.1 - HOIST / 2; this.yLow = 1.35 + HOIST / 2
    this.state = raised ? 'up' : 'bare'; this.t = 0
    this.hoist.visible = raised; this.hoist.position.y = this.yTop

    // confetti: slips of paper, thrown up from either side of the mound
    const N = this.n = 240
    this.paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.062), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0 }), N)
    this.paper.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = diffuseColor.rgb * 0.3;') }   // paper lets light through: never black
    this.paper.frustumCulled = false; this.paper.visible = false; this.paper.raycast = () => {}
    const c = new THREE.Color()
    for (let i = 0; i < N; i++) this.paper.setColorAt(i, c.set(CONFETTI[i % 4]))
    this.sim = { p: new Float32Array(N * 3), v: new Float32Array(N * 3), a: new Float32Array(N * 3), w: new Float32Array(N * 3), life: new Float32Array(N), live: false }
    frame.add(this.paper)
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = V(); this._p = V()
  }

  get raised() { return this.state !== 'bare' }
  /** Where a string can be made fast to the pole, planet space: under where the flag flies. */
  tieAt(out = V()) { this.frame.updateMatrix(); return out.set(0, 3.12, 0).applyMatrix4(this.frame.matrix) }
  /** Ring the bell `times`, a beat apart. Each stroke lands in `rang` (how hard, 0 to 1) for whoever plays its sound. */
  ring(times = 1, gap = 0.78) { for (let i = 0; i < times; i++) this.strikes.push(i * gap) }
  /** The middle of the flag where it flies, planet space. */
  flagAt(out = V()) { return out.set(0.09 + FLY / 2, this.yTop, 0).applyAxisAngle(UP_Y, this.turn.rotation.y).applyMatrix4(this.frame.matrix) }
  /**
   * The wind comes round: the flag turns about the pole until it flies straight across the view from `eye` (a
   * point in the world), its front toward it (Eric, 30 Dec 2026: from some sides it was seen edge on, "can the
   * flag face the side of the people who hit f on it ... like horizontal to the screen"). `k`: how far of the
   * way to go this time, 1 to be there at once.
   */
  face(eye, k = 1) {
    this.frame.updateWorldMatrix(true, false)
    const p = this.frame.worldToLocal(this._p.copy(eye))
    if (p.x * p.x + p.z * p.z < 1e-4) return
    const d = Math.atan2(p.x, p.z) - this.turn.rotation.y
    this.turn.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * k
  }

  /** Run it up. `calm`: no haul and no paper, it is simply there. */
  raise(calm = false) {
    if (this.state !== 'bare') return
    this.hoist.visible = true; this.t = 0
    if (calm) { this.state = 'up'; this.hoist.position.y = this.yTop; this.hoist.scale.x = 1; this.cloth.userData.uniforms.uAmp.value = 0.11; return }
    this.state = 'rising'; this.hoist.position.y = this.yLow
  }

  /** Bring it down again, so it can be raised again. `calm` (or nobody there to see): it is simply down. */
  lower(calm = false) {
    if (this.state !== 'up') return
    this.t = 0
    if (calm) { this.state = 'bare'; this.hoist.visible = false; return }
    this.state = 'lowering'
  }

  /** Paper in the air. */
  pop() {
    const { p, v, a, w, life } = this.sim
    for (let i = 0; i < this.n; i++) {
      const side = i % 2 ? 1 : -1, j = i * 3, ang = hash(i * 1.7) * 6.283, out = 0.7 + hash(i * 2.9) * 2.6
      p[j] = side * 0.75 + (hash(i) - 0.5) * 0.2; p[j + 1] = 0.5; p[j + 2] = (hash(i * 5) - 0.5) * 0.3
      v[j] = Math.cos(ang) * out - side * 0.9; v[j + 1] = 5.5 + hash(i * 3.3) * 5.2; v[j + 2] = Math.sin(ang) * out
      a[j] = hash(i * 7) * 6.283; a[j + 1] = hash(i * 11) * 6.283; a[j + 2] = hash(i * 13) * 6.283
      w[j] = 3 + hash(i * 17) * 9; w[j + 1] = 2 + hash(i * 19) * 7; w[j + 2] = hash(i * 23) * 6.283
      life[i] = 5.2 + hash(i * 29) * 2.4
    }
    this.sim.live = true; this.paper.visible = true
  }

  /** @returns {'top'|'down'|null} 'top' on the frame the flag gets there, 'down' on the frame it is off the pole again */
  update(dt, calm) {
    let said = null
    if (this.state === 'lowering') {
      this.t += dt
      const DOWN = 3, k = clamp(this.t / DOWN, 0, 1)
      const pulls = 6, q = k * pulls, step = (Math.floor(q) + sstep(0, 0.72, q % 1)) / pulls
      this.hoist.position.y = lerp(this.yTop, this.yLow, Math.min(1, step))
      this.hoist.scale.x = lerp(1, 0.12, sstep(0.8, 1, k))              // gathered in as it reaches his hands
      this.cloth.userData.uniforms.uAmp.value = lerp(0.11, 0.05, k)
      if (k >= 1) { this.state = 'bare'; said = 'down'; this.hoist.visible = false; this.hoist.scale.x = 1 }
    }
    if (this.state === 'rising') {
      this.t += dt
      const HAUL = 3.4, k = clamp(this.t / HAUL, 0, 1)
      // hand over hand: it goes up in pulls
      const pulls = 7, q = k * pulls, step = (Math.floor(q) + sstep(0, 0.72, q % 1)) / pulls
      this.hoist.position.y = lerp(this.yLow, this.yTop, Math.min(1, step))
      this.hoist.scale.x = lerp(0.12, 1, sstep(0, 0.22, k))
      this.cloth.userData.uniforms.uAmp.value = lerp(0.05, 0.11, k)
      if (k >= 1) { this.state = 'up'; said = 'top'; this.hoist.scale.x = 1 }
    }
    const s = this.sim
    if (s.live) {
      let live = false
      const { p, v, a, w, life } = s, m = this._m, e = this._e, sc = this._s, pp = this._p
      for (let i = 0; i < this.n; i++) {
        const j = i * 3
        if (life[i] <= 0) { m.makeScale(0, 0, 0); this.paper.setMatrixAt(i, m); continue }
        live = true; life[i] -= dt
        const down = p[j + 1] <= 0.02 && v[j + 1] <= 0
        if (!down) {
          // thrown hard, then the air has it: it sinks slowly, sliding from side to side as it turns
          const drag = Math.exp(-dt * (v[j + 1] > 0 ? 1.5 : 3.2))
          v[j] *= drag; v[j + 2] *= drag
          v[j + 1] = v[j + 1] > -1.1 ? v[j + 1] - 7.5 * dt : lerp(v[j + 1], -1.1, 1 - Math.exp(-dt * 4))
          if (v[j + 1] < 0) { v[j] += Math.sin(a[j] * 0.9 + w[j + 2]) * 1.6 * dt; v[j + 2] += Math.cos(a[j + 1] * 0.8 + w[j + 2]) * 1.6 * dt }
          p[j] += v[j] * dt; p[j + 1] = Math.max(0.02, p[j + 1] + v[j + 1] * dt); p[j + 2] += v[j + 2] * dt
          a[j] += w[j] * dt; a[j + 1] += w[j + 1] * dt
        } else v[j] = v[j + 2] = 0
        const fade = Math.min(1, life[i] / 0.6)
        if (down) e.set(Math.PI / 2, 0, a[j + 2]); else e.set(a[j], a[j + 1], a[j + 2])
        m.compose(pp.set(p[j], p[j + 1], p[j + 2]), this._q.setFromEuler(e), sc.set(fade, fade, fade))
        this.paper.setMatrixAt(i, m)
      }
      this.paper.instanceMatrix.needsUpdate = true
      if (!live) { s.live = false; this.paper.visible = false }
    }
    if (calm && s.live) { s.live = false; this.paper.visible = false }
    // the bell: a stroke is a pull on its rope; it swings and settles, the clapper a little behind it
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      if ((this.strikes[i] -= dt) > 0) continue
      this.strikes.splice(i, 1); this.rang.push(1)
      if (!calm) { this.swingV += 2.6 * this._side; this.clapV -= 7 * this._side; this._side = -this._side }
    }
    if (calm) { this.swing = this.swingV = this.clap = this.clapV = 0 }
    else if (Math.abs(this.swing) + Math.abs(this.swingV) + Math.abs(this.clap) + Math.abs(this.clapV) > 1e-4) {
      const h = Math.min(dt, 0.033)
      this.swingV += (-27 * this.swing - 1.15 * this.swingV) * h; this.swing += this.swingV * h
      this.clapV += (-70 * (this.clap + 1.3 * this.swing) - 5 * this.clapV) * h; this.clap = clamp(this.clap + this.clapV * h, -0.5, 0.5)
    }
    this.bell.rotation.z = this.swing; this.clapper.rotation.z = this.clap
    return said
  }
}
