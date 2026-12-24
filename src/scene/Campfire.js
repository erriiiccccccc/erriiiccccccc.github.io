// The camp by Desert's tent: a ring of stones with a fire in it, a stump to sit on, and a guitar leaning
// on the stump. The fire is cold until somebody stands on the island; then it catches, over two seconds.
//
// `group` stands on the sand: +Y up, the stump on its -X side. The light the fire throws is not here:
// main.js lends it one (`light` says how strong and `glowAt` where).
import * as THREE from 'three'
import { Dots, Kit, M, V, clamp, flatPaint, hash, lerp, rnd, sstep } from './lowpoly.js'

const SEAT = V(-0.98, 0, 0.12)              // where the stump is

/** Seven tongues of flame in one mesh: every face has a shade of its own, and the shader makes them lick. */
function flames() {
  const pos = [], tongue = [], shade = []
  const T = [[0, 0, 0.19, 0.86], [0.1, 0.05, 0.13, 0.62], [-0.1, 0.04, 0.13, 0.68], [0.03, -0.11, 0.13, 0.58], [-0.05, 0.13, 0.11, 0.5], [0.16, -0.05, 0.085, 0.36], [-0.16, -0.07, 0.09, 0.4]]
  const ring = [[0, 0.62], [0.16, 1], [0.38, 0.82], [0.68, 0.42], [1, 0]]          // how wide it is on its way up
  T.forEach(([x, z, w, h], n) => {
    const at = (i, j) => { const a = (j + (i % 2) * 0.5) / 6 * Math.PI * 2 + n, [u, r] = ring[i]; return [Math.cos(a) * r * w, u, Math.sin(a) * r * w] }
    for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < 6; j++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1)
      for (const f of ring[i + 1][1] ? [[a, c, b], [b, c, d]] : [[a, c, b]]) {
        const s = hash(pos.length + n)
        for (const p of f) { pos.push(...p); tongue.push(x, z, h, n * 1.7); shade.push(s) }
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aTongue', new THREE.Float32BufferAttribute(tongue, 4))
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1))
  const m = new THREE.ShaderMaterial({
    name: 'campfire', toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLit: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 aTongue; attribute float aShade;
      uniform float uTime, uLit;
      varying float vUp; varying float vShade;
      void main() {
        float n = aTongue.w, u = position.y;
        // each tongue leaps and sinks on its own, and its tip whips about more than its foot
        float leap = 0.80 + 0.20 * sin(uTime * (6.1 + n * 0.7) + n * 5.0) + 0.13 * sin(uTime * (11.3 - n * 0.4) + n);
        float h = aTongue.z * leap * uLit;
        vec3 p = vec3(aTongue.x + position.x * (0.35 + 0.65 * uLit), 0.06 + u * h, aTongue.y + position.z * (0.35 + 0.65 * uLit));
        float whip = u * u * 0.085 * uLit;
        p.x += whip * (sin(uTime * 4.3 + n * 3.0 - u * 3.0) + 0.5 * sin(uTime * 9.1 + n) + 0.7);
        p.z += whip * cos(uTime * 5.2 + n * 2.0 - u * 3.0);
        p.xz *= 1.0 - 0.35 * u;                              // they lean in over the middle
        vUp = u; vShade = aShade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vUp; varying float vShade;
      void main() {
        float u = clamp(vUp + (vShade - 0.5) * 0.24, 0.0, 1.0);
        vec3 c = mix(vec3(1.0, 0.93, 0.62), vec3(1.0, 0.70, 0.20), smoothstep(0.0, 0.32, u));
        c = mix(c, vec3(1.0, 0.41, 0.10), smoothstep(0.28, 0.66, u));
        c = mix(c, vec3(0.86, 0.17, 0.07), smoothstep(0.66, 1.0, u));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const o = new THREE.Mesh(g, m)
  o.frustumCulled = false
  o.name = 'flames'
  return o
}

/** A steel-string guitar, 1.02 long: its foot at 0, its strings to +Z. */
function guitar() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.12, 0, 0.2, 0.06, 0.2, 0.165)
  s.bezierCurveTo(0.2, 0.25, 0.128, 0.25, 0.128, 0.31)
  s.bezierCurveTo(0.128, 0.36, 0.152, 0.37, 0.152, 0.425)
  s.bezierCurveTo(0.152, 0.49, 0.08, 0.51, 0, 0.51)
  s.bezierCurveTo(-0.08, 0.51, -0.152, 0.49, -0.152, 0.425)
  s.bezierCurveTo(-0.152, 0.37, -0.128, 0.36, -0.128, 0.31)
  s.bezierCurveTo(-0.128, 0.25, -0.2, 0.25, -0.2, 0.165)
  s.bezierCurveTo(-0.2, 0.06, -0.12, 0, 0, 0)
  const D = 0.1, k = new Kit(), c = new THREE.Color()
  const TOP = '#dda862', SIDE = '#6e3420', DARK = '#2b1a14', NECK = '#8a5232', PALE = '#efe2c4'
  k.add(new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 5 }), M(0, 0.008, -D / 2), SIDE, (col, x, y, z, i) => {
    if (z > D / 2 + 0.006) col.copy(c.set(TOP)).offsetHSL(0, 0.02, 0.05 * (y / 0.51 - 0.5) + 0.02 * (hash(i) - 0.5))     // the face: old spruce, darker toward the foot
    else if (z > D / 2) col.set(PALE)                                                                                     // the binding round it
    else col.offsetHSL(0, 0, (hash(i) - 0.5) * 0.03)
  })
  const f = D / 2 + 0.0085
  k.add(new THREE.CylinderGeometry(0.056, 0.056, 0.003, 14), M(0, 0.33, f, 1, 1, 1, Math.PI / 2), PALE)
  k.add(new THREE.CylinderGeometry(0.047, 0.047, 0.005, 14), M(0, 0.33, f, 1, 1, 1, Math.PI / 2), '#120b0a')
  k.add(new THREE.CylinderGeometry(0.055, 0.03, 0.004, 5), M(0.062, 0.265, f, 1, 1, 1.25, Math.PI / 2, 0, 0.5), '#7b2f1d')      // the scratch plate
  k.box(0.115, 0.022, 0.014, 0, 0.15, f + 0.005, DARK); k.box(0.07, 0.005, 0.02, 0, 0.152, f + 0.006, PALE)                  // the bridge
  k.box(0.046, 0.47, 0.03, 0, 0.71, D / 2 - 0.012, NECK); k.box(0.046, 0.55, 0.012, 0, 0.665, f + 0.001, DARK)                // neck and fingerboard
  for (let i = 0; i < 9; i++) k.box(0.044, 0.0035, 0.004, 0, 0.93 - i * 0.052 + i * i * 0.0016, f + 0.008, '#c9c4b8')
  for (const y of [0.83, 0.75, 0.68]) k.box(0.009, 0.009, 0.004, 0, y, f + 0.0075, PALE)
  k.box(0.048, 0.007, 0.012, 0, 0.942, f + 0.004, PALE)
  k.box(0.072, 0.125, 0.02, 0, 1.006, D / 2 - 0.022, SIDE, null, -0.2)                                                       // the head, leaning back, and its pegs
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) { k.box(0.02, 0.006, 0.006, x * 0.044, 0.97 + i * 0.035, D / 2 - 0.018 - i * 0.007, '#c9c4b8'); k.box(0.012, 0.018, 0.008, x * 0.058, 0.97 + i * 0.035, D / 2 - 0.018 - i * 0.007, PALE) }
  const strings = new Kit()
  for (let i = 0; i < 6; i++) strings.box(0.0017, 0.79, 0.0017, lerp(-0.017, 0.017, i / 5), 0.547, f + 0.013, '#f4ead2')
  const g = new THREE.Group(), body = k.mesh(flatPaint({ roughness: 0.55 }))
  g.strings = strings.mesh(flatPaint({ roughness: 0.4 }), false)
  g.add(body, g.strings)
  return g
}

