// Meadow, alive: grass and flowers by the thousand, butterflies while somebody is there, fireflies when it sleeps.
//
// The grass is one mesh drawn many times, and so is each kind of flower. Every tuft is set on the island's own
// faces (no rays: a point is picked on a triangle, so it stands exactly on the ground and takes that face's
// light). The wind runs across them in waves, and they lean out of the way of his feet and of Lucky's.
// Everything is in the planet's own space, and comes out the same every time (the loading screen's picture
// of the planet must match the planet).
import * as THREE from 'three'
import { V, Kit, M, clamp, lerp } from './lowpoly.js'

const WIND = V(0.86, 0, 0.5)                  // the way the breeze goes, over the top of the planet
const SETTLE = 9                              // seconds the butterflies stay out after he has left

/** The same numbers every time for the same seed. */
const dice = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

/** Where the ground faces up: its triangles in planet space, to pick points on. */
function topsOf(meshes, planet) {
  planet.updateMatrixWorld(true)
  const tris = [], m = new THREE.Matrix4(), nm = new THREE.Matrix3(), ab = V(), ac = V(), n = V(), mid = V()
  let total = 0
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false)
    m.copy(planet.matrixWorld).invert().multiply(mesh.matrixWorld); nm.getNormalMatrix(m)
    const g = mesh.geometry, p = g.attributes.position, nn = g.attributes.normal, ix = g.index, count = ix ? ix.count : p.count
    for (let i = 0; i < count; i += 3) {
      const id = [0, 1, 2].map(k => (ix ? ix.getX(i + k) : i + k))
      const [a, b, c] = id.map(k => V().fromBufferAttribute(p, k).applyMatrix4(m))
      n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a))
      const area = n.length() / 2
      if (area < 1e-6 || n.normalize().dot(mid.copy(a).add(b).add(c).normalize()) < 0.8) continue          // a wall, or the underside
      const [na, nb, nc] = id.map(k => (nn ? V().fromBufferAttribute(nn, k).applyMatrix3(nm).normalize() : n.clone()))
      tris.push({ a, b, c, na, nb, nc, upto: (total += area) })
    }
  }
  /** A point on the ground and the way the ground is lit there, from two numbers between 0 and 1... and a third to choose the face. */
  const pick = (r, u, v, out) => {
    let lo = 0, hi = tris.length - 1; const want = r * total
    while (lo < hi) { const k = (lo + hi) >> 1; if (tris[k].upto < want) lo = k + 1; else hi = k }
    const t = tris[lo], s = Math.sqrt(u), wa = 1 - s, wb = s * (1 - v), wc = s * v
    out.p.set(0, 0, 0).addScaledVector(t.a, wa).addScaledVector(t.b, wb).addScaledVector(t.c, wc)
    out.n.set(0, 0, 0).addScaledVector(t.na, wa).addScaledVector(t.nb, wb).addScaledVector(t.nc, wc).normalize()
    return out
  }
  return { pick, area: total }
}

/** Slow, soft unevenness over the ground: where the grass is long, where the flowers gather. */
const patch = (p, f = 1) => 0.5 + 0.25 * Math.sin(p.x * 1.31 * f + 1.7 * Math.sin(p.z * 0.83 * f + 0.6)) + 0.25 * Math.cos(p.z * 1.07 * f + 1.3 * Math.sin(p.x * 0.71 * f + 2.1))

