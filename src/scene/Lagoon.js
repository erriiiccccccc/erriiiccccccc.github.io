// The hot spring on Lava (Eric, 30 Dec 2026: "hot spring or geyser would be great - kinda take some idea from blue
// lagoon iceland - which is where i first did it"). A pool of milky blue water in black lava rock with a white
// silica crust at the waterline, steam off it, a few planks down to it with a towel on the rail and a pail of the
// white mud, and a small spouter beside it that goes off now and then. He wades in up to his waist: the water is
// cloudy, so nothing of him shows under it (main.js lowers him by `depthAt`).
//
// The field falls away to the south-west of it, by half a pace under the far rim, and the pool is level: it used
// to hang in the air there with its underside showing (Eric, 30 Dec 2026: "there is a part of the hot spring where
// u can see under it"). So it stands in a bank of its own rock, built down to the ground all the way round, with
// the white crust run down it where the water spills and two small pools caught on the way down. That side is not
// walked through (`posts`), and how far he sinks is measured from the water, not from the ground under him.
//
// Everything is in the pool's space (`frame`): the ground at its middle at 0, +z the side with the planks.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, lerp, stone, Dots } from './lowpoly.js'

const basis = (x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)
const UP = V(0, 1, 0)
const R = 1.12, LEVEL = 0.1, DEEP = 0.62                // its size; the water over the ground at its middle; how far he sinks
/** How far the water reaches along a bearing (0 is +x, a quarter turn is +z). */
const shore = (a) => R * (1 + 0.16 * Math.sin(2 * a + 1.0) + 0.09 * Math.sin(3 * a + 2.2) + 0.05 * Math.sin(5 * a + 0.4))
const ENTRY = Math.PI / 2                              // the bearing of the planks
const VENT = [-1.5, -1.05]                             // the spouter, in the pool's space
const rnd = (a, b) => a + Math.random() * (b - a)
const bar = (k, a, b, r, colour, sides = 6, r2 = r) => k.add(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), sides), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), V(1, 1, 1)), colour)

