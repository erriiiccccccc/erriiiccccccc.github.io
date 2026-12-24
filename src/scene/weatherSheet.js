import * as THREE from 'three'

// Everything the weather carries that has a shape worth looking at, painted once on one sheet: sixteen
// squares, four by four. scene/Weather.js cuts them out. Painted in code, so there is no file to load.
const N = 256, SIDE = 4
export const SHEET = { seed: 0, seed2: 1, leaf: 2, leaf2: 3, petal: 4, petal2: 5, blossom: 6, crystal: 7, crystal2: 8, crystal3: 9, ash: 10, ash2: 11, burning2: 12, spray: 13, butterfly: 14, burning: 15 }

let _s = 7
const r = (a = 1, b) => { _s = (_s * 16807) % 2147483647; const k = _s / 2147483647; return b === undefined ? k * a : a + k * (b - a) }
const TAU = Math.PI * 2

/** A dandelion seed: a parasol of fine feathered hairs on a long stalk, the brown seed hanging under it. `lean`: seen from a little to one side. */
function seed(g, lean) {
  const cx = 128 + lean * 10, cy = 138
  // the haze all those hairs make together
  const haze = g.createRadialGradient(cx, cy, 6, cx, cy - 12, 108)
  haze.addColorStop(0, 'rgba(255,255,255,.34)'); haze.addColorStop(0.55, 'rgba(255,255,255,.17)'); haze.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = haze
  g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 108, -Math.PI * 1.0 + lean * 0.14, 0 + lean * 0.14); g.closePath(); g.fill()
  g.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const k = i / 45, a = -Math.PI / 2 + (k - 0.5) * 2.95 + lean * 0.14 + r(-0.03, 0.03), L = (i % 2 ? 104 : 84) * (0.94 + r(0.1)) * (0.86 + 0.14 * Math.cos((k - 0.5) * 3))
    const ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L, mx = cx + Math.cos(a) * L * 0.5, my = cy + Math.sin(a) * L * 0.5 - 7          // they arch, like an umbrella's ribs
    const ink = g.createLinearGradient(cx, cy, ex, ey)
    ink.addColorStop(0, 'rgba(255,255,255,1)'); ink.addColorStop(0.7, 'rgba(255,255,255,.95)'); ink.addColorStop(1, 'rgba(255,255,255,.55)')
    g.strokeStyle = ink; g.lineWidth = 2.1
    g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke()
    // each hair is a feather itself
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.6)'
    for (let j = 3; j < 9; j++) {
      const t = j / 9, x = (1 - t) ** 2 * cx + 2 * t * (1 - t) * mx + t * t * ex, y = (1 - t) ** 2 * cy + 2 * t * (1 - t) * my + t * t * ey
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + s * 0.6) * 9, y + Math.sin(a + s * 0.6) * 9); g.stroke() }
    }
  }
  g.fillStyle = '#fffdf2'; g.beginPath(); g.arc(cx, cy, 5, 0, TAU); g.fill()
  // the stalk, a little bent, and the seed
  const bx = 128 - lean * 6, by = 214
  g.strokeStyle = '#efe9d2'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx - lean * 9, 178, bx, by); g.stroke()
  g.save(); g.translate(bx, by + 13); g.rotate(lean * 0.12)
  const b = g.createLinearGradient(-7, 0, 7, 0); b.addColorStop(0, '#6d4a2c'); b.addColorStop(0.45, '#b98550'); b.addColorStop(1, '#7a5432')
  g.fillStyle = b; g.beginPath(); g.moveTo(0, -17); g.bezierCurveTo(8, -9, 8, 8, 0, 21); g.bezierCurveTo(-8, 8, -8, -9, 0, -17); g.fill()
  g.strokeStyle = 'rgba(70,44,24,.7)'; g.lineWidth = 1; for (const x of [-3, 0, 3]) { g.beginPath(); g.moveTo(x * 0.4, -13); g.quadraticCurveTo(x * 1.4, 2, x * 0.3, 17); g.stroke() }
  g.restore()
}

