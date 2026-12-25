// The fishing spot by the igloo on Arctic: a hole cut through the ice, the chair, the bucket and the rod from the
// world file set round it, the float and its line, and whatever comes up. islands/fishing.js plays the game here;
// this file only knows where things are and how they move.
//
// Everything is worked out in the space of the seat (`frame`): his feet at 0, +z the way he faces, +x his left.
import * as THREE from 'three'
import { V, M, Kit, Dots, flatPaint, clamp, lerp, sstep, hash, rnd, tint } from './lowpoly.js'
import { Catch } from './Catches.js'

const HOLE = { x: -0.62, z: 0.95, r: 0.25 }                       // under the tip of the rod while he waits
const CHAIR = { z: -0.02, sunk: 0.05 }                            // its middle, and how far its legs are in the snow
const BUCKET = { x: -0.62, z: 0.1 }, BOOTS = [[-0.93, 0.2, 2.3], [-0.99, -0.02, 2.0]]
const ROD_REST = { x: 0.5, z: 0.16 }
// How the rod lies in his hands, in the space of his left hand's bone: along it, and the side the reel is on.
// (From his own fishing clips: with this, his right hand stays on the rod to within 2 cm through the whole cast.)
const ROD_ALONG = V(-0.418, 0.609, 0.674).normalize(), ROD_REEL = V(-0.75, 0.16, -0.61)
const PALM = V(0, 0.05, 0), GRIP = 0.2                            // the middle of his palm, and how far up the rod it holds
const DROP = 0.13                                                 // the hook, below the float
const PULL = 9

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V()
const basis = (x, y, z, at) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(at)

/** Every point of a thing from the world file, in planet space. */
function pointsOf(o, planet) {
  const inv = planet.matrixWorld.clone().invert(), out = []
  o.updateWorldMatrix(true, true)
  o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; _m.multiplyMatrices(inv, m.matrixWorld); for (let i = 0; i < p.count; i++) out.push(V().fromBufferAttribute(p, i).applyMatrix4(_m)) })
  return out
}
const middle = (list) => list.reduce((a, p) => a.add(p), V()).divideScalar(list.length || 1)

/** The float: cork-white below, red above, with a stem through it. */
function makeFloat() {
  const k = new Kit(), prof = [[0, -0.062], [0.014, -0.055], [0.03, -0.036], [0.038, -0.012], [0.038, 0.004], [0.03, 0.026], [0.014, 0.042], [0, 0.046]]
  for (let i = 0; i < prof.length - 1; i++) for (let a = 0; a < 12; a++) {
    const p = ([r, y], n) => V(Math.sin(n / 6 * Math.PI) * r, y, Math.cos(n / 6 * Math.PI) * r), hex = i < 3 ? '#f7efe0' : i === 3 ? '#2a2230' : '#e4402f'
    k.quad(p(prof[i], a), p(prof[i], a + 1), p(prof[i + 1], a + 1), p(prof[i + 1], a), tint(hex, a + i * 12, 0.03))
  }
  k.add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.18, 6), M(0, 0.01, 0), '#f2c14e').add(new THREE.IcosahedronGeometry(0.0085, 0), M(0, 0.102, 0), '#ff6a3d')
  // the hook on its leader
  k.add(new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 4), M(0, -0.1, 0), '#dfe6ee').add(new THREE.TorusGeometry(0.009, 0.0016, 4, 9, Math.PI * 1.35), M(0.0, -0.129, 0, 1, 1, 1, 0, 0, Math.PI * 0.9), '#cfd6de')
  return k.mesh(flatPaint({ roughness: 0.4 }))
}

