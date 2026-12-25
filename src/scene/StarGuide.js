// The telescope's sky. F at the telescope and the picture goes to the eyepiece: a whole sky to look round,
// the way a star guide on a phone shows it. Ten constellations hang in it (data/constellations.js). Point
// the middle of the picture at one and its lines draw themselves, its shape glows, and its name and one
// line come up; it keeps its name after that. Six of them are the islands, and E warps to the one in view.
//
// Look round by dragging, with the arrow keys or WASD, or by moving the phone itself. The wheel or a pinch
// zooms. F, Escape or the ✕ steps back. The sky is its own small scene with its own camera, drawn in place
// of the world while it is open: main.js calls update() every frame and render() while `active`.
import * as THREE from 'three'
import { CONSTELLATIONS } from '../data/constellations.js'

const D2R = Math.PI / 180, R = 60
const N = CONSTELLATIONS.length
const FOV = { start: 56, min: 30, max: 72 }
const PITCH = { min: 3, max: 85 }
const POINTED = 12.5                 // degrees: this close to the middle of the picture counts as pointing at one
const KEY = 'ew-stars'
// What he found is kept for an hour after the last find, and then the sky is fresh to find again: kept for good,
// a visitor who had found all fourteen had nothing left to do at the telescope on that computer, ever.
const KEPT = 60 * 60 * 1000
const FADE = { dark: 0.34, light: 0.6 }
// Going in: the camera comes round behind the eyepiece (aim), then into it (push) as the dark glass fills the picture; the sky
// opens as a round window that widens (open). Coming out: the window shuts, and the glass draws back off the world.
const IRIS = { aim: 0.62, push: 0.55, open: 0.95, shut: 0.36, back: 0.6 }
const ease = (t) => t * t * (3 - 2 * t)

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const at = (yaw, pitch, out = V()) => {
  const a = yaw * D2R, p = pitch * D2R
  return out.set(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p))
}
const rnd = (seed) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

const STAR_VERT = /* glsl */`
  attribute float aSize, aCon, aPhase; attribute vec3 aColor;
  uniform float uOn[${N + 1}], uFound[${N + 1}], uTime, uPx, uZoom, uCalm;
  varying vec3 vC; varying float vLit, vBig;
  void main() {
    int k = int(aCon + 0.5);
    float lit = max(uOn[k], uFound[k] * 0.45);
    float tw = 1.0 + 0.24 * sin(uTime * (1.2 + aPhase * 2.3) + aPhase * 40.0) * (1.0 - uCalm);
    vBig = step(float(${N}) - 0.5, aCon) < 0.5 ? 1.0 : 0.0;
    vLit = lit; vC = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPx * uZoom * tw * (1.0 + lit * 0.5);
  }`
