import * as THREE from 'three'

/**
 * Liquid glass: one clear lens laid over the finished frame, the way Apple's is. Not a blur behind a
 * box (all a web page can usually do): the picture behind is really bent. Through the middle you see
 * straight through; round the rim the world is squeezed and pulled inward as through the curved edge
 * of a thick piece of glass, the colours part a little there, and the rim catches the light on the
 * side it faces. Over something bright (snow) the glass shades itself, so white words on it stay
 * readable.
 *
 * It can do this because the world behind is our own drawing: straight after the frame is finished,
 * the patch of it under the lens is copied, and the lens is drawn from that copy. Only that patch is
 * touched, so it costs next to nothing, and it works in every browser.
 *
 *   const glass = new LiquidGlass(renderer)
 *   glass.setRect(left, top, width, height, radius)      // CSS pixels, as getBoundingClientRect gives
 *   glass.opacity = 1
 *   renderer.render(scene, camera); glow.render(); glass.render()
 */

const VERT = /* glsl */`
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const FRAG = /* glsl */`
precision highp float;
uniform sampler2D map;
uniform vec2  origin;      // the copied patch's bottom-left corner on screen, in real pixels
uniform vec2  size;        // the patch's size
uniform vec2  centre;      // the lens's centre on screen
uniform vec2  halfSize;    // half its width and height
uniform float radius;      // its corner radius
uniform float px;          // real pixels per CSS pixel
uniform float opacity;
uniform float time;

float box(vec2 p) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}
vec3 behind(vec2 at) { return texture2D(map, (at - origin) / size).rgb; }
// a small soft blur: the glass is clear, but not a hole
vec3 soft(vec2 at, float r) {
  return (behind(at) * 2.0
        + behind(at + vec2( r, 0.0)) + behind(at + vec2(-r, 0.0))
        + behind(at + vec2(0.0,  r)) + behind(at + vec2(0.0, -r))
        + behind(at + vec2( r,  r) * 0.7) + behind(at + vec2(-r,  r) * 0.7)
        + behind(at + vec2( r, -r) * 0.7) + behind(at + vec2(-r, -r) * 0.7)) / 10.0;
}

