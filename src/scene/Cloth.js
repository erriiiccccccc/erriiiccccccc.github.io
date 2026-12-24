// Cloth that moves in the wind: the Pirate Ship's sails and the flag at her masthead.
//
// The sheets themselves come from the world file (`pirate:sail_1`..., `pirate:flag`), each with UVs
// running 0 to 1 across it and up it. Here they get their material: the stock lit one, taught two
// things. Its corners are pushed about by a slow wind before they are drawn (a sail is held along
// its yard and fills below it; a flag is held at its hoist and ripples away from it), and what is
// printed on it sinks into a canvas weave with seams and a hem. A sail reads the right way round
// from both sides, so nobody's face is ever mirrored; a flag does not, because a real flag is not.
//
// Also drawn here: the Jalur Gemilang, and the compass rose for the sail that has no photo.
import * as THREE from 'three'
import { canvasTexture } from './propKit.js'

/** One clock for all of it: set `.value` each frame. */
export const clothTime = { value: 0 }
/** 0: still air (reduced motion), 1: the usual breeze. */
export const clothWind = { value: 1 }

const CANVAS = new THREE.Color(0xe9dcc0)

let _blank = null
/** Bare canvas, for a sail whose picture has not arrived yet (same shader, so nothing is rebuilt when it does). */
export function blankCloth() {
  if (_blank) return _blank
  return (_blank = canvasTexture(4, 4, (x, w, h) => { x.fillStyle = '#' + CANVAS.getHexString(); x.fillRect(0, 0, w, h) }))
}

/**
 * @param {object} o
 * @param {THREE.Texture} o.map   what is printed on it
 * @param {'sail'|'flag'} o.kind
 * @param {number} o.amp         how far the wind moves it, in its own units
 * @param {number} o.seed        so that no two move together
 * @param {number} o.ink         how strongly the print takes (1: full, less: washed into the cloth)
 */
