// Lava, alive: a crater with molten rock moving in it, one river of it running down to the sea, where it
// cools into a fan of new black rock under a cloud of steam; embers over the pool; and nine basalt columns
// down the slope, one for each role, each carved with its year. A column's cracks light as he comes by.
// Now and then it erupts. Where the river can be crossed, stepping stones that give under him (scene/LavaStones.js);
// and off the volcano's seaward side, a fall of it into the sea (scene/LavaFall.js).
//
// Built here, rock and all. Everything is in the planet's own space.
import * as THREE from 'three'
import { V, Kit, M, flatPaint, hash, clamp, lerp, sstep, stone, speckle, standing, Dots } from './lowpoly.js'
import { LavaStones } from './LavaStones.js'
import { LavaFall } from './LavaFall.js'

const ROCK = ['#3a3b42', '#45464d', '#303138', '#4d4c52', '#38363b']
const BASALT = ['#5b5d66', '#666870', '#4f515a', '#70717a', '#585660']   // the columns: a shade lighter, to stand out against the rock behind them
const R_IN = 1.08, R_CREST = 1.32, R_OUT = 1.85, LAVA_Y = 0.3                      // the crater: its pool, its rim, its foot; how high the lava stands
const WIDE = [0.86, 1.06]                                                         // the river, where it leaves the crater and where it reaches the shore
const CROSS = 0.92                                                                // how much of the river's length a crossing's stones cover
const FAN = 1.25                                                                  // the fan of new rock in the sea: its size
const FRESH = ['#1b1a1e', '#232227', '#17161a', '#2a282c']                        // rock that set this year