/** A material that sways in the wind and leans away from two walkers. `asGround`: lit as the ground under it is. */
function swaying(uniforms, asGround) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide })
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute float aTip; attribute vec3 aGround; attribute vec3 aTint; attribute float aPetal;
        uniform float uTime; uniform vec3 uHim; uniform vec3 uDog; uniform vec3 uWind; uniform float uCalm;`)
      .replace('#include <color_vertex>', /* glsl */`#include <color_vertex>
        vColor.rgb = mix(vColor.rgb, vColor.rgb * aTint, aPetal);`)
      .replace('#include <defaultnormal_vertex>', /* glsl */`#include <defaultnormal_vertex>
        ${asGround ? 'transformedNormal = normalize(normalMatrix * aGround);' : ''}`)
      .replace('#include <project_vertex>', /* glsl */`
        vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        {
          vec3 root = instanceMatrix[3].xyz, up = normalize(root);
          float tall = length(instanceMatrix[1].xyz), w = aTip * aTip;
          // the wind: long waves running across the field, and a quicker shiver of each tuft's own
          vec3 wind = normalize(uWind - up * dot(uWind, up));
          float along = dot(root, wind), own = dot(root, vec3(12.9898, 78.233, 37.719));
          float wave = sin(along * 1.35 - uTime * 1.9) * 0.6 + sin(along * 0.45 - uTime * 0.83 + root.y) * 0.4;
          float shiver = sin(uTime * 4.3 + own) * 0.22;
          mvPosition.xyz += (wind * (0.20 + wave * 0.26 + shiver * 0.3) + cross(up, wind) * shiver * 0.5) * tall * w * (1.0 - uCalm * 0.8);
          // and whoever is walking through it
          for (int i = 0; i < 2; i++) {
            vec3 d = root - (i == 0 ? uHim : uDog); d -= up * dot(d, up);
            float far = length(d), push = (1.0 - smoothstep(0.12, i == 0 ? 0.62 : 0.4, far)) * w;
            mvPosition.xyz += (d / max(far, 0.001) * 0.85 - up * 0.42) * tall * push;
          }
        }
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`)
    // both sides of a blade take the same light
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', /* glsl */`#include <normal_fragment_begin>
        ${asGround ? 'normal = normalize(vNormal);' : ''}`)
  }
  mat.customProgramCacheKey = () => 'meadow-sway-' + asGround
  return mat
}

/** One tuft: a dozen blades over a patch of ground, each leaning its own way. One tall, at the height the mesh is scaled to. */
function tuftGeometry(rand, ground) {
  const pos = [], col = [], tip = [], root = new THREE.Color(ground).multiplyScalar(0.93), top = new THREE.Color(ground).lerp(new THREE.Color('#a4ee7c'), 0.5), c = new THREE.Color()
  const put = (p, t) => { pos.push(p.x, p.y, p.z); c.copy(root).lerp(top, t); col.push(c.r, c.g, c.b); tip.push(t) }
  for (let k = 0; k < 11; k++) {
    const a = rand() * Math.PI * 2, far = k === 0 ? 0 : 0.12 + Math.sqrt(rand()) * 0.42, tall = k === 0 ? 1 : 0.42 + rand() * 0.5, lean = 0.08 + rand() * 0.3, wide = 0.05 + rand() * 0.03
    const b = rand() * Math.PI * 2, out = V(Math.cos(b), 0, Math.sin(b)), side = V(-out.z, 0, out.x), at = V(Math.cos(a) * far, 0, Math.sin(a) * far)
    const b0 = at.clone().addScaledVector(side, -wide / 2), b1 = at.clone().addScaledVector(side, wide / 2)
    const mid = at.clone().addScaledVector(out, lean * tall * 0.3).setY(tall * 0.55), m0 = mid.clone().addScaledVector(side, -wide * 0.36), m1 = mid.clone().addScaledVector(side, wide * 0.36)
    const end = at.clone().addScaledVector(out, lean * tall * 0.85).setY(tall)
    for (const [p, t] of [[b0, 0], [b1, 0], [m1, 0.55], [b0, 0], [m1, 0.55], [m0, 0.55], [m0, 0.55], [m1, 0.55], [end, 1]]) put(p, t)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1))
  g.setAttribute('aPetal', new THREE.Float32BufferAttribute(new Float32Array(tip.length), 1))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}

const STEM = '#4c9a3c', LEAF = '#58a843'
/** A Kit's shapes as a flower: `aTip` from how high each point is, `aPetal` where the paint is plain white or grey (that takes the flower's own colour). */
function flowerGeometry(kit, tall) {
  const g = kit.geometry(), p = g.attributes.position, c = g.attributes.color, tip = new Float32Array(p.count), petal = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    tip[i] = clamp(p.getY(i) / tall, 0, 1.15)
    petal[i] = Math.abs(c.getX(i) - c.getY(i)) < 0.004 && Math.abs(c.getY(i) - c.getZ(i)) < 0.004 ? 1 : 0
  }
  g.setAttribute('aTip', new THREE.BufferAttribute(tip, 1)); g.setAttribute('aPetal', new THREE.BufferAttribute(petal, 1))
  return g
}
const stem = (k, tall, thick = 0.02) => k.add(new THREE.CylinderGeometry(thick * 0.7, thick, tall, 4, 1, true), M(0, tall / 2, 0), STEM)
/** A leaf from the foot of the stem: a blade that rises and then falls away. */
function leaf(k, a, long, wide, rise) {
  const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x)
  const p0 = V(0, 0.02, 0), mid = out.clone().multiplyScalar(long * 0.5).setY(rise), end = out.clone().multiplyScalar(long).setY(rise * 0.72)
  const l = mid.clone().addScaledVector(side, wide / 2), r = mid.clone().addScaledVector(side, -wide / 2)
  k.tri(p0, l, r, LEAF).tri(l, end, r, '#66b84c')
}
function daisy() {
  const k = new Kit(), tall = 1
  stem(k, tall); leaf(k, 0.6, 0.34, 0.13, 0.2); leaf(k, 3.9, 0.28, 0.11, 0.16)
  const head = new THREE.Matrix4().makeRotationZ(0.3).setPosition(0, tall, 0)          // it looks a little to one side, at the light
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), w = 0.14
    const p0 = out.clone().multiplyScalar(0.07), mid = out.clone().multiplyScalar(0.27).setY(0.035), end = out.clone().multiplyScalar(0.42).setY(0.075)
    const l = mid.clone().addScaledVector(side, w / 2), r = mid.clone().addScaledVector(side, -w / 2)
    for (const q of [p0, l, r, end]) q.applyMatrix4(head)
    k.tri(p0, l, r, '#d6d6d6').tri(l, end, r, '#ffffff')
  }
  k.add(new THREE.ConeGeometry(0.115, 0.075, 7), new THREE.Matrix4().copy(head).multiply(M(0, 0.045, 0)), '#f2b730', (c, x, y, z, i) => c.offsetHSL(0, 0, (i % 2) * -0.06))
  return flowerGeometry(k, tall)
}
function tulip() {
  const k = new Kit(), tall = 1
  stem(k, tall, 0.026); leaf(k, 1.1, 0.5, 0.15, 0.55); leaf(k, 4.3, 0.44, 0.14, 0.48)
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, b = a + Math.PI * 2 / 5, mid = (a + b) / 2, ring = (ang, r, y) => V(Math.cos(ang) * r, tall + y, Math.sin(ang) * r)
    const f0 = ring(a, 0.07, 0), f1 = ring(b, 0.07, 0), w0 = ring(a, 0.17, 0.22), w1 = ring(b, 0.17, 0.22), end = ring(mid, 0.115, 0.5)
    k.tri(f0, w0, f1, '#bdbdbd').tri(f1, w0, w1, '#e2e2e2').tri(w0, end, w1, '#ffffff')
  }
  return flowerGeometry(k, tall)
}
function spike() {
  const k = new Kit(), tall = 1
  stem(k, tall * 0.62, 0.02); leaf(k, 2.2, 0.36, 0.1, 0.3); leaf(k, 5.4, 0.3, 0.1, 0.24); leaf(k, 0.4, 0.26, 0.09, 0.2)
  for (let i = 0; i < 6; i++) {
    const y = 0.52 + i * 0.105, r = 0.105 - i * 0.012, turn = i * 1.1
    for (let j = 0; j < 3; j++) {
      const a = turn + j / 3 * Math.PI * 2
      k.add(new THREE.OctahedronGeometry(r * 0.72, 0), M(Math.cos(a) * r * 0.7, y, Math.sin(a) * r * 0.7, 1, 1.25, 1, 0, a, 0), i % 2 ? '#ffffff' : '#dcdcdc')
    }
  }
  k.add(new THREE.OctahedronGeometry(0.035, 0), M(0, 1.16, 0, 1, 1.6, 1), '#f0f0f0')
  return flowerGeometry(k, tall)
}
const FLOWERS = [
  { make: daisy, tall: [0.17, 0.25], share: 0.5, tints: ['#ffffff', '#ffffff', '#ffd6e8', '#fff1a6', '#e9dcff'] },
  { make: tulip, tall: [0.22, 0.32], share: 0.27, tints: ['#f2514a', '#ff8a3c', '#ffd23e', '#e964a4'] },
  { make: spike, tall: [0.3, 0.42], share: 0.23, tints: ['#8f7af2', '#6f9bf5', '#c080ee'] },
]

// ── Butterflies ──────────────────────────────────────────────────────────────────────────────
// (the last is the Rajah Brooke's birdwing, Malaysia's own: black, with a green flame down each wing)
const WINGS = [['#ff9a2e', '#3a1c0a'], ['#ffd84a', '#6b4a08'], ['#ffffff', '#59606e'], ['#7cc4ff', '#152a52'], ['#ff8fc4', '#5a1838'], ['#ffb84a', '#3a1c0a'], ['#c8f04a', '#2c3a10'], ['#39e07a', '#0b0d0c'], ['#39e07a', '#0b0d0c']]
function butterflyGeometry() {
  const pos = [], side = [], edge = []
  // one wing, seen from above, the body along z. Each wing is a fan from the body out to a line three
  // quarters of the way, then a band from there to the rim: the band is where the dark border is painted.
  const fore = [[0.004, 0.035], [0.04, 0.1], [0.095, 0.14], [0.15, 0.136], [0.158, 0.09], [0.125, 0.04], [0.06, 0.004], [0.004, 0.0]]
  const hind = [[0.004, 0.0], [0.07, -0.004], [0.116, -0.04], [0.112, -0.088], [0.074, -0.128], [0.034, -0.112], [0.004, -0.055]]
  const put = (x, z, s, e) => { pos.push(x * s, 0, z); side.push(s); edge.push(e) }
  for (const s of [1, -1]) for (const [rim, hub] of [[fore, [0.004, 0.02]], [hind, [0.004, -0.02]]]) {
    const inner = rim.map(([x, z]) => [hub[0] + (x - hub[0]) * 0.74, hub[1] + (z - hub[1]) * 0.74])
    for (let i = 0; i < rim.length - 1; i++) {
      put(hub[0], hub[1], s, 0); put(...inner[i], s, 0.74); put(...inner[i + 1], s, 0.74)
      put(...inner[i], s, 0.74); put(...rim[i], s, 1); put(...rim[i + 1], s, 1)
      put(...inner[i], s, 0.74); put(...rim[i + 1], s, 1); put(...inner[i + 1], s, 0.74)
    }
  }
  // the body: a thin dark sliver (it does not flap), and two feelers
  for (const [x, z] of [[0.009, 0.045], [-0.009, 0.045], [0, -0.075], [0.004, 0.045], [-0.004, 0.045], [0.03, 0.1], [-0.004, 0.045], [0.004, 0.045], [-0.03, 0.1]]) { pos.push(x, 0.004, z); side.push(0); edge.push(2) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  return g
}

class Butterflies {
  constructor(perches, rand) {
    const n = this.n = WINGS.length
    this.perches = perches
    const g = butterflyGeometry()
    this.flap = new Float32Array(n * 2); this.tint = new Float32Array(n * 3); this.dark = new Float32Array(n * 3)
    const c = new THREE.Color()
    WINGS.forEach(([a, b], i) => { c.set(a).toArray(this.tint, i * 3); c.set(b).toArray(this.dark, i * 3); this.flap[i * 2] = rand() * 40; this.flap[i * 2 + 1] = 1 })
    this.flapAttr = new THREE.InstancedBufferAttribute(this.flap, 2); this.flapAttr.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aFlap', this.flapAttr)
    g.setAttribute('aWing', new THREE.InstancedBufferAttribute(this.tint, 3)); g.setAttribute('aDark', new THREE.InstancedBufferAttribute(this.dark, 3))
    this.material = new THREE.ShaderMaterial({
      name: 'butterflies', side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uLight: { value: 1 } },
      vertexShader: /* glsl */`
        attribute float aSide, aEdge; attribute vec2 aFlap; attribute vec3 aWing, aDark;
        uniform float uTime; varying vec3 vWing, vDark; varying float vEdge;
        void main() {
          // flying: quick beats. Perched: the wings held up, opening and closing slowly.
          float beat = mix(0.25 + 1.05 * sin(uTime * 21.0 + aFlap.x), 1.12 + 0.3 * sin(uTime * 1.7 + aFlap.x), aFlap.y);
          vec3 p = position;
          p = vec3(p.x * cos(beat), abs(p.x) * sin(beat) + p.y, p.z);
          vWing = aWing; vDark = aDark; vEdge = aEdge;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uLight; varying vec3 vWing, vDark; varying float vEdge;
        void main() {
          // paler at the body, the colour over most of the wing, a dark border at the rim
          vec3 c = mix(mix(vWing, vec3(1.0), 0.25 * (1.0 - smoothstep(0.0, 0.5, vEdge))), vDark, smoothstep(0.76, 0.86, vEdge));
          gl_FragColor = vec4(c * uLight, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.InstancedMesh(g, this.material, n)
    this.mesh.name = 'meadow:butterflies'; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.visible = false
    this.all = WINGS.map((_, i) => ({ i, at: V(), from: V(), to: V(), on: 0, mode: 'rest', t: rand() * 3, long: 1, wob: rand() * 9, perch: Math.floor(rand() * perches.length), size: 0.95 + rand() * 0.5, face: V(1, 0, 0) }))
    for (const b of this.all) b.at.copy(perches[b.perch])
    this.rand = rand
  }

  _leave(b, him) {
    // to another flower, not the one it is on, and not one he is standing at
    let next = b.perch
    for (let k = 0; k < 8; k++) { next = Math.floor(this.rand() * this.perches.length); const p = this.perches[next]; if (next !== b.perch && p.distanceTo(b.at) > 0.9 && p.distanceTo(b.at) < 6.5 && (!him || p.distanceTo(him) > 1.2)) break }
    b.from.copy(b.at); b.to.copy(this.perches[next]); b.perch = next
    b.long = Math.max(1.2, b.from.distanceTo(b.to) / (0.95 + this.rand() * 0.5)); b.t = 0; b.mode = 'fly'
  }

  update(dt, t, awake, him, calm, light) {
    this.material.uniforms.uTime.value = t; this.material.uniforms.uLight.value = light
    let any = false
    for (const b of this.all) {
      b.on = clamp(b.on + (awake ? dt * 0.7 : -dt * 0.5), 0, 1)
      if (b.on <= 0) { b.mode = 'rest'; _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(b.i, _m); continue }
      any = true
      b.t += dt
      const up = _up.copy(b.at).normalize()
      if (b.mode === 'fly') {
        const s = Math.min(1, b.t / b.long), e = s * s * (3 - 2 * s)
        _p.copy(b.from).lerp(b.to, e)
        const high = _p.length() + Math.sin(Math.PI * e) * (0.35 + 0.05 * b.long) + Math.sin(t * 5.1 + b.wob) * 0.05 * Math.sin(Math.PI * e)
        _side.crossVectors(up, _d.subVectors(b.to, b.from)).normalize()
        _p.addScaledVector(_side, Math.sin(t * 2.3 + b.wob) * 0.22 * Math.sin(Math.PI * e)).setLength(high)
        if (_d.subVectors(_p, b.at).lengthSq() > 1e-8) b.face.lerp(_d.normalize(), Math.min(1, dt * 8))
        b.at.copy(_p)
        if (s >= 1) { b.mode = 'perch'; b.t = 0; b.long = 2.5 + this.rand() * 5 }
      } else if (awake && (b.mode === 'rest' || b.t > b.long || (him && him.distanceToSquared(b.at) < 0.55))) {
        if (calm) b.mode = 'perch'; else this._leave(b, him)
      }
      const fold = this.flap[b.i * 2 + 1], want = b.mode === 'fly' ? 0 : 1
      this.flap[b.i * 2 + 1] = fold + (want - fold) * Math.min(1, dt * 5)
      // nose the way it goes, back to the sky
      _z.copy(b.face).addScaledVector(up, -b.face.dot(up)); if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0).addScaledVector(up, -up.x); _z.normalize()
      _x.crossVectors(up, _z)
      const k = b.size * b.on * b.on
      _m.makeBasis(_x, up, _z).scale(_s.setScalar(k)).setPosition(b.at)
      this.mesh.setMatrixAt(b.i, _m)
    }
    this.mesh.visible = any
    if (any) { this.mesh.instanceMatrix.needsUpdate = true; this.flapAttr.needsUpdate = true }
  }
}