/** A leaf, stalk down: `n` toothed along its edge, veins, light on one half. */
function leaf(g, wide, colours, teeth) {
  const edge = (side) => { const p = []; for (let i = 0; i <= 28; i++) { const t = i / 28, w = Math.sin(Math.PI * Math.pow(t, 0.72)) * wide * (1 - 0.12 * t) + (teeth && i > 1 && i < 27 ? (i % 2 ? 4.5 : -1) : 0); p.push([128 + side * w + 9 * Math.sin(t * 2.4), 216 - t * 188]) } return p }
  const L = edge(-1), R = edge(1), mid = (t) => [128 + 9 * Math.sin(t * 2.4), 216 - t * 188]
  const half = (P, c0, c1) => { const q = g.createLinearGradient(0, 216, 0, 28); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); g.moveTo(...mid(0)); P.forEach(p => g.lineTo(...p)); for (let i = 20; i >= 0; i--) g.lineTo(...mid(i / 20)); g.fill() }
  half(L, colours[0], colours[1]); half(R, colours[2], colours[3])
  g.lineCap = 'round'; g.strokeStyle = colours[4]
  g.lineWidth = 4.2; g.beginPath(); g.moveTo(125, 246); g.quadraticCurveTo(126, 230, ...mid(0)); for (let i = 1; i <= 20; i++) g.lineTo(...mid(i / 20)); g.stroke()
  g.lineWidth = 1.9
  for (let i = 1; i < 8; i++) { const t = i / 8.6, [x, y] = mid(t), w = Math.sin(Math.PI * Math.pow(t + 0.09, 0.72)) * wide * 0.8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * w * 0.55, y - 7, x + s * w, y - 24); g.stroke() } }
}

/** One cherry petal, its heart down, the nick at its tip. */
function petalPath(g, w, h) {
  g.beginPath(); g.moveTo(0, h * 0.5)
  g.bezierCurveTo(-w * 0.35, h * 0.32, -w * 0.62, -h * 0.02, -w * 0.47, -h * 0.32)
  g.bezierCurveTo(-w * 0.4, -h * 0.47, -w * 0.17, -h * 0.53, -w * 0.07, -h * 0.47)
  g.lineTo(0, -h * 0.375); g.lineTo(w * 0.08, -h * 0.475)
  g.bezierCurveTo(w * 0.2, -h * 0.53, w * 0.42, -h * 0.45, w * 0.48, -h * 0.3)
  g.bezierCurveTo(w * 0.61, 0, w * 0.33, h * 0.33, 0, h * 0.5); g.closePath()
}
function petal(g, w, h, c) {
  const q = g.createRadialGradient(0, h * 0.5, 4, 0, h * 0.1, h * 0.85)
  q.addColorStop(0, c[0]); q.addColorStop(0.35, c[1]); q.addColorStop(1, c[2])
  petalPath(g, w, h); g.fillStyle = q; g.fill()
  g.save(); petalPath(g, w, h); g.clip()
  g.strokeStyle = c[3]; g.lineWidth = Math.max(1, w * 0.012)
  for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(0, h * 0.5); g.quadraticCurveTo(i * w * 0.1, h * 0.1, i * w * 0.13, -h * 0.36); g.stroke() }
  const s = g.createLinearGradient(-w * 0.5, 0, w * 0.5, 0); s.addColorStop(0, 'rgba(255,255,255,.42)'); s.addColorStop(0.5, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(190,60,110,.16)')
  g.fillStyle = s; g.fillRect(-w, -h, w * 2, h * 2); g.restore()
}
function blossom(g) {
  g.translate(128, 128)
  for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * TAU / 5); g.translate(0, -57); petal(g, 92, 108, ['#f0679a', '#ffb4cf', '#ffe6ef', 'rgba(226,110,155,.4)']); g.restore() }
  g.lineCap = 'round'
  for (let i = 0; i < 17; i++) { const a = i / 17 * TAU + r(0.2), l = r(22, 40), x = Math.cos(a) * l, y = Math.sin(a) * l; g.strokeStyle = '#f7a9c4'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, y); g.stroke(); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill() }
  g.fillStyle = '#c9e08a'; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill()
}