void main() {
  vec2 p = gl_FragCoord.xy - centre;
  float d = box(p);

  // the shadow the glass throws on the world below it
  float ds = box(p + vec2(0.0, 7.0 * px));
  float shade = 0.34 * exp(-max(ds, 0.0) / (13.0 * px)) * smoothstep(-22.0 * px, 0.0, ds + 14.0 * px);

  float inside = smoothstep(0.75, -0.75, d);
  vec3 col = vec3(0.0);
  if (inside > 0.0) {
    // which way is "out" here, from the slope of the shape
    float e = 1.0;
    vec2 n = normalize(vec2(box(p + vec2(e, 0.0)) - box(p - vec2(e, 0.0)), box(p + vec2(0.0, e)) - box(p - vec2(0.0, e))) + 1e-5);
    // the bezel: 0 in the flat middle, 1 at the very rim, curved like the edge of a lens
    float bezel = min(halfSize.y * 0.92, 24.0 * px);
    float t = clamp(1.0 + d / bezel, 0.0, 1.0);
    float bend = (1.0 - sqrt(1.0 - t * t)) * bezel * 1.55;
    // red, green and blue bend by slightly different amounts
    vec2 at = gl_FragCoord.xy;
    float r = 2.6 * px;
    col.r = soft(at - n * bend * 0.90, r).r;
    col.g = soft(at - n * bend * 1.00, r).g;
    col.b = soft(at - n * bend * 1.12, r).b;

    // over something bright the glass shades itself, so the words on it keep their contrast
    vec3 mid = soft(centre + vec2(p.x * 0.6, 0.0), 9.0 * px);
    float luma = dot(mid, vec3(0.299, 0.587, 0.114));
    // (it shades towards deep ice blue, not grey: grey glass looks dirty on snow)
    float deep = smoothstep(0.34, 0.86, luma);
    float grey = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(grey), col, 1.3);                                 // a touch more colour, as glass gives
    col *= mix(vec3(1.0), vec3(0.47, 0.60, 0.80), deep);
    col = mix(col, vec3(0.80, 0.9, 1.0), 0.04);                      // the faintest cold tint

    // light on the rim: strongest where the rim faces the light (up and to the left), a quieter
    // answer on the far side, and a hairline all the way round
    vec2 light = normalize(vec2(-0.55, 0.83));
    float facing = dot(n, light);
    float rim = pow(t, 7.0);
    float line = smoothstep(2.2 * px, 0.0, -d);
    col += vec3(1.0) * rim * (0.55 * pow(max(facing, 0.0), 1.5) + 0.26 * pow(max(-facing, 0.0), 2.0));
    col += vec3(1.0) * line * (0.30 + 0.45 * abs(facing));
    // a soft sheen lying under the top edge, and a slow glint that travels along it
    float top = smoothstep(0.0, 1.0, p.y / halfSize.y);
    col += vec3(1.0) * top * top * 0.07 * (1.0 - t);
    float glint = exp(-pow((p.x / halfSize.x - sin(time * 0.25) * 0.7) * 3.2, 2.0));
    col += vec3(1.0) * glint * rim * max(facing, 0.0) * 0.35;
    // the inner edge is a little darker, which is what makes it read as thick
    col *= 1.0 - 0.16 * smoothstep(0.55, 1.0, t) * (1.0 - line);
  }
  float a = mix(shade, 1.0, inside);
  gl_FragColor = vec4(col * inside / max(a, 1e-4), a * opacity);
}
`

const PAD = 34          // CSS pixels copied round the lens: its shadow, and what the rim pulls in

export class LiquidGlass {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer
    this.opacity = 0
    this._rect = null
    this._tex = null
    this._texSize = new THREE.Vector2(-1, -1)
    this._buf = new THREE.Vector2()
    this._at = new THREE.Vector2()
    this._vp = new THREE.Vector4()
    this._sc = new THREE.Vector4()
    this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this._scene = new THREE.Scene()
    this._mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
      uniforms: {
        map: { value: null }, origin: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) },
        centre: { value: new THREE.Vector2() }, halfSize: { value: new THREE.Vector2(1, 1) }, radius: { value: 1 },
        px: { value: 1 }, opacity: { value: 0 }, time: { value: 0 },
      },
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._mat)
    quad.frustumCulled = false
    this._scene.add(quad)
  }

  /** Where the lens is, in CSS pixels from the top left of the canvas (what getBoundingClientRect gives). */
  setRect(left, top, width, height, radius) {
    this._rect ??= {}
    Object.assign(this._rect, { left, top, width, height, radius })
  }

  /** Its shader, drawn once into a tiny target, so the first time it shows doesn't wait for a compile. */
  warm() {
    const r = this.renderer, was = r.getRenderTarget()
    const rt = new THREE.WebGLRenderTarget(2, 2)
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
    blank.needsUpdate = true
    this._mat.uniforms.map.value = blank
    r.setRenderTarget(rt); r.render(this._scene, this._cam); r.setRenderTarget(was)
    this._mat.uniforms.map.value = this._tex
    rt.dispose(); blank.dispose()
  }

  /** Call straight after the frame (and its glow) has been drawn to the screen. */
  render(time = 0) {
    const R = this._rect
    if (!R || this.opacity < 0.004 || R.width < 8 || R.height < 8) return
    const r = this.renderer
    if (r.getRenderTarget() !== null) return
    r.getDrawingBufferSize(this._buf)
    const bw = this._buf.x, bh = this._buf.y
    const cssH = r.domElement.clientHeight || bh
    const px = bh / cssH
    // the patch, in real pixels with y up, kept on the screen
    let x0 = Math.floor((R.left - PAD) * px), x1 = Math.ceil((R.left + R.width + PAD) * px)
    let y0 = Math.floor(bh - (R.top + R.height + PAD) * px), y1 = Math.ceil(bh - (R.top - PAD) * px)
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(bw, x1); y1 = Math.min(bh, y1)
    const w = x1 - x0, h = y1 - y0
    if (w < 8 || h < 8) return
    if (w !== this._texSize.x || h !== this._texSize.y) {
      this._tex?.dispose()
      this._tex = new THREE.FramebufferTexture(w, h)
      this._tex.minFilter = this._tex.magFilter = THREE.LinearFilter
      this._tex.generateMipmaps = false
      this._texSize.set(w, h)
    }
    r.copyFramebufferToTexture(this._tex, this._at.set(x0, y0))

    const u = this._mat.uniforms
    u.map.value = this._tex
    u.origin.value.set(x0, y0)
    u.size.value.set(w, h)
    u.centre.value.set((R.left + R.width / 2) * px, bh - (R.top + R.height / 2) * px)
    u.halfSize.value.set(R.width / 2 * px, R.height / 2 * px)
    u.radius.value = Math.min(R.radius, R.height / 2, R.width / 2) * px
    u.px.value = px
    u.opacity.value = this.opacity
    u.time.value = time

    r.getViewport(this._vp); r.getScissor(this._sc)
    const scissorWas = r.getScissorTest(), autoClear = r.autoClear
    const dpr = r.getPixelRatio()
    r.autoClear = false
    r.setScissorTest(true)
    r.setViewport(x0 / dpr, y0 / dpr, w / dpr, h / dpr)
    r.setScissor(x0 / dpr, y0 / dpr, w / dpr, h / dpr)
    try { r.render(this._scene, this._cam) } finally {
      r.setViewport(this._vp); r.setScissor(this._sc); r.setScissorTest(scissorWas)
      r.autoClear = autoClear
    }
  }
}
