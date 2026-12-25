import * as THREE from 'three'

/**
 * Glow: the bright parts of the finished frame bleed a little soft light (the sun, lava, lamps, the
 * rim of the atmosphere, stars).
 *
 * It works on the frame that has already been drawn, so the world's own rendering is untouched: no
 * change to anti-aliasing, tone mapping or any of the sky's hand-written shaders. Each frame the
 * picture is copied once, its brightest parts are shrunk to a quarter size and blurred down a small
 * chain of ever-smaller targets, and the result is added back on top. Everything after the copy
 * happens at a quarter resolution or less, which is why it is cheap.
 *
 *   const glow = new Glow(renderer)
 *   renderer.render(scene, camera); glow.render()
 */

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// The copied frame is display-space colour. Squaring it is a cheap stand-in for linear light, and it
// makes the cut-off far steeper: sunlit snow and sand stay calm, real light sources go through.
const PREFILTER = /* glsl */`
precision highp float;
uniform sampler2D map; uniform vec2 texel; uniform float threshold; uniform float knee;
varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = texture2D(map, uv).rgb; c *= c;
  float b = max(c.r, max(c.g, c.b));
  float soft = clamp(b - threshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  return c * max(soft, b - threshold) / max(b, 1e-4);
}
void main() {
  vec3 c = pick(vUv + texel * vec2(-1.0, -1.0)) + pick(vUv + texel * vec2(1.0, -1.0))
         + pick(vUv + texel * vec2(-1.0, 1.0)) + pick(vUv + texel * vec2(1.0, 1.0));
  gl_FragColor = vec4(c * 0.25, 1.0);
}
`
const DOWN = /* glsl */`
precision highp float;
uniform sampler2D map; uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(map, vUv).rgb * 4.0
         + texture2D(map, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, -1.0)).rgb
         + texture2D(map, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}
`
// A 3x3 tent of the smaller target, plus (optionally) the target of this size from the way down.
const UP = /* glsl */`
precision highp float;
uniform sampler2D map; uniform sampler2D base; uniform vec2 texel; uniform float spread;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(map, vUv).rgb * 4.0
         + (texture2D(map, vUv + texel * vec2(-1.0, 0.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, 0.0)).rgb
          + texture2D(map, vUv + texel * vec2(0.0, -1.0)).rgb + texture2D(map, vUv + texel * vec2(0.0, 1.0)).rgb) * 2.0
         + texture2D(map, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, -1.0)).rgb
         + texture2D(map, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(map, vUv + texel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 16.0 * spread, 1.0);
}
`
// Laid over the frame. The square root brings it back to display space; the tiny dither hides the
// banding a wide, faint gradient would otherwise show on a dark sky.
const FINAL = /* glsl */`
precision highp float;
uniform sampler2D map; uniform float strength;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = sqrt(max(texture2D(map, vUv).rgb, 0.0)) * strength;
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}
`

// Hot air over the crater on Lava: the part of the frame round one point is drawn again, each row of it
// pushed a little to one side and back, in waves that climb.
const HAZE_VERT = /* glsl */`
uniform vec4 box;
varying vec2 vUv; varying vec2 vIn;
void main() { vIn = position.xy; vec2 p = box.xy + position.xy * box.zw; vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }
`
const HAZE = /* glsl */`
precision highp float;
uniform sampler2D map; uniform float time; uniform float amount;
varying vec2 vUv; varying vec2 vIn;
void main() {
  float m = smoothstep(1.0, 0.2, length(vIn)) * amount;
  float rise = vUv.y * 70.0 - time * 4.2;
  vec2 off = vec2(sin(rise + vUv.x * 40.0) + 0.5 * sin(rise * 1.9 + vUv.x * 71.0 + 1.3), 0.4 * sin(rise * 1.3 + vUv.x * 23.0)) * m;
  gl_FragColor = vec4(texture2D(map, vUv + off).rgb, 1.0);
}
`

const LEVELS = 4          // quarter, eighth, sixteenth, thirty-second of the frame

