import * as THREE from 'three'

// Snow coming down: over the whole of Arctic while he walks on it, and round Hui Sin while you talk
// to her. Real flakes in the 3D world, so they pass behind things and in front of them, small far
// off and big and soft near the lens. Three kinds fall together: fine powder, soft round flakes, and
// a few six-armed crystals that turn as they drift and catch the light now and then. Outdoors a
// slow wind leans them all the same way and lets go again (`blow`).
//
// One draw call, and all the movement is in the vertex shader: nothing is updated per flake on the
// CPU. The flakes live in a box in the space of whatever this is added to (y up) and wrap round it
// from top to bottom, so there is no start or end to the fall.

const VERT = /* glsl */ `
  attribute vec3  aSeed;       // where in the box (0..1 each way)
  attribute vec4  aKind;       // x: size in world units, y: fall speed, z: kind (0 powder, 1 soft, 2 crystal), w: a random 0..1
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPx;           // pixels per world unit at distance 1
  uniform vec3  uBox;          // the box: width, height, depth
  uniform float uFloor;        // the bottom of the box
  uniform vec2  uWind;         // how far the wind has carried them so far (x, z)
  varying float vAlpha;
  varying float vKind;
  varying float vTurn;
  varying float vGlint;

  void main() {
    float r = aKind.w;
    float fall = fract(aSeed.y + uTime * aKind.y / uBox.y);
    vec3 p = vec3((aSeed.x - 0.5) * uBox.x, uFloor + (1.0 - fall) * uBox.y, (aSeed.z - 0.5) * uBox.z);
    // each flake wanders on its own slow path, the big ones more than the powder
    float wander = 0.18 + aKind.z * 0.16;
    p.x += sin(uTime * (0.35 + r * 0.5) + r * 40.0) * wander + uTime * 0.05;
    p.z += cos(uTime * (0.28 + r * 0.4) + r * 23.0) * wander * 0.8;
    // the wind takes the light powder further than the heavy crystals
    p.xz += uWind * (1.15 - aKind.z * 0.22 + r * 0.2);
    p.x = (fract(p.x / uBox.x + 0.5) - 0.5) * uBox.x;
    p.z = (fract(p.z / uBox.z + 0.5) - 0.5) * uBox.z;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    float size = aKind.x * uPx / max(dist, 0.001);
    gl_PointSize = clamp(size, 1.0, 90.0);
    gl_Position = projectionMatrix * mv;

    // in softly at the top, out softly at the snow; gone before one fills the lens
    float edge = smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.9, 1.0, fall));
    float near = smoothstep(0.35, 1.1, dist);
    // a flake too small to draw fades rather than flickering between one pixel and none
    float tiny = clamp(size, 0.35, 1.0);
    vAlpha = uOpacity * edge * near * tiny * (0.55 + r * 0.45);
    vKind = aKind.z;
    vTurn = uTime * (0.25 + r * 0.6) * (r > 0.5 ? 1.0 : -1.0) + r * 6.2832;
    // now and then a crystal catches the light
    vGlint = pow(max(0.0, sin(uTime * (0.9 + r * 1.3) + r * 90.0)), 14.0);
  }
`