export class FishingSpot {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.planet
   * @param {(p: THREE.Vector3) => THREE.Vector3|null} o.ground  the snow under a point, planet space
   * @param {THREE.Vector3} o.at      where he sits, planet space
   * @param {THREE.Vector3} o.faces   which way he looks, planet space
   * @param {THREE.Object3D} o.chair @param {THREE.Object3D} o.bucket @param {THREE.Object3D} o.rod  from the world file
   */
  constructor({ planet, ground, at, faces, chair, bucket, rod }) {
    this.planet = planet; this.rod = rod
    planet.updateMatrixWorld(true)
    const o = ground(at), up = o.clone().normalize(), fwd = faces.clone().addScaledVector(up, -faces.dot(up)).normalize()
    this.inPlanet = basis(V().crossVectors(up, fwd), up, fwd, o)
    this.group = new THREE.Group(); this.group.name = 'arctic:fishing'         // (planet space; adopted whole, so what moves in it stays true)
    this.frame = new THREE.Group()
    this.inPlanet.decompose(this.frame.position, this.frame.quaternion, this.frame.scale)
    this.group.add(this.frame)
    const back = this.inPlanet.clone().invert()
    this.low = (x, z) => { const g = ground(V(x, 0, z).applyMatrix4(this.inPlanet)); return g ? g.applyMatrix4(back).y : 0 }

    this._furniture(chair, bucket, rod)
    this._hole()
    this.float = makeFloat(); this.frame.add(this.float); this.float.visible = false
    this.dots = new Dots(70, V(0, -12, 0)); this.frame.add(this.dots.points)
    // the line: a thin tube of ten pieces, laid again every frame
    this.N = 10
    const g = new THREE.BufferGeometry(), idx = []
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.N + 1) * 9), 3).setUsage(THREE.DynamicDrawUsage))
    for (let i = 0; i < this.N; i++) for (let k = 0; k < 3; k++) { const a = i * 3 + k, b = i * 3 + (k + 1) % 3; idx.push(a, b, a + 3, b, b + 3, a + 3) }
    g.setIndex(idx)
    this.line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#c9d3e2' }))
    this.line.frustumCulled = false; this.line.visible = false; this.frame.add(this.line)

    this.p = V(); this.v = V(); this.mode = 'away'; this.rope = 0.3; this.dip = 0; this.dipTo = 0; this.t = 0
    this.inHand = 0; this.handTo = 0; this.catch = null; this.loose = []; this.boots = 0
    this.tip = V(); this._rodPose(null, 0)
  }

  _furniture(chair, bucket, rod) {
    const { planet, inPlanet } = this
    const put = (obj, from, to) => {
      const m = inPlanet.clone().multiply(to).multiply(from.clone().invert()).multiply(_m.copy(planet.matrixWorld).invert().multiply(obj.matrixWorld))
      _m2.copy(obj.parent.matrixWorld).invert().multiply(planet.matrixWorld).multiply(m).decompose(obj.position, obj.quaternion, obj.scale)
      obj.updateMatrixWorld(true)
    }
    if (chair) {
      // which way it faces: away from its back, which is the part that stands tallest
      const P = pointsOf(chair, planet), c = middle(P), up = c.clone().normalize(), h = P.map(p => p.dot(up)), lo = Math.min(...h), hi = Math.max(...h)
      const f = c.clone().sub(middle(P.filter((_, i) => h[i] > hi - 0.16 * (hi - lo)))); f.addScaledVector(up, -f.dot(up)).normalize()
      put(chair, basis(V().crossVectors(up, f), up, f, c.clone().addScaledVector(up, lo - c.dot(up))), M(0, this.low(0, CHAIR.z) - CHAIR.sunk, CHAIR.z))
    }
    if (bucket) {
      const P = pointsOf(bucket, planet), c = middle(P), up = c.clone().normalize(), lo = Math.min(...P.map(p => p.dot(up))), f = V(0, 1, 0).addScaledVector(up, -up.y).normalize()
      put(bucket, basis(V().crossVectors(up, f), up, f, c.clone().addScaledVector(up, lo - c.dot(up))), M(BUCKET.x, this.low(BUCKET.x, BUCKET.z) - 0.02, BUCKET.z, 1, 1, 1, 0, 0.6, 0))
    }
    if (rod) {
      // its tip is the point farthest from its middle (the reel and the grip hold most of its points), its butt the farthest from that
      const P = pointsOf(rod, planet), c = middle(P), far = (q) => P.reduce((a, p) => (p.distanceToSquared(q) > a.distanceToSquared(q) ? p : a), P[0])
      const tip = far(c), butt = far(tip), y = tip.clone().sub(butt), z = c.clone().sub(butt)
      this.rodLong = y.length(); y.normalize(); z.addScaledVector(y, -z.dot(y)).normalize()
      this.rodOwn = basis(V().crossVectors(y, z), y, z, butt).invert().multiply(_m.copy(planet.matrixWorld).invert().multiply(rod.matrixWorld))
      this.rest = M(ROD_REST.x, this.low(ROD_REST.x, ROD_REST.z) - 0.06, ROD_REST.z, 1, 1, 1, -0.1, 0.5, -0.12)
    }
  }

  _hole() {
    const { x: X, z: Z, r: R } = HOLE, N = 18
    let top = -9
    for (let i = 0; i < 12; i++) for (const k of [0, 0.6, 1.05]) top = Math.max(top, this.low(X + Math.sin(i / 6 * Math.PI) * R * k, Z + Math.cos(i / 6 * Math.PI) * R * k))
    this.water = top + 0.008
    // the edge: snow piled up where it was dug, blue ice on the inside
    const k = new Kit(), rim = [...Array(N).keys()].map(i => ({ a: (i + (hash(i) - 0.5) * 0.35) / N * Math.PI * 2, r: R * (0.97 + 0.13 * hash(i * 2.7)), h: 0.036 + 0.052 * hash(i * 4.3 + 2), w: 0.1 + 0.11 * hash(i * 1.9 + 7) }))
    const at = (q, r, y) => V(X + Math.sin(q.a) * r, y, Z + Math.cos(q.a) * r)
    for (let i = 0; i < N; i++) {
      const a = rim[i], b = rim[(i + 1) % N], up = (q, r) => Math.max(this.water, this.low(X + Math.sin(q.a) * r, Z + Math.cos(q.a) * r))
      const L = (q) => [at(q, q.r * 0.985, this.water - 0.05), at(q, q.r, this.water + q.h * 0.62), at(q, q.r + q.w * 0.34, up(q, q.r) + q.h), at(q, q.r + q.w * 0.7, up(q, q.r) + q.h * 0.7), at(q, q.r + q.w * 1.25, this.low(X + Math.sin(q.a) * (q.r + q.w * 1.25), Z + Math.cos(q.a) * (q.r + q.w * 1.25)) - 0.025)]
      const A = L(a), B = L(b), hues = ['#7fc0e2', '#d3ecf8', '#fbfdff', '#edf4fb']
      for (let j = 0; j < 4; j++) k.quad(A[j + 1], B[j + 1], B[j], A[j], tint(hues[j], i * 5 + j, 0.05))
    }
    // crumbs of ice round it, and the plug that came out, lying where he slid it
    for (let i = 0; i < 13; i++) { const a = hash(i * 3.1) * Math.PI * 2, r = R + 0.2 + hash(i * 7.7) * 0.26, x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r, s = 0.012 + 0.022 * hash(i * 5.9); k.add(new THREE.IcosahedronGeometry(s, 0), M(x, this.low(x, z) + s * 0.4, z, 1, 0.75, 1.2, i, i * 2, 0), i % 3 ? '#e6f2fb' : '#a9d8ef') }
    const px = X - 0.36, pz = Z + 0.5, py = this.low(px, pz), plug = new Kit(), E = [...Array(13).keys()].map(i => ({ a: i / 13 * Math.PI * 2, r: R * (0.86 + 0.1 * hash(i * 6.1)) }))
    E.forEach((a, i) => {
      const b = E[(i + 1) % 13], p = (q, y, s = 1) => V(Math.sin(q.a) * q.r * s, y, Math.cos(q.a) * q.r * s)
      plug.tri(p(a, 0.1, 0.9), p(b, 0.1, 0.9), V(0, 0.108, 0), tint('#fafdff', i, 0.03)).quad(p(a, 0.082), p(b, 0.082), p(b, 0.1, 0.9), p(a, 0.1, 0.9), '#e4f1fa').quad(p(a, 0.03, 0.98), p(b, 0.03, 0.98), p(b, 0.082), p(a, 0.082), tint('#9fd2ec', i, 0.07)).quad(p(a, -0.03, 0.94), p(b, -0.03, 0.94), p(b, 0.03, 0.98), p(a, 0.03, 0.98), tint('#6fb4da', i, 0.07))
    })
    const pm = plug.mesh(flatPaint({ roughness: 0.35, emissive: '#8fb4d2', emissiveIntensity: 0.18 })); pm.position.set(px, py + 0.028, pz); pm.rotation.set(-0.16, 0.7, 0.1)
    this.ice = k.mesh(flatPaint({ roughness: 0.6, emissive: '#8fb4d2', emissiveIntensity: 0.22 }))
    this.frame.add(this.ice, pm)
    // the water: night-dark in the middle, green where the ice lets light through, with rings on it
    this.rings = [9, 9, 9, 9]; this._ring = 0
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(R * 1.12, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      name: 'arctic:hole.water', uniforms: { uTime: { value: 0 }, uRings: { value: this.rings }, uAwake: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz / ' + (R * 1.12).toFixed(4) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vP; uniform float uTime, uAwake; uniform float uRings[4];
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          vec3 c = mix(vec3(0.010, 0.050, 0.090), vec3(0.035, 0.210, 0.290), smoothstep(0.25, 1.0, r + 0.05 * sin(a * 5.0 + uTime * 0.6)));
          float shine = 0.0;
          for (int i = 0; i < 4; i++) { float q = uRings[i], at = r - q * 0.62; shine += exp(-at * at * 260.0) * smoothstep(1.7, 0.1, q) * step(q, 1.7); }
          // the sky, broken up on it
          shine += 0.35 * smoothstep(0.93, 1.0, sin(vP.x * 9.0 + sin(vP.y * 7.0 + uTime * 0.9) * 1.3 + uTime * 0.5) * 0.5 + 0.5) * smoothstep(1.0, 0.5, r);
          c += vec3(0.30, 0.52, 0.62) * shine;
          gl_FragColor = vec4(c * uAwake, 1.0);
          #include <colorspace_fragment>
        }`,
    }))
    this.sea.position.set(X, this.water, Z); this.frame.add(this.sea)
    this.mouth = V(X, this.water, Z)
  }

  /** A ring runs out over the water. */
  ring() { this.rings[this._ring] = 0; this._ring = (this._ring + 1) % 4 }

  splash(big) {
    this.ring()
    for (let i = big ? 22 : 8; i > 0; i--) { const a = rnd(Math.PI * 2), r = rnd(0.02, 0.13), k = big ? rnd(0.35, 0.95) : rnd(0.2, 0.5); this.dots.spawn(V(HOLE.x + Math.sin(a) * r, this.water + 0.02, HOLE.z + Math.cos(a) * r), V(Math.sin(a) * k * 0.55, k * (big ? 3 : 2.4), Math.cos(a) * k * 0.55), i % 3 ? '#d9f0fb' : '#8ccbe6', rnd(0.012, big ? 0.034 : 0.022), rnd(0.5, 0.9), 9, 0.4) }
  }

  // ── The rod ──
  /** Lay the rod between where it stands in the snow (0) and his hands (1). `hand`: his left hand's bone. */
  _rodPose(hand, k) {
    if (!this.rod) return
    if (hand && k > 0) {
      hand.updateWorldMatrix(true, false)
      _m.copy(this.frame.matrixWorld).invert().multiply(hand.matrixWorld)
      _a.copy(PALM).applyMatrix4(_m)
      _q.setFromRotationMatrix(_m2.extractRotation(_m))
      _b.copy(ROD_ALONG).applyQuaternion(_q); _c.copy(ROD_REEL).applyQuaternion(_q); _c.addScaledVector(_b, -_c.dot(_b)).normalize()
      _m.makeBasis(_d.crossVectors(_b, _c), _b, _c).setPosition(_a.addScaledVector(_b, -GRIP))
      if (k < 1) { _m.decompose(_a, _q, _s); this.rest.decompose(_b, _q2, _s); _m.compose(_b.lerp(_a, k), _q2.slerp(_q, k), _s.set(1, 1, 1)) }
    } else _m.copy(this.rest)
    this.tip.set(0, this.rodLong, 0).applyMatrix4(_m)
    // (into whatever the world file has it under)
    _m2.copy(this.inPlanet).multiply(_m).multiply(this.rodOwn).premultiply(_m3.copy(this.rod.parent.matrixWorld).invert().multiply(this.planet.matrixWorld))
    _m2.decompose(this.rod.position, this.rod.quaternion, this.rod.scale)
    this.rod.updateMatrixWorld(true)
  }

  // ── What the game asks for ──
  /** He takes the rod up, or stands it back in the snow. */
  take(on) { this.handTo = on ? 1 : 0; if (on && this.mode === 'away') { this.mode = 'hang'; this.rope = 0.26; this.p.copy(this.tip).y -= 0.26; this.v.set(0, 0, 0) } }
  /** The float is let down from the tip into the hole, slowly; `landed` when it is on the water. (He does not throw it: the hole is at his feet.) */
  lowerIn(landed, takes = 2.6) { this.mode = 'lower'; this.t = 0; this.takes = takes; this.from = this.p.clone().sub(this.tip); this.landed = landed }
  /** Up out of the water, with this on the hook (or nothing). */
  bringUp(kind) {
    this.mode = 'hang'; this.dipTo = this.dip = 0
    this.rope = this.p.distanceTo(this.tip); this.ropeTo = kind ? 0.72 : 0.26; this.ropeSpeed = 1.9
    this.v.set(0, 0.6, 0)
    if (kind) { this.catch = new Catch(kind); this.frame.add(this.catch.group); this.lively = 1; this.spin = rnd(6) }
  }
  /** The catch comes off the hook: a fish back into the hole, a boot to stand by the bucket. */
  letGo(done) {
    const c = this.catch
    if (!c) { done?.(); return }
    this.catch = null
    const to = c.alive ? this.mouth.clone().add(V(rnd(-0.05, 0.05), -0.1, rnd(-0.05, 0.05))) : V(BOOTS[this.boots % 2][0], 0, BOOTS[this.boots % 2][1])
    if (!c.alive) to.y = this.low(to.x, to.z)
    this.loose.push({ c, t: 0, from: c.group.position.clone(), to, q: c.group.quaternion.clone(), turn: BOOTS[this.boots % 2][2], done })
    if (!c.alive) this.boots++
    this.ropeTo = 0.26; this.ropeSpeed = 0.8
  }

  /** Put it all away at once. */
  reset() {
    this.handTo = 0; this.mode = 'away'
    if (this.catch) { this.catch.dispose(); this.catch = null }
    this.loose = this.loose.filter(l => { if (l.c.alive) l.c.dispose(); return !l.c.alive })
  }

  /** After his clip has moved him. `on`: he is on the island. */
  update(dt, { hand, camera, height, on, calm }) {
    const busy = this.handTo || this.inHand > 0 || this.loose.length || this.dots.live
    for (let i = 0; i < 4; i++) this.rings[i] += dt
    this.sea.material.uniforms.uTime.value += calm ? 0 : dt
    this.sea.material.uniforms.uAwake.value += ((on ? 1 : 0.5) - this.sea.material.uniforms.uAwake.value) * Math.min(1, dt * 3.5)
    if (!busy) { this.float.visible = this.line.visible = false; return }
    this.inHand = clamp(this.inHand + Math.sign(this.handTo - this.inHand) * dt * 2.2, 0, 1)
    if (Math.abs(this.handTo - this.inHand) < 0.02) this.inHand = this.handTo
    this._rodPose(hand, sstep(0, 1, this.inHand))
    this.t += dt
    this._float(dt, calm)
    this._caught(dt)
    this.dots.update(dt, camera, height)
    const show = this.mode !== 'away'
    this.float.visible = this.line.visible = show
    if (show) { this.float.position.copy(this.p); this._lay() }
  }

  _float(dt, calm) {
    const { p, v, tip } = this
    if (this.mode === 'lower') {
      // straight down under the tip at first, and across to the middle of the hole as it nears the water
      const k = Math.min(1, this.t / this.takes), e = k * k * (3 - 2 * k), over = sstep(0.2, 1, k), s = calm ? 0 : 0.012 * (1 - k)
      _a.copy(tip).add(this.from)
      p.set(lerp(_a.x, HOLE.x, over) + s * Math.sin(this.t * 2.3), lerp(_a.y, this.water + 0.018, e), lerp(_a.z, HOLE.z, over) + s * Math.cos(this.t * 1.9))
      _b.subVectors(tip, p).normalize()
      this.float.quaternion.slerp(_q.setFromUnitVectors(UP, _b), Math.min(1, dt * 8))
      if (k >= 1) { this.mode = 'float'; this.t = 0; this.ring(); this.landed?.() }
    } else if (this.mode === 'float') {
      this.dip += (this.dipTo - this.dip) * Math.min(1, dt * (this.dipTo ? 16 : 5))
      const s = calm ? 0 : 1, w = this.t
      const near = Math.exp(-w * 2.2) * 0.012 * Math.cos(w * 9)                  // it was set down, not thrown: it barely bobs
      p.set(HOLE.x + s * 0.014 * Math.sin(w * 0.55) + (this.dipTo > 0.1 ? s * 0.035 * Math.sin(w * 7) : 0), this.water + 0.006 + near + s * 0.0075 * Math.sin(w * 1.7) - this.dip, HOLE.z + s * 0.012 * Math.cos(w * 0.43) + (this.dipTo > 0.1 ? s * 0.03 * Math.cos(w * 5.3) : 0))
      this.float.rotation.set(0.09 * Math.sin(w * 1.3) * s + near * 4, 0, 0.1 * Math.cos(w * 1.05) * s)
    } else if (this.mode === 'hang') {
      if (this.ropeTo !== undefined) this.rope += clamp(this.ropeTo - this.rope, -this.ropeSpeed * dt, this.ropeSpeed * dt)
      const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps
      for (let i = 0; i < steps; i++) {
        v.y -= PULL * h; v.multiplyScalar(1 - 1.5 * h)
        p.addScaledVector(v, h)
        _a.subVectors(p, tip)
        const d = _a.length()
        if (d > this.rope) { _a.divideScalar(d); p.copy(tip).addScaledVector(_a, this.rope); const out = v.dot(_a); if (out > 0) v.addScaledVector(_a, -out) }
      }
      _b.subVectors(tip, p).normalize()
      this.float.quaternion.slerp(_q.setFromUnitVectors(UP, _b), Math.min(1, dt * 12))
    }
  }

  _caught(dt) {
    const c = this.catch
    if (c) {
      this.lively = Math.max(0.1, this.lively - dt * 0.42)
      this.spin += dt * (0.35 + 0.6 * this.lively)
      c.flap(dt, this.lively)
      c.group.quaternion.setFromAxisAngle(UP, HOLE_SIDE + 0.55 * Math.sin(this.spin)).premultiply(this.float.quaternion)
      c.group.position.copy(this.p).add(_a.set(0, -DROP, 0).applyQuaternion(this.float.quaternion))
      if (Math.random() < dt * 9 * this.lively) this.dots.spawn(c.group.position.clone().add(V(rnd(-0.03, 0.03), -c.long * rnd(0.3, 1), rnd(-0.03, 0.03))), V(rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1)), '#cfeaf7', rnd(0.01, 0.018), 0.55, 8)
    }
    for (const l of [...this.loose]) {
      l.t += dt
      const k = Math.min(1, l.t / (l.c.alive ? 0.62 : 0.55)), g = l.c.group
      g.position.lerpVectors(l.from, l.to, k)
      if (l.c.alive) {
        // up a little, over, and in head first
        g.position.y += Math.sin(k * Math.PI) * 0.22
        g.quaternion.copy(l.q).multiply(_q.setFromAxisAngle(SIDE, sstep(0.05, 0.85, k) * Math.PI * 0.98))
        l.c.flap(dt, 1)
        if (k >= 1) { this.loose.splice(this.loose.indexOf(l), 1); l.c.dispose(); this.splash(true); l.done?.(true) }
      } else {
        g.position.y += Math.sin(k * Math.PI) * 0.12 + 0.3 * k
        g.quaternion.slerpQuaternions(l.q, _q.setFromAxisAngle(UP, l.turn), k)
        l.c.mesh.rotation.x = 0.5 * (1 - k)
        l.c.mesh.position.set(0, lerp(0.03, 0, k), lerp(0.045, 0, k))
        if (k >= 1) { this.loose.splice(this.loose.indexOf(l), 1); l.done?.(false) }
      }
    }
  }

  /** Lay the line from the tip to the float: straight with a weight on it, slack over the water. */
  _lay() {
    const a = this.line.geometry.attributes.position, n = this.N, sag = this.mode === 'float' ? (this.dipTo > 0.1 ? 0 : 0.14) : 0
    this._sag = lerp(this._sag ?? 0, sag, 0.12)
    _e.set(0, 0.105, 0).applyQuaternion(this.float.quaternion).add(this.p)
    for (let i = 0; i <= n; i++) {
      const k = i / n
      _a.lerpVectors(this.tip, _e, k); _a.y -= Math.sin(k * Math.PI) * this._sag
      for (let j = 0; j < 3; j++) { const q = j / 3 * Math.PI * 2; a.setXYZ(i * 3 + j, _a.x + Math.sin(q) * 0.0032, _a.y, _a.z + Math.cos(q) * 0.0032) }
    }
    a.needsUpdate = true
  }
}
const UP = V(0, 1, 0), SIDE = V(1, 0, 0), HOLE_SIDE = -1.35
const _q2 = new THREE.Quaternion(), _m3 = new THREE.Matrix4()