/** A snow crystal: six arms alike. `arm(g)` paints one, going up from the middle, 112 long. */
function crystal(g, arm) {
  g.translate(128, 128); g.lineCap = 'round'; g.lineJoin = 'round'
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 118); glow.addColorStop(0, 'rgba(214,236,255,.30)'); glow.addColorStop(1, 'rgba(214,236,255,0)')
  g.fillStyle = glow; g.fillRect(-128, -128, 256, 256)
  for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); arm(g); g.restore() }
}
const line = (g, w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke() }
const twigs = (g, w, list) => { for (const [y, l] of list) for (const s of [-1, 1]) line(g, w, 0, -y, s * l * 0.866, -y - l * 0.5) }
const fern = (g) => {                                                        // a fern: branches with branches
  g.strokeStyle = '#ffffff'; line(g, 6, 0, 0, 0, -112); twigs(g, 4.4, [[34, 30], [54, 34], [74, 25], [92, 14]])
  for (const [y, l] of [[34, 30], [54, 34], [74, 25]]) for (const s of [-1, 1]) for (const k of [0.45, 0.75]) { const x = s * l * k * 0.866, z = -y - l * k * 0.5; line(g, 2.6, x, z, x, z - 11); line(g, 2.6, x, z, x + s * 9, z + 3) }
}
const star = (g) => {                                                        // broad plates at the ends of the arms, a hexagon in the middle
  const p = g.createLinearGradient(0, -40, 0, -112); p.addColorStop(0, 'rgba(214,236,255,.55)'); p.addColorStop(1, 'rgba(255,255,255,.95)')
  g.fillStyle = p; g.strokeStyle = '#ffffff'
  g.beginPath(); g.moveTo(0, -52); g.lineTo(17, -68); g.lineTo(17, -92); g.lineTo(0, -112); g.lineTo(-17, -92); g.lineTo(-17, -68); g.closePath(); g.fill(); g.lineWidth = 3.4; g.stroke()
  line(g, 6, 0, 0, 0, -106); twigs(g, 4, [[28, 17]])
  g.lineWidth = 4; g.beginPath(); g.moveTo(-19, -33); g.lineTo(19, -33); g.stroke()
}
const needle = (g) => {                                                      // plain and slender, a bead at each tip
  g.strokeStyle = '#ffffff'; line(g, 5, 0, 0, 0, -100); twigs(g, 4, [[46, 26], [70, 20]]); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, -106, 7, 0, TAU); g.fill()
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 23, -59.5, 4, 0, TAU); g.fill() }
  g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 21, -Math.PI / 2 - 0.53, -Math.PI / 2 + 0.53); g.stroke()
}