export class Lagoon {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3 | null} o.ground   the island's ground under a point, both in planet space
   * @param {THREE.Vector3} o.at      the pool's middle (planet space)
   * @param {THREE.Vector3} o.faces   a point on the side the planks come in from
   * @param {number} [o.size]         all of it, larger or smaller
   */
  constructor({ planet, ground, at, faces, size = 1 }) {
    planet.updateMatrixWorld(true)
    const o = ground(at) || at, up = o.clone().normalize(), fwd = faces.clone().sub(o).addScaledVector(up, -faces.clone().sub(o).dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o).scale(V(size, size, size)); this.size = size
    this.back = this.inPlanet.clone().invert()
    this.group = new THREE.Group(); this.group.name = 'lava:lagoon'
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(this.back).y : 0 }
    this._water()
    this._lay(low)
    this._rocks(low)
    this._planks(low)
    this._spouter(low)
    const down = V(0, -o.length(), 0)
    this.steam = new Dots(110, down, 0.2, 0.0); this.jet = new Dots(150, down, 0.85, 0.35)
    this.frame.add(this.steam.points, this.jet.points)
    this.t = 0; this.steamT = 0; this.spoutIn = rnd(14, 24); this.spout = 0; this.in = 0
    this.events = []                                   // ['spout', 0..1] it begins; ['in'] he has stepped into the water; ['out']
    this.post = new THREE.Object3D(); this.post.position.set(VENT[0], 0, VENT[1]); this.frame.add(this.post)       // the spouter: not walked through
    // nor is the bank where it stands high: [object, radius]
    this.posts = []
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, b = this._bankAt(a); if (b.drop < 0.2) continue; const q = new THREE.Object3D(); q.position.set(Math.cos(a) * (b.s + 0.34), 0, Math.sin(a) * (b.s + 0.34)); this.frame.add(q); this.posts.push([q, 0.3]) }
    this.lit = [this.rocks, this.wood]                 // what takes the island's light (the water has its own)
  }

  /** The water: milky blue, paler and chalky toward its edge, slow veins of lighter water, and rings round him. */
  _water() {
    const N = 44, pos = [], edge = [], idx = []
    pos.push(0, LEVEL, 0); edge.push(0)
    for (const f of [0.55, 1]) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = shore(a) * f; pos.push(Math.cos(a) * r, LEVEL, Math.sin(a) * r); edge.push(f) }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + N + j, 1 + i, 1 + N + j, 1 + N + i) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx)
    this.uniforms = { uTime: { value: 0 }, uLight: { value: 1 }, uHim: { value: new THREE.Vector2(9, 9) }, uIn: { value: 0 }, uStir: { value: 0 } }
    this.water = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'lagoon', uniforms: this.uniforms, toneMapped: false,
      vertexShader: /* glsl */`
        attribute float aEdge; varying vec2 vP; varying float vE;
        void main() { vP = position.xz; vE = aEdge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uLight, uIn, uStir; uniform vec2 uHim; varying vec2 vP; varying float vE;
        void main() {
          float w = sin(vP.x * 5.3 + uTime * 0.55) * sin(vP.y * 4.7 - uTime * 0.4) + 0.5 * sin((vP.x + vP.y) * 8.5 + uTime * 0.8);
          float e = vE + 0.045 * sin(atan(vP.y, vP.x) * 9.0 + 1.3) + 0.02 * w;
          vec3 c = mix(vec3(0.13, 0.44, 0.62), vec3(0.30, 0.64, 0.76), smoothstep(0.2, 0.86, e));       // deep to shallow
          c = mix(c, vec3(0.66, 0.80, 0.82), smoothstep(0.84, 0.97, e));                                // the silica crust at the edge
          c += 0.022 * w;
          float d = distance(vP, uHim);
          c += 0.08 * sin(d * 21.0 - uTime * 5.2) * exp(-d * 2.4) * uIn * (0.3 + 0.7 * uStir);          // rings round him
          gl_FragColor = vec4(c * (0.5 + 0.5 * uLight), 1.0);
          #include <colorspace_fragment>
        }`,
    }))
    this.water.raycast = () => {}
    this.frame.add(this.water)
  }

  /** The bank's line out from the water along each bearing: [how far out, how high] from its lip to its foot in the ground. */
  _lay(low) {
    const N = 44
    this._bank = Array.from({ length: N }, (_, i) => {
      const a = i / N * Math.PI * 2, s = shore(a), c = Math.cos(a), sn = Math.sin(a), g = low(c * (s + 0.25), sn * (s + 0.25)), drop = Math.max(0, LEVEL - g)
      const n = (q) => hash(i * 3.7 + q * 11.3) - 0.5, foot = s + 0.26 + 0.62 * drop + 0.06 * n(4)
      return { a, s, drop, line: [[s * 0.97, LEVEL - 0.04], [s + 0.05, LEVEL + 0.025], [s + 0.14 + 0.2 * drop + 0.03 * n(1), LEVEL + 0.012 - 0.26 * drop + 0.03 * n(2) * Math.min(1, drop * 4)], [s + 0.2 + 0.42 * drop + 0.04 * n(3), LEVEL - 0.66 * drop + 0.04 * n(5) * Math.min(1, drop * 4)], [foot, low(c * foot, sn * foot) - 0.12]] }
    })
  }
  /** The bank along a bearing (between the two it was laid along). */
  _bankAt(a) {
    const N = this._bank.length, f = ((a / (Math.PI * 2)) % 1 + 1) % 1 * N, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f), A = this._bank[i], B = this._bank[j]
    return { s: A.s + (B.s - A.s) * u, drop: A.drop + (B.drop - A.drop) * u, line: A.line.map(([r, y], q) => [r + (B.line[q][0] - r) * u, y + (B.line[q][1] - y) * u]) }
  }
  /** How high the bank stands at `far` out along a bearing (nothing of it there: a long way down). */
  _bankY(a, far) {
    const line = this._bankAt(a).line
    if (far <= line[1][0]) return line[1][1]
    for (let q = 1; q < line.length - 1; q++) if (far <= line[q + 1][0]) return line[q][1] + (line[q + 1][1] - line[q][1]) * (far - line[q][0]) / (line[q + 1][0] - line[q][0])
    return -9
  }

  /** The bank it stands in, black lava rock round its rim, white lumps of silica at the waterline, three stones standing in the water. */
  _rocks(low) {
    const k = new Kit(), BLACK = ['#1f1e23', '#27262c', '#2f2e35', '#1a191d'], WHITE = ['#eef4f2', '#e2ebe9', '#f6faf9']
    // the bank: from under the water's edge, over a lip of crust, down to the ground (its faces turned out)
    const B = this._bank, N = B.length, at = (i, q) => V(Math.cos(B[i].a) * B[i].line[q][0], B[i].line[q][1], Math.sin(B[i].a) * B[i].line[q][0])
    const out = (a, b, c, colour) => { const nrm = V().crossVectors(b.clone().sub(a), c.clone().sub(a)), mid = a.clone().add(b).add(c).multiplyScalar(1 / 3); nrm.dot(V(mid.x, 1.2, mid.z)) >= 0 ? k.tri(a, b, c, colour) : k.tri(a, c, b, colour) }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, spill = B[i].drop > 0.22 && hash(i * 5.9) < 0.3                 // where the water runs over, it has left its crust all the way down
      for (let q = 0; q < 4; q++) {
        const tone = q === 0 ? WHITE[i % 3] : spill ? ['#b9c6c5', '#7d8686', '#494b50'][q - 1] : q === 1 && hash(i * 2.3) < 0.3 ? '#8f9a9b' : BLACK[(i * 3 + q) % 4]
        const a = at(i, q), b = at(j, q), c = at(j, q + 1), d = at(i, q + 1)
        // (split the other way on every other one, so its facets do not all lean alike)
        if ((i + q) % 2) { out(a, b, c, tone); out(a, c, d, tone) } else { out(a, b, d, tone); out(b, c, d, tone) }
      }
    }
    // two small pools caught on the way down, each in its own rim of crust
    const falls = B.filter(b => b.drop > 0.3)
    for (const pick of [0.3, 0.72]) {
      if (falls.length < 4) break
      const b = falls[Math.floor(falls.length * pick)], r = b.line[3][0] + 0.02, x = Math.cos(b.a) * r, z = Math.sin(b.a) * r, y = b.line[3][1] + 0.05, w = 0.2 + 0.05 * pick
      k.add(new THREE.CylinderGeometry(w, w * 1.25, 0.12, 9), M(x, y - 0.06, z, 1, 1, 0.8, 0, -b.a, 0), WHITE[1], (c, _x, yy) => { if (yy < y - 0.03) c.set(BLACK[2]) })
      k.add(new THREE.CylinderGeometry(w * 0.84, w * 0.84, 0.012, 9), M(x, y + 0.002, z, 1, 1, 0.8, 0, -b.a, 0), '#86c3d4', (c, xx, _y, zz) => { if (Math.hypot(xx - x, zz - z) > w * 0.5) c.set('#a9d6df') })
      for (let q = 0; q < 6; q++) { const t = q / 6 * Math.PI * 2 + pick; k.add(stone(700 + q + pick * 40, 0.06 + 0.03 * hash(q * 3.1 + pick), 0.035, 0.05, 0.25), M(x + Math.cos(t) * w * 0.98, y + 0.012, z + Math.sin(t) * w * 0.8, 1, 1, 1, 0, t, 0), q % 3 ? WHITE[q % 3] : BLACK[1]) }
    }
    for (let i = 0; i < 27; i++) {
      const a = i / 27 * Math.PI * 2 + 0.07 * Math.sin(i * 3.1), off = Math.abs(Math.atan2(Math.sin(a - ENTRY), Math.cos(a - ENTRY)))
      if (off < 0.3) continue                                                             // the way in
      const r = shore(a) + 0.08 + 0.07 * hash(i * 2.7), x = Math.cos(a) * r, z = Math.sin(a) * r
      const rx = 0.16 + 0.12 * hash(i * 5.1), ry = 0.09 + 0.12 * hash(i * 7.3) * (off < 0.6 ? 0.5 : 1), rz = 0.13 + 0.09 * hash(i * 1.9)
      k.add(stone(200 + i * 3, rx, ry, rz, 0.2), M(x, Math.max(low(x, z), LEVEL - 0.05) + ry * 0.35, z, 1, 1, 1, 0, -a + hash(i) * 0.8, 0), BLACK[i % 4])
      // silica where the water has stood against it
      const wr = shore(a) * 0.97, wx = Math.cos(a + 0.05) * wr, wz = Math.sin(a + 0.05) * wr
      k.add(stone(300 + i, 0.1 + 0.06 * hash(i * 4.4), 0.035, 0.07 + 0.04 * hash(i * 8.8), 0.25), M(wx, LEVEL + 0.012, wz, 1, 1, 1, 0, -a, 0), WHITE[i % 3])
    }
    for (let i = 0; i < 12; i++) {                                                         // loose rock further out
      const a = i * 0.83 + 0.3, r = shore(a) + 0.38 + 0.4 * hash(i * 6.1), x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.06 + 0.07 * hash(i * 3.3)
      if (Math.abs(Math.atan2(Math.sin(a - ENTRY), Math.cos(a - ENTRY))) < 0.55) continue
      k.add(stone(400 + i, s * 1.3, s, s * 1.1, 0.25), M(x, Math.max(low(x, z), this._bankY(a, r)) + s * 0.4, z, 1, 1, 1, 0, i, 0), BLACK[i % 4])
    }
    for (const [x, z, s] of [[-0.42, -0.3, 0.16], [0.5, -0.45, 0.12], [0.22, 0.28, 0.09]]) {
      k.add(stone(500 + x * 9, s * 1.2, s * 1.1, s, 0.22), M(x, LEVEL + s * 0.35, z, 1, 1, 1, 0, x * 5, 0), BLACK[1])
      k.add(new THREE.CylinderGeometry(s * 1.12, s * 1.3, 0.035, 8), M(x, LEVEL + 0.016, z), WHITE[0])                 // its white skirt
    }
    this.rocks = k.mesh(flatPaint({ roughness: 0.9 }))
    this.frame.add(this.rocks)
  }

  /** Planks down to the water, two posts and a rail with a towel over it, and a pail of the white mud. */
  _planks(low) {
    const k = new Kit(), WOOD = ['#8a6a48', '#7c5e3f', '#947452', '#846544'], z0 = shore(ENTRY) - 0.22
    for (let i = 0; i < 7; i++) {
      const z = z0 + i * 0.165, y = Math.max(low(0, z) + 0.035, i < 2 ? LEVEL + 0.02 : 0)
      k.box(0.74 + 0.05 * hash(i * 3.3), 0.03, 0.145, 0.02 * (hash(i * 9.1) - 0.5), y, z, WOOD[i % 4], undefined, 0, 0.05 * (hash(i * 2.2) - 0.5))
    }
    for (const s of [-1, 1]) bar(k, V(s * 0.3, low(s * 0.3, z0 + 0.5) - 0.02, z0 + 0.5), V(s * 0.3, low(s * 0.3, z0 + 0.5) - 0.02, z0 + 1.0), 0.028, '#5f4630')         // the bearers under them
    // the rail, on the left as he comes in
    const px = -0.5, pz = [z0 + 0.3, z0 + 0.98], top = (z) => low(px, z) + 0.82
    for (const z of pz) { bar(k, V(px, low(px, z) - 0.1, z), V(px, top(z) + 0.05, z), 0.034, '#6b4f36', 6, 0.028); k.add(new THREE.SphereGeometry(0.038, 6, 4), M(px, top(z) + 0.07, z), '#7a5c40') }
    bar(k, V(px, top(pz[0]), pz[0] - 0.06), V(px, top(pz[1]), pz[1] + 0.06), 0.022, '#7a5c40')
    // the towel over it: white, a blue stripe near each end
    const mid = (pz[0] + pz[1]) / 2, y = (top(pz[0]) + top(pz[1])) / 2 + 0.024, half = 0.17
    for (const s of [-1, 1]) {
      const len = s < 0 ? 0.36 : 0.27
      for (let j = 0; j < 4; j++) {
        const y0 = y - len * j / 4, y1 = y - len * (j + 1) / 4, x0 = px + s * (0.022 + 0.012 * j), x1 = px + s * (0.022 + 0.012 * (j + 1)), blue = j === 2
        const a = V(x0, y0, mid - half), b = V(x0, y0, mid + half), c = V(x1, y1, mid + half + 0.006 * j), d = V(x1, y1, mid - half - 0.004 * j)
        s > 0 ? k.quad(a, b, c, d, blue ? '#6fb3d6' : '#f4f1ea') : k.quad(d, c, b, a, blue ? '#6fb3d6' : '#f4f1ea')
      }
    }
    k.box(0.05, 0.012, half * 2, px, y + 0.004, mid, '#f4f1ea')                                                           // its fold over the rail
    // the pail: staves, two hoops, the mud, a paddle left in it
    const bx = 0.52, bz = z0 + 0.78, by = low(bx, bz)
    k.add(new THREE.CylinderGeometry(0.125, 0.1, 0.2, 10, 1, true), M(bx, by + 0.1, bz), '#7c5e3f')
    for (const [h, r] of [[0.05, 0.109], [0.16, 0.122]]) k.add(new THREE.CylinderGeometry(r + 0.004, r + 0.002, 0.018, 10, 1, true), M(bx, by + h, bz), '#3a3c44')
    k.add(new THREE.CylinderGeometry(0.118, 0.118, 0.012, 10), M(bx, by + 0.17, bz), '#f2f6f4')
    bar(k, V(bx + 0.03, by + 0.14, bz), V(bx + 0.12, by + 0.36, bz - 0.05), 0.012, '#947452')
    this.wood = k.mesh(flatPaint({ roughness: 0.85, side: THREE.DoubleSide }))
    this.frame.add(this.wood)
  }

  /** The spouter: a low cone of pale crust the water has built round its own mouth. */
  _spouter(low) {
    const k = new Kit(), [x, z] = VENT, y = low(x, z), TONE = ['#b7ad9c', '#d3cabb', '#e8e1d4', '#c9b9a0']
    const ring = (r, h, n = 9) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, w = 1 + 0.2 * (hash(i * 3.3 + r * 9) - 0.5); return V(x + Math.cos(a) * r * w, y + h, z + Math.sin(a) * r * w) })
    const rings = [ring(0.5, -0.06), ring(0.4, 0.07), ring(0.27, 0.19), ring(0.16, 0.29), ring(0.1, 0.32), ring(0.07, 0.24)]
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 9; i++) k.quad(rings[r][(i + 1) % 9], rings[r][i], rings[r + 1][i], rings[r + 1][(i + 1) % 9], r === 4 ? '#3a3632' : TONE[(r + i) % 4])
    k.add(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 8), M(x, y + 0.24, z), '#15120f')
    this.ventAt = V(x, y + 0.3, z)
    const m = k.mesh(flatPaint({ roughness: 0.9, side: THREE.DoubleSide }))
    this.rocks.add(m)
  }

  /**
   * How far he sinks at a point on the ground (planet space): nothing at the edge, to his waist a step in. The
   * pool's floor is level, a waist under the water; where the ground is already lower than that he sinks no further.
   */
  depthAt(p) {
    const q = _v.copy(p).applyMatrix4(this.back), far = Math.hypot(q.x, q.z)
    if (far > R * 1.4) return 0
    const inside = shore(Math.atan2(q.z, q.x)) * 0.95 - far
    if (inside <= 0) return 0
    const t = Math.min(1, inside / 0.45)
    return Math.max(0, q.y + DEEP * t * t * (3 - 2 * t)) * this.size
  }

  /**
   * @param {object} o
   * @param {boolean} o.on       somebody is on the island and the game has begun
   * @param {THREE.Vector3} o.him   where he is, planet space
   * @param {number} o.stir      0 standing, 1 walking
   */
  update(dt, { on = true, calm = false, him = null, stir = 0, light = 1, camera = null, height = 600 } = {}) {
    const u = this.uniforms
    if (camera) { this.steam.update(dt, camera, height); this.jet.update(dt, camera, height) }
    u.uLight.value = light
    if (!on) return
    this.t += dt; u.uTime.value = calm ? 0 : this.t
    // he is in it or he is not
    const deep = him ? this.depthAt(him) : 0, was = this.in
    this.in += ((deep > 0.05 ? 1 : 0) - this.in) * Math.min(1, dt * 5)
    if (deep > 0.05 && !this._wet) { this._wet = true; this.events.push(['in']) } else if (deep <= 0 && this._wet) { this._wet = false; this.events.push(['out']) }
    void was
    u.uIn.value = this.in; u.uStir.value += (stir - u.uStir.value) * Math.min(1, dt * 6)
    if (him) { const q = _v.copy(him).applyMatrix4(this.back); u.uHim.value.set(q.x, q.z) }
    if (calm) return
    // steam off the water, drifting one way
    if ((this.steamT -= dt) < 0) {
      this.steamT = 0.11
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * shore(a) * 0.9
      this.steam.spawn(V(Math.cos(a) * r, LEVEL + 0.05, Math.sin(a) * r), V(rnd(0.05, 0.2), rnd(0.16, 0.38), rnd(-0.08, 0.08)), Math.random() < 0.5 ? '#ffffff' : '#e6f4f6', rnd(0.3, 0.55), rnd(2.6, 4.6), 0, 0.12, 1.7)
    }
    // the spouter: it gurgles, then throws water as high as two of him
    this.spoutIn -= dt
    if (this.spoutIn < 0 && this.spout <= 0) { this.spout = 3.4; this.spoutIn = rnd(38, 62); this.events.push(['spout', 1]) }
    if (this.spout > 0) {
      this.spout -= dt
      const k = this.spout > 2.6 ? (3.4 - this.spout) / 0.8 * 0.35 : Math.min(1, this.spout / 0.7)       // a gurgle, the jet, and it falls away
      for (let i = 0; i < 3; i++) {
        if (Math.random() > k + 0.15) continue
        this.jet.spawn(this.ventAt, V(rnd(-0.35, 0.35), rnd(4.2, 6.6) * (0.35 + 0.65 * k), rnd(-0.35, 0.35)), ['#ffffff', '#dff3f7', '#bfe6ef'][i], rnd(0.05, 0.11), rnd(0.9, 1.5), 8.5, 0.5, 0.8)
      }
      if (Math.random() < 0.5 * k) this.steam.spawn(this.ventAt.clone().add(V(0, rnd(0.4, 2.2) * k, 0)), V(rnd(0.1, 0.5), rnd(0.5, 1.1), rnd(-0.2, 0.2)), '#ffffff', rnd(0.4, 0.7), rnd(2, 3.4), 0, 0.3, 2)
    }
  }
}
const _v = new THREE.Vector3()
void lerp
