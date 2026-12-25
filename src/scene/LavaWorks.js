// Lava, alive: a crater with molten rock moving in it, one river of it running down to the sea, embers
// over the pool and steam where the river meets the water; and nine basalt columns down the slope, one for
// each role, each carved with its year. A column's cracks light as he comes by. Now and then it erupts.
//
// Built here, rock and all. Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, clamp, lerp, sstep, stone, speckle, standing, Dots } from './lowpoly.js'

const ROCK = ['#3a3b42', '#45464d', '#303138', '#4d4c52', '#38363b']
const BASALT = ['#5b5d66', '#666870', '#4f515a', '#70717a', '#585660']   // the columns: a shade lighter, to stand out against the rock behind them
const R_IN = 1.08, R_CREST = 1.32, R_OUT = 1.85, LAVA_Y = 0.3                      // the crater: its pool, its rim, its foot; how high the lava stands

// ── Molten rock: dark plates that drift, bright seams between them ───────────────────────────────────────
const LAVA_VERT = /* glsl */`
  attribute vec2 aFlow;
  varying vec2 vFlow; varying float vEdge;
  void main() { vFlow = aFlow; vEdge = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const LAVA_FRAG = /* glsl */`
  uniform float uTime, uSpeed, uHeat, uCalm, uGrain;
  varying vec2 vFlow; varying float vEdge;
  vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  // where the nearest plate is, how far its edge, and a number of its own
  vec3 plates(vec2 x, float t) {
    vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0, id = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), o = h2(n + g);
      o = 0.5 + 0.36 * sin(t + 6.2831 * o);
      vec2 r = g + o - f; float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; id = h2(n + g + 7.3).x; }
    }
    float ed = 8.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j)), o = h2(n + g);
      o = 0.5 + 0.36 * sin(t + 6.2831 * o);
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) ed = min(ed, dot(0.5 * (mr + r), normalize(r - mr)));
    }
    return vec3(ed, id, md);
  }
  void main() {
    float t = uTime * uCalm;
    vec3 p = plates(vec2(vFlow.x, vFlow.y - t * uSpeed) * uGrain, t * 0.3);
    // a seam of bright rock between the plates, hottest down its middle
    float seam = smoothstep(0.1, 0.0, p.x), core = smoothstep(0.035, 0.0, p.x);
    // each plate has cooled by a different amount, and breathes
    float cool = 0.25 + 0.75 * p.y, beat = 0.5 + 0.5 * sin(t * 0.9 + p.y * 40.0);
    vec3 plate = mix(vec3(0.5, 0.07, 0.008), vec3(0.035, 0.01, 0.01), smoothstep(0.08, 0.7, cool + beat * 0.16));
    plate += vec3(0.5, 0.09, 0.0) * smoothstep(0.24, 0.0, p.x) * 0.34;
    vec3 hot = mix(vec3(1.0, 0.36, 0.03), vec3(1.0, 0.9, 0.5), core);
    vec3 c = mix(plate, hot * uHeat, seam);
    // against its banks it has crusted over
    float bank = smoothstep(0.0, 0.14, min(vEdge, 1.0 - vEdge));
    c = mix(vec3(0.025, 0.009, 0.009), c, bank);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

const EMBER_VERT = /* glsl */`
  attribute vec4 aSeed;
  uniform float uTime, uScale, uOn;
  varying float vA, vAge;
  void main() {
    float age = fract(uTime * (0.13 + aSeed.w * 0.11) + aSeed.z);
    float r = sqrt(aSeed.y) * ${(R_IN * 0.92).toFixed(3)};
    vec3 p = vec3(sin(aSeed.x) * r, ${LAVA_Y.toFixed(2)} + age * (1.5 + aSeed.w * 2.4), cos(aSeed.x) * r);
    p.xz += vec2(sin(uTime * 1.3 + aSeed.z * 20.0), cos(uTime * 1.1 + aSeed.z * 31.0)) * 0.24 * age;
    vAge = age; vA = smoothstep(0.0, 0.06, age) * (1.0 - age) * uOn * (0.6 + 0.4 * sin(uTime * 9.0 + aSeed.z * 50.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = max(2.0, (0.05 + 0.05 * aSeed.w) * (1.0 - 0.5 * age) * length(modelMatrix[0].xyz) * uScale / max(-mv.z, 0.1));
    gl_Position = projectionMatrix * mv;
  }`
const EMBER_FRAG = /* glsl */`
  varying float vA, vAge;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.2, d) * vA;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.16), vec3(1.0, 0.2, 0.03), vAge) * a, a);
    #include <colorspace_fragment>
  }`

// ── The columns' cracks and their carved years: dark until he comes by ───────────────────────────────────
const MARK_VERT = /* glsl */`
  attribute float aIdx, aRise;
  uniform float uLit[16];
  varying vec2 vUv; varying float vOn;
  void main() {
    vUv = uv;
    // the light climbs from the foot of the column
    vOn = smoothstep(aRise - 0.3, aRise + 0.05, uLit[int(aIdx + 0.5)] * 1.4 - 0.35);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const MARK_FRAG = /* glsl */`
  uniform sampler2D map; uniform float uTime, uLight;
  varying vec2 vUv; varying float vOn;
  void main() {
    float m = texture2D(map, vUv).r;
    if (m < 0.35) discard;
    float flick = 0.86 + 0.14 * sin(uTime * 7.0 + vUv.y * 30.0);
    vec3 glow = mix(vec3(1.0, 0.3, 0.03), vec3(1.0, 0.62, 0.16), smoothstep(0.6, 1.0, m)) * 1.12 * flick;
    gl_FragColor = vec4(mix(vec3(0.055, 0.045, 0.05) * uLight, glow, vOn), 1.0);
    #include <colorspace_fragment>
  }`

const CELL = 256                                                                  // the years are painted on one sheet, four by four; its last square is plain white, for the cracks
function yearSheet(years) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = CELL * 4
  const map = new THREE.CanvasTexture(canvas); map.anisotropy = 8; map.generateMipmaps = true
  const paint = () => {
    const c = canvas.getContext('2d')
    c.fillStyle = '#000'; c.fillRect(0, 0, CELL * 4, CELL * 4)
    c.fillStyle = '#fff'; c.fillRect(CELL * 3 + 8, CELL * 3 + 8, CELL - 16, CELL - 16)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    years.forEach((y, i) => {
      // "2025 to 26" is cut in two: the year, and what follows it, smaller
      const m = /^(Since) (\d+)$/.exec(y) || /^(\d+) (to \d+)$/.exec(y), lines = m ? [m[1], m[2]] : [y]
      const x = (i % 4 + 0.5) * CELL, y0 = (Math.floor(i / 4) + 0.5) * CELL
      lines.forEach((line, k) => {
        const small = lines.length > 1 && !/^\d{4}$/.test(line)
        let size = small ? 66 : 108
        do { c.font = `400 ${size}px 'Instrument Serif', Georgia, serif`; size -= 4 } while (c.measureText(line).width > CELL * 0.86 && size > 30)
        const dy = lines.length > 1 ? (k ? 1 : -1) * 44 + (small ? (k ? -6 : 8) : 0) : 0
        c.fillStyle = '#aaa'; c.fillText(line, x, y0 + dy)                          // its edge glows a shade less than its middle
        c.fillStyle = '#fff'; c.fillText(line, x, y0 + dy - 1)
      })
    })
    map.needsUpdate = true
  }
  paint()
  document.fonts?.load("400 1em 'Instrument Serif'").then(paint).catch(() => {})
  return map
}

export class LavaWorks {
  /**
   * @param {object} o
   * @param {THREE.Vector3} o.crater                where the crater stands
   * @param {THREE.Vector3[]} o.river               the river's course over the ground, from the crater's side to the island's edge
   * @param {THREE.Vector3} o.mouth                 where it meets the sea
   * @param {number} [o.bridge]                     how far down the river (0 to 1) two slabs lie across it
   * @param {{at: THREE.Vector3, face: THREE.Vector3, year: string, tall: number}[]} o.marks   the columns, newest first
   */
  constructor({ crater, river, mouth, bridge = -1, marks }) {
    this.group = new THREE.Group(); this.group.name = 'lava:works'
    this.uniforms = { uTime: { value: 0 }, uCalm: { value: 1 }, uLight: { value: 1 }, uScale: { value: 600 }, uLit: { value: new Float32Array(16) }, uOn: { value: 1 } }
    this.lit = this.uniforms.uLit.value
    this.foot = crater.clone(); this.up = crater.clone().normalize()
    this.heat = 1; this.blast = 0; this.near = -1; this.last = -1; this.dist = Infinity
    this._steamT = 0; this._spitT = 0
    this._crater(crater, river[0])
    this._river(river, mouth, bridge)
    this._marks(marks)
  }

  _lava(speed, heat, grain) {
    const m = new THREE.ShaderMaterial({ name: 'lava', uniforms: { uTime: this.uniforms.uTime, uCalm: this.uniforms.uCalm, uSpeed: { value: speed }, uHeat: { value: heat }, uGrain: { value: grain } }, vertexShader: LAVA_VERT, fragmentShader: LAVA_FRAG, toneMapped: false, side: THREE.DoubleSide })
    return m
  }

  // The crater: a ring of rock thrown up round the pool, broken down on the side the river leaves by.
  _crater(foot, toward) {
    const frame = this.frame = new THREE.Group()
    standing(foot, toward).decompose(frame.position, frame.quaternion, frame.scale)
    this.group.add(frame)
    const k = new Kit(), SEG = 22, col = new THREE.Color()
    const ring = []
    for (let s = 0; s < SEG; s++) {
      const a = s / SEG * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))    // how far round from the river's side
      const gap = sstep(0.5, 0.16, off), h = lerp(0.62 + hash(s * 3.1) * 0.3, LAVA_Y + 0.03, gap), j = (n) => (hash(s * 7.7 + n) - 0.5)
      const dir = V(Math.sin(a), 0, Math.cos(a)), at = (r, y) => dir.clone().multiplyScalar(r).setY(y)
      ring.push([
        at(R_OUT * (1 + j(1) * 0.16), -0.45),
        at(R_OUT * 0.86 + j(2) * 0.1, h * 0.36 + j(3) * 0.08),
        at(R_CREST + 0.1 + j(4) * 0.08, h * 0.86 + j(5) * 0.06),
        at(R_CREST - 0.06 + j(6) * 0.05, h),
        at(R_IN + 0.07, lerp(h * 0.5, LAVA_Y + 0.01, 0.5)),
        at(R_IN - 0.04, LAVA_Y - 0.2),
      ])
    }
    for (let s = 0; s < SEG; s++) {
      const A = ring[s], B = ring[(s + 1) % SEG]
      for (let r = 0; r < 5; r++) {
        // outside it is cold basalt; inside, the rock is baked red the nearer it is to the pool
        const hot = r >= 3 ? (r === 4 ? 0.6 : 0.3) : r === 2 ? 0.08 : 0
        for (const [p, q, t, n] of [[A[r], B[r], B[r + 1], 0], [A[r], B[r + 1], A[r + 1], 1]]) {
          col.set(ROCK[(s * 3 + r * 2 + n) % ROCK.length]).offsetHSL(0, 0, (hash(s * 13.3 + r * 5.1 + n) - 0.5) * 0.07).lerp(_HOT, hot * (0.75 + 0.25 * hash(s + r * 9 + n)))
          k.tri(p, q, t, col)
        }
      }
    }
    // loose rock on the rim and round its foot
    for (let i = 0; i < 16; i++) {
      const a = (i + hash(i * 2.1) * 0.6) / 16 * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (off < 0.55) continue
      const s = 0.13 + hash(i * 4.3) * 0.13, r = R_CREST + (hash(i * 5.9) - 0.4) * 0.16
      k.add(stone(900 + i * 7, s * 1.2, s * 0.9, s, 0.22), M(Math.sin(a) * r, 0.6 + hash(i * 3.3) * 0.2, Math.cos(a) * r, 1, 1, 1, hash(i) * 0.6, a, hash(i * 9) * 0.6), ROCK[i % ROCK.length], speckle(i))
    }
    for (let i = 0; i < 14; i++) {
      const a = hash(i * 6.1) * Math.PI * 2, s = 0.08 + hash(i * 8.3) * 0.14, r = R_OUT + 0.05 + hash(i * 2.7) * 0.42
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) continue
      k.add(stone(1200 + i * 5, s * 1.25, s * 0.8, s, 0.2), M(Math.sin(a) * r, s * 0.3 - 0.06, Math.cos(a) * r, 1, 1, 1, 0, a * 3, 0), ROCK[(i + 2) % ROCK.length], speckle(i * 3))
    }
    this.rim = k.mesh(flatPaint({ roughness: 0.92, side: THREE.DoubleSide }))
    frame.add(this.rim)
    // the pool
    const pool = new THREE.CircleGeometry(R_IN + 0.05, 28).rotateX(-Math.PI / 2).translate(0, LAVA_Y, 0), pos = pool.attributes.position, flow = [], uv = pool.attributes.uv
    for (let i = 0; i < pos.count; i++) { flow.push(pos.getX(i), -pos.getZ(i)); uv.setXY(i, 0.5, 0) }        // it creeps toward the side the river leaves by
    pool.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2))
    this.poolLava = this._lava(0.07, 1.25, 3.1)
    this.pool = new THREE.Mesh(pool, this.poolLava)
    frame.add(this.pool)
    // embers, rising off it
    const N = 90, seed = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) seed.set([hash(i * 1.3) * 6.283, hash(i * 2.9), hash(i * 5.3), hash(i * 7.7)], i * 4)
    const eg = new THREE.BufferGeometry()
    eg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); eg.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4))
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({ name: 'embers', uniforms: this.uniforms, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    this.embers.frustumCulled = false; this.embers.raycast = () => {}
    frame.add(this.embers)
    // what an eruption throws: in the crater's own space, falling back toward the middle of the planet
    this.spray = new Dots(260, V(0, -foot.length(), 0))
    frame.add(this.spray.points)
    this.glowAt = V(0, LAVA_Y + 0.9, 0)
  }

  // The river: a ribbon of the same rock laid over the ground, stones along both banks, and its last fall into the sea.
  _river(course, mouth, bridge) {
    const frame = this.frame
    frame.updateMatrix()
    const start = V(0, LAVA_Y, R_CREST - 0.12).applyMatrix4(frame.matrix), lip = V(0, LAVA_Y - 0.02, R_OUT * 0.9).applyMatrix4(frame.matrix)
    // from the lip of the crater, down its side, and along the ground
    const pts = [start, lip]
    for (const p of course) pts.push(p.clone().addScaledVector(p.clone().normalize(), 0.045))
    const edge = pts[pts.length - 1], out = mouth.clone().sub(edge)
    pts.push(edge.clone().addScaledVector(out, 0.45).addScaledVector(edge.clone().normalize(), -0.06), mouth.clone().addScaledVector(mouth.clone().normalize(), 0.02))
    const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = Math.max(24, Math.round(line.getLength() / 0.2))
    const P = [], uvs = [], flow = [], idx = [], mids = []
    let along = 0, was = null
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = line.getPointAt(t), tan = line.getTangentAt(t), up = p.clone().normalize(), side = V().crossVectors(tan, up).normalize()
      if (was) along += p.distanceTo(was); was = p
      const w = lerp(0.56, 0.74, t) * (1 + 0.16 * Math.sin(t * 17)) * sstep(0, 0.06, t + 0.03)
      const a = p.clone().addScaledVector(side, -w / 2), b = p.clone().addScaledVector(side, w / 2)
      P.push(a.x, a.y, a.z, b.x, b.y, b.z); uvs.push(0, 0, 1, 0); flow.push(0, along, w, along)
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      mids.push({ p, side, up, w, t })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx)
    this.riverLava = this._lava(0.42, 1.15, 5.2)
    this.river = new THREE.Mesh(g, this.riverLava); this.river.frustumCulled = false
    this.group.add(this.river)
    this.course = mids
    // its banks: lumps of cooled rock, the nearer the flow the more they are baked
    const k = new Kit(), col = new THREE.Color()
    const gone = (t) => bridge >= 0 && Math.abs(t - bridge) < 0.04
    mids.forEach((m, i) => {
      if (m.t < 0.07 || m.t > 0.93) return
      for (const s of [-1, 1]) {
        if (hash(i * 3.1 + s) > 0.82 || gone(m.t)) continue
        const r = 0.085 + hash(i * 5.7 + s) * 0.085, d = m.w / 2 + r * (0.35 + hash(i * 2.3 + s) * 0.7)
        const at = m.p.clone().addScaledVector(m.side, s * d).addScaledVector(m.up, -0.07 + r * 0.25)
        col.set(ROCK[(i + (s > 0 ? 2 : 0)) % ROCK.length]).lerp(_HOT, 0.25 + 0.3 * hash(i * 9.1 + s))
        k.add(stone(3000 + i * 11 + s, r * 1.3, r * 0.85, r, 0.24), standing(at, null, hash(i * 4.9 + s) * 6.283), '#' + col.getHexString(), speckle(i + s * 50))
      }
    })
    // two slabs laid across it, to walk over
    this.bridgeAt = null
    if (bridge >= 0) {
      const m = mids[Math.round(bridge * N)], face = m.p.clone().addScaledVector(m.side, 1)
      this.bridgeAt = m.p.clone()
      for (const [dz, len, wide, seed] of [[-0.21, 0.62, 0.21, 1], [0.2, 0.58, 0.2, 2]]) {
        const at = m.p.clone().addScaledVector(V().crossVectors(m.side, m.up).normalize(), dz).addScaledVector(m.up, -0.04)
        k.add(stone(5000 + seed * 13, wide, 0.11, len, 0.1), standing(at, face), ROCK[seed], speckle(seed * 71, 0.05))
      }
    }
    this.banks = k.mesh(flatPaint({ roughness: 0.92 }))
    this.group.add(this.banks)
    // steam at the mouth, rising away from the middle of the planet
    this.mouth = mouth.clone()
    this.steam = new Dots(110, V(0, 0, 0), 0.3)
    this.group.add(this.steam.points)
  }

  // The columns: six-sided basalt, a tall one with shorter ones crowded against it, as it grows.
  _marks(marks) {
    this.at = marks.map(m => m.at.clone())
    this.faces = marks.map(m => m.face.clone())                                    // where each is read from
    this.posts = marks.map(m => { const o = new THREE.Object3D(); o.position.copy(m.at); this.group.add(o); return o })
    const k = new Kit(), L = { p: [], uv: [], idx: [], rise: [] }
    const quad = (a, b, c, d, i, uvs, rise) => {                                    // a b along the bottom, d c along the top
      for (const [p, n] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { L.p.push(p.x, p.y, p.z); L.uv.push(uvs[n][0], uvs[n][1]); L.idx.push(i); L.rise.push(rise[n]) }
    }
    const WHITE = [[0.80, 0.07], [0.95, 0.07], [0.95, 0.2], [0.80, 0.2]]            // the sheet's plain square (flipped: v runs up)
    marks.forEach((m, i) => {
      const F = standing(m.at, m.face), seed = 200 + i * 23
      const column = (x, z, r, h, turn, n) => {
        const shade = (c, px, py, pz, f) => c.offsetHSL(0, 0, (hash(f * 0.5 + n * 17 + seed) - 0.5) * 0.05)
        k.add(new THREE.CylinderGeometry(r, r * 1.03, h + 0.4, 6, 1), new THREE.Matrix4().multiplyMatrices(F, M(x, h / 2 - 0.2, z, 1, 1, 1, 0, turn, 0)), BASALT[(i + n) % BASALT.length], shade)
        // its top was snapped off, not sawn: a low cap, set a little askew
        k.add(new THREE.CylinderGeometry(r * 0.8, r, 0.05, 6, 1), new THREE.Matrix4().multiplyMatrices(F, M(x, h + 0.025, z, 1, 1, 1, (hash(seed + n) - 0.5) * 0.12, turn, (hash(seed + n * 3) - 0.5) * 0.12)), BASALT[(i + n + 3) % BASALT.length], (c) => c.offsetHSL(0, 0, 0.09))
      }
      const R = 0.31, H = m.tall
      column(0, 0, R, H, Math.PI / 6, 0)                                            // a flat face toward him
      // its neighbours stand against its other faces
      const sides = [[2, 0.72, 0.62], [4, 0.84, 0.4], [3, 0.6, 0.22], [1, 0.7, 0.12], [5, 0.66, 0.3]]
      sides.slice(0, 3 + (hash(seed) > 0.5 ? 1 : 0) + (i < 4 ? 1 : 0)).forEach(([f, size, tall], n) => {
        const a = f * Math.PI / 3, r = R * size, d = (R + r) * 0.866
        column(Math.sin(a) * d, Math.cos(a) * d, r, Math.max(0.12, H * tall * (0.8 + 0.4 * hash(seed + n * 5))), Math.PI / 6, n + 1)
      })
      for (let n = 0; n < 4; n++) { const a = hash(seed + n * 7) * 6.283, d = 0.5 + hash(seed + n * 9) * 0.3, s = 0.05 + hash(seed + n * 11) * 0.06; k.add(stone(seed + n, s * 1.2, s * 0.8, s, 0.2), new THREE.Matrix4().multiplyMatrices(F, M(Math.sin(a) * d, s * 0.3, Math.cos(a) * d)), ROCK[n % ROCK.length], speckle(n)) }
      // the year, cut into the face he sees
      const ap = R * 0.866 + 0.004, w = R * 0.94, yy = Math.min(H - 0.24, 1.12), u0 = (i % 4) / 4, v0 = 1 - (Math.floor(i / 4) + 1) / 4
      const P = (x, y, z) => V(x, y, z).applyMatrix4(F), rise = clamp(yy / H, 0, 1)
      quad(P(-w / 2, yy - w / 2, ap), P(w / 2, yy - w / 2, ap), P(w / 2, yy + w / 2, ap), P(-w / 2, yy + w / 2, ap), i, [[u0, v0], [u0 + 0.25, v0], [u0 + 0.25, v0 + 0.25], [u0, v0 + 0.25]], [rise, rise, rise, rise])
      // the cracks: one up each face of the tall column, forking as it climbs
      for (let f = 0; f < 6; f++) {
        const a = f * Math.PI / 3, n = V(Math.sin(a), 0, Math.cos(a)), t = V(Math.cos(a), 0, -Math.sin(a))
        const top = f === 0 ? Math.max(0.12, yy - w * 0.62) : H * (0.55 + hash(seed + f * 3) * 0.4)
        const run = (s0, y0, y1, wide, dirn) => {
          let s = s0, y = y0
          while (y < y1) {
            const step = 0.07 + hash(seed + f * 31 + y * 13) * 0.08, s1 = clamp(s + (hash(seed + f * 17 + y * 29) - 0.5 + dirn * 0.35) * 0.1, -R * 0.4, R * 0.4), y2 = Math.min(y1, y + step)
            const w0 = wide * (1 - (y - y0) / (y1 - y0 + 0.001) * 0.6), w1 = wide * (1 - (y2 - y0) / (y1 - y0 + 0.001) * 0.6)
            const at = (ss, yq) => t.clone().multiplyScalar(ss).addScaledVector(n, ap).setY(yq).applyMatrix4(F)
            quad(at(s - w0, y), at(s + w0, y), at(s1 + w1, y2), at(s1 - w1, y2), i, WHITE, [y / H, y / H, y2 / H, y2 / H])
            s = s1; y = y2
          }
          return s
        }
        const sMid = run((hash(seed + f * 5) - 0.5) * R * 0.5, 0, top * 0.55, 0.011, 0)
        run(sMid, top * 0.55, top, 0.009, -1)
        if (hash(seed + f * 7) > 0.35) run(sMid, top * 0.5, top * (0.7 + hash(seed + f) * 0.25), 0.007, 1)
      }
    })
    this.columns = k.mesh(flatPaint({ roughness: 0.82 }))
    this.group.add(this.columns)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2)); g.setAttribute('aIdx', new THREE.Float32BufferAttribute(L.idx, 1)); g.setAttribute('aRise', new THREE.Float32BufferAttribute(L.rise, 1))
    this.sheet = yearSheet(marks.map(m => m.year))
    this.marksGlow = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'basalt-glow', uniforms: { ...this.uniforms, map: { value: this.sheet } }, vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    this.marksGlow.frustumCulled = false; this.marksGlow.raycast = () => {}
    this.group.add(this.marksGlow)
  }

  /** It erupts: the pool flares and throws rock into the air. */
  erupt() {
    this.blast = 1
    const s = this.spray
    for (let i = 0; i < 230; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R_IN * 0.7, out = 0.5 + Math.random() * 2.6, big = Math.random() < 0.22
      s.spawn(V(Math.sin(a) * r, LAVA_Y + 0.1, Math.cos(a) * r), V(Math.sin(a) * out, 5 + Math.random() * 6.5, Math.cos(a) * out),
        ['#ffd36a', '#ff9a2e', '#ff5a14', '#ffe9a8'][i % 4], big ? 0.2 + Math.random() * 0.14 : 0.06 + Math.random() * 0.08, 1.6 + Math.random() * 1.5, 9.5, 0.25, big ? -0.5 : -0.2)
    }
  }

  /**
   * @param {object} o
   * @param {boolean} o.here                he is on Lava
   * @param {THREE.Vector3} o.him           where he stands, planet space
   * @returns {number} which column has just lit, or -1
   */
  update(dt, { here, him, calm, light, camera, height, reach = 1.45 }) {
    const u = this.uniforms
    u.uTime.value += dt; u.uCalm.value = calm ? 0.15 : 1; u.uLight.value = light
    u.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360))
    u.uOn.value = calm ? 0 : 1
    this.blast = Math.max(0, this.blast - dt * 0.55)
    this.poolLava.uniforms.uHeat.value = 1.25 + this.blast * 0.9; this.poolLava.uniforms.uSpeed.value = 0.07 + this.blast * 0.5
    // which column he is by
    let best = -1, d = Infinity
    if (here) for (let i = 0; i < this.at.length; i++) { const q = this.at[i].distanceTo(him); if (q < d) { d = q; best = i } }
    const was = this.near
    this.dist = d; this.near = d < reach ? best : -1
    if (this.near >= 0) this.last = this.near
    if (!here) this.last = -1
    for (let i = 0; i < this.at.length; i++) {
      // lit while he is by it; the last one he passed keeps a low glow, so he knows which layer the island opens at
      const to = i === this.near ? 1 : i === this.last ? 0.42 : 0
      this.lit[i] += (to - this.lit[i]) * (1 - Math.exp(-dt * (to > this.lit[i] ? 2.6 : 0.7)))
    }
    // steam where the river meets the sea, and the odd spit of rock from the pool
    if (!calm && here) {
      if ((this._steamT -= dt) < 0) {
        this._steamT = 0.06 + Math.random() * 0.05
        const up = this.mouth.clone().normalize(), p = this.mouth.clone().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.36))
        this.steam.spawn(p, up.multiplyScalar(0.5 + Math.random() * 0.5).add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25)), ['#f1ece6', '#dcd6d2', '#ffffff'][Math.floor(Math.random() * 3)], 0.12 + Math.random() * 0.12, 1.8 + Math.random() * 1.2, -0.5, 0.5, 1.9)
      }
      if ((this._spitT -= dt) < 0) {
        this._spitT = 0.5 + Math.random() * 1.6
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R_IN * 0.8
        for (let i = 0; i < 3; i++) this.spray.spawn(V(Math.sin(a) * r, LAVA_Y + 0.05, Math.cos(a) * r), V((Math.random() - 0.5) * 0.9, 2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9), i ? '#ff7a1e' : '#ffd36a', 0.05 + Math.random() * 0.05, 0.7 + Math.random() * 0.5, 9.5, 0.2, -0.3)
      }
    }
    this.steam.update(dt, camera, height); this.spray.update(dt, camera, height)
    return this.near >= 0 && this.near !== was ? this.near : -1
  }

  /** How bright the light it throws is, 0 to about 2. */
  get glow() { return 1 + 0.12 * Math.sin(this.uniforms.uTime.value * 5.3) + 0.08 * Math.sin(this.uniforms.uTime.value * 11.7) + this.blast * 1.6 }
}
const _HOT = new THREE.Color('#6a2110')
