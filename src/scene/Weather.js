import * as THREE from 'three'
import { SHEET, weatherSheet } from './weatherSheet.js'

// The weather: every island has its own, all round him while he stands on it. Real things in the 3D
// world, so they pass behind the props and in front of them, small far off and big and soft near the lens.
//
//   Meadow    dandelion seeds, leaves, fireflies and a few butterflies on a light breeze
//   Lava      embers going up, ash and scraps still burning coming down
//   Desert    sand running on the wind in ribbons, low and fast
//   Arctic    snow: powder, soft flakes and crystals (Hui Sin's stage has some of its own: Snowfall.js)
//   Mountain  a wind across the peak: pale ribbons of it, thin cloud drifting past, fine snow blown into streaks (it had cherry petals
//             until 30 Dec 2026: Eric asked why, on an island with no tree)
//   Ship      a light sea squall: thin rain, and spray off the bow
//
// One draw call each and one shader between them: a card per thing, placed, turned and lit in the vertex
// shader, so nothing is updated one by one on the CPU. What has a shape is a picture off one painted sheet
// (weatherSheet.js); lights, powder and streaks are drawn here. They live in a box in the space of whatever
// this is added to (y up) and wrap round it, so there is no start or end to any of it.

const VERT = /* glsl */ `
  attribute vec3 aSeed;        // where in the box (0..1 each way)
  attribute vec4 aKind;        // x: size in world units, y: fall speed (below 0 it rises), z: what it is (below), w: a random 0..1
  attribute vec4 aHow;         // x: how far it wanders, y: how much of the wind it takes, z: how low it keeps (1: anywhere), w: its picture on the sheet
  attribute vec4 aTint;        // its colour and how solid it is
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPx;           // pixels per world unit at distance 1
  uniform vec3  uBox;          // the box: width, height, depth
  uniform float uFloor;        // the bottom of the box
  uniform vec2  uWind;         // how far the wind has carried them so far (x, z)
  uniform vec2  uGust;         // and how fast it blows right now
  varying vec4  vTint;
  varying vec2  vUv;
  varying float vKind;
  varying float vCell;
  varying float vGlint;
  varying float vSoft;         // out of focus, close to the lens

  mat2 turn(float t) { float c = cos(t), s = sin(t); return mat2(c, s, -s, c); }
  bool is(float k) { return abs(aKind.z - k) < 0.5; }

  void main() {
    float r = aKind.w, r2 = fract(r * 57.31), r3 = fract(r * 911.7);
    float fall = fract(aSeed.y + uTime * aKind.y / uBox.y);
    vec3 p = vec3((aSeed.x - 0.5) * uBox.x, uFloor + pow(1.0 - fall, aHow.z) * uBox.y, (aSeed.z - 0.5) * uBox.z);
    // each one wanders on its own slow path
    p.x += sin(uTime * (0.35 + r * 0.5) + r * 40.0) * aHow.x + uTime * 0.05;
    p.z += cos(uTime * (0.28 + r * 0.4) + r * 23.0) * aHow.x * 0.8;
    float swing = uTime * (1.1 + r2 * 0.9) + r3 * 6.28;                    // a leaf comes down from side to side
    if (is(TUMBLE)) { p.x += cos(swing) * 0.22; p.y += abs(sin(swing)) * 0.10; }
    if (is(BUTTERFLY)) p.y += sin(uTime * (1.3 + r2) + r * 30.0) * 0.35 + sin(uTime * 3.7 + r * 9.0) * 0.08;
    // the wind takes the light ones further than the heavy ones
    float takes = aHow.y + r * 0.2;
    if (is(BUTTERFLY)) takes = 0.0;
    p.xz += uWind * takes;
    vec2 side = vec2(fract(p.x / uBox.x + 0.5), fract(p.z / uBox.z + 0.5));
    p.xz = (side - 0.5) * uBox.xz;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    float unit = max(dist, 0.05) / uPx;                                     // how big a pixel is, out there
    float size = max(aKind.x, unit * 1.3), tiny = clamp(aKind.x / (unit * 1.3), 0.3, 1.0);     // one too small to draw fades rather than flickering
    vec2 c = position.xy;
    vUv = c + 0.5;
    vec3 way = mat3(modelViewMatrix) * vec3(uGust.x * takes, -aKind.y, uGust.y * takes);       // which way it is going, as the camera sees it
    way = normalize(way + vec3(0.0001, 0.0, 0.0));
    vec2 across = normalize(vec2(-way.y, way.x) + vec2(0.0001, 0.0));
    float light = 1.0;
    vGlint = 0.0;

    if (is(STREAK)) {                                                       // lies along the way it goes, and so in true perspective
      mv.xyz += way * c.y * size;
      mv.xy += across * c.x * max(size * 0.035, unit * 1.5);
    } else if (is(RIBBON)) {
      mv.xyz += way * c.x * size;
      mv.xy += across * (c.y * 0.20 + 0.035 * sin(uTime * 2.2 + r * 40.0 + c.x * 4.0)) * size;      // long and low, and it ripples
    } else if (is(EMBER)) {                                                 // drawn out a little by its own speed
      mv.xyz += way * c.y * size;
      mv.xy += across * c.x * size * 0.72;
    } else if (is(TUMBLE) || is(CRYSTAL)) {
      // a flat thing turning in the air: spun in its own plane, tipped over, and turned to the camera any way it likes
      float spin = uTime * (0.35 + r * 0.6) * (r2 > 0.5 ? 1.0 : -1.0) + r3 * 6.28;
      float tip = is(CRYSTAL) ? 0.75 * sin(uTime * (0.5 + r) + r * 60.0) : swing * 0.9 + 0.55 * sin(swing);
      float lie = is(CRYSTAL) ? r * 6.28 : r2 * 6.28 + 0.5 * sin(swing * 0.7);
      c = turn(is(CRYSTAL) ? spin * 0.5 : spin) * c;
      vec3 q = vec3(c.x, c.y * cos(tip), c.y * sin(tip));
      vec3 n = vec3(0.0, -sin(tip), cos(tip));
      q.xy = turn(lie) * q.xy; n.xy = turn(lie) * n.xy;
      mv.xyz += q * size;
      light = is(CRYSTAL) ? 1.0 : (0.70 + 0.38 * abs(n.y)) * (n.z > 0.0 ? 1.0 : 0.84);        // light from over his head, and duller underneath
      vGlint = pow(max(0.0, sin(uTime * (0.9 + r * 1.3) + r * 90.0)), 14.0);                   // now and then a crystal catches it
    } else if (is(SEED)) {                                                  // hangs under its parasol, blown over a little, swaying
      c.x *= r2 > 0.5 ? 1.0 : -1.0;
      c.y += 0.1;
      mv.xy += turn(-clamp(way.x, -1.0, 1.0) * 0.38 + 0.24 * sin(uTime * (0.8 + r * 0.7) + r * 50.0)) * c * size;
    } else if (is(BUTTERFLY)) {
      float beat = sin(uTime * (13.0 + r * 5.0) + r * 20.0), glide = smoothstep(0.55, 0.9, sin(uTime * 0.7 + r * 33.0));
      float open = mix(0.18 + 0.82 * abs(beat), 0.92, glide);               // it flaps, and glides
      float lean = -cos(uTime * (0.35 + r * 0.5) + r * 40.0) * 0.75;        // into the way it is flying
      c.x *= open; c.y *= 0.86;
      mv.xy += turn(lean + (r3 - 0.5) * 0.5) * c * size;
      light = 0.72 + 0.32 * open;
    } else if (is(SPRAY)) {
      mv.xy += turn(r * 6.28) * c * size * (0.7 + 0.6 * fall);
    } else {
      mv.xy += c * size;
    }
    gl_Position = projectionMatrix * mv;

    // in softly at one end, out softly at the other; gone before one fills the lens
    float edge = smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.9, 1.0, fall));
    vec2 rim = smoothstep(vec2(0.0), vec2(0.05), side) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - side);
    float near = smoothstep(0.3 + aKind.x * 0.8, 1.1 + aKind.x * 2.2, dist);
    vSoft = 2.6 * (1.0 - smoothstep(1.2, 3.6, dist));
    vTint = vec4(aTint.rgb * light, aTint.a * uOpacity * edge * rim.x * rim.y * near * tiny * (0.62 + r * 0.38));
    vKind = aKind.z; vCell = aHow.w;
    float up = pow(1.0 - fall, aHow.z);
    if (is(EMBER)) {                                                        // embers cool as they climb: yellow, orange, a dull red
      vTint.rgb *= mix(vec3(1.0), vec3(0.95, 0.42, 0.25), smoothstep(0.1, 0.9, up));
      vTint.a *= (1.0 - up * 0.35) * (0.72 + 0.28 * sin(uTime * (7.0 + r * 9.0) + r * 60.0));
    }
    if (is(TUMBLE) && aHow.w > ASH0 - 0.5 && aHow.w < ASH0 + 1.5) vTint.rgb *= mix(vec3(1.45, 0.86, 0.62), vec3(1.0), smoothstep(0.1, 0.55, up));     // the lava lights the ash from under
    if (is(TUMBLE) && (aHow.w > BURN - 0.5 || abs(aHow.w - BURN2) < 0.5)) vTint.rgb = vec3(1.0 + 0.3 * sin(uTime * (3.0 + r * 5.0) + r * 60.0));
    if (is(FIREFLY)) vGlint = smoothstep(0.1, 0.9, sin(uTime * (0.55 + r * 0.7) + r * 70.0));
  }
`