/** Small lights adrift over the grass, each blinking to its own count. */
function fireflies(homes, rand) {
  const n = homes.length, pos = new Float32Array(n * 3), seed = new Float32Array(n * 4)
  homes.forEach((p, i) => { p.toArray(pos, i * 3); seed.set([rand() * 60, 0.5 + rand() * 0.9, rand() * 6.3, 0.7 + rand() * 0.6], i * 4) })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
  const material = new THREE.ShaderMaterial({
    name: 'fireflies', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uScale: { value: 600 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uOn, uScale; varying float vA;
      void main() {
        vec3 up = normalize(position), a = normalize(cross(up, vec3(0.31, 0.2, 0.93))), b = cross(up, a);
        float t = uTime * 0.32 * aSeed.w + aSeed.x;
        vec3 p = position + a * (sin(t) + 0.6 * sin(t * 2.3 + aSeed.z)) * 0.34 + b * (cos(t * 0.8 + aSeed.z) + 0.5 * sin(t * 1.9)) * 0.34 + up * sin(t * 1.3 + aSeed.z) * 0.12;
        // a slow breath of light, then dark for a while
        float blink = pow(max(0.0, sin(uTime * aSeed.y + aSeed.x)), 2.0);
        vA = uOn * (0.3 + 0.7 * blink);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = max(3.0, (0.13 + 0.12 * blink) * length(modelMatrix[0].xyz) * uScale / max(-mv.z, 0.1));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0, core = smoothstep(0.34, 0.0, d), halo = smoothstep(1.0, 0.1, d);
        float a = (core * 0.95 + halo * halo * 0.5) * vA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.74, 1.0, 0.32), vec3(1.0, 1.0, 0.8), core) * 1.25, a);
      }`,
  })
  const points = new THREE.Points(g, material)
  points.name = 'meadow:fireflies'; points.frustumCulled = false; points.raycast = () => {}; points.visible = false
  return points
}

export class MeadowLife {
  /**
   * @param {object} o
   * @param {THREE.Mesh[]} o.ground        the island's own meshes
   * @param {THREE.Object3D} o.planet
   * @param {{at: THREE.Vector3, r: number, low?: number}[]} o.clear   what stands on the grass (planet space): nothing
   *        grows within `r` of it, or with `low`, the grass is kept short there (0 to 1) and no flowers grow
   * @param {{p: THREE.Vector3, kind: number, tint: string, tall?: number}[]} [o.beds]   flowers planted by hand (the garden path's beds): which of FLOWERS, and its colour
   * @param {number} [o.much]              how thick the grass is, 0 to 1
   */
  constructor({ ground, planet, clear = [], beds = [], much = 1 }) {
    const rand = dice(20261225), tops = topsOf(ground, planet), spot = { p: V(), n: V() }
    const colour = ground[0].material._origColor || ground[0].material.color
    this.uniforms = { uTime: { value: 0 }, uHim: { value: V(0, 999, 0) }, uDog: { value: V(0, 999, 0) }, uWind: { value: WIND.clone() }, uCalm: { value: 0 } }
    this.group = new THREE.Group(); this.group.name = 'meadow:life'
    /** How much may grow at a point: 0 nothing, 1 all of it. */
    const room = (p) => { let k = 1; for (const c of clear) { const d = p.distanceTo(c.at); if (d < c.r) k = Math.min(k, c.low ?? 0); else if (d < c.r + 0.35) k = Math.min(k, lerp(c.low ?? 0, 1, (d - c.r) / 0.35)) } return k }

    // ── grass ──
    const want = Math.round(tops.area * 19), tuft = tuftGeometry(rand, colour)
    const grass = this.grass = new THREE.InstancedMesh(tuft, swaying(this.uniforms, true), want)
    const lit = new Float32Array(want * 3), tint = new THREE.Color(), q = new THREE.Quaternion(), yUp = V(0, 1, 0), turn = new THREE.Quaternion(), size = V()
    let n = 0
    for (let i = 0; i < want; i++) {
      tops.pick(rand(), rand(), rand(), spot)
      const k = room(spot.p), long = patch(spot.p), r = rand(), r2 = rand(), r3 = rand()
      if (k <= 0.02 || long < 0.2 + r * 0.16) continue                     // lawn shows through between the longer patches
      const tall = (0.11 + 0.17 * long * long + r2 * 0.05) * (0.3 + 0.7 * k), wide = 0.8 + r3 * 0.4
      _up.copy(spot.p).normalize()
      q.setFromUnitVectors(yUp, _up).multiply(turn.setFromAxisAngle(yUp, r * 6.283))
      _m.compose(spot.p, q, size.set(0.34 * wide, tall, 0.34 * wide))
      grass.setMatrixAt(n, _m)
      spot.n.toArray(lit, n * 3)
      grass.setColorAt(n, tint.setHSL(0.3 + (patch(spot.p, 2.3) - 0.5) * 0.1, 0.06, 0.91 + r3 * 0.09))       // a little warmer here, a little bluer there
      n++
    }
    this.tufts = n
    tuft.setAttribute('aGround', new THREE.InstancedBufferAttribute(lit.subarray(0, n * 3), 3))
    grass.count = Math.round(n * much)
    grass.name = 'meadow:grass'; grass.frustumCulled = false; grass.raycast = () => {}; grass.receiveShadow = true
    this.group.add(grass)

    // ── flowers: they come in drifts, a kind and a colour to each ──
    const drifts = []
    for (let i = 0; i < 24; i++) {
      tops.pick(rand(), rand(), rand(), spot)
      if (room(spot.p) < 1) continue
      let kind = 0, r = rand(); while (kind < FLOWERS.length - 1 && r > FLOWERS[kind].share) r -= FLOWERS[kind++].share
      const f = FLOWERS[kind]
      drifts.push({ at: spot.p.clone(), r: 0.55 + rand() * 0.75, kind, tint: f.tints[Math.floor(rand() * f.tints.length)], many: 4 + Math.floor(rand() * 7) })
    }
    const made = FLOWERS.map(() => [])
    this.heads = []
    for (let tries = 0; tries < 26000; tries++) {
      tops.pick(rand(), rand(), rand(), spot)
      const d = drifts.find(d => d.many > 0 && d.at.distanceToSquared(spot.p) < d.r * d.r * rand())
      if (!d || room(spot.p) < 1) continue
      d.many--
      const f = FLOWERS[d.kind], tall = lerp(f.tall[0], f.tall[1], rand())
      made[d.kind].push({ p: spot.p.clone(), n: spot.n.clone(), tall, turn: rand() * 6.283, tint: rand() < 0.14 ? f.tints[Math.floor(rand() * f.tints.length)] : d.tint })
      this.heads.push(spot.p.clone().addScaledVector(_up.copy(spot.p).normalize(), tall * 1.06))
    }
    // and the ones planted in beds
    for (const b of beds) {
      const f = FLOWERS[b.kind], tall = lerp(f.tall[0], f.tall[1], rand()) * (b.tall ?? 1)
      _up.copy(b.p).normalize()
      made[b.kind].push({ p: b.p.clone(), n: _up.clone(), tall, turn: rand() * 6.283, tint: b.tint })
      this.heads.push(b.p.clone().addScaledVector(_up, tall * 1.06))
    }
    this.flowers = FLOWERS.map((f, kind) => {
      const list = made[kind], g = f.make(), mesh = new THREE.InstancedMesh(g, swaying(this.uniforms, false), Math.max(1, list.length))
      const tints = new Float32Array(Math.max(1, list.length) * 3), lit = new Float32Array(Math.max(1, list.length) * 3)
      list.forEach((o, i) => {
        q.setFromUnitVectors(yUp, _up.copy(o.p).normalize()).multiply(turn.setFromAxisAngle(yUp, o.turn))
        mesh.setMatrixAt(i, _m.compose(o.p, q, size.setScalar(o.tall)))
        tint.set(o.tint).toArray(tints, i * 3); o.n.toArray(lit, i * 3)
      })
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 3)); g.setAttribute('aGround', new THREE.InstancedBufferAttribute(lit, 3))
      mesh.count = list.length
      mesh.name = 'meadow:flowers'; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    })

    // ── who lives in it ──
    this.butterflies = this.heads.length > 8 ? new Butterflies(this.heads, rand) : null
    if (this.butterflies) this.group.add(this.butterflies.mesh)
    const homes = []
    for (let i = 0; i < 90; i++) { tops.pick(rand(), rand(), rand(), spot); homes.push(spot.p.clone().addScaledVector(_up.copy(spot.p).normalize(), 0.3 + rand() * 0.75)) }
    this.fireflies = fireflies(homes, rand)
    this.group.add(this.fireflies)
    this.awake = 0; this.night = 0; this.t = 0
  }

  /** Thinner grass on a slow machine. */
  set much(k) { this.grass.count = Math.round(this.tufts * clamp(k, 0.25, 1)) }

  /**
   * @param {boolean} here               he is on the island
   * @param {THREE.Vector3} him          where he is, planet space
   * @param {THREE.Vector3|null} dog     and Lucky, if he is walking with him
   * @param {number} light               how brightly the island is lit, 0 to 1
   * @param {boolean} begun              the game has begun (no fireflies in the loading screen's picture of the planet)
   */
  update(dt, { here, him, dog, calm, light = 1, camera, height, begun = true }) {
    this.t += dt
    const u = this.uniforms
    u.uTime.value = this.t; u.uCalm.value = calm ? 1 : 0
    if (here) u.uHim.value.copy(him); else u.uHim.value.set(0, 999, 0)
    if (here && dog) u.uDog.value.copy(dog); else u.uDog.value.set(0, 999, 0)
    this.awake = here ? SETTLE : Math.max(0, this.awake - dt)
    this.butterflies?.update(dt, this.t, this.awake > 0, here ? him : null, calm, 0.55 + 0.45 * light)
    // the fireflies come out as the island falls asleep
    this.night = clamp(this.night + (begun && !here ? dt * 0.35 : -dt * 1.2), 0, 1)
    const f = this.fireflies
    f.visible = this.night > 0
    if (f.visible) {
      f.material.uniforms.uTime.value = calm ? 0 : this.t; f.material.uniforms.uOn.value = this.night
      f.material.uniforms.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360))
    }
  }
}
const _m = new THREE.Matrix4(), _up = V(), _p = V(), _d = V(), _side = V(), _x = V(), _z = V(), _s = V()