export class Glow {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer, { strength = 0.42, threshold = 0.7, knee = 0.15, spread = 0.9 } = {}) {
    this.renderer = renderer
    this.enabled = true
    this.strength = strength
    this._size = new THREE.Vector2(-1, -1)
    this._buf = new THREE.Vector2()
    this._frame = null
    this._down = []
    this._up = []
    this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this._scene = new THREE.Scene()
    this._quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null)
    this._quad.frustumCulled = false
    this._scene.add(this._quad)
    const mat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
    })
    this._prefilter = mat(PREFILTER, { map: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: threshold }, knee: { value: knee } })
    this._downMat = mat(DOWN, { map: { value: null }, texel: { value: new THREE.Vector2() } })
    this._upMat = mat(UP, { map: { value: null }, base: { value: null }, texel: { value: new THREE.Vector2() }, spread: { value: spread } })
    /** Hot air to draw this frame: `{ x, y }` its middle and `{ w, h }` its half size, all in clip space (-1 to 1); `amount`, how far it bends (about 0.002); or null. */
    this.haze = null
    this._time = 0
    this._haze = new THREE.ShaderMaterial({ vertexShader: HAZE_VERT, fragmentShader: HAZE, uniforms: { map: { value: null }, box: { value: new THREE.Vector4() }, time: { value: 0 }, amount: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false })
    this._final = mat(FINAL, { map: { value: null }, strength: { value: strength } }, {
      // Screen, not add: light spills onto the dark around a bright thing, and a surface that is already
      // bright (snow, sand, the sun's disc) keeps its detail instead of washing out to white.
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, transparent: true,
    })
  }

  /** Every shader this uses, drawn once into a tiny target, so the first real frame doesn't wait for a compile. */
  warm() {
    if (!this.enabled) return
    const r = this.renderer, was = r.getRenderTarget()
    const rt = new THREE.WebGLRenderTarget(2, 2)
    for (const m of [this._prefilter, this._downMat, this._upMat, this._final, this._haze]) { this._quad.material = m; r.setRenderTarget(rt); r.render(this._scene, this._cam) }
    r.setRenderTarget(was)
    rt.dispose()
  }

  _resize(w, h) {
    this._size.set(w, h)
    this._frame?.dispose()
    for (const t of [...this._down, ...this._up]) t.dispose()
    this._frame = new THREE.FramebufferTexture(w, h)
    this._frame.minFilter = this._frame.magFilter = THREE.LinearFilter
    this._frame.generateMipmaps = false
    const target = (tw, th) => new THREE.WebGLRenderTarget(Math.max(2, tw), Math.max(2, th), {
      type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    })
    this._down = []; this._up = []
    for (let i = 0; i < LEVELS; i++) {
      const tw = Math.round(w / (4 << i)), th = Math.round(h / (4 << i))
      this._down.push(target(tw, th))
      if (i < LEVELS - 1) this._up.push(target(tw, th))
    }
  }

  _pass(material, target) {
    this._quad.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this._scene, this._cam)
  }

  /** Call straight after the world has been drawn to the screen. */
  render() {
    if (!this.enabled) return
    const r = this.renderer
    r.getDrawingBufferSize(this._buf)
    const w = this._buf.x, h = this._buf.y
    if (w < 8 || h < 8) return
    if (w !== this._size.x || h !== this._size.y) this._resize(w, h)

    r.copyFramebufferToTexture(this._frame)
    const autoClear = r.autoClear
    r.autoClear = true

    this._prefilter.uniforms.map.value = this._frame
    this._prefilter.uniforms.texel.value.set(1 / w, 1 / h)
    this._pass(this._prefilter, this._down[0])
    for (let i = 1; i < LEVELS; i++) {
      const src = this._down[i - 1]
      this._downMat.uniforms.map.value = src.texture
      this._downMat.uniforms.texel.value.set(1 / src.width, 1 / src.height)
      this._pass(this._downMat, this._down[i])
    }
    let small = this._down[LEVELS - 1]
    for (let i = LEVELS - 2; i >= 0; i--) {
      this._upMat.uniforms.map.value = small.texture
      this._upMat.uniforms.base.value = this._down[i].texture
      this._upMat.uniforms.texel.value.set(1 / small.width, 1 / small.height)
      this._pass(this._upMat, this._up[i])
      small = this._up[i]
    }

    r.autoClear = false
    if (this.haze && this.haze.amount > 0) {
      const z = this.haze, u = this._haze.uniforms
      u.map.value = this._frame; u.box.value.set(z.x, z.y, z.w, z.h); u.amount.value = z.amount; u.time.value = (this._time += 1 / 60)
      this._pass(this._haze, null)
    }
    this._final.uniforms.map.value = small.texture
    this._final.uniforms.strength.value = this.strength
    this._pass(this._final, null)
    r.autoClear = autoClear
  }
}