const FRAG = /* glsl */ `
  uniform sampler2D uSheet;
  varying vec4  vTint;
  varying vec2  vUv;
  varying float vKind;
  varying float vCell;
  varying float vGlint;
  varying float vSoft;
  uniform float uTime;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec2 uv = vUv - 0.5;
    float d = length(uv), a;
    vec3 col = vTint.rgb;
    if (abs(vKind - RIBBON) < 0.5) {
      // sand lifted off the dune: threads of it drawn out by the wind and running through, each grain its own.
      // vCell is this one's own number, so no two are alike
      vec2 q = vec2(vUv.x * 3.2 - uTime * 0.9, vUv.y * 9.0) + vCell * 17.0;
      float threads = smoothstep(0.42, 0.85, noise(q) * 0.6 + noise(q * vec2(2.3, 2.6) + 7.0) * 0.4);
      float grains = smoothstep(0.35, 0.95, noise(vec2(vUv.x * 120.0 - uTime * 26.0, vUv.y * 46.0) + vCell * 31.0));
      a = (threads * (0.35 + 0.9 * grains) + 0.10 * noise(q * 0.7)) * pow(max(0.0, sin(3.1416 * vUv.x)), 1.4) * pow(max(0.0, 1.0 - 4.0 * uv.y * uv.y), 1.6);
      a = min(a, 1.0);
    } else if (vKind > BREATH + 0.5) {
      // a picture off the sheet
      vec2 at = clamp(vec2(vUv.x, 1.0 - vUv.y), 0.012, 0.988);
      vec4 s = texture2D(uSheet, (vec2(mod(vCell, 4.0), floor(vCell / 4.0 + 0.01)) + at) / 4.0, vSoft - 0.6);
      col *= s.rgb;
      a = s.a;
      if (abs(vKind - CRYSTAL) < 0.5) { a = min(1.0, a * (0.9 + vGlint)); col += vGlint * 0.25; }
    } else if (vKind < SOFT + 0.5) {
      // powder and soft flakes: a bright heart and a soft rim (the soft ones softer)
      a = smoothstep(0.5, mix(0.18, 0.02, step(0.5, vKind)), d);
      a *= mix(1.0, 0.8, step(0.5, vKind));
    } else if (vKind < STREAK + 0.5) {
      // rain, or a grain on the wind: a bright head and a fading tail
      a = smoothstep(0.5, 0.1, abs(uv.x)) * smoothstep(0.0, 0.75, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
    } else if (vKind < EMBER + 0.5) {
      // an ember: a hot heart in its own glow, the heart toward the front
      float heart = smoothstep(0.17, 0.05, length(uv - vec2(0.0, 0.06))), halo = pow(max(0.0, 1.0 - d * 2.0), 2.4);
      a = clamp(heart + halo * 0.5, 0.0, 1.0);
      col = mix(col, min(col * 1.5 + 0.2, vec3(1.0)), heart);
    } else if (vKind < FIREFLY + 0.5) {
      // a firefly: a small light that comes up and goes out again
      float heart = smoothstep(0.11, 0.03, d), halo = pow(max(0.0, 1.0 - d * 2.0), 2.6);
      a = clamp(heart + halo * 0.6, 0.0, 1.0) * vGlint;
      col = mix(col, vec3(1.0, 1.0, 0.86), heart * 0.85);
    } else {
      // a breath of dust
      a = pow(max(0.0, 1.0 - d * 2.0), 1.6);
    }
    a *= vTint.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
  }
`