/** A torn scrap of burnt paper. */
function scrap(g) {
  const P = []; const n = 34
  for (let i = 0; i < n; i++) { const a = i / n * TAU, l = 84 * (0.72 + 0.2 * Math.sin(a * 2 + r(0.6)) + r(-0.13, 0.17)); P.push([128 + Math.cos(a) * l, 128 + Math.sin(a) * l * 0.74]) }
  const path = () => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath() }
  path(); const q = g.createLinearGradient(60, 60, 200, 200); q.addColorStop(0, '#b9b2b3'); q.addColorStop(0.5, '#8d8689'); q.addColorStop(1, '#6c6569'); g.fillStyle = q; g.fill()
  g.save(); path(); g.clip()
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${i % 2 ? '222,216,214' : '70,64,68'},${r(0.12, 0.4)})`; g.lineWidth = r(1, 3.5); const x = r(40, 210), y = r(60, 190); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r(-30, 30), y + r(-20, 20), x + r(-50, 50), y + r(-34, 34)); g.stroke() }
  g.restore()
}

/** A scrap with the fire still eating into it from one side: white hot at the edge, dying to black, sparks coming off. */
function burning(g) {
  const P = []; const n = 40
  for (let i = 0; i < n; i++) { const a = i / n * TAU, l = 78 * (0.76 + 0.16 * Math.sin(a * 2 + 1) + r(-0.12, 0.15)); P.push([124 + Math.cos(a) * l * 1.05, 128 + Math.sin(a) * l * 0.8]) }
  const path = () => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath() }
  const glow = g.createRadialGradient(176, 132, 4, 172, 130, 84); glow.addColorStop(0, 'rgba(255,140,40,.75)'); glow.addColorStop(0.45, 'rgba(255,96,24,.28)'); glow.addColorStop(1, 'rgba(255,80,20,0)')
  g.fillStyle = glow; g.fillRect(0, 0, 256, 256)
  path(); const q = g.createLinearGradient(44, 110, 206, 140)
  q.addColorStop(0, '#2a2023'); q.addColorStop(0.36, '#4a2320'); q.addColorStop(0.56, '#b5381a'); q.addColorStop(0.76, '#ff7a24'); q.addColorStop(0.92, '#ffc45c'); q.addColorStop(1, '#fff0b8')
  g.fillStyle = q; g.fill()
  g.save(); path(); g.clip()
  for (let i = 0; i < 34; i++) { const x = r(50, 200), y = r(60, 196), hot = (x - 50) / 150; g.strokeStyle = r() < 0.5 ? `rgba(30,14,14,${r(0.2, 0.6)})` : `rgba(255,${120 + hot * 110 | 0},${40 + hot * 60 | 0},${r(0.25, 0.8)})`; g.lineWidth = r(1.5, 5); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r(-20, 20), y + r(-16, 16), x + r(-34, 34), y + r(-24, 24)); g.stroke() }
  g.restore()
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#ffcf70' : '#ff8a2e'; g.beginPath(); g.arc(r(196, 240), r(80, 176), r(1.5, 4), 0, TAU); g.fill() }
}

/** A handful of sea thrown up: drops of every size, the biggest in front. */
function spray(g) {
  const mist = g.createRadialGradient(128, 134, 4, 128, 134, 96); mist.addColorStop(0, 'rgba(216,238,255,.22)'); mist.addColorStop(1, 'rgba(216,238,255,0)'); g.fillStyle = mist; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 90; i++) {
    const a = r(TAU), l = Math.pow(r(), 0.7) * 104, x = 128 + Math.cos(a) * l, y = 128 + Math.sin(a) * l * 0.8, s = r(1, 3) + (r() < 0.16 ? r(2, 5) : 0)
    const q = g.createRadialGradient(x - s * 0.3, y - s * 0.3, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.6, 'rgba(196,226,250,.75)'); q.addColorStop(1, 'rgba(150,200,240,.1)')
    g.globalAlpha = 1 - l / 130; g.fillStyle = q; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill()
  }
  g.globalAlpha = 1
}
/** A butterfly from above, wings open: the shader folds them. */
function butterfly(g) {
  for (const s of [-1, 1]) {
    g.save(); g.translate(128, 128); g.scale(s, 1)
    const wing = (path, c0, c1) => { const q = g.createRadialGradient(8, 0, 4, 40, -10, 104); q.addColorStop(0, c0); q.addColorStop(0.62, c1); q.addColorStop(1, '#1b2350'); g.beginPath(); path(); g.fillStyle = q; g.fill(); g.strokeStyle = '#131a3c'; g.lineWidth = 5; g.stroke() }
    wing(() => { g.moveTo(4, 6); g.bezierCurveTo(22, 14, 62, 22, 72, 46); g.bezierCurveTo(80, 72, 52, 92, 34, 78); g.bezierCurveTo(18, 62, 8, 34, 4, 6) }, '#c9efff', '#6fb0f2')
    wing(() => { g.moveTo(4, 0); g.bezierCurveTo(18, -52, 62, -98, 104, -88); g.bezierCurveTo(118, -66, 96, -14, 66, 6); g.bezierCurveTo(44, 18, 18, 12, 4, 0) }, '#e6f8ff', '#7cc0ff')
    g.strokeStyle = 'rgba(24,36,86,.75)'; g.lineWidth = 2.2
    for (const [x, y] of [[96, -80], [104, -56], [88, -20], [62, 2]]) { g.beginPath(); g.moveTo(6, 0); g.quadraticCurveTo(x * 0.5, y * 0.75, x, y); g.stroke() }
    g.fillStyle = '#ffffff'; for (const [x, y, q] of [[94, -76, 4], [101, -62, 3.4], [97, -45, 3], [60, 62, 3.4], [47, 74, 3]]) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill() }
    g.strokeStyle = '#131a3c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(2, -26); g.quadraticCurveTo(8, -52, 22, -60); g.stroke()
    g.restore()
  }
  g.fillStyle = '#131a3c'; g.beginPath(); g.ellipse(128, 132, 6, 34, 0, 0, TAU); g.fill()
}

const PAINT = [
  g => seed(g, 0.35), g => seed(g, -1.5),
  g => leaf(g, 50, ['#4c8f36', '#8ccf52', '#3f7d30', '#6cb844', '#cdeb9a'], true), g => leaf(g, 31, ['#8fae3a', '#dbe06a', '#7c9c33', '#c2cf55', '#f4f3b4'], false),
  g => { g.translate(128, 128); petal(g, 176, 212, ['#f27ba8', '#ffc0d6', '#fff0f5', 'rgba(226,110,155,.32)']) }, g => { g.translate(128, 128); g.rotate(0.2); petal(g, 142, 210, ['#e65c92', '#ff9fc2', '#ffd6e5', 'rgba(205,80,135,.35)']) },
  blossom, g => crystal(g, fern), g => crystal(g, star), g => crystal(g, needle),
  g => scrap(g, false), g => { g.translate(128, 128); g.rotate(1.1); g.translate(-128, -128); scrap(g, false) },
  g => { g.translate(128, 128); g.rotate(2.2); g.translate(-128, -128); burning(g) }, spray, butterfly, burning,
]

let _sheet = null
/** The sheet, painted the first time it is asked for. */
export function weatherSheet() {
  if (_sheet) return _sheet
  _s = 7
  const c = document.createElement('canvas'); c.width = c.height = N
  const g = c.getContext('2d', { willReadFrequently: true }), W = N * SIDE, all = new Uint8Array(W * W * 4)
  PAINT.forEach((paint, n) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.save(); paint(g); g.restore()
    const d = g.getImageData(0, 0, N, N).data
    // the clear part takes the picture's own average colour, so that no dark rim creeps in as it shrinks
    let R = 0, G = 0, B = 0, A = 1
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; R += d[i] * a; G += d[i + 1] * a; B += d[i + 2] * a; A += a }
    R /= A; G /= A; B /= A
    const ox = (n % SIDE) * N, oy = Math.floor(n / SIDE) * N
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, o = ((oy + y) * W + ox + x) * 4, a = d[i + 3], rim = Math.min(x, y, N - 1 - x, N - 1 - y) < 3 ? 0 : 1
      all[o] = a > 24 ? d[i] : R; all[o + 1] = a > 24 ? d[i + 1] : G; all[o + 2] = a > 24 ? d[i + 2] : B; all[o + 3] = a * rim
    }
  })
  const t = _sheet = new THREE.DataTexture(all, W, W, THREE.RGBAFormat)
  t.colorSpace = THREE.NoColorSpace          // the weather's shader writes the screen's own colours
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4
  t.name = 'weather sheet'
  t.needsUpdate = true
  return t
}