export class Campfire {
  constructor() {
    const group = this.group = new THREE.Group()
    group.name = 'campfire'
    const k = new Kit()
    const rough = (by) => (c, x, y, z, i) => c.offsetHSL(0, 0, (hash(i) - 0.5) * by)
    // the bed of ash, and the ring of stones, no two alike
    k.add(new THREE.CylinderGeometry(0.36, 0.42, 0.05, 11), M(0, 0.005, 0), '#4a3f3c', rough(0.05))
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + hash(i) * 0.2, r = 0.42 + hash(i + 9) * 0.04, s = 0.105 + hash(i + 20) * 0.045
      k.add(new THREE.IcosahedronGeometry(1, 0), M(Math.cos(a) * r, 0.045, Math.sin(a) * r, s * 1.25, s * 0.85, s, hash(i) * 0.5, -a + 0.4, hash(i + 3)), ['#8d6b52', '#a27c5e', '#77604f'][i % 3], (c, x, y, z, n) => {
        c.offsetHSL(0, 0, (hash(n) - 0.5) * 0.07)
        if (Math.hypot(x, z) < r - s * 0.3) c.lerp(new THREE.Color('#2c2423'), 0.62)                    // sooty where the fire has been at them
      })
    }
    // four split logs leaning together, burnt black where they meet
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.5 + hash(i) * 0.3
      const foot = V(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3), top = V(-Math.cos(a) * 0.05, 0.25 + i * 0.012, -Math.sin(a) * 0.05)
      const d = top.clone().sub(foot), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())
      const m = new THREE.Matrix4().compose(foot.clone().addScaledVector(d, 0.5), q, V(1, 1, 1))
      k.add(new THREE.CylinderGeometry(0.036, 0.05, d.length() + 0.1, 6), m, '#7c4a2b', (c, x, y, z, n) => { c.offsetHSL(0, 0, (hash(n) - 0.5) * 0.06); c.lerp(new THREE.Color('#1d1616'), sstep(0.3, 0.1, Math.hypot(x, z)) * 0.92) })
    }
    // the stump: bark, and rings on its sawn top
    const bark = new THREE.CylinderGeometry(0.2, 0.245, 0.4, 11, 2, true)
    k.add(bark, M(SEAT.x, 0.17, SEAT.z), '#6d4630', (c, x, y, z, n) => c.offsetHSL(0, 0, (hash(n * 3 + 1) - 0.5) * 0.1))
    ;[[0.2, '#5d3a28'], [0.18, '#d6a870'], [0.12, '#b98650'], [0.105, '#d9ae78'], [0.05, '#b98650'], [0.035, '#dfb886']].forEach(([r, c], i) => k.add(new THREE.CircleGeometry(r, 11), M(SEAT.x + i * 0.003, 0.37 + i * 0.0025, SEAT.z, 1, 1, 1, -Math.PI / 2), c, rough(0.02)))
    group.add(this.wood = k.mesh(flatPaint()))
    // the embers under it all: dark until it is lit
    const e = new Kit()
    for (let i = 0; i < 16; i++) { const a = hash(i) * 6.28, r = Math.sqrt(hash(i + 40)) * 0.24, s = 0.025 + hash(i + 70) * 0.03; e.add(new THREE.IcosahedronGeometry(s, 0), M(Math.cos(a) * r, 0.045, Math.sin(a) * r, 1, 0.7, 1, 0, a, 0), '#5b2a1e') }
    this.embers = e.mesh(new THREE.MeshStandardMaterial({ color: '#3a2a28', emissive: '#ff5a1c', emissiveIntensity: 0, flatShading: true, roughness: 1 }), false)
    group.add(this.embers)
    this.flames = flames(); this.flames.visible = false
    group.add(this.flames)

    // the guitar, its foot in the sand, its back against the stump
    this.guitar = guitar()
    this.guitar.position.copy(SEAT).add(V(0.1, 0.0, 0.42))
    this.guitar.rotation.order = 'YXZ'
    this.guitar.rotation.set(-0.42, 0.24, 0.04)
    group.add(this.guitar)
    /** Where one stands to play it. */
    this.guitarAt = SEAT.clone().add(V(0.15, 0.3, 0.5))

    this.sparks = new Dots(48, V(0, -12, 0))
    group.add(this.sparks.points)
    this.lit = 0; this.light = 0; this.glowAt = V(0, 0.42, 0)
    this._t = rnd(20); this._spark = 0; this._twang = 0
  }

  /** The strings ring for a moment. */
  strum() { this._twang = 1 }

  /** @param {boolean} on is somebody on the island?  @param {boolean} calm reduced motion: it glows, and keeps still */
  update(dt, on, camera, height, calm) {
    this.lit = clamp(this.lit + (on ? dt / 2 : -dt / 3), 0, 1)
    if (calm) this.lit = on ? 1 : 0
    const lit = sstep(0, 1, this.lit)
    if (!calm) this._t += dt
    const t = calm ? 2 : this._t
    this.flames.visible = lit > 0.01
    this.flames.material.uniforms.uTime.value = t; this.flames.material.uniforms.uLit.value = lit
    const flick = 1 + 0.10 * Math.sin(t * 8.7) * Math.sin(t * 5.1 + 1) + 0.06 * Math.sin(t * 13.1) + 0.05 * Math.sin(t * 2.1)
    this.light = lit * flick
    this.embers.material.emissiveIntensity = lit * (1.5 + 0.4 * Math.sin(t * 3.1))
    if (lit > 0.4 && !calm) {
      this._spark += dt * 7
      while (this._spark > 1) { this._spark--; this.sparks.spawn(V(rnd(-0.1, 0.1), rnd(0.25, 0.55), rnd(-0.1, 0.1)), V(rnd(-0.12, 0.3), rnd(0.5, 1.25), rnd(-0.2, 0.2)), Math.random() < 0.5 ? '#ffb347' : '#ff7a2a', rnd(0.012, 0.028), rnd(0.7, 1.7), -0.25, 0.5, -0.5) }
    }
    this.sparks.update(dt, camera, height)
    if (this._twang > 0) { this._twang = Math.max(0, this._twang - dt * 0.8); this.guitar.strings.position.x = calm ? 0 : 0.0022 * this._twang * Math.sin(t * 120) }
  }
}