const KINDS = { POWDER: 0, SOFT: 1, STREAK: 2, EMBER: 3, FIREFLY: 4, BREATH: 5, SEED: 6, TUMBLE: 7, CRYSTAL: 8, RIBBON: 9, BUTTERFLY: 10, SPRAY: 11 }
const { POWDER, SOFT, STREAK, EMBER, FIREFLY, BREATH, SEED, TUMBLE, CRYSTAL, RIBBON, BUTTERFLY, SPRAY } = KINDS
const DEFINES = Object.fromEntries(Object.entries({ ...KINDS, ASH0: SHEET.ash, BURN: SHEET.burning, BURN2: SHEET.burning2 }).map(([k, v]) => [k, v.toFixed(1)]))

// What falls (or flies) where. `share`: how much of the whole; `size`, `fall`: least and most; `wander`,
// `wind`, `low` as in the shader; `tint`: one of these colours (over the picture, if it has one); `solid`:
// how opaque; `pic`: one of these pictures off the sheet.
const S = SHEET
const SNOW = [
  { share: 0.52, shape: POWDER,  size: [0.03, 0.06], fall: [0.75, 1.25], wander: 0.18, wind: 1.15, tint: ['#ffffff'] },
  { share: 0.36, shape: SOFT,    size: [0.07, 0.14], fall: [0.55, 0.95], wander: 0.34, wind: 0.93, tint: ['#ffffff'] },
  { share: 0.12, shape: CRYSTAL, size: [0.19, 0.38], fall: [0.38, 0.63], wander: 0.50, wind: 0.71, tint: ['#ffffff', '#eaf5ff'], pic: [S.crystal, S.crystal2, S.crystal3] },
]
export const WEATHER = {
  meadow_island: {
    count: 450, box: [26, 11, 26], floor: -2.8, breeze: { steady: 0.45, gusts: 0.8 },
    kinds: [
      { share: 0.14, shape: SEED,      size: [0.42, 0.78], fall: [0.08, 0.22],  wander: 0.55, wind: 0.90, tint: ['#ffffff', '#f6f8ee'], pic: [S.seed, S.seed2] },
      { share: 0.12, shape: TUMBLE,    size: [0.22, 0.40], fall: [0.40, 0.75],  wander: 0.60, wind: 1.05, tint: ['#ffffff', '#f2ffd8', '#ffe9b0'], pic: [S.leaf, S.leaf2] },
      { share: 0.025, shape: BUTTERFLY, size: [0.30, 0.44], fall: [-0.02, 0.02], wander: 1.70, wind: 0, low: 1.5, tint: ['#ffffff', '#ffe3f1', '#fff0b8'], pic: [S.butterfly] },
      { share: 0.19, shape: FIREFLY,   size: [0.32, 0.54], fall: [-0.10, 0.10], wander: 0.95, wind: 0.02, low: 1.9, tint: ['#d9ff6a', '#ffe66b', '#b9ff86'] },
      { share: 0.525, shape: SOFT,     size: [0.035, 0.07], fall: [-0.10, 0.14], wander: 0.45, wind: 0.60, solid: 0.7, tint: ['#f8f4b8', '#e2ffc4'] },
    ],
  },
  lava_island: {
    count: 960, box: [26, 12, 26], floor: -2.8, breeze: { steady: 0.25, gusts: 0.7 },
    kinds: [
      { share: 0.51, shape: EMBER,  size: [0.17, 0.44], fall: [-1.7, -0.6], wander: 0.55, wind: 0.55, low: 1.25, tint: ['#ffb347', '#ff8a2e', '#ffcf70'] },
      { share: 0.04, shape: TUMBLE, size: [0.30, 0.52], fall: [0.30, 0.60], wander: 0.55, wind: 0.80, tint: ['#ffffff'], pic: [S.burning, S.burning2] },
      { share: 0.19, shape: TUMBLE, size: [0.16, 0.34], fall: [0.30, 0.65], wander: 0.55, wind: 0.80, solid: 0.95, tint: ['#ffffff', '#cfc8ca'], pic: [S.ash, S.ash2] },
      { share: 0.26, shape: POWDER, size: [0.03, 0.06], fall: [0.40, 0.80], wander: 0.35, wind: 1.00, solid: 0.6, tint: ['#a59da0', '#c9bfbd'] },
    ],
  },
  desert_island: {
    count: 1000, box: [26, 9, 26], floor: -2.8, breeze: { steady: 2.7, gusts: 3.0, way: 0.35 },
    kinds: [
      { share: 0.09, shape: RIBBON, size: [3.0, 6.5], fall: [0.02, 0.08], wander: 0.25, wind: 0.95, low: 3.4, solid: 0.66, tint: ['#ffd68c', '#f3c47a', '#ffe2ad'] },
      { share: 0.30, shape: STREAK, size: [0.22, 0.50], fall: [0.02, 0.22], wander: 0.12, wind: 1.05, low: 2.3, solid: 0.6, tint: ['#ffe2a6', '#f4c983', '#ffeec8'] },
      { share: 0.55, shape: POWDER, size: [0.025, 0.055], fall: [0.02, 0.25], wander: 0.20, wind: 0.80, low: 1.7, solid: 0.9, tint: ['#ffdf9f', '#f0c47c'] },
      { share: 0.06, shape: BREATH, size: [1.3, 2.6], fall: [0.02, 0.10], wander: 0.40, wind: 0.62, low: 3.2, solid: 0.10, tint: ['#f6d79c'] },
    ],
  },
  arctic_island: { count: 1215, box: [26, 12, 26], floor: -2.8, breeze: { steady: 0.12, gusts: 0.75 }, kinds: SNOW },
  mountain_island: {
    count: 660, box: [26, 12, 26], floor: -2.8, breeze: { steady: 1.7, gusts: 2.4, way: -0.5 },
    kinds: [
      // the wind itself, made visible: long pale ribbons, and snow drawn out into streaks
      { share: 0.05, shape: RIBBON, size: [3.0, 6.0], fall: [0.01, 0.05], wander: 0.25, wind: 1.00, solid: 0.20, tint: ['#ffffff', '#eaf2ff'] },
      { share: 0.14, shape: STREAK, size: [0.20, 0.44], fall: [0.05, 0.25], wander: 0.12, wind: 1.10, solid: 0.5, tint: ['#ffffff', '#eef4ff'] },
      { share: 0.07, shape: BREATH, size: [1.8, 3.6], fall: [0.01, 0.06], wander: 0.35, wind: 0.70, solid: 0.085, tint: ['#f4f8ff', '#ffffff'] },
      { share: 0.46, shape: POWDER, size: [0.028, 0.055], fall: [0.35, 0.75], wander: 0.25, wind: 1.20, solid: 0.8, tint: ['#ffffff'] },
      { share: 0.28, shape: SOFT,   size: [0.05, 0.10], fall: [0.30, 0.60], wander: 0.40, wind: 1.05, solid: 0.7, tint: ['#ffffff', '#eef4ff'] },
    ],
  },
  pirate_ship: {
    count: 920, box: [28, 13, 28], floor: -5, breeze: { steady: 1.7, gusts: 1.6, way: -0.7 },
    kinds: [
      { share: 0.72, shape: STREAK, size: [0.40, 0.72], fall: [6.5, 9.0], wander: 0, wind: 1.0, solid: 0.42, tint: ['#bfe0ff', '#e4f2ff', '#a9cdf0'] },
      { share: 0.06, shape: SPRAY,  size: [0.6, 1.4], fall: [0.15, 0.6], wander: 0.35, wind: 1.0, low: 2.6, solid: 0.7, tint: ['#ffffff'], pic: [S.spray] },
      { share: 0.18, shape: POWDER, size: [0.03, 0.07], fall: [-0.2, 0.5], wander: 0.35, wind: 1.2, low: 1.8, solid: 0.7, tint: ['#e8f6ff', '#ffffff'] },
      { share: 0.04, shape: BREATH, size: [1.2, 2.4], fall: [-0.1, 0.1], wander: 0.4, wind: 0.8, low: 3.0, solid: 0.09, tint: ['#cfe6fb'] },
    ],
  },
}

