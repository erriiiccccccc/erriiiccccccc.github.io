// Prints in the snow, and in the sand.
//
// On Arctic every step Eric takes presses a boot print into the snow, and Lucky's paws press theirs
// beside it. A print is a small dent: it only ever darkens the snow under it (a cool shadow, deeper
// on the side away from the light), so it sits right on lit and unlit snow alike. Half a minute
// later the snow has filled it in. Desert's sand takes the same prints, in a warmer shadow (`shade`).
//
// One mesh draws every print: each is a flat card lying on the ground with its shape drawn in it,
// and when it was made and what made it ride along as one small attribute. Lives in the planet's
// own space, so a print stays where it was made while the planet turns: add `prints.mesh` to the
// planet group.
import * as THREE from 'three'

const MAX = 420
export const PRINT_LIFE = 30         // seconds until the snow has filled one in
const LIFT = 0.012                   // above the snow, so the two never fight for the same depth

export const BOOT_L = 0, BOOT_R = 1, PAW = 2

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3()
const _none = new THREE.Matrix4().makeScale(0, 0, 0)

export class Snowprints {
  /** @param {{shade?: number[]}} [o]  the colour of a print's shadow: what the ground under it is multiplied by */
  constructor({ shade = [0.50, 0.63, 0.86] } = {}) {
    const geo = new THREE.PlaneGeometry(2, 2)
    geo.rotateX(-Math.PI / 2)                                  // lying flat: +X across the print, -Z its toe
    this._print = new Float32Array(MAX * 3)                    // each print: when it was made, what made it, how deep
    this._attr = new THREE.InstancedBufferAttribute(this._print, 3)
    this._attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aPrint', this._attr)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      blending: THREE.MultiplyBlending,                        // a dent only ever darkens what is under it
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: { value: 0 }, uLife: { value: PRINT_LIFE }, uShade: { value: new THREE.Color(...shade) } },
      vertexShader: /* glsl */`
        attribute vec3 aPrint;
        varying vec2 vUv;
        varying vec3 vPrint;
        void main() {
          vUv = position.xz * vec2(1.0, -1.0);                 // x across, y toward the toe
          vPrint = aPrint;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uLife;
        uniform vec3 uShade;
        varying vec2 vUv;
        varying vec3 vPrint;
        float box(vec2 p, vec2 hs, float r) { vec2 d = abs(p) - hs + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
        float blob(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
        // how far inside the shape this point is (negative: inside)
        float boot(vec2 p, float side) {
          p.x -= side * 0.10 * (1.0 - p.y * p.y);              // a sole curves in at the arch, mirrored for the other foot
          float sole = box(p - vec2(0.0, 0.26), vec2(0.60, 0.66), 0.52);
          float heel = box(p - vec2(-side * 0.04, -0.70), vec2(0.46, 0.25), 0.24);
          return min(sole, heel);
        }
        float paw(vec2 p) {
          float d = blob(p - vec2(0.0, -0.30), vec2(0.50, 0.42));
          d = min(d, blob(p - vec2(-0.56, 0.16), vec2(0.20, 0.25)));
          d = min(d, blob(p - vec2(-0.21, 0.58), vec2(0.20, 0.26)));
          d = min(d, blob(p - vec2( 0.21, 0.58), vec2(0.20, 0.26)));
          d = min(d, blob(p - vec2( 0.56, 0.16), vec2(0.20, 0.25)));
          return d;
        }
        void main() {
          float age = (uTime - vPrint.x) / uLife;
          if (age >= 1.0 || age < 0.0) discard;
          float kind = vPrint.y;
          float d = kind > 1.5 ? paw(vUv) : boot(vUv, kind < 0.5 ? -1.0 : 1.0);
          // crisp when fresh; as the snow drifts in the edge softens and the dent shrinks
          float soft = mix(0.05, 0.30, age);
          float inside = 1.0 - smoothstep(-soft, soft * 0.35, d + age * age * 0.16);
          // deeper against the wall away from the light, shallower where the light gets in
          float wall = 0.72 + 0.28 * smoothstep(-0.9, 0.9, vUv.x * 0.6 + vUv.y * 0.8);
          // the tread of a boot: a few bars across the sole
          float tread = kind > 1.5 ? 1.0 : 0.88 + 0.12 * smoothstep(0.35, 0.65, abs(fract(vUv.y * 3.2) - 0.5) * 2.0);
          float fade = 1.0 - smoothstep(0.5, 1.0, age);
          float a = inside * wall * tread * fade * vPrint.z;
          if (a < 0.004) discard;
          gl_FragColor = vec4(mix(vec3(1.0), uShade, a), 1.0);
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX)
    this.mesh.name = 'snowprints'
    this.mesh.frustumCulled = false
    this.mesh.raycast = () => {}                               // never ground, never an obstacle
    this.mesh.renderOrder = 1
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, _none)
    this.mesh.count = 0
    this.mesh.visible = false
    this._born = new Float32Array(MAX).fill(-1e9)
    this._next = 0
    this._time = 0
    this._live = 0                                             // seconds until the last print is gone
  }

  /** How many prints are in the snow right now (for tests). */
  get count() { let n = 0; for (let i = 0; i < MAX; i++) if (this._time - this._born[i] < PRINT_LIFE) n++; return n }

  /**
   * Press a print. Everything is in the planet's own space.
   * @param {THREE.Vector3} at      on the snow
   * @param {THREE.Vector3} normal  which way the snow faces there
   * @param {THREE.Vector3} toward  from its heel to its toe, as it lies on the ground
   * @param {number} kind           BOOT_L, BOOT_R or PAW
   * @param {number} length         heel to toe
   * @param {number} depth          0 to 1: how hard it was pressed (a landing is deeper than a step)
   */
  spawn(at, normal, toward, kind, length, depth = 0.8) {
    const i = this._next
    this._next = (i + 1) % MAX
    // the print lies along `toward` exactly (heel to toe, each on its own ground), and is level across
    if (toward.lengthSq() < 1e-8) return
    _z.copy(toward).normalize().negate()                       // the card's -Z is its toe
    _x.crossVectors(normal, _z)
    if (_x.lengthSq() < 1e-8) return
    _x.normalize()
    _y.crossVectors(_z, _x)
    const half = length / 2, wide = kind === PAW ? half : half * 0.52
    _m.makeBasis(_x.multiplyScalar(wide), _y, _z.multiplyScalar(half))
    _m.setPosition(_p.copy(at).addScaledVector(_y, LIFT))
    this.mesh.setMatrixAt(i, _m)
    this.mesh.instanceMatrix.needsUpdate = true
    this._print[i * 3] = this._time; this._print[i * 3 + 1] = kind; this._print[i * 3 + 2] = depth
    this._attr.needsUpdate = true
    this._born[i] = this._time
    this.mesh.count = Math.max(this.mesh.count, i + 1)
    this._live = PRINT_LIFE
    this.mesh.visible = true
  }

  update(dt) {
    if (!this.mesh.visible) return
    this._time += dt
    this.mesh.material.uniforms.uTime.value = this._time
    if ((this._live -= dt) <= 0) { this.mesh.visible = false; this.mesh.count = 0; this._next = 0 }
  }
}