export function clothMaterial({ map, kind = 'sail', amp = 0.05, seed = 0, ink = 0.94, panels = 5 }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, flatShading: true })
  const flag = kind === 'flag'
  m.userData.uniforms = {
    uTime: clothTime, uWind: clothWind,
    uAmp: { value: amp }, uSeed: { value: seed }, uInk: { value: ink }, uPanels: { value: panels },
    uCanvas: { value: CANVAS.clone() },
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uWind, uAmp, uSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float t = uTime;
          ${flag ? `
          // a flag: fast at the hoist, and each ripple grows as it runs out to the fly
          float hold = smoothstep(0.0, 0.16, uv.x);
          float run = uv.x * 8.5 - t * 6.2 + uSeed;
          float w = sin(run) * 0.62 + sin(run * 1.9 + uv.y * 3.0 + 1.3) * 0.26 + sin(t * 1.7 + uv.y * 2.0) * 0.12;
          transformed += normal * (w * uAmp * hold * (0.35 + uv.x) * uWind);` : `
          // a sail: laced along the yard, sheeted at its two lower corners, and breathing in between
          float hold = smoothstep(1.0, 0.7, uv.y) * (0.3 + 0.7 * sin(3.14159 * uv.x)) * mix(1.0, 0.45, smoothstep(0.25, 0.0, uv.y) * smoothstep(0.3, 0.0, min(uv.x, 1.0 - uv.x)));
          float w = sin(t * 1.15 + uv.x * 2.6 + uv.y * 1.8 + uSeed) * 0.55 + sin(t * 1.9 - uv.y * 4.3 + uv.x * 1.2 + uSeed * 1.7) * 0.28 + sin(t * 0.47 + uSeed * 0.6) * 0.6;
          transformed += normal * (w * uAmp * hold * uWind);`}
        }`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uInk, uPanels;
        uniform vec3 uCanvas;`)
      .replace('#include <map_fragment>', `
        vec2 cuv = vMapUv;
        ${flag ? '' : 'if (!gl_FrontFacing) cuv.x = 1.0 - cuv.x;'}
        vec3 print = texture2D(map, cuv).rgb;
        ${flag ? `
        vec3 cloth = print;
        float weave = 0.95 + 0.05 * sin(vMapUv.x * 420.0) * sin(vMapUv.y * 210.0);
        cloth *= weave;` : `
        // the print stops short of the edges and soaks into the cloth
        float inside = smoothstep(0.0, 0.035, cuv.x) * smoothstep(1.0, 0.965, cuv.x) * smoothstep(0.0, 0.045, cuv.y) * smoothstep(1.0, 0.955, cuv.y);
        vec3 cloth = mix(uCanvas, print * (0.9 + 0.1 * uCanvas), inside * uInk);
        float weave = 0.94 + 0.06 * sin(vMapUv.x * 520.0) * sin(vMapUv.y * 400.0);
        // sewn from cloths a pace wide: a darker line at each seam, a doubled hem all round
        float seam = abs(fract(vMapUv.x * uPanels) - 0.5) * 2.0;
        float line = smoothstep(0.985, 1.0, seam) * 0.22 + smoothstep(0.955, 0.97, seam) * smoothstep(0.985, 0.97, seam) * 0.07;
        float edge = min(min(vMapUv.x, 1.0 - vMapUv.x) * 1.35, min(vMapUv.y, 1.0 - vMapUv.y));
        float hem = smoothstep(0.03, 0.022, edge) * 0.16 + smoothstep(0.004, 0.0, abs(edge - 0.022)) * 0.2;
        cloth *= weave * (1.0 - line) * (1.0 - hem);`}
        diffuseColor.rgb *= cloth;`)
      // lit from behind as well: cloth lets a little light through, so its shaded side is never black
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.16;`)
  }
  m.customProgramCacheKey = () => 'cloth-' + kind
  return m
}

let _jalur = null
/**
 * The Jalur Gemilang, to its official proportions (1:2): fourteen stripes, red at the top; a blue
 * canton over the top eight stripes and half the length; in it a yellow crescent and a star of
 * fourteen points.
 */
export function malaysiaFlagTexture() {
  if (_jalur) return _jalur
  _jalur = canvasTexture(1024, 512, (x, w, h) => {
    const stripe = h / 14
    for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#cc0001'; x.fillRect(0, Math.floor(i * stripe), w, Math.ceil(stripe)) }
    const ch = stripe * 8, cw = w / 2
    x.fillStyle = '#010066'; x.fillRect(0, 0, cw, Math.round(ch))
    // the crescent: a disc with a smaller disc bitten out of its fly side
    const cy = ch / 2, R = ch * 0.34
    const cx = cw * 0.37
    x.fillStyle = '#ffcc00'
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill()
    x.fillStyle = '#010066'
    x.beginPath(); x.arc(cx + R * 0.22, cy, R * 0.86, 0, Math.PI * 2); x.fill()
    // the star, in the crescent's mouth
    const sx = cx + R * 0.72, r1 = R * 0.6, r0 = r1 * 0.44
    x.fillStyle = '#ffcc00'
    x.beginPath()
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r0 : r1
      x.lineTo(sx + Math.cos(a) * r, cy + Math.sin(a) * r)
    }
    x.closePath(); x.fill()
  })
  _jalur.anisotropy = 4
  return _jalur
}

let _rose = null
/**
 * A compass rose, inked onto bare canvas: for the sail with no photograph on it. Thirty-two points,
 * the four winds longest, a ring of degrees round them. `aspect`: the sail's width over its height.
 */
export function compassTexture(aspect = 1.6) {
  if (_rose) return _rose
  const H = 512, W = Math.round(H * aspect)
  _rose = canvasTexture(W, H, (x, w, h) => {
    x.fillStyle = '#' + CANVAS.getHexString(); x.fillRect(0, 0, w, h)
    const cx = w / 2, cy = h / 2, R = h * 0.4
    const ink = '#1f3350', red = '#a8382c'
    x.translate(cx, cy)
    // the rings
    x.strokeStyle = ink
    for (const [r, lw] of [[R * 1.0, 5], [R * 0.93, 1.6], [R * 0.6, 1.6], [R * 0.56, 3.2], [R * 0.2, 2]]) { x.lineWidth = lw; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke() }
    // the degrees: a tick every five, a longer one every fifteen
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, long = i % 3 === 0
      x.lineWidth = long ? 2.4 : 1.2
      x.beginPath(); x.moveTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); x.lineTo(Math.cos(a) * R * (long ? 0.86 : 0.895), Math.sin(a) * R * (long ? 0.86 : 0.895)); x.stroke()
    }
    // the points: each a long diamond, split down its middle into a dark half and a light one
    const point = (a, len, wide, dark, light) => {
      x.save(); x.rotate(a)
      x.fillStyle = dark; x.beginPath(); x.moveTo(0, -len); x.lineTo(wide, 0); x.lineTo(0, 0); x.closePath(); x.fill()
      x.fillStyle = light; x.beginPath(); x.moveTo(0, -len); x.lineTo(-wide, 0); x.lineTo(0, 0); x.closePath(); x.fill()
      x.strokeStyle = ink; x.lineWidth = 1.4; x.beginPath(); x.moveTo(0, -len); x.lineTo(wide, 0); x.lineTo(-wide, 0); x.closePath(); x.stroke()
      x.restore()
    }
    const pale = '#d9c9a6'
    for (let i = 0; i < 16; i++) if (i % 2) point(i / 16 * Math.PI * 2, R * 0.6, R * 0.05, ink, pale)
    for (let i = 0; i < 8; i++) if (i % 2) point(i / 8 * Math.PI * 2, R * 0.82, R * 0.09, red, pale)
    for (let i = 0; i < 4; i++) point(i / 4 * Math.PI * 2, R * 1.16, R * 0.13, ink, pale)
    // north: a fleur-de-lis of three petals above the long point
    x.save(); x.translate(0, -R * 1.2)
    x.fillStyle = red
    for (const s of [-1, 0, 1]) {
      x.save(); x.rotate(s * 0.62); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(R * 0.07, -R * 0.06, R * 0.06, -R * 0.15, 0, -R * (s ? 0.16 : 0.22)); x.bezierCurveTo(-R * 0.06, -R * 0.15, -R * 0.07, -R * 0.06, 0, 0); x.fill(); x.restore()
    }
    x.fillStyle = ink; x.fillRect(-R * 0.075, -R * 0.012, R * 0.15, R * 0.035)
    x.restore()
    x.fillStyle = red; x.beginPath(); x.arc(0, 0, R * 0.045, 0, Math.PI * 2); x.fill()
    // worn: the ink has thinned in patches
    x.setTransform(1, 0, 0, 1, 0, 0)
    let seed = 21
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 60; i++) {
      const px = rnd() * w, py = rnd() * h, r = 10 + rnd() * 40
      const g = x.createRadialGradient(px, py, 0, px, py, r)
      g.addColorStop(0, 'rgba(233, 220, 192, 0.3)'); g.addColorStop(1, 'rgba(233, 220, 192, 0)')
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2)
    }
  })
  _rose.anisotropy = 4
  return _rose
}