export class Weather {
  /**
   * @param {object} [o]
   * @param {object[]} [o.kinds]  what it is made of (see SNOW)
   * @param {number} [o.count]    how many
   * @param {number[]} [o.box]    the box they move in: width, height, depth
   * @param {number} [o.floor]    the bottom of the box
   * @param {object} [o.breeze]   `steady` and `gusts`: how fast the wind blows, units a second; `way`: where to, if it keeps to one way
   */
  constructor({ kinds = SNOW, count = 700, box = [20, 9, 20], floor = -0.6, breeze = { steady: 0.12, gusts: 0.75 } } = {}) {
    const seed = new Float32Array(count * 3), kind = new Float32Array(count * 4), how = new Float32Array(count * 4), tint = new Float32Array(count * 4)
    const c = new THREE.Color(), one = (a) => a[Math.floor(Math.random() * a.length)]
    for (let i = 0; i < count; i++) {
      // dealt out evenly, so that every kind has its share of the first hundred too (a phone shows fewer)
      let pick = (i * 0.618034 + 0.05) % 1, k = kinds[kinds.length - 1]
      for (const q of kinds) { if ((pick -= q.share) < 0) { k = q; break } }
      const r = Math.random()
      seed.set([Math.random(), Math.random(), Math.random()], i * 3)
      kind.set([k.size[0] + r * (k.size[1] - k.size[0]), k.fall[0] + r * (k.fall[1] - k.fall[0]), k.shape, Math.random()], i * 4)
      how.set([k.wander, k.wind, k.low ?? 1, k.pic ? one(k.pic) : Math.random() * 9], i * 4)
      c.setStyle(one(k.tint), THREE.LinearSRGBColorSpace)      // (the shader writes the screen's own colours)
      tint.set([c.r, c.g, c.b, k.solid ?? 1], i * 4)
    }
    this.breeze = breeze
    const geo = this._geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3))
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 4))
    geo.setAttribute('aHow', new THREE.InstancedBufferAttribute(how, 4))
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 4))
    this.count = geo.instanceCount = count
    this._mat = new THREE.ShaderMaterial({
      name: 'weather', defines: { ...DEFINES },
      uniforms: {
        uTime: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: 600 }, uSheet: { value: weatherSheet() },
        uBox: { value: new THREE.Vector3(...box) }, uFloor: { value: floor }, uWind: { value: new THREE.Vector2() }, uGust: { value: new THREE.Vector2() },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(geo, this._mat)
    this.mesh.frustumCulled = false
    this.mesh.raycast = () => {}
    this.mesh.renderOrder = 5
    this.mesh.visible = false
  }

  /** 0 is a clear night, 1 is all of it. Hidden outright at 0, so it costs nothing while he is elsewhere. */
  get opacity() { return this._mat.uniforms.uOpacity.value }
  set opacity(v) { this._mat.uniforms.uOpacity.value = v; this.mesh.visible = v > 0.003 }

  /** How much of it to show, 0..1: a small phone shows fewer. */
  set much(v) { this._geo.instanceCount = Math.round(this.count * v) }

  /** Outdoors: a wind that comes and goes, carrying everything one way and then letting it hang. Every frame while it shows. */
  blow(dt, time) {
    const { steady, gusts, way } = this.breeze
    const gust = 0.5 + 0.5 * Math.sin(time * 0.11) * Math.sin(time * 0.043 + 1.3)       // 0..1, minutes long
    const veer = 0.9 * Math.sin(time * 0.031) + 0.5 * Math.sin(time * 0.017 + 2)         // it backs and veers
    const dir = way === undefined ? veer : way + veer * 0.2
    const speed = steady + gusts * gust * gust
    const { uWind, uGust } = this._mat.uniforms
    uGust.value.set(Math.cos(dir) * speed, Math.sin(dir) * speed)
    uWind.value.addScaledVector(uGust.value, dt)
  }

  /** Every frame while it shows. `pxHeight` is the height of the picture in real pixels. */
  update(time, camera, pxHeight) {
    this._mat.uniforms.uTime.value = time
    this._mat.uniforms.uPx.value = pxHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
  }
}