// ── Molten rock: bright and moving, with plates of dark crust adrift on it ───────────────────────────────
const LAVA_VERT = /* glsl */`
  attribute vec2 aFlow; attribute float aCool;
  varying vec2 vFlow; varying float vEdge, vCool;
  void main() { vFlow = aFlow; vEdge = uv.x; vCool = aCool; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
// the same, falling free: it sways, more the further it has fallen
const LAVA_SWAY_VERT = /* glsl */`
  attribute vec2 aFlow; attribute float aCool; attribute vec3 aSway;
  uniform float uTime, uCalm;
  varying vec2 vFlow; varying float vEdge, vCool;
  void main() {
    vFlow = aFlow; vEdge = uv.x; vCool = aCool;
    float t = uTime * uCalm;
    vec3 p = position + aSway * (sin(t * 5.3 + aFlow.y * 9.0) + 0.6 * sin(t * 8.9 + aFlow.y * 17.0 + 1.3));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const LAVA_FRAG = /* glsl */`
  uniform float uTime, uSpeed, uHeat, uCalm, uGrain, uCrust, uBubble;
  varying vec2 vFlow; varying float vEdge, vCool;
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
  // a cheap second skin over it, finer and a little faster, so the glow never sits still
  float veins(vec2 x) {
    vec2 n = floor(x), f = fract(x); float md = 8.0, sd = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), r = g + h2(n + g) - f; float d = dot(r, r);
      if (d < md) { sd = md; md = d; } else if (d < sd) sd = d;
    }
    return sqrt(sd) - sqrt(md);
  }
  void main() {
    float t = uTime * uCalm;
    float mid = 1.0 - abs(vEdge * 2.0 - 1.0);                       // 0 against the banks, 1 down the middle
    vec3 p = plates(vec2(vFlow.x, vFlow.y - t * uSpeed) * uGrain, t * 0.3);
    float v = veins(vec2(vFlow.x + 3.7, vFlow.y - t * uSpeed * 1.4) * uGrain * 2.1);
    // how much of it has crusted over: little down the middle, nearly all of it against the banks
    // (and it comes down in rafts, not evenly)
    float raft = sin((vFlow.y - t * uSpeed) * 1.9 + sin(vFlow.x * 2.3 + 1.0) * 1.4) * sin((vFlow.y - t * uSpeed) * 0.83 + 2.0);
    float level = clamp(uCrust * (1.0 + 1.1 * raft) + (1.0 - mid) * 0.5 + vCool, 0.0, 0.97);
    float margin = mix(0.19, 0.028, level);                          // the hotter, the wider the bright rock between the plates
    float crust = smoothstep(level + 0.05, level - 0.05, p.y) * smoothstep(margin - 0.03, margin + 0.03, p.x);
    // molten rock: deep orange, yellow where it runs fastest, bright veins in it
    float run = mid * (1.0 - vCool);
    vec3 molten = mix(vec3(1.0, 0.19, 0.01), vec3(1.0, 0.55, 0.09), clamp(run * 0.85 + 0.25 * (p.y - 0.5), 0.0, 1.0));
    molten = mix(molten, vec3(1.0, 0.86, 0.45), smoothstep(0.1, 0.0, v) * (0.25 + 0.45 * run));
    molten = mix(molten, vec3(0.95, 0.13, 0.0), clamp(vCool * 1.5, 0.0, 1.0));              // where it has cooled, the cracks glow red, not yellow
    molten *= uHeat * (0.9 + 0.1 * sin(t * 1.7 + p.y * 30.0)) * (1.0 - 0.5 * vCool);
    // a plate of crust: black, and red where it is thin, at its rim
    vec3 plate = vec3(0.04, 0.013, 0.012) + vec3(0.66, 0.1, 0.0) * smoothstep(margin + 0.17, margin, p.x) * 0.6;
    plate += vec3(0.07, 0.01, 0.0) * (0.5 + 0.5 * sin(t * 0.9 + p.y * 40.0));
    vec3 c = mix(molten, plate, crust);
    // the pool: gas comes up through it. A dome swells, bursts, and leaves a ring running outward
    if (uBubble > 0.5) {
      for (int i = 0; i < 5; i++) {
        float fi = float(i), ph = t / (2.3 + fi * 0.62) + fi * 0.37, k = fract(ph);
        vec2 at = (h2(vec2(fi * 3.1, floor(ph))) - 0.5) * 1.45;
        float d = length(vFlow - at), r = 0.05 + 0.17 * smoothstep(0.0, 0.8, k);
        float dome = smoothstep(r, r * 0.25, d) * step(k, 0.8) * k;
        float ring = smoothstep(0.04, 0.0, abs(d - (r + (k - 0.8) * 1.5))) * step(0.8, k) * (1.0 - (k - 0.8) * 5.0);
        c = mix(c, vec3(1.0, 0.8, 0.36) * uHeat, clamp(dome * 0.85 + ring * 0.8, 0.0, 1.0));
      }
    }
    // against its banks it has set hard
    float bank = smoothstep(0.0, 0.1, min(vEdge, 1.0 - vEdge));
    c = mix(vec3(0.03, 0.01, 0.009), c, bank);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

// The light the river throws on the ground beside it, and the scorched ground it runs in: two soft bands.
const BAND_VERT = /* glsl */`
  attribute float aAmount; attribute float aAlong;
  varying float vAmount, vAlong;
  void main() { vAmount = aAmount; vAlong = aAlong; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const BAND_FRAG = /* glsl */`
  uniform float uTime, uCalm, uGlow; uniform vec3 uColor;
  varying float vAmount, vAlong;
  void main() {
    float a = vAmount * vAmount * (1.0 + uGlow * 0.14 * sin(uTime * uCalm * 2.3 + vAlong * 1.7));
    gl_FragColor = mix(vec4(uColor, a), vec4(uColor * a, a), uGlow);     // light is added, soot is laid over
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
   * @param {THREE.Vector3[]} o.river               the river's course over the ground, from the crater's side to the shore
   * @param {THREE.Vector3} o.mouth                 the middle of the fan of rock it builds in the sea, on the water
   * @param {(dir: THREE.Vector3) => THREE.Vector3 | null} [o.seaAt]   the water's surface along a line from the planet's middle
   * @param {(dir: THREE.Vector3) => THREE.Vector3 | null} [o.landAt]  the island's ground along such a line
   * @param {number[]} [o.crossings]                how far along its course over the ground (0 to 1) slabs lie across it
   * @param {{at: THREE.Vector3, face: THREE.Vector3, year: string, tall: number}[]} o.marks   the columns, newest first
   * @param {{ rise: number, pool: number, fall: THREE.Vector3[] }} [o.volcano]   the crater is the mouth of a volcano (scene/Terrain.js
   *   builds the cone): how high above `crater` its pool stands, the pool's radius, and the way the rock runs down its side to the river
   * @param {THREE.Vector3[]} [o.spill]             the bed of its second way out: from the pool, down the seaward flank and out along
   *   the spur to its end, where it falls into the sea (scene/LavaFall.js)
   */
  constructor({ crater, river, mouth, seaAt = null, landAt = null, crossings = [], marks, volcano = null, spill = null }) {
    this.volcano = volcano
    this.group = new THREE.Group(); this.group.name = 'lava:works'
    this.uniforms = { uTime: { value: 0 }, uCalm: { value: 1 }, uLight: { value: 1 }, uScale: { value: 600 }, uLit: { value: new Float32Array(16) }, uOn: { value: 0 } }       // (the embers come up once the game is running: none in the loading screen's picture)
    this.lit = this.uniforms.uLit.value
    this.foot = crater.clone(); this.up = crater.clone().normalize()
    this.heat = 1; this.blast = 0; this.near = -1; this.last = -1; this.dist = Infinity
    this._steamT = 0; this._spitT = 0; this._fizzT = 0
    this._crater(crater, river[0])
    this._landAt = landAt
    this._river(river, mouth, crossings)
    this._fan(mouth, river[river.length - 1], seaAt)
    this._marks(marks)
    this.fall = null
    if (spill && spill.length > 3 && seaAt) {
      this.fall = new LavaFall({ path: spill, seaAt, lava: (...a) => this._lava(...a), band: (...a) => this._band(...a), wind: this.wind })
      this.group.add(this.fall.group)
    }
  }

  _lava(speed, heat, grain, crust, bubbles = false, sway = false) {
    return new THREE.ShaderMaterial({ name: sway ? 'lava-falling' : 'lava', uniforms: { uTime: this.uniforms.uTime, uCalm: this.uniforms.uCalm, uSpeed: { value: speed }, uHeat: { value: heat }, uGrain: { value: grain }, uCrust: { value: crust }, uBubble: { value: bubbles ? 1 : 0 } }, vertexShader: sway ? LAVA_SWAY_VERT : LAVA_VERT, fragmentShader: LAVA_FRAG, toneMapped: false, side: THREE.DoubleSide })
  }
  _band(color, glow) {
    const m = new THREE.ShaderMaterial({ name: glow ? 'lava-light' : 'lava-scorch', uniforms: { uTime: this.uniforms.uTime, uCalm: this.uniforms.uCalm, uGlow: { value: glow ? 1 : 0 }, uColor: { value: new THREE.Color(color) } }, vertexShader: BAND_VERT, fragmentShader: BAND_FRAG, toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: glow ? -3 : -2, polygonOffsetUnits: glow ? -3 : -2 })
    if (glow) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor }
    return m
  }

  // The crater: a ring of rock thrown up round the pool, broken down on the side the river leaves by.
  _crater(foot, toward) {
    const frame = this.frame = new THREE.Group(), vol = this.volcano
    standing(foot, toward).decompose(frame.position, frame.quaternion, frame.scale)
    if (vol) frame.position.addScaledVector(this.up, vol.rise - LAVA_Y)          // the pool is up in the mouth of the cone
    this.poolK = vol ? vol.pool / R_IN : 1
    this.group.add(frame)
    const k = new Kit(), SEG = vol ? 0 : 22, col = new THREE.Color()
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
    for (let i = 0; i < (vol ? 0 : 16); i++) {
      const a = (i + hash(i * 2.1) * 0.6) / 16 * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (off < 0.55) continue
      const s = 0.13 + hash(i * 4.3) * 0.13, r = R_CREST + (hash(i * 5.9) - 0.4) * 0.16
      k.add(stone(900 + i * 7, s * 1.2, s * 0.9, s, 0.22), M(Math.sin(a) * r, 0.6 + hash(i * 3.3) * 0.2, Math.cos(a) * r, 1, 1, 1, hash(i) * 0.6, a, hash(i * 9) * 0.6), ROCK[i % ROCK.length], speckle(i))
    }
    for (let i = 0; i < (vol ? 0 : 14); i++) {
      const a = hash(i * 6.1) * Math.PI * 2, s = 0.08 + hash(i * 8.3) * 0.14, r = R_OUT + 0.05 + hash(i * 2.7) * 0.42
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) continue
      k.add(stone(1200 + i * 5, s * 1.25, s * 0.8, s, 0.2), M(Math.sin(a) * r, s * 0.3 - 0.06, Math.cos(a) * r, 1, 1, 1, 0, a * 3, 0), ROCK[(i + 2) % ROCK.length], speckle(i * 3))
    }
    this.rim = vol ? null : k.mesh(flatPaint({ roughness: 0.92, side: THREE.DoubleSide }))
    if (this.rim) frame.add(this.rim)
    // the pool
    const pool = new THREE.CircleGeometry(R_IN + 0.05, 28).rotateX(-Math.PI / 2).translate(0, LAVA_Y, 0), pos = pool.attributes.position, flow = [], uv = pool.attributes.uv
    for (let i = 0; i < pos.count; i++) { flow.push(pos.getX(i), -pos.getZ(i)); uv.setXY(i, i ? 0.07 : 0.5, 0) }   // it creeps toward the side the river leaves by; its skin is thickest at the rim
    pool.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); pool.setAttribute('aCool', new THREE.Float32BufferAttribute(new Float32Array(pos.count), 1))
    this.poolLava = this._lava(0.07, 1.25, 2.6, 0.2, true)
    this.pool = new THREE.Mesh(pool, this.poolLava)
    this.pool.scale.set(this.poolK, 1, this.poolK)
    frame.add(this.pool)
    // embers, rising off it
    const N = 90, seed = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) seed.set([hash(i * 1.3) * 6.283, hash(i * 2.9), hash(i * 5.3), hash(i * 7.7)], i * 4)
    const eg = new THREE.BufferGeometry()
    eg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); eg.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4))
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({ name: 'embers', uniforms: this.uniforms, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    this.embers.frustumCulled = false; this.embers.raycast = () => {}
    this.embers.scale.set(this.poolK, 1, this.poolK)
    frame.add(this.embers)
    // what an eruption throws: in the crater's own space, falling back toward the middle of the planet
    this.spray = new Dots(260, V(0, -foot.length(), 0))
    frame.add(this.spray.points)
    this.glowAt = V(0, LAVA_Y + 0.9, 0)
  }

  // The river: molten rock with a body to it, a little proud of the ground, in a bed it has scorched, lighting the
  // ground on both sides; stones along its banks; and stepping stones across it where he can cross (scene/LavaStones.js).
  _river(course, mouth, crossings) {
    const frame = this.frame
    frame.updateMatrix()
    const start = V(0, LAVA_Y, R_CREST - 0.12).applyMatrix4(frame.matrix), lip = V(0, LAVA_Y - 0.02, R_OUT * 0.9).applyMatrix4(frame.matrix)
    // from the lip of the crater, down its side, along the ground, and out over the fan to its middle
    const pts = this.volcano ? this.volcano.fall.map(p => p.clone()) : [start, lip], pre = pts.length
    for (const p of course) pts.push(p.clone().addScaledVector(p.clone().normalize(), 0.045))
    const shore = pts[pts.length - 1], up = mouth.clone().normalize()
    pts.push(mouth.clone().lerp(shore, 0.62).addScaledVector(up, 0.03), mouth.clone().lerp(shore, 0.2).addScaledVector(up, 0.14 * FAN))
    const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), total = line.getLength(), N = Math.max(24, Math.round(total / 0.18))
    // how far along it the ground part runs: from the crater's foot to the shore
    const sLand = [0, 0]
    { const cut = new THREE.CatmullRomCurve3(pts.slice(0, pre), false, 'centripetal').getLength(); sLand[0] = cut + 0.25; sLand[1] = total - new THREE.CatmullRomCurve3(pts.slice(-3), false, 'centripetal').getLength() }
    const mids = []
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = line.getPointAt(t), tan = line.getTangentAt(t), u = p.clone().normalize(), side = V().crossVectors(tan, u).normalize(), s = t * total
      const land = clamp((s - sLand[0]) / (sLand[1] - sLand[0]), 0, 1), out = clamp((s - sLand[1]) / (total - sLand[1]), 0, 1)        // over the ground 0..1, then over the fan 0..1
      const w = lerp(WIDE[0], WIDE[1], land) * (1 + 0.13 * Math.sin(s * 1.9)) * sstep(0, 0.07, t + 0.03) * (1 - 0.5 * sstep(0.2, 1, out))
      mids.push({ p, side, up: u, w, t, s, land, out, tan })
    }
    this.course = mids
    this.crossings = crossings.map(c => sLand[0] + c * (sLand[1] - sLand[0]))
    const toSlabs = (s) => Math.min(...this.crossings.map(c => Math.abs(s - c)), 9)
    // a point beside the river, `d` to its side, set on the island's own ground where there is ground under it
    const beside = (m, d, lift) => {
      const q = m.p.clone().addScaledVector(m.side, d), k = m.out > 0 ? 0 : sstep(0, 0.07, m.land)
      const g = k > 0 && this._landAt ? this._landAt(q.clone().normalize()) : null
      const flat = q.clone().addScaledVector(m.up, lift - 0.045 * k)
      return g ? flat.lerp(g.addScaledVector(m.up, lift), k) : flat
    }
    // the molten rock: five across, highest down its middle (and lower where the slabs lie over it)
    const ACROSS = [[-1, 0.05, 0], [-0.62, 0.086, 0.2], [0, 0.1, 0.5], [0.62, 0.086, 0.8], [1, 0.05, 1]]
    const P = [], uvs = [], flow = [], cool = [], idx = [], C = ACROSS.length
    mids.forEach((m, i) => {
      const low = lerp(0.3, 1, sstep(CROSS / 2 - 0.1, CROSS / 2 + 0.35, toSlabs(m.s)))
      for (const [k, lift, u] of ACROSS) {
        const q = beside(m, k * m.w / 2, 0.05 + (lift - 0.05) * low * (1 - 0.5 * m.out))
        P.push(q.x, q.y, q.z); uvs.push(u, 0); flow.push(u * m.w, m.s); cool.push(0.72 * sstep(0.05, 0.9, m.out))
      }
      if (i < N) for (let c = 0; c < C - 1; c++) { const a = i * C + c; idx.push(a, a + 1, a + C, a + 1, a + C + 1, a + C) }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setAttribute('aCool', new THREE.Float32BufferAttribute(cool, 1)); g.setIndex(idx)
    this.riverLava = this._lava(0.36, 1.12, 3.4, 0.16)
    this.river = new THREE.Mesh(g, this.riverLava); this.river.frustumCulled = false; this.river.raycast = () => {}
    this.group.add(this.river)
    // the bed it has scorched, and the light it throws: bands on the ground either side, fading away from it
    const band = (reach, strong, lift) => {
      const B = [], amount = [], along = [], ix = []
      const rows = mids.filter(m => m.s > sLand[0] - 0.2 && m.out < 0.02)
      rows.forEach((m, i) => {
        const fade = sstep(0, 0.12, m.land + 0.04) * sstep(0, 0.1, 1.02 - m.land)
        // on the inside of a bend the far edge would cross itself: lean it on the rows either side
        const side = V()
        for (let n = -7; n <= 7; n++) side.add(rows[clamp(i + n, 0, rows.length - 1)].side)
        side.addScaledVector(m.up, -side.dot(m.up)).normalize()
        const wide = { p: m.p, side, up: m.up, land: m.land, out: m.out }
        for (const [k, far, a] of [[-1, 1, 0], [-1, 0.45, 0.6], [-0.9, 0, 1], [0.9, 0, 1], [1, 0.45, 0.6], [1, 1, 0]]) {
          const q = far ? beside(wide, k * (m.w / 2 + reach * far), lift + far * 0.012) : beside(m, k * m.w / 2, lift)
          B.push(q.x, q.y, q.z); amount.push(a * strong * fade); along.push(m.s)
        }
        if (i < rows.length - 1) for (const c of [0, 1, 3, 4]) { const a = i * 6 + c; ix.push(a, a + 1, a + 6, a + 1, a + 7, a + 6) }
      })
      const bg = new THREE.BufferGeometry()
      bg.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); bg.setAttribute('aAmount', new THREE.Float32BufferAttribute(amount, 1)); bg.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1)); bg.setIndex(ix)
      return bg
    }
    this.scorch = new THREE.Mesh(band(0.34, 0.95, 0.026), this._band('#170807', false))
    this.light = new THREE.Mesh(band(0.9, 0.66, 0.034), this._band('#ff5a14', true))
    for (const o of [this.scorch, this.light]) { o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = o === this.light ? 3 : 2; this.group.add(o) }
    // where he can cross: stepping stones, the tops of basalt columns broken off short, each of which gives under him
    // (stone, and plainly so: flat slabs read as wooden planks, which would burn)
    const k = new Kit(), col = new THREE.Color()
    this.bridgeAt = null
    const onSlabs = (s) => toSlabs(s) < CROSS / 2 + 0.12
    const places = this.crossings.map((sc, n) => {
      const m = mids.reduce((a, b) => (Math.abs(b.s - sc) < Math.abs(a.s - sc) ? b : a))
      if (n === Math.floor(this.crossings.length / 2)) this.bridgeAt = m.p.clone()
      return { at: m.p.clone(), side: m.side.clone(), wide: m.w }
    })
    // how far a point is from the flow's edge (under 0: in it), by the nearest stretch of its course over the ground
    const edge = (p) => {
      let best = null, d = Infinity
      for (const m of mids) { if (m.out > 0) continue; const q = m.p.distanceToSquared(p); if (q < d) { d = q; best = m } }
      return best ? Math.abs(_e.subVectors(p, best.p).dot(best.side)) - best.w / 2 : 9
    }
    this.stones = new LavaStones({ crossings: places, landAt: this._landAt, uniforms: this.uniforms, edge })
    this.group.add(this.stones.group)
    // its banks: lumps of cooled rock, the nearer the flow the more they are baked
    mids.forEach((m, i) => {
      if (m.land <= 0.02 || m.land >= 0.995 || onSlabs(m.s)) return
      for (const s of [-1, 1]) {
        if (hash(i * 3.1 + s) > 0.7) continue
        const r = 0.075 + hash(i * 5.7 + s) * 0.085, d = m.w / 2 + r * (0.25 + hash(i * 2.3 + s) * 0.75)
        const at = m.p.clone().addScaledVector(m.side, s * d).addScaledVector(m.up, -0.07 + r * 0.25)
        col.set(ROCK[(i + (s > 0 ? 2 : 0)) % ROCK.length]).lerp(_HOT, 0.25 + 0.3 * hash(i * 9.1 + s))
        k.add(stone(3000 + i * 11 + s, r * 1.3, r * 0.85, r, 0.24), standing(at, null, hash(i * 4.9 + s) * 6.283), '#' + col.getHexString(), speckle(i + s * 50))
      }
    })
    this.banks = k.mesh(flatPaint({ roughness: 0.92 }))
    this.group.add(this.banks)
    // what stops him wading it: markers down its middle, none where the slabs lie
    this.dams = []
    const dam = (s) => { const o = new THREE.Object3D(); o.position.copy(line.getPointAt(clamp(s / total, 0, 1))); this.group.add(o); this.dams.push(o) }
    const stops = [sLand[0] - 0.3, ...this.crossings.flatMap(c => [c - CROSS / 2 - 0.42, c + CROSS / 2 + 0.42]), sLand[1] + 0.1]
    for (let n = 0; n < stops.length; n += 2) {
      const a = stops[n], b = stops[n + 1], steps = Math.max(1, Math.ceil((b - a) / 0.4))
      for (let i = 0; i <= steps; i++) dam(lerp(a, b, i / steps))
    }
  }

  // Where it ends: a fan of new rock built out into the sea, black, still glowing in its cracks; the water round
  // it lit from below and fizzing; and steam, a tall cloud of it leaning away on the wind.
  _fan(mouth, shore, seaAt) {
    const up = mouth.clone().normalize(), land = shore.clone().sub(mouth); land.addScaledVector(up, -land.dot(up)).normalize()
    const across = V().crossVectors(up, land).normalize()
    const sea = (x, z) => {                                                       // a point on the water, `x` across and `z` out to sea from the fan's middle
      const p = mouth.clone().addScaledVector(across, x).addScaledVector(land, -z)
      return (seaAt && seaAt(p.clone().normalize())) || p.setLength(mouth.length())
    }
    // its outline: short toward the shore, long out to sea, in three lobes
    const SEG = 26, RINGS = [[0, 0.15, 0.1], [0.34, 0.125, 0.34], [0.68, 0.075, 0.52], [0.9, 0.03, 0.6], [1, -0.05, 0.63]]     // how far out, how high over the water, how cold
    const reach = (a) => FAN * (0.92 + 0.3 * Math.max(0, Math.cos(a)) - 0.2 * Math.max(0, -Math.cos(a))) * (1 + 0.12 * Math.sin(a * 3 + 0.6) + 0.06 * Math.sin(a * 7 + 2.1))
    const P = [], uvs = [], flow = [], cool = [], idx = []
    this.fanRim = []
    for (let s = 0; s < SEG; s++) {
      const a = s / SEG * Math.PI * 2, R = reach(a)
      RINGS.forEach(([f, h, cold], r) => {
        const x = Math.sin(a) * R * f, z = Math.cos(a) * R * f, q = sea(x, z).addScaledVector(up, h * FAN + (r && r < 4 ? (hash(s * 5.3 + r * 2.9) - 0.5) * 0.035 : 0))
        P.push(q.x, q.y, q.z); uvs.push(r === 4 ? 0 : r === 3 ? 0.16 : 0.5, 0); flow.push(x, -z); cool.push(cold + (hash(s * 3.7 + r) - 0.5) * 0.1)
        if (r === 3) this.fanRim.push(sea(x * 1.12, z * 1.12))
      })
      const n = RINGS.length, A = s * n, B = ((s + 1) % SEG) * n
      for (let r = 0; r < n - 1; r++) idx.push(A + r, B + r, A + r + 1, B + r, B + r + 1, A + r + 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setAttribute('aCool', new THREE.Float32BufferAttribute(cool, 1)); g.setIndex(idx)
    this.fanLava = this._lava(0.035, 1.05, 2.9, 0.34)
    this.fan = new THREE.Mesh(g, this.fanLava); this.fan.frustumCulled = false; this.fan.raycast = () => {}
    this.group.add(this.fan)
    // pillows of rock where it meets the water, half sunk
    const k = new Kit()
    for (let i = 0; i < 22; i++) {
      const a = (i + hash(i * 2.3) * 0.7) / 22 * Math.PI * 2
      if (Math.cos(a) < -0.72) continue                                           // (not where the river comes in)
      const R = reach(a) * (0.9 + hash(i * 4.1) * 0.22), s = 0.1 + hash(i * 6.7) * 0.13
      k.add(stone(7000 + i * 9, s * 1.35, s * 0.7, s, 0.16), standing(sea(Math.sin(a) * R, Math.cos(a) * R).addScaledVector(up, s * 0.12 - 0.03), null, hash(i * 8.9) * 6.283), FRESH[i % FRESH.length], speckle(i * 5, 0.05))
    }
    this.pillows = k.mesh(flatPaint({ roughness: 0.7 }))
    this.group.add(this.pillows)
    // the water round it, lit from below
    const W = [], amount = [], along = [], ix = [], ROUND = 30
    for (let s = 0; s < ROUND; s++) {
      const a = s / ROUND * Math.PI * 2, R = reach(a)
      ;[[0.5, 0], [1.02, 1], [1.02 + 1.0 / R, 0]].forEach(([f, am]) => {
        const q = sea(Math.sin(a) * R * f, Math.cos(a) * R * f).addScaledVector(up, 0.018)
        W.push(q.x, q.y, q.z); amount.push(am * 0.74 * (0.75 + 0.25 * Math.max(0, Math.cos(a)))); along.push(a * 2)
      })
      const A = s * 3, B = ((s + 1) % ROUND) * 3
      for (const r of [0, 1]) ix.push(A + r, B + r, A + r + 1, B + r, B + r + 1, A + r + 1)
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); wg.setAttribute('aAmount', new THREE.Float32BufferAttribute(amount, 1)); wg.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1)); wg.setIndex(ix)
    this.seaLight = new THREE.Mesh(wg, this._band('#ff7424', false)); this.seaLight.frustumCulled = false; this.seaLight.raycast = () => {}; this.seaLight.renderOrder = 3
    this.group.add(this.seaLight)
    // steam off it, and the water fizzing at its edge
    this.mouth = mouth.clone(); this.mouthUp = up; this.wind = across.clone().multiplyScalar(0.55).addScaledVector(land, -0.25)
    this.steam = new Dots(260, V(0, 0, 0), 0.4, 0.05)
    this.fizz = new Dots(70, V(0, 0, 0), 0.8)
    this.group.add(this.steam.points, this.fizz.points)
    this.fanAt = mouth.clone(); this.fanR = FAN * 1.02
    this.fanPost = new THREE.Object3D(); this.fanPost.position.copy(mouth); this.group.add(this.fanPost)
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
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R_IN * 0.7 * this.poolK, out = 0.5 + Math.random() * 2.6, big = Math.random() < 0.22
      s.spawn(V(Math.sin(a) * r, LAVA_Y + 0.1, Math.cos(a) * r), V(Math.sin(a) * out, 5 + Math.random() * 6.5, Math.cos(a) * out),
        ['#ffd36a', '#ff9a2e', '#ff5a14', '#ffe9a8'][i % 4], big ? 0.2 + Math.random() * 0.14 : 0.06 + Math.random() * 0.08, 1.6 + Math.random() * 1.5, 9.5, 0.25, big ? -0.5 : -0.2)
    }
  }

  /**
   * @param {object} o
   * @param {boolean} o.here                he is on Lava
   * @param {boolean} [o.near]              he is on it or on the sea beside it: the fall is seen best from the water
   * @param {{ at: THREE.Vector3, w: number }[]} [o.feet]   each foot that is down (planet space) and its weight: for the stepping stones
   * @param {THREE.Vector3} o.him           where he stands, planet space
   * @returns {number} which column has just lit, or -1
   */
  update(dt, { here, him, calm, light, camera, height, reach = 1.45, feet = [], near = here }) {
    const u = this.uniforms
    u.uTime.value += dt; u.uCalm.value = calm ? 0.15 : 1; u.uLight.value = light
    u.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360))
    u.uOn.value = calm ? 0 : Math.min(1, u.uOn.value + dt * 0.7)
    this.blast = Math.max(0, this.blast - dt * 0.55)
    this.poolLava.uniforms.uHeat.value = 1.25 + this.blast * 0.9; this.poolLava.uniforms.uSpeed.value = 0.07 + this.blast * 0.5
    // which column he is by
    let best = -1, d = Infinity
    if (here) for (let i = 0; i < this.at.length; i++) { const q = this.at[i].distanceTo(him); if (q < d) { d = q; best = i } }
    const was = this.near
    this.dist = d; this.near = d < reach ? best : -1; this.best = best
    if (this.near >= 0) this.last = this.near
    if (!here) this.last = -1
    for (let i = 0; i < this.at.length; i++) {
      // lit while he is by it; the last one he passed keeps a low glow, so he knows which layer the island opens at
      const to = i === this.near ? 1 : i === this.last ? 0.42 : 0
      this.lit[i] += (to - this.lit[i]) * (1 - Math.exp(-dt * (to > this.lit[i] ? 2.6 : 0.7)))
    }
    // steam off the fan, a tall cloud leaning on the wind; the water fizzing at its edge; the odd spit of rock from the pool
    if (!calm && here) {
      if ((this._steamT -= dt) < 0) {
        this._steamT = 0.035 + Math.random() * 0.035
        const from = this.fanRim[Math.floor(Math.random() * this.fanRim.length)].clone().lerp(this.mouth, 0.15 + Math.random() * 0.75)
        const v = this.mouthUp.clone().multiplyScalar(0.55 + Math.random() * 0.6).addScaledVector(this.wind, 0.5 + Math.random() * 0.6).add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.2))
        this.steam.spawn(from, v, ['#f4efe9', '#e2dcd7', '#ffffff', '#ffe2cc'][Math.floor(Math.random() * 4)], 0.2 + Math.random() * 0.2, 2.8 + Math.random() * 2.0, 0, 0.3, 2.4)
      }
      if ((this._fizzT -= dt) < 0) {
        this._fizzT = 0.05 + Math.random() * 0.07
        const at = this.fanRim[Math.floor(Math.random() * this.fanRim.length)].clone().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.16))
        this.fizz.spawn(at, this.mouthUp.clone().multiplyScalar(0.12 + Math.random() * 0.2), Math.random() < 0.3 ? '#ffd9b0' : '#ffffff', 0.03 + Math.random() * 0.035, 0.35 + Math.random() * 0.4, 0, 0, 0.8)
      }
      if ((this._spitT -= dt) < 0) {
        this._spitT = 0.5 + Math.random() * 1.6
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R_IN * 0.8 * this.poolK
        for (let i = 0; i < 3; i++) this.spray.spawn(V(Math.sin(a) * r, LAVA_Y + 0.05, Math.cos(a) * r), V((Math.random() - 0.5) * 0.9, 2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9), i ? '#ff7a1e' : '#ffd36a', 0.05 + Math.random() * 0.05, 0.7 + Math.random() * 0.5, 9.5, 0.2, -0.3)
      }
    }
    this.steam.update(dt, camera, height); this.fizz.update(dt, camera, height); this.spray.update(dt, camera, height)
    this.stones?.update(dt, { feet: here ? feet : [], calm, camera, height })
    this.fall?.update(dt, { on: near, calm, camera, height })
    return this.near >= 0 && this.near !== was ? this.near : -1
  }

  /** How bright the light it throws is, 0 to about 2. */
  get glow() { return 1 + 0.12 * Math.sin(this.uniforms.uTime.value * 5.3) + 0.08 * Math.sin(this.uniforms.uTime.value * 11.7) + this.blast * 1.6 }
}
const _HOT = new THREE.Color('#6a2110'), _e = new THREE.Vector3()
