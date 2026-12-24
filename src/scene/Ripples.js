// Rings on the water.
//
// Eric walks on the sea, and the sea is as firm as a road. So that this reads as something he can do,
// not something the world forgot, every step on the water sends a ring out from his foot, a landing
// sends a wider one, and standing still sends a slow one now and then. The boats and the orca use
// the same rings (a bow wave, a splash), so the water has one way of answering whatever touches it.
//
// One mesh draws every ring: each ring is a flat square lying on the water with the ring drawn in it,
// and its age and strength ride along as one small attribute. Lives in the planet's own space, so a
// ring stays where it was made while the planet turns: add `ripples.mesh` to the planet group.
import * as THREE from 'three'

const MAX = 48
const LIFT = 0.035                   // above the water, so the two never fight for the same depth

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3()
const _none = new THREE.Matrix4().makeScale(0, 0, 0)

export class Ripples {
  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2)
    geo.rotateX(-Math.PI / 2)                                 // lying flat, facing up
    this._ring = new Float32Array(MAX * 2)                    // each ring: how far through its life (0 to 1), how strong
    this._attr = new THREE.InstancedBufferAttribute(this._ring, 2)
    this._attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aRing', this._attr)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uColor: { value: new THREE.Color(0xffffff) }, uDeep: { value: new THREE.Color(0x3f7fb4) } },
      vertexShader: /* glsl */`
        attribute vec2 aRing;
        varying vec2 vAt;
        varying vec2 vRing;
        void main() {
          vAt = uv * 2.0 - 1.0;
          vRing = aRing;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform vec3 uDeep;
        varying vec2 vAt;
        varying vec2 vRing;
        void main() {
          float d = length(vAt);
          float t = vRing.x;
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
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX)
    this.mesh.name = 'ripples'
    this.mesh.frustumCulled = false                           // the rings are all over the planet; the mesh has no one place
    this.mesh.raycast = () => {}                              // never ground, never in the way
    this.mesh.renderOrder = 3
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this._age = new Float32Array(MAX).fill(-1)                // seconds lived; below zero: free
    this._life = new Float32Array(MAX)
    this._next = 0
    this._live = 0
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, _none)
  }

  /**
   * A ring on the water.
   * @param {THREE.Vector3} at      where, in the planet's own space, on the water
   * @param {THREE.Vector3} normal  which way the water faces there (the same space)
   * @param {number} size           how wide it gets, edge to edge, in the world's units
   * @param {number} life           seconds
   * @param {number} strength       0 to 1
   */
  spawn(at, normal, size = 1, life = 1.3, strength = 1) {
    const i = this._next
    this._next = (i + 1) % MAX                                // when all are in use, the oldest gives way
    if (this._age[i] < 0) this._live++
    this._age[i] = 0
    this._life[i] = life
    this._ring[i * 2] = 0
    this._ring[i * 2 + 1] = strength
    _n.copy(normal).normalize()
    _q.setFromUnitVectors(_up, _n)
    _p.copy(at).addScaledVector(_n, LIFT)
    _s.setScalar(size / 2)
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s))
    this.mesh.instanceMatrix.needsUpdate = true
    this._attr.needsUpdate = true
  }

  update(dt) {
    if (!this._live) return
    for (let i = 0; i < MAX; i++) {
      if (this._age[i] < 0) continue
      this._age[i] += dt
      const t = this._age[i] / this._life[i]
      if (t >= 1) {
        this._age[i] = -1
        this._live--
        this._ring[i * 2 + 1] = 0
        this.mesh.setMatrixAt(i, _none)
        this.mesh.instanceMatrix.needsUpdate = true
      } else {
        this._ring[i * 2] = t
      }
    }
    this._attr.needsUpdate = true
  }
}
