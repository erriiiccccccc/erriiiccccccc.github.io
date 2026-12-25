// The jump to lightspeed: how the pigeon leaves the sky (scene/MessageFlight.js).
//
// Seen from the ground, the way a ship goes in the films: the stars round the point it is heading for
// stretch into lines and run in to that point, the bird itself is drawn out long and is gone up its own
// streak, and where it went there is a flare with a long flat glint through it and a ring that opens
// and fades. A second, all told. Two draws: the lines (one of them the bird's own trail), and the flare.
//
// It lives in the phone box's site space. `begin(from, to)`, then `update(dt)`; `head` is where the
// bird is along its streak, 0 to 1, for whoever is moving the bird.
import * as THREE from 'three'
import { V, hash } from './lowpoly.js'

const LINES = 150
export const GATHER = 0.28, GO = 0.17, FLASH = GATHER + GO          // it gathers itself, it goes, and the flare is at its brightest
const DONE = FLASH + 0.8

const LINE_VERT = /* glsl */`
  attribute vec4 aSeed; attribute vec2 aCorner; attribute float aTrail;
  uniform vec3 uAt, uFrom, uHead; uniform float uT; uniform vec2 uRes;
  varying float vAlong, vSide, vOn, vTrail;
  void main() {
    vec3 a, b; float wide, on;
    if (aTrail > 0.5) {
      // the bird's own streak: from where it gathered itself to where it is now
      a = uFrom; b = uHead; wide = 7.0;
      on = smoothstep(${GATHER.toFixed(3)}, ${(GATHER + 0.05).toFixed(3)}, uT) * (1.0 - smoothstep(${FLASH.toFixed(3)}, ${(FLASH + 0.3).toFixed(3)}, uT));
    } else {
      // a star: it lies along a ray out of the point he is heading for, and runs in along it. Its head
      // leaves first and its tail after, so it is drawn out into a line and then gathered in again.
      vec3 dir = normalize(vec3(cos(aSeed.x) * sin(aSeed.y), cos(aSeed.y), sin(aSeed.x) * sin(aSeed.y) * 0.3));
      float k = clamp((uT - aSeed.w * 0.13) / ${(FLASH - 0.13).toFixed(3)}, 0.0, 1.0), far = mix(5.0, 34.0, aSeed.z * aSeed.z);
      a = uAt + dir * far * (1.0 - k * k * k * k);
      b = uAt + dir * far * (1.0 - k * k);
      wide = mix(1.1, 2.8, fract(aSeed.z * 7.31));
      on = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.9, 1.0, k)) * mix(0.6, 1.5, fract(aSeed.w * 5.7));
    }
    vec4 ca = projectionMatrix * modelViewMatrix * vec4(a, 1.0), cb = projectionMatrix * modelViewMatrix * vec4(b, 1.0);
    vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes;
    d = length(d) > 0.001 ? normalize(d) : vec2(1.0, 0.0);
    vec4 c = mix(ca, cb, aCorner.x);
    c.xy += vec2(-d.y, d.x) * aCorner.y * wide * (uRes.y / 700.0) / uRes * 2.0 * c.w;       // (as wide on a phone as on a desk)
    gl_Position = c;
    vAlong = aCorner.x; vSide = aCorner.y; vOn = on; vTrail = aTrail;
  }`
const LINE_FRAG = /* glsl */`
  varying float vAlong, vSide, vOn, vTrail;
  void main() {
    float edge = 1.0 - abs(vSide), body = mix(smoothstep(0.0, 0.5, vAlong), pow(vAlong, 1.6), vTrail);      // thin at the tail, full at the head
    float a = edge * edge * body * vOn;
    vec3 col = mix(vec3(0.55, 0.74, 1.0), vec3(1.0), smoothstep(0.35, 1.0, vAlong) * edge);                 // blue behind, white where it is going
    gl_FragColor = vec4(col * a, a);
  }`

const FLARE_VERT = /* glsl */`
  attribute vec2 aCorner;
  uniform vec3 uAt; uniform vec2 uRes; uniform float uSize;
  varying vec2 vUv;
  void main() {
    vec4 c = projectionMatrix * modelViewMatrix * vec4(uAt, 1.0);
    c.xy += aCorner * uSize * (uRes.y / 700.0) / uRes * 2.0 * c.w;
    gl_Position = c; vUv = aCorner;
  }`
