// What the hand-made low poly things share (the pigeon, the drift round the phone box, the campfire...):
// a kit that bakes many small shapes into one flat-shaded mesh, every face with a colour of its own, a
// pool of soft dots for dust and sand, and the small maths they are all made with.
import * as THREE from 'three'

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a))
/** The same "random" number between 0 and 1 every time for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

const _c = new THREE.Color(), _e = new THREE.Euler(), _q = new THREE.Quaternion()

/** A matrix: move to x y z, scale sx sy sz, turned by rx ry rz. */
export const M = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(sx, sy, sz))

/** `hex` a shade lighter or darker, the same way every time for the same `i`. */
export const tint = (hex, i, by = 0.03) => _c.set(hex).offsetHSL(0, 0, (hash(i) - 0.5) * by).getHex()

/** Many small shapes baked into one mesh, each face with a colour of its own. */
export class Kit {
  constructor() { this.p = []; this.c = [] }

  /** `shade(colour, x, y, z, faceNumber)` may change the colour of the face whose middle is at x y z. */
  add(geo, m, color, shade) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    if (m) g.applyMatrix4(m)
    const a = g.attributes.position.array, base = new THREE.Color(color), col = new THREE.Color()
    for (let i = 0; i < a.length; i += 9) {
      col.copy(base)
      if (shade) shade(col, (a[i] + a[i + 3] + a[i + 6]) / 3, (a[i + 1] + a[i + 4] + a[i + 7]) / 3, (a[i + 2] + a[i + 5] + a[i + 8]) / 3, this.p.length / 9)
      for (let k = 0; k < 9; k++) this.p.push(a[i + k])
      for (let k = 0; k < 3; k++) this.c.push(col.r, col.g, col.b)
    }
    g.dispose(); geo.dispose()
    return this
  }

  box(w, h, d, x, y, z, color, shade, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), M(x, y, z, 1, 1, 1, rx, ry, rz), color, shade)
  }

  tri(a, b, c, color) {
    _c.set(color)
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    for (let k = 0; k < 3; k++) this.c.push(_c.r, _c.g, _c.b)
    return this
  }

  quad(a, b, c, d, color) { return this.tri(a, b, c, color).tri(a, c, d, color) }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.computeVertexNormals()
    return g
  }

  mesh(material, shadow = true) {
    const o = new THREE.Mesh(this.geometry(), material)
    o.castShadow = shadow; o.receiveShadow = true
    return o
  }
}

/** A stone: a ball knocked out of true, flat enough above and below to be stacked. */
export function stone(seed, rx, ry, rz, rough = 0.13) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + (hash(seed + Math.round(x * 40) * 1.3 + Math.round(y * 40) * 7.1 + Math.round(z * 40) * 13.7) - 0.5) * rough * 2
    p.setXYZ(i, x * k * rx, clamp(y * k, -0.5, 0.52) * ry, z * k * rz)
  }
  return g
}
export const speckle = (n, by = 0.07) => (c, x, y, z, f) => c.offsetHSL(0, 0, (hash(f * 1.7 + n * 31) - 0.5) * by)

/** The space of something standing at `foot`: y up from the ground, z toward `face` (or turned by `yaw`). */
export function standing(foot, face = null, yaw = 0) {
  const up = foot.clone().normalize()
  let z = face ? face.clone().sub(foot) : V(Math.cos(yaw), 0.31, Math.sin(yaw))
  z.addScaledVector(up, -z.dot(up))
  if (z.lengthSq() < 1e-8) z = V(1, 0, 0).addScaledVector(up, -up.x)
  z.normalize()
  const x = V().crossVectors(up, z).normalize()
  return new THREE.Matrix4().makeBasis(x, up, z).setPosition(foot)
}

/** The flat, matte material a Kit is painted for. */
export const flatPaint = (more = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0, ...more })

/** Dust, sand and down: one pool of soft dots, in the space of whatever it is added to. `down`: the point they fall towards. */
export class Dots {
  /** `soft`: where a dot's edge begins, 0 (a puff, soft to its middle) to 1 (a hard disc). */
  constructor(n, down = V(), alpha = 1, soft = 0.6) {
    this.n = n; this.next = 0; this.live = false; this.down = down
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3)
    this.size = new Float32Array(n); this.alpha = new Float32Array(n)
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n)
    this.drag = new Float32Array(n); this.size0 = new Float32Array(n); this.grow = new Float32Array(n)
    const g = new THREE.BufferGeometry()
    for (const [name, list, size] of [['position', this.pos, 3], ['aColor', this.col, 3], ['aSize', this.size, 1], ['aAlpha', this.alpha, 1]]) {
      const a = new THREE.BufferAttribute(list, size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a)
    }
    this.material = new THREE.ShaderMaterial({
      name: 'dots', uniforms: { uScale: { value: 600 }, uAlpha: { value: alpha }, uSoft: { value: soft } }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uScale; varying vec3 vC; varying float vA;
        void main() {
          vC = aColor; vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * length(modelMatrix[0].xyz) * uScale / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uAlpha, uSoft; varying vec3 vC; varying float vA;
        void main() {
          float a = smoothstep(1.0, uSoft, length(gl_PointCoord - 0.5) * 2.0) * vA * uAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC, a);
          #include <colorspace_fragment>
        }`,
    })
    this.points = new THREE.Points(g, this.material)
    this.points.frustumCulled = false
    this.points.visible = false
    this.points.raycast = () => {}
  }

  /** `p`, `v`: where and how fast. `grav`: how hard it falls. `drag`: how soon the air stops it. `grow`: how much it swells by the end. */
  spawn(p, v, color, size, life, grav = 0, drag = 0, grow = 0) {
    const i = this.next; this.next = (i + 1) % this.n
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z
    _c.set(color); this.col[i * 3] = _c.r; this.col[i * 3 + 1] = _c.g; this.col[i * 3 + 2] = _c.b
    this.size0[i] = size; this.life[i] = this.max[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow
    this.live = true
  }

  /** `height`: the canvas's, in its own pixels. */
  update(dt, camera, height) {
    if (!this.live) { this.points.visible = false; return }
    this.points.visible = true
    this.material.uniforms.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360))
    const { pos, vel, down } = this
    let live = false
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; continue }
      live = true
      this.life[i] -= dt
      const j = i * 3, k = Math.max(0, 1 - this.drag[i] * dt)
      const x = pos[j] - down.x, y = pos[j + 1] - down.y, z = pos[j + 2] - down.z, g = this.grav[i] * dt / (Math.hypot(x, y, z) || 1)
      vel[j] = (vel[j] - x * g) * k; vel[j + 1] = (vel[j + 1] - y * g) * k; vel[j + 2] = (vel[j + 2] - z * g) * k
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt
      const age = 1 - Math.max(0, this.life[i]) / this.max[i]
      this.alpha[i] = Math.min(1, age * 12) * (1 - age * age)
      this.size[i] = this.size0[i] * (1 + this.grow[i] * age)
    }
    this.live = live
    for (const a of Object.values(this.points.geometry.attributes)) a.needsUpdate = true
  }

  clear() { this.life.fill(0); this.live = false; this.points.visible = false }
}