const STAR_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vC; varying float vLit, vBig;
  void main() {
    vec2 p = gl_PointCoord - 0.5; float d = length(p);
    float core = smoothstep(0.5, 0.0, d); core = core * core * core;
    float glint = (exp(-abs(p.x) * 46.0) * smoothstep(0.5, 0.05, abs(p.y)) + exp(-abs(p.y) * 46.0) * smoothstep(0.5, 0.05, abs(p.x))) * vBig;
    float a = core * (vBig > 0.5 ? 2.6 : 1.0) + glint * (0.35 + vLit * 0.5);
    gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.6) * a * (0.85 + vLit * 0.6), 1.0);
  }`

const LINE_VERT = /* glsl */`
  attribute float aCon, aT, aSide; attribute vec3 aColor;
  uniform float uOn[${N + 1}], uFound[${N + 1}];
  varying vec3 vC; varying float vOn, vFound, vT, vSide;
  void main() {
    int k = int(aCon + 0.5);
    vOn = uOn[k]; vFound = uFound[k]; vT = aT; vSide = aSide; vC = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const LINE_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vC; varying float vOn, vFound, vT, vSide;
  void main() {
    float edge = 1.0 - vSide * vSide;
    float draw = smoothstep(vT - 0.1, vT, vOn * 1.12) * step(0.002, vOn);
    float a = max(0.1 + vFound * 0.2, draw * 0.95) * edge;
    gl_FragColor = vec4(mix(vec3(0.75, 0.8, 1.0), vC, 0.35 + 0.45 * max(draw, vFound)) * a * (0.8 + draw * 0.7), 1.0);
  }`
const FILL_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vC; varying float vOn, vFound;
  void main() { gl_FragColor = vec4(vC * (vOn * vOn * 0.15 + vFound * 0.035), 1.0); }`

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const SKY_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir); float h = d.y;
    vec3 c = mix(vec3(0.038, 0.045, 0.14), vec3(0.012, 0.016, 0.062), smoothstep(0.0, 0.85, h));
    c = mix(vec3(0.085, 0.085, 0.23), c, smoothstep(-0.06, 0.36, h));
    // the last of the dusk, low on one side
    float low = pow(max(0.0, 1.0 - abs(h) * 3.6), 2.0);
    c += vec3(0.2, 0.085, 0.11) * low * (0.35 + 0.65 * max(0.0, dot(normalize(d.xz + 1e-4), normalize(vec2(-0.5, 1.0)))));
    c += vec3(0.02, 0.07, 0.085) * low * max(0.0, dot(normalize(d.xz + 1e-4), normalize(vec2(0.6, -1.0))));
    // the Milky Way: a band of cloud across the sky, with darker lanes through it
    float b = dot(d, normalize(vec3(0.5, 0.52, -0.69)));
    float band = exp(-b * b * 22.0);
    float cloud = smoothstep(0.3, 0.8, fbm(d * 3.1 + 4.0)), lane = smoothstep(0.42, 0.7, fbm(d * 6.5 - 2.0));
    float mw = band * cloud * (1.0 - 0.7 * lane * band);
    c += vec3(0.13, 0.17, 0.36) * mw * 0.6 + vec3(0.36, 0.25, 0.3) * mw * mw * 0.45;
    gl_FragColor = vec4(c, 1.0);
  }`

const LAND_VERT = /* glsl */`
  attribute vec3 aColor; varying vec3 vC;
  void main() { vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const LAND_FRAG = /* glsl */`
  precision highp float; varying vec3 vC;
  void main() { gl_FragColor = vec4(vC, 1.0); }`

const STREAK_VERT = /* glsl */`
  attribute float aAlong; varying float vA;
  void main() { vA = aAlong; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const STREAK_FRAG = /* glsl */`
  precision highp float; uniform float uA; varying float vA;
  void main() { gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * vA * vA * vA * uA, 1.0); }`

const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>'

export class StarGuide {
  /**
   * @param {object} o
   * @param {object} o.islands      data/content.js ISLANDS: the islands' names
   * @param {string} [o.here]       the island the telescope stands on
   * @param {object} [o.sfx]
   * @param {() => boolean} [o.calm] reduced motion, read each frame
   * @param {() => void} [o.onShown] the black is up and the sky is about to show
   * @param {(warpTo: string|null) => void} [o.onLeft] the black is up again and the world is about to show
   * @param {() => number[] | null} [o.eyeAt] where the telescope's eyepiece is in the picture, [across, down] from 0 to 1
   */
  constructor({ islands, here = null, sfx = null, calm = () => false, onShown = null, onLeft = null, eyeAt = null }) {
    this.eyeAt = eyeAt                   // where the eyepiece is in the picture ([across, down], 0 to 1): the dark glass grows from there
    this.here = here                     // the island the telescope stands on: no warping to it
    this.islands = islands; this.sfx = sfx; this.calm = calm; this.onShown = onShown; this.onLeft = onLeft
    this.state = 'closed'                // closed → aiming → dimming → on → leaving → closed
    this._plain = false                  // reduced motion: a plain fade through black, no flight into the eyepiece
    this._back = null; this._openT = 9
    this._t = 0
    this.yaw = 0; this.pitch = 30; this.fov = FOV.start
    this._vy = 0; this._vp = 0           // what is left of a flick
    this._keys = new Set()
    this._ptrs = new Map()
    this._pinch = 0
    this._motion = null                  // the phone's own bearing, once he allows it
    this._warp = null
    this.focus = -1
    this.on = new Float32Array(N + 1)
    this.foundAmt = new Float32Array(N + 1)
    this.found = new Set()
    this._foundAt = 0
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) || 'null')       // { found, at }; an older visit's plain list has no time, so it is long ago
      if (kept && !Array.isArray(kept) && Date.now() - kept.at < KEPT) {
        this._foundAt = kept.at
        for (const k of kept.found || []) if (CONSTELLATIONS.some(c => c.key === k)) this.found.add(k)
      }
    } catch { /* a fresh sky */ }
    CONSTELLATIONS.forEach((c, i) => { if (this.found.has(c.key)) this.foundAmt[i] = 1 })

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(this.fov, 1, 0.1, 400)
    this.camera.rotation.order = 'YXZ'
    this.uniforms = { uOn: { value: this.on }, uFound: { value: this.foundAmt }, uTime: { value: 0 }, uPx: { value: 1 }, uZoom: { value: 1 }, uCalm: { value: 0 } }
    this._build()
    this._dom()
  }

  /**
   * Build the sky's six shaders ahead of the first look, in the background where the browser can. Left to the
   * first frame they held the picture for half a second, on the black between the world and the sky.
   */
  warm(renderer) {
    if (this._warm !== undefined) return
    this._warm = false
    const done = () => { this._warm = true }
    try { renderer.compileAsync(this.scene, this.camera).then(done, done) } catch { done() }
  }

  get active() { return this.state === 'on' || this.state === 'leaving' }
  isOpen() { return this.state !== 'closed' }

  // ── the sky ────────────────────────────────────────────────────────────────────────────────────
  _build() {
    const flat = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }
    const sky = new THREE.Mesh(new THREE.SphereGeometry(R * 1.6, 48, 28), new THREE.ShaderMaterial({ name: 'sg-sky', vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false }))
    sky.renderOrder = 0; sky.frustumCulled = false
    this.scene.add(sky)

    // where each constellation hangs, and its own right and up on the sky
    const Y = V(0, 1, 0)
    this.frames = CONSTELLATIONS.map((c) => {
      const mid = at(c.at[0], c.at[1]), right = V().crossVectors(mid, Y).normalize(), up = V().crossVectors(right, mid).normalize()
      const spot = (x, y) => mid.clone().addScaledVector(right, Math.tan(x * c.size * D2R)).addScaledVector(up, Math.tan(y * c.size * D2R)).normalize()
      const low = Math.min(...c.stars.map(s => s[1]))
      return { mid, right, up, spot, stars: c.stars.map(s => spot(s[0], s[1])), label: spot(0, low - 3.2), color: new THREE.Color(c.color) }
    })

    // the far stars: scattered everywhere, and thick along the Milky Way
    const pos = [], size = [], con = [], phase = [], col = []
    const star = (d, s, k, c, ph) => { pos.push(d.x * R, d.y * R, d.z * R); size.push(s); con.push(k); phase.push(ph); col.push(c.r, c.g, c.b) }
    const tint = [new THREE.Color(1, 1, 1), new THREE.Color(0.76, 0.87, 1), new THREE.Color(1, 0.92, 0.7), new THREE.Color(1, 0.8, 0.72)]
    const band = V(0.5, 0.52, -0.69).normalize(), d = V()
    for (let i = 0, made = 0; made < 3600 && i < 40000; i++) {
      const u = rnd(i * 1.7) * 2 - 1, a = rnd(i * 3.1 + 5) * Math.PI * 2, r = Math.sqrt(1 - u * u)
      d.set(r * Math.cos(a), u, r * Math.sin(a))
      if (d.y < -0.2) continue
      const inBand = Math.exp(-Math.pow(d.dot(band), 2) * 22)
      if (made > 2200 && rnd(i * 9.3) > inBand) continue
      const big = rnd(i * 5.9)
      star(d, made > 2200 ? 1.1 + big * 1.6 : 1.2 + Math.pow(big, 5) * 4.6 + big * 1.1, N, tint[rnd(i * 7.7) < 0.62 ? 0 : 1 + Math.floor(rnd(i * 2.3) * 3)].clone().multiplyScalar(0.55 + rnd(i * 4.1) * 0.45), rnd(i * 6.3))
      made++
    }
    // the constellations' own
    this.frames.forEach((f, k) => f.stars.forEach((p, i) => star(p, [9, 12.5, 17][CONSTELLATIONS[k].stars[i][2] - 1], k, CONSTELLATIONS[k].stars[i][3] ? new THREE.Color(CONSTELLATIONS[k].stars[i][3]) : f.color.clone().lerp(tint[0], 0.55), rnd(k * 31 + i))))
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
    sg.setAttribute('aCon', new THREE.Float32BufferAttribute(con, 1)); sg.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1)); sg.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3))
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ name: 'sg-stars', uniforms: this.uniforms, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, ...flat }))
    stars.renderOrder = 4; stars.frustumCulled = false

    // the lines between them: thin ribbons lying on the sky, drawn in the figure's own order
    const lp = [], lc = [], lt = [], ls = [], lk = [], li = []
    const fp = [], fc = [], fk = [], fi = []
    const half = Math.tan(0.085 * D2R) * R, gap = 0.75 * D2R
    this.frames.forEach((f, k) => {
      const c = CONSTELLATIONS[k], n = c.lines.length
      c.lines.forEach(([a, b], i) => {
        const A = f.stars[a], B = f.stars[b], ang = A.angleTo(B), g = Math.min(gap / ang, 0.3)
        const p = A.clone().lerp(B, g).normalize().multiplyScalar(R), q = A.clone().lerp(B, 1 - g).normalize().multiplyScalar(R)
        const side = V().crossVectors(p.clone().add(q), q.clone().sub(p)).normalize().multiplyScalar(half), base = lp.length / 3
        for (const [at_, s, t] of [[p, -1, i / n], [p, 1, i / n], [q, -1, (i + 1) / n], [q, 1, (i + 1) / n]]) {
          lp.push(at_.x + side.x * s, at_.y + side.y * s, at_.z + side.z * s); lc.push(f.color.r, f.color.g, f.color.b); lt.push(t); ls.push(s); lk.push(k)
        }
        li.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
      })
      for (const loop of c.fill) {
        const flat2 = loop.map(i => new THREE.Vector2(c.stars[i][0], c.stars[i][1])), base = fp.length / 3
        for (const i of loop) { const p = f.stars[i]; fp.push(p.x * R, p.y * R, p.z * R); fc.push(f.color.r, f.color.g, f.color.b); fk.push(k) }
        for (const t of THREE.ShapeUtils.triangulateShape(flat2, [])) fi.push(base + t[0], base + t[1], base + t[2])
      }
    })
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('aColor', new THREE.Float32BufferAttribute(lc, 3))
    lg.setAttribute('aT', new THREE.Float32BufferAttribute(lt, 1)); lg.setAttribute('aSide', new THREE.Float32BufferAttribute(ls, 1)); lg.setAttribute('aCon', new THREE.Float32BufferAttribute(lk, 1)); lg.setIndex(li)
    const lines = new THREE.Mesh(lg, new THREE.ShaderMaterial({ name: 'sg-lines', uniforms: this.uniforms, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, side: THREE.DoubleSide, ...flat }))
    lines.renderOrder = 3; lines.frustumCulled = false
    const fg = new THREE.BufferGeometry()
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('aColor', new THREE.Float32BufferAttribute(fc, 3)); fg.setAttribute('aCon', new THREE.Float32BufferAttribute(fk, 1))
    fg.setAttribute('aT', new THREE.Float32BufferAttribute(new Float32Array(fk.length), 1)); fg.setAttribute('aSide', new THREE.Float32BufferAttribute(new Float32Array(fk.length), 1)); fg.setIndex(fi)
    const fills = new THREE.Mesh(fg, new THREE.ShaderMaterial({ name: 'sg-fills', uniforms: this.uniforms, vertexShader: LINE_VERT, fragmentShader: FILL_FRAG, side: THREE.DoubleSide, ...flat }))
    fills.renderOrder = 2; fills.frustumCulled = false
    this.scene.add(fills, lines, stars)

    // one shooting star, used again and again
    const tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); tg.setAttribute('aAlong', new THREE.Float32BufferAttribute([0, 0, 1, 1], 1)); tg.setIndex([0, 1, 2, 1, 3, 2])
    this.streak = new THREE.Mesh(tg, new THREE.ShaderMaterial({ name: 'sg-streak', uniforms: { uA: { value: 0 } }, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, side: THREE.DoubleSide, ...flat }))
    this.streak.renderOrder = 5; this.streak.frustumCulled = false; this.streak.visible = false
    this._streak = { t: 0, wait: 5, from: V(), axis: V() }
    this.scene.add(this.streak)

    // the meadow he is standing on: low hills all the way round, and the grass against the sky
    const gp = [], gc = [], gi = [], S = 220
    const hill = (a) => 1.5 + 1.5 * Math.sin(a * 2 + 0.6) + 0.9 * Math.sin(a * 5 + 2.1) + 0.45 * Math.sin(a * 11 + 4)
    const TOP = [0.03, 0.062, 0.058], MID = [0.012, 0.024, 0.03], LOW = [0.006, 0.009, 0.016]
    const put = (yaw, pitch, c, r = R * 0.92) => { const p = at(yaw, pitch); gp.push(p.x * r, p.y * r, p.z * r); gc.push(...c); return gp.length / 3 - 1 }
    for (let i = 0; i <= S; i++) {
      const yaw = i / S * 360, h = hill(yaw * D2R)
      put(yaw, h, TOP); put(yaw, h - 4, MID); put(yaw, -89, LOW)
      if (i) { const b = (i - 1) * 3, c = i * 3; gi.push(b, c, b + 1, b + 1, c, c + 1, b + 1, c + 1, b + 2, b + 2, c + 1, c + 2) }
    }
    for (let i = 0; i < 1100; i++) {
      const yaw = rnd(i * 2.9) * 360, h = hill(yaw * D2R), tall = 0.5 + Math.pow(rnd(i * 4.3), 2) * 1.9, w = 0.07 + rnd(i * 6.1) * 0.13, lean = (rnd(i * 8.7) - 0.5) * 1.3
      const a = put(yaw - w, h - 0.5, TOP), b = put(yaw + w, h - 0.5, TOP), c = put(yaw + lean, h + tall, [0.036, 0.075, 0.066])
      gi.push(a, b, c)
    }
    const gg = new THREE.BufferGeometry()
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('aColor', new THREE.Float32BufferAttribute(gc, 3)); gg.setIndex(gi)
    const land = new THREE.Mesh(gg, new THREE.ShaderMaterial({ name: 'sg-land', vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true }))   // 'transparent' only so that it is drawn after the stars, over them
    land.renderOrder = 6; land.frustumCulled = false
    this.scene.add(land)
  }

  // ── what is written over it ────────────────────────────────────────────────────────────────────
  _dom() {
    const el = this.el = document.createElement('div')
    el.id = 'stargaze'
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'The telescope'); el.tabIndex = -1
    el.innerHTML = `
      <div class="sg-vig" aria-hidden="true"></div>
      <div class="sg-names" aria-hidden="true">${CONSTELLATIONS.map(c => `<span style="--sc:${c.color}">${c.name}</span>`).join('')}</div>
      <div class="sg-ret" aria-hidden="true"></div>
      <div class="sg-way" aria-hidden="true">${ARROW}</div>
      <p class="sg-top"><i>The telescope</i><b class="sg-count"></b></p>
      <button class="sg-x" type="button" aria-label="Step back from the telescope">✕</button>
      <div class="sg-card" aria-live="polite"><i></i><b></b><span></span>
        <button class="sg-warp" type="button"><kbd>E</kbd><em></em></button></div>
      <div class="sg-foot"><span class="sg-hint"></span>
        <button class="sg-motion" type="button" hidden>Move the phone to look</button></div>`
    this.fade = document.createElement('div'); this.fade.id = 'stargaze-fade'
    document.body.append(el, this.fade)
    this.$ = { names: [...el.querySelectorAll('.sg-names span')], ret: el.querySelector('.sg-ret'), way: el.querySelector('.sg-way'), count: el.querySelector('.sg-count'),
      card: el.querySelector('.sg-card'), kicker: el.querySelector('.sg-card i'), name: el.querySelector('.sg-card b'), line: el.querySelector('.sg-card span'),
      warp: el.querySelector('.sg-warp'), warpTo: el.querySelector('.sg-warp em'), hint: el.querySelector('.sg-hint'), motion: el.querySelector('.sg-motion'), x: el.querySelector('.sg-x') }

    this.$.x.addEventListener('click', () => this.close())
    this.$.warp.addEventListener('click', () => this._warpNow())
    this.$.motion.addEventListener('click', () => this._askMotion())
    for (const b of [this.$.x, this.$.warp, this.$.motion]) b.addEventListener('pointerdown', e => e.stopPropagation())

    el.addEventListener('pointerdown', (e) => {
      if (this.state !== 'on') return
      el.setPointerCapture?.(e.pointerId)
      this._ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this._vy = this._vp = 0; this._pinch = 0
      this._moved()
    })
    el.addEventListener('pointermove', (e) => {
      const p = this._ptrs.get(e.pointerId)
      if (!p || this.state !== 'on') return
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX; p.y = e.clientY
      if (this._ptrs.size >= 2) {                                   // two fingers: closer or further
        const [a, b] = [...this._ptrs.values()], gap = Math.hypot(a.x - b.x, a.y - b.y)
        if (this._pinch) this.fov = THREE.MathUtils.clamp(this.fov * this._pinch / Math.max(gap, 1), FOV.min, FOV.max)
        this._pinch = gap
        return
      }
      const per = this.fov / Math.max(1, window.innerHeight)        // the sky is held and pulled, so it follows the finger
      this.yaw -= dx * per; this.pitch += dy * per
      // how fast the hand is going, for the flick when it lets go
      const now = performance.now(), ms = Math.max(8, now - (p.at ?? now - 16)), k = 0.5
      p.at = now
      this._vy += (THREE.MathUtils.clamp(-dx * per / ms * 1000, -90, 90) - this._vy) * k; this._vp += (THREE.MathUtils.clamp(dy * per / ms * 1000, -90, 90) - this._vp) * k
    })
    const up = (e) => { const p = this._ptrs.get(e.pointerId); if (p && performance.now() - (p.at ?? 0) > 90) this._vy = this._vp = 0; this._ptrs.delete(e.pointerId); this._pinch = 0 }   // a hand that had stopped lets go without a flick
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', (e) => { if (this.state !== 'on') return; e.preventDefault(); this.fov = THREE.MathUtils.clamp(this.fov + e.deltaY * 0.028, FOV.min, FOV.max) }, { passive: false })
    el.addEventListener('contextmenu', e => e.preventDefault())

    this._onKey = (e) => {
      if (this.state !== 'on') return
      const k = e.key.toLowerCase(), down = e.type === 'keydown'
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(k)) { down ? this._keys.add(k) : this._keys.delete(k); if (down) this._moved(); e.preventDefault(); return }
      if (k === 'tab') {                                              // Tab stays on the sky's own buttons: the HUD behind it is only hidden, not gone
        if (!down) return
        const stops = [this.$.x, this.$.warp, this.$.motion].filter(b => !b.hidden && (b !== this.$.warp || this.$.card.classList.contains('is-up')))
        const i = stops.indexOf(document.activeElement), n = stops.length
        e.preventDefault(); e.stopPropagation()
        stops[i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? n - 1 : 1)) % n].focus({ preventScroll: true })
        return
      }
      if (!down || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (k === 'f' && this._t > 0.35) { e.preventDefault(); e.stopPropagation(); this.close() }
      else if (k === 'e') { e.preventDefault(); e.stopPropagation(); this._warpNow() }
      else if (k === '+' || k === '=') this.fov = Math.max(FOV.min, this.fov - 6)
      else if (k === '-' || k === '_') this.fov = Math.min(FOV.max, this.fov + 6)
    }
    this._onTilt = (e) => {
      if (e.alpha == null || !this._motion) return
      this._motion.a = e.alpha; this._motion.b = e.beta; this._motion.g = e.gamma; this._motion.live = true
    }
    this._count()
  }

  _count() {
    const n = this.found.size
    this.$.count.textContent = n === N ? `All ${N} found` : `${n} of ${N} found`
  }
  _moved() { if (!this._hinted) { this._hinted = true; this.el.classList.add('has-looked') } }

  // ── in and out ─────────────────────────────────────────────────────────────────────────────────
  /** An hour since the last find: the sky is fresh again. */
  _forget() {
    if (!this.found.size || Date.now() - this._foundAt < KEPT) return
    this.found.clear(); this.foundAmt.fill(0)
    try { localStorage.removeItem(KEY) } catch { /* fine */ }
    this._count()
  }

  open() {
    if (this.state !== 'closed') return
    this._forget()
    this._t = 0; this._warp = null; this._back = null
    this._plain = !!this.calm()
    document.body.classList.add('stargazing')                 // the HUD steps aside as the camera goes to the eyepiece
    if (this._plain) { this._irisOff(); this.state = 'dimming'; this.fade.classList.add('is-dark'); this.sfx?.whoosh() }
    else this.state = 'aiming'
  }
  /** How far into the eyepiece the camera is, 0 to 1 (main.js flies it there). */
  get push() { return this._plain || this.state === 'on' || this.state === 'leaving' ? 1 : this.state === 'dimming' ? ease(Math.min(1, this._t / IRIS.push)) : 0 }
  /** The round edge between the world and the sky. 'lens': dark glass growing out from the middle. 'eye': a window on the sky. */
  _iris(kind, k) {
    const f = this.fade, w = window.innerWidth, h = window.innerHeight
    if (!f.style.opacity) { f.style.transition = 'none'; f.style.opacity = '1' }
    if (kind === 'lens') {
      const at = this.eyeAt?.() ?? [0.5, 0.5], x = THREE.MathUtils.clamp(at[0], 0, 1), y = THREE.MathUtils.clamp(at[1], 0, 1)
      const r = (Math.hypot(Math.max(x, 1 - x) * w, Math.max(y, 1 - y) * h) + 30) * k
      f.style.background = k <= 0 ? 'transparent' : `radial-gradient(circle at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, #03040c ${Math.max(0, r - 3).toFixed(1)}px, rgba(150,170,255,${(0.34 * (1 - k)).toFixed(3)}) ${r.toFixed(1)}px, rgba(3,4,12,0) ${(r + 2 + 22 * k).toFixed(1)}px)`
    } else {
      const y = this._aim ?? 0.41, r = (Math.hypot(w / 2, Math.max(y, 1 - y) * h) + 34) * k
      f.style.background = k >= 1 ? 'transparent' : `radial-gradient(circle at 50% ${(y * 100).toFixed(1)}%, rgba(3,4,12,0) ${r.toFixed(1)}px, rgba(150,170,255,${(0.24 * (1 - k)).toFixed(3)}) ${(r + 3).toFixed(1)}px, #03040c ${(r + 30).toFixed(1)}px)`
    }
  }
  /** Back to the plain fade's own styles, without the black showing on the way. */
  _irisOff() {
    const f = this.fade
    if (!f.style.opacity) return
    f.style.opacity = '0'; f.style.background = ''; void f.offsetWidth; f.style.cssText = ''
  }
  close(warpTo = null) {
    if (this.state !== 'on') return
    this._warp = warpTo
    this.state = 'leaving'; this._t = 0
    if (this._plain) this.fade.classList.add('is-dark')
    this.el.classList.remove('is-open')
    this._keys.clear(); this._ptrs.clear()
  }
  _warpNow() {
    const c = CONSTELLATIONS[this.focus]
    if (this.state === 'on' && c?.island && c.island !== this.here && this.found.has(c.key)) this.close(c.island)
  }

  _show() {
    this.state = 'on'; this._t = 0
    this.yaw = 0; this.pitch = 29; this._vy = this._vp = 0
    this.fov = this._fov = window.innerWidth < window.innerHeight ? 66 : FOV.start      // a phone held upright sees a narrow strip: stand further back
    if (!this._plain) { this._fov = this.fov * 0.6; this._openT = 0; this._iris('eye', 0) }  // the sky starts close and small in the eyepiece, and draws back
    this.focus = -1; this._cardFor = null; this._last = performance.now()
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches
    this.el.classList.toggle('is-touch', touch)
    this.$.hint.textContent = touch ? 'Drag to look round' : 'Drag to look round · F to step back'
    this.$.motion.hidden = !(touch && 'DeviceOrientationEvent' in window) || !!this._motion
    this.el.classList.remove('has-looked'); this._hinted = false
    this.el.classList.add('is-open')
    this.fade.classList.remove('is-dark')
    document.addEventListener('keydown', this._onKey, true); document.addEventListener('keyup', this._onKey, true)
    if (this._motion) window.addEventListener('deviceorientation', this._onTilt)
    this._lastFocus = document.activeElement
    queueMicrotask(() => this.el.focus({ preventScroll: true }))
    this.onShown?.()
  }
  _hide() {
    this.state = 'closed'
    this.fade.classList.remove('is-dark')
    if (!this._plain) { this._back = 0; this._iris('lens', 1) }
    this.$.card.classList.remove('is-up')
    document.body.classList.remove('stargazing')
    document.removeEventListener('keydown', this._onKey, true); document.removeEventListener('keyup', this._onKey, true)
    window.removeEventListener('deviceorientation', this._onTilt)
    this._lastFocus?.focus?.({ preventScroll: true })
    this.onLeft?.(this._warp)
  }

  /** The phone itself points the telescope. iPhones ask first, and only on a tap. */
  async _askMotion() {
    try {
      const ask = window.DeviceOrientationEvent?.requestPermission
      if (typeof ask === 'function' && await ask.call(window.DeviceOrientationEvent) !== 'granted') { this.$.motion.textContent = 'Motion is switched off for this page'; return }
    } catch { return }
    this._motion = { a: 0, b: 0, g: 0, live: false, turn: null }
    this.$.motion.hidden = true
    window.addEventListener('deviceorientation', this._onTilt)
  }

  // ── every frame ────────────────────────────────────────────────────────────────────────────────
  update(dt) {
    if (this.state === 'closed') {
      if (this._back !== null) {                                     // the dark glass draws back off the world
        this._back += dt
        const k = 1 - ease(Math.min(1, this._back / IRIS.back))
        if (k <= 0) { this._back = null; this._irisOff() } else this._iris('lens', k)
      }
      return
    }
    this._t += dt
    if (this.state === 'aiming') { if (this._t >= IRIS.aim) { this.state = 'dimming'; this._t = 0; this.sfx?.whoosh() } return }
    if (this.state === 'dimming') {                                  // the black waits, a little, for shaders still being built
      const ready = this._warm !== false || this._t > 2
      if (this._plain) { if (this._t >= FADE.dark && ready) this._show(); return }
      const k = Math.min(1, this._t / IRIS.push)
      this._iris('lens', Math.pow(k, 2.2))
      if (k >= 1 && ready) this._show()
      return
    }
    if (this.state === 'leaving') {
      if (this._plain) { if (this._t >= FADE.dark) this._hide(); return }
      const k = Math.min(1, this._t / IRIS.shut)
      this._iris('eye', 1 - ease(k))
      if (k >= 1) this._hide()
      return
    }
    if (this._openT < IRIS.open) { this._openT += dt; const k = Math.min(1, this._openT / IRIS.open); this._iris('eye', 1 - Math.pow(1 - k, 2.4)) }
    const calm = this.calm()
    const u = this.uniforms
    u.uTime.value += dt; u.uCalm.value = calm ? 1 : 0

    // looking round
    const turn = (this._keys.has('arrowright') || this._keys.has('d') ? 1 : 0) - (this._keys.has('arrowleft') || this._keys.has('a') ? 1 : 0)
    const tilt = (this._keys.has('arrowup') || this._keys.has('w') ? 1 : 0) - (this._keys.has('arrowdown') || this._keys.has('s') ? 1 : 0)
    const rate = 46 * this.fov / FOV.start
    this.yaw += turn * rate * dt; this.pitch += tilt * rate * dt
    if (!this._ptrs.size && !calm) {                                 // a flick carries on a little
      this.yaw += this._vy * dt; this.pitch += this._vp * dt
      const k = Math.exp(-dt * 4.5); this._vy *= k; this._vp *= k
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, PITCH.min, PITCH.max)
    const cam = this.camera
    if (this._motion?.live) this._fromPhone()
    else cam.rotation.set(this.pitch * D2R, -this.yaw * D2R, 0)
    this._fov = (this._fov ?? this.fov) + (this.fov - (this._fov ?? this.fov)) * Math.min(1, dt * (this._openT < IRIS.open + 0.4 ? 3.4 : 10))
    const w = window.innerWidth, h = Math.max(1, window.innerHeight)
    // he points with a spot above the middle of the picture, so the card under it never covers the figure
    const aim = h < 480 ? 0.33 : 0.41, lift = Math.round((0.5 - aim) * h)
    if (this._aim !== aim) { this._aim = aim; this.el.style.setProperty('--aim', `${aim * 100}%`) }
    cam.aspect = w / (h + 2 * lift)
    cam.setViewOffset(w, h + 2 * lift, 0, 2 * lift, w, h)
    cam.updateMatrixWorld()
    cam.fov = 2 * Math.atan(Math.tan(this._fov * D2R / 2) * (h + 2 * lift) / h) / D2R   // the taller picture it is cut from
    cam.updateProjectionMatrix()
    u.uZoom.value = THREE.MathUtils.clamp(FOV.start / this._fov, 0.8, 1.7) * THREE.MathUtils.clamp(h / 720, 0.8, 1.25)

    // what is he pointing at
    const fwd = _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion)
    let best = -1, bestA = POINTED * THREE.MathUtils.clamp(this._fov / FOV.start, 0.7, 1.15), next = -1, nextA = 999
    this.frames.forEach((f, k) => {
      const a = fwd.angleTo(f.mid) / D2R
      if (a < bestA) { bestA = a; best = k }
      if (!this.found.has(CONSTELLATIONS[k].key) && a < nextA) { nextA = a; next = k }
    })
    this.focus = best
    for (let k = 0; k < N; k++) {
      const to = k === best ? 1 : 0
      this.on[k] += (to - this.on[k]) * Math.min(1, dt * (calm ? 30 : to ? 1.5 : 3.2))
      if (to && this.on[k] > 0.8 && !this.found.has(CONSTELLATIONS[k].key)) this._find(k)
      this.foundAmt[k] += ((this.found.has(CONSTELLATIONS[k].key) ? 1 : 0) - this.foundAmt[k]) * Math.min(1, dt * 2)
    }
    this._card(best)
    this._names(fwd, best)
    this._way(next, nextA)
    this.$.ret.classList.toggle('is-on', best >= 0)
    if (this._all > 0 && (this._all -= dt) <= 0) this._cardFor = null
    this._shoot(dt, calm)
  }

  _find(k) {
    const c = CONSTELLATIONS[k]
    this.found.add(c.key)
    this._foundAt = Date.now()
    try { localStorage.setItem(KEY, JSON.stringify({ found: [...this.found], at: this._foundAt })) } catch { /* private window: found for this visit only */ }
    this._count()
    this._cardFor = null                                             // the card fills in what it held back
    if (this.found.size === N) { this._all = 6; this.sfx?.found?.('meadow_island', 6, 6) } else this.sfx?.star?.(this.found.size - 1)
  }

  _card(k) {
    const all = this._all > 0 && this._all < 3.6                    // the last one has had its moment: now the whole sky
    const id = all ? 'all' : k < 0 ? null : CONSTELLATIONS[k].key + (this.found.has(CONSTELLATIONS[k].key) ? '!' : '?')
    if (id === this._cardFor) return
    this._cardFor = id
    const { card, kicker, name, line, warp, warpTo } = this.$
    if (!id) { card.classList.remove('is-up'); return }
    if (all) {
      card.style.setProperty('--sc', '#FFE3A6')
      kicker.textContent = 'The telescope'; name.textContent = `All ${N} found`; line.textContent = 'The whole sky has names now.'
      warp.hidden = true
    } else {
      const c = CONSTELLATIONS[k], known = id.endsWith('!'), isl = c.island && this.islands[c.island], here = c.island === this.here
      card.style.setProperty('--sc', c.color)
      kicker.textContent = known ? (here ? 'Constellation · you are here' : isl ? 'Constellation · an island' : c.real ? 'Constellation · in the real sky' : 'Constellation') : 'Hold still'
      name.textContent = known ? c.name : '· · ·'
      line.textContent = known ? c.line : ''
      warp.hidden = !(known && isl && !here)
      if (isl) { warpTo.textContent = `Warp to ${isl.name}`; warp.setAttribute('aria-label', `Warp to ${isl.name}`) }
    }
    card.classList.add('is-up')
  }

  /** Each found one keeps its name under it. */
  _names(fwd, best) {
    const w = window.innerWidth, h = window.innerHeight
    this.frames.forEach((f, k) => {
      const el = this.$.names[k]
      let seen = this.found.has(CONSTELLATIONS[k].key) && fwd.dot(f.label) > 0.25 && k !== best
      if (seen) {
        _p.copy(f.label).multiplyScalar(R).project(this.camera)
        seen = Math.abs(_p.x) < 0.94 && Math.abs(_p.y) < 0.96           // a name is shown whole or not at all
      }
      if (seen) {
        el.style.transform = `translate(${((_p.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((0.5 - _p.y * 0.5) * h).toFixed(1)}px) translate(-50%, 0)`
      }
      if (el._seen !== seen) { el._seen = seen; el.classList.toggle('is-up', seen) }
    })
  }

  /** An arrow at the edge of the picture: the nearest one he has not found is that way. */
  _way(k, angle) {
    const el = this.$.way
    let show = k >= 0 && this.focus < 0
    if (show) {
      _p.copy(this.frames[k].mid).applyQuaternion(_q.copy(this.camera.quaternion).invert())
      const half = Math.tan(this._fov * D2R / 2)
      const onScreen = _p.z < 0 && Math.abs(_p.x / -_p.z) < half * window.innerWidth / window.innerHeight * 0.8 && Math.abs(_p.y / -_p.z) < half * 0.6
      if (onScreen && angle < 40) show = false
      else {
        const a = Math.atan2(_p.y, _p.x), w = window.innerWidth, h = window.innerHeight
        const cy = h * this._aim, rx = w / 2 - 44, ry = Math.max(40, cy - 96), s = 1 / Math.max(Math.abs(Math.cos(a)) / rx, Math.abs(Math.sin(a)) / ry)
        el.style.transform = `translate(${(w / 2 + Math.cos(a) * s).toFixed(1)}px, ${(cy - Math.sin(a) * s).toFixed(1)}px) translate(-50%, -50%) rotate(${(-a / D2R).toFixed(1)}deg)`
        el.style.setProperty('--sc', CONSTELLATIONS[k].color)
      }
    }
    if (el._show !== show) { el._show = show; el.classList.toggle('is-up', show) }
  }

  _shoot(dt, calm) {
    const s = this._streak
    if (s.t <= 0) {
      this.streak.visible = false
      if (calm || (s.wait -= dt) > 0) return
      s.wait = 7 + Math.random() * 11; s.t = 1
      // it crosses near where he is looking, falling
      at(this.yaw + (Math.random() - 0.5) * 50, THREE.MathUtils.clamp(this.pitch + 8 + Math.random() * 22, 24, 80), s.from)
      s.axis.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().cross(s.from).normalize()
      if (V().crossVectors(s.axis, s.from).y > 0) s.axis.negate()   // downhill
      return
    }
    s.t -= dt / 0.75
    const k = 1 - Math.max(0, s.t), head = _a.copy(s.from).applyAxisAngle(s.axis, k * 17 * D2R), tail = _b.copy(s.from).applyAxisAngle(s.axis, Math.max(0, k * 17 - 7) * D2R)
    const side = _p.crossVectors(head, tail).normalize().multiplyScalar(Math.tan(0.13 * D2R) * R), p = this.streak.geometry.attributes.position
    p.setXYZ(0, tail.x * R, tail.y * R, tail.z * R); p.setXYZ(1, tail.x * R, tail.y * R, tail.z * R)
    p.setXYZ(2, head.x * R + side.x, head.y * R + side.y, head.z * R + side.z); p.setXYZ(3, head.x * R - side.x, head.y * R - side.y, head.z * R - side.z)
    p.needsUpdate = true
    this.streak.material.uniforms.uA.value = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 1.5
    this.streak.visible = true
  }

  /** The camera takes the phone's own bearing; the way it faced when he switched this on is where he was looking. */
  _fromPhone() {
    const m = this._motion, orient = (screen.orientation?.angle ?? window.orientation ?? 0) * D2R
    _e.set(m.b * D2R, m.a * D2R, -m.g * D2R, 'YXZ')
    _q.setFromEuler(_e).multiply(_flat).multiply(_q2.setFromAxisAngle(_Z, -orient))
    const f = _a.set(0, 0, -1).applyQuaternion(_q), heading = Math.atan2(f.x, -f.z) / D2R
    if (m.turn == null) m.turn = this.yaw - heading
    this.camera.quaternion.copy(_q2.setFromAxisAngle(_Y, -m.turn * D2R)).multiply(_q)
    this.yaw = heading + m.turn; this.pitch = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)) / D2R
  }

  render(renderer) {
    this.uniforms.uPx.value = renderer.getPixelRatio()
    renderer.render(this.scene, this.camera)
  }

  /** Dev: point the telescope (degrees round, degrees up). */
  look(yaw, pitch, fov = this.fov) { this.yaw = yaw; this.pitch = pitch; this.fov = fov; this._vy = this._vp = 0; if (this._motion) this._motion.live = false }
}

const _fwd = V(), _p = V(), _a = V(), _b = V(), _Y = V(0, 1, 0), _Z = V(0, 0, 1)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler()
const _flat = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)   // the phone lying flat looks at the ground: tip the camera up to match