const FRAG = /* glsl */ `
  precision mediump float;
  varying float vAlpha;
  varying float vKind;
  varying float vTurn;
  varying float vGlint;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float a;
    vec3 col = vec3(1.0);
    if (vKind < 1.5) {
      // powder and soft flakes: a bright heart and a soft rim (the soft ones softer)
      a = smoothstep(0.5, mix(0.18, 0.02, step(0.5, vKind)), d);
      a *= mix(1.0, 0.8, step(0.5, vKind));
    } else {
      // a crystal: six arms, each with a pair of barbs, turning as it falls
      float c = cos(vTurn), s = sin(vTurn);
      vec2 q = mat2(c, -s, s, c) * uv;
      float ang = atan(q.y, q.x);
      float seg = 1.0471976;                              // sixty degrees
      float fold = abs(mod(ang + seg * 0.5, seg) - seg * 0.5);
      vec2 f = vec2(cos(fold), sin(fold)) * d;            // folded into one arm, lying along x
      float arm = smoothstep(0.03, 0.006, f.y) * smoothstep(0.47, 0.40, f.x);
      float barb = 0.0;
      for (int i = 0; i < 2; i++) {
        float at = 0.17 + float(i) * 0.13;
        vec2 b = f - vec2(at, 0.0);
        float along = b.x * 0.5 + b.y * 0.866;            // sixty degrees off the arm
        float off = abs(-b.x * 0.866 + b.y * 0.5);
        barb += smoothstep(0.022, 0.004, off) * step(0.0, along) * smoothstep(0.11 - float(i) * 0.03, 0.07 - float(i) * 0.03, along);
      }
      float heart = smoothstep(0.07, 0.0, d);
      a = clamp(arm + barb + heart, 0.0, 1.0);
      col = mix(vec3(0.9, 0.96, 1.0), vec3(1.0), heart);
      a = clamp(a * (0.85 + vGlint * 0.6), 0.0, 1.0);
    }
    gl_FragColor = vec4(col, a * vAlpha);
  }
`

export class Snowfall {
  /**
   * @param {object} [o]
   * @param {number} [o.count]   how many flakes
   * @param {number[]} [o.box]   the box they fall through: width, height, depth
   * @param {number} [o.floor]   the bottom of the box
   */
  constructor({ count = 700, box = [20, 9, 20], floor = -0.6 } = {}) {
    const seed = new Float32Array(count * 3), kind = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.random(); seed[i * 3 + 2] = Math.random()
      const pick = Math.random()
      const k = pick < 0.5 ? 0 : pick < 0.86 ? 1 : 2      // half powder, a third soft flakes, the rest crystals
      const r = Math.random()
      kind[i * 4]     = k === 0 ? 0.03 + r * 0.03 : k === 1 ? 0.07 + r * 0.07 : 0.16 + r * 0.14
      kind[i * 4 + 1] = k === 0 ? 0.75 + r * 0.5 : k === 1 ? 0.55 + r * 0.4 : 0.38 + r * 0.25
      kind[i * 4 + 2] = k
      kind[i * 4 + 3] = Math.random()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3))
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 4))
    this._mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: 600 },
        uBox: { value: new THREE.Vector3(...box) }, uFloor: { value: floor }, uWind: { value: new THREE.Vector2() },
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false,
    })
    this.points = new THREE.Points(geo, this._mat)
    this.points.frustumCulled = false
    this.points.raycast = () => {}
    this.points.renderOrder = 5
    this.points.visible = false
  }

  /** 0 is no snow, 1 is all of it. Hidden outright at 0, so it costs nothing while she is not on stage. */
  get opacity() { return this._mat.uniforms.uOpacity.value }
  set opacity(v) { this._mat.uniforms.uOpacity.value = v; this.points.visible = v > 0.003 }

  /**
   * Outdoors: a slow wind that comes and goes, leaning the whole fall one way and then letting it
   * hang. Call every frame while it shows; `strength` 1 is a light breeze.
   */
  blow(dt, time, strength = 1) {
    const gust = 0.5 + 0.5 * Math.sin(time * 0.11) * Math.sin(time * 0.043 + 1.3)       // 0..1, minutes long
    const dir = 0.9 * Math.sin(time * 0.031) + 0.5 * Math.sin(time * 0.017 + 2)          // it backs and veers
    const speed = (0.12 + 0.75 * gust * gust) * strength
    const w = this._mat.uniforms.uWind.value
    w.x += Math.cos(dir) * speed * dt
    w.y += Math.sin(dir) * speed * dt
  }

  /** Every frame while it shows. `pxHeight` is the height of the picture in real pixels. */
  update(time, camera, pxHeight) {
    this._mat.uniforms.uTime.value = time
    this._mat.uniforms.uPx.value = pxHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
  }
}
