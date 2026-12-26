// Rings on the water.
//
// Eric walks on the sea, and the sea is as firm as a road. So that this reads as something he can do,
// not something the world forgot, every step on the water sends a ring out from his foot, a landing
// sends a wider one, and standing still sends a slow one now and then. The boats and the orca use
// the same rings (a bow wave, a splash), so the water has one way of answering whatever touches it.
//
// One mesh draws every ring. The sea is not smooth: it is made of big flat faces, and a ring laid flat
// would hang in the air past the crease where one face meets the next. So each ring is a small sheet
// of points, and every point is set down on the water under it once, when the ring is made (`seaAt`).
// Lives in the planet's own space, so a ring stays where it was made while the planet turns: add
// `ripples.mesh` to the planet group.
import * as THREE from 'three'

const MAX = 48
const N = 11                         // points along a ring's side: enough that a crease is followed closely
const V = N * N
const LIFT = 0.03                    // above the water, so the two never fight for the same depth

const _p = new THREE.Vector3(), _c = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3()

export class Ripples {
  constructor() {
    this._pos = new Float32Array(MAX * V * 3)
    this._ring = new Float32Array(MAX * V * 3)                // each point of a ring: when it was made, how long it lives, how strong
    const uv = new Float32Array(MAX * V * 2), index = []
    for (let r = 0; r < MAX; r++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (r * V + j * N + i) * 2; uv[k] = i / (N - 1); uv[k + 1] = j / (N - 1) }
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
        const a = r * V + j * N + i, b = a + 1, c = a + N, d = c + 1
        index.push(a, c, b, b, c, d)
      }
    }
    const geo = new THREE.BufferGeometry()
    this._posAttr = new THREE.BufferAttribute(this._pos, 3).setUsage(THREE.DynamicDrawUsage)
    this._attr = new THREE.BufferAttribute(this._ring, 3).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', this._posAttr)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setAttribute('aRing', this._attr)
    geo.setIndex(index)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0xffffff) }, uDeep: { value: new THREE.Color(0x3f7fb4) }, uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec3 aRing;
        uniform float uTime;
        varying vec2 vAt;
        varying vec2 vRing;
        void main() {
          vAt = uv * 2.0 - 1.0;
          float t = aRing.y > 0.0 ? (uTime - aRing.x) / aRing.y : 2.0;
          vRing = vec2(t, aRing.z);
          gl_Position = t >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(position, 1.0);   // a ring that is over is not drawn at all
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform vec3 uDeep;
        varying vec2 vAt;
        varying vec2 vRing;
        void main() {
          float d = length(vAt);
          float t = clamp(vRing.x, 0.0, 1.0);
          float out1 = 1.0 - (1.0 - t) * (1.0 - t);             // quick at first, then slowing, as a ring on water does
          float r = mix(0.10, 0.93, out1);
          float w = mix(0.085, 0.03, t);                        // it thins as it widens
          float crest = smoothstep(w, 0.0, abs(d - r));
          // a second, fainter ring follows the first
          crest += 0.45 * smoothstep(w, 0.0, abs(d - r * 0.56)) * smoothstep(0.1, 0.3, t);
          // the dip behind each crest: a darker line, which is what lets a white ring show on pale water
          float dip = smoothstep(w * 1.5, 0.0, abs(d - r + w * 1.5));
          dip += 0.45 * smoothstep(w * 1.5, 0.0, abs(d - r * 0.56 + w * 1.5)) * smoothstep(0.1, 0.3, t);
          dip *= 0.5;
          float fade = (1.0 - t) * (1.0 - t) * vRing.y;
          float a = clamp(crest + dip, 0.0, 1.0) * fade;
          if (a < 0.004) discard;
          gl_FragColor = vec4(mix(uDeep, uColor, crest / max(crest + dip, 0.0001)), a);
        }`,
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.name = 'ripples'
    this.mesh.frustumCulled = false                           // the rings are all over the planet; the mesh has no one place
    this.mesh.raycast = () => {}                              // never ground, never in the way
    this.mesh.renderOrder = 3
    this._ends = new Float32Array(MAX)                        // when each ring is over
    this._next = 0
    this._time = 0
    /**
     * Sets a point (planet space) down on the water under it, along the line to the planet's middle;
     * false where there is no water. Given by the game once the world is in. Without it a ring is flat.
     * @type {null | ((p: THREE.Vector3) => boolean)}
     */
    this.seaAt = null
  }

  /** How many rings are on the water right now (for tests). */
  get count() { let n = 0; for (let i = 0; i < MAX; i++) if (this._ends[i] > this._time) n++; return n }

  /**
   * A ring on the water.
   * @param {THREE.Vector3} at      where, in the planet's own space, on the water
   * @param {THREE.Vector3} normal  which way the water faces there (the same space)
   * @param {number} size           how wide it gets, edge to edge, in the world's units
   * @param {number} life           seconds
   * @param {number} strength       0 to 1
   */
  spawn(at, normal, size = 1, life = 1.3, strength = 1) {
    _c.copy(at)
    if (this.seaAt && !this.seaAt(_c)) return                 // its middle is not over water: no ring
    const i = this._next
    this._next = (i + 1) % MAX                                // when all are in use, the oldest gives way
    _n.copy(normal).normalize()
    _u.set(1, 0, 0); if (Math.abs(_n.x) > 0.9) _u.set(0, 0, 1)
    _u.addScaledVector(_n, -_u.dot(_n)).normalize()
    _v.crossVectors(_n, _u)
    const half = size / 2
    for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
      const x = (k / (N - 1) * 2 - 1) * half, y = (j / (N - 1) * 2 - 1) * half
      _p.copy(_c).addScaledVector(_u, x).addScaledVector(_v, y)
      // each point on the water under it, then a hair above it (a point past the sea's edge stays on the flat)
      if (this.seaAt && this.seaAt(_p)) _p.addScaledVector(_p, LIFT / _p.length()); else _p.addScaledVector(_n, LIFT)
      const o = (i * V + j * N + k) * 3
      this._pos[o] = _p.x; this._pos[o + 1] = _p.y; this._pos[o + 2] = _p.z
      this._ring[o] = this._time; this._ring[o + 1] = life; this._ring[o + 2] = strength
    }
    this._posAttr.needsUpdate = true
    this._attr.needsUpdate = true
    this._ends[i] = this._time + life
  }

  update(dt) {
    this._time += dt
    this.mesh.material.uniforms.uTime.value = this._time
  }
}