const FLARE_FRAG = /* glsl */`
  uniform float uT;
  varying vec2 vUv;
  void main() {
    float t = uT - ${FLASH.toFixed(3)}, r = length(vUv);
    // before it goes: a point of light that it is heading for, growing
    float before = smoothstep(0.0, ${FLASH.toFixed(3)}, uT) * step(t, 0.0);
    float burn = t < 0.0 ? before * before * 0.5 : exp(-t * 6.5);
    float core = exp(-r * r * 420.0) * 2.0 + exp(-r * r * 60.0) * 0.6 + exp(-r * r * 9.0) * 0.14;
    // the glints: one long and flat through it, one short and upright
    float glint = exp(-abs(vUv.y) * 150.0) * exp(-abs(vUv.x) * 2.4) * 1.5 + exp(-abs(vUv.x) * 190.0) * exp(-abs(vUv.y) * 9.0) * 0.8;
    // the ring: it opens fast and slows, thin, and is gone by half way out
    float open = 1.0 - exp(-max(t, 0.0) * 5.0), R = 0.04 + open * 0.5;
    float ring = t < 0.0 ? 0.0 : exp(-pow((r - R) / 0.008, 2.0)) * (1.0 - open) * (1.0 - open) * 1.1;
    float edge = 1.0 - smoothstep(0.8, 1.0, max(abs(vUv.x), abs(vUv.y)));                                    // nothing at the square's own edge
    vec3 col = vec3(1.0) * (core + glint) * burn + vec3(0.62, 0.8, 1.0) * ring;
    col *= edge;
    gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
  }`

export class HyperJump {
  constructor() {
    const res = new THREE.Vector2(1366, 700)
    this.uniforms = { uT: { value: 9 }, uAt: { value: V() }, uFrom: { value: V() }, uHead: { value: V() }, uRes: { value: res }, uSize: { value: 330 } }
    // the lines: four corners each, the last one the bird's own trail
    const n = LINES + 1, seed = new Float32Array(n * 16), corner = new Float32Array(n * 8), trail = new Float32Array(n * 4), index = []
    for (let i = 0; i < n; i++) {
      const s = [hash(i * 1.37) * 6.2832, Math.acos(1 - 2 * hash(i * 2.91)), hash(i * 4.53), hash(i * 7.77)]
      for (let c = 0; c < 4; c++) { seed.set(s, i * 16 + c * 4); corner.set([c >> 1, c & 1 ? 1 : -1], i * 8 + c * 2); trail[i * 4 + c] = i === LINES ? 1 : 0 }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
    }
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3))
    lg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); lg.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2)); lg.setAttribute('aTrail', new THREE.BufferAttribute(trail, 1))
    lg.setIndex(index)
    const light = (name, vertexShader, fragmentShader) => new THREE.ShaderMaterial({ name, uniforms: this.uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
    this.lines = new THREE.Mesh(lg, light('hyper-lines', LINE_VERT, LINE_FRAG))
    const fg = new THREE.BufferGeometry()
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3))
    fg.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2))
    fg.setIndex([0, 1, 2, 2, 1, 3])
    this.flare = new THREE.Mesh(fg, light('hyper-flare', FLARE_VERT, FLARE_FRAG))
    this.group = new THREE.Group(); this.group.name = 'desert:hyperjump'
    for (const m of [this.lines, this.flare]) {
      m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 6
      m.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(res)
      this.group.add(m)
    }
    this.group.visible = false
    this.t = 9; this.from = V(); this.to = V()
  }

  /** It goes: from `from`, to `to` far off along its way (both in this group's space). */
  begin(from, to) {
    this.from.copy(from); this.to.copy(to)
    this.uniforms.uFrom.value.copy(from); this.uniforms.uAt.value.copy(to); this.uniforms.uHead.value.copy(from)
    this.t = 0; this.uniforms.uT.value = 0
    this.group.visible = true
  }

  get going() { return this.t < DONE }
  /** How far along its streak the bird is: 0 while it gathers itself, 1 as it is gone. */
  get head() { const k = Math.min(1, Math.max(0, (this.t - GATHER) / GO)); return k * k * k }

  update(dt) {
    if (!this.group.visible) return
    this.t += dt
    this.uniforms.uT.value = this.t
    this.uniforms.uHead.value.lerpVectors(this.from, this.to, this.head)
    if (this.t >= DONE) this.group.visible = false
  }
}
