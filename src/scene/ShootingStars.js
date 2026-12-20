import * as THREE from 'three'

// The sky's passing moments: shooting stars and star glints, each rolled for rarity and
// placed somewhere in the part of the sky the camera can actually see (the old ones fell
// in a cap overhead, mostly off screen).
//
//   Shooting stars                         Glints (a star that flares for a second)
//     common   thin white streak             common   small white sparkle
//     bright   longer, gold, glowing head    bright   bigger, gold or blue-white
//     rare     slow coloured fireball        rare     a slow, large flare
//     shower   a handful from one radiant
//
// Not updated under reduced motion (main.js), so none of it appears there.

const SKY_R  = 155
const SLOTS  = 20             // sprites shared by the glints and the meteor heads
const SEGS   = 28             // points in a trail

const WHITE = [1.0, 0.97, 0.88], GOLD = [1.0, 0.82, 0.42], ICE = [0.72, 0.88, 1.0]
const RARE_TINTS = [[0.45, 0.9, 1.0], [0.74, 0.58, 1.0], [1.0, 0.6, 0.8], [0.55, 1.0, 0.8]]

const METEORS = {
  common: { trail: 22, life: [0.7, 1.4], speed: [70, 130], alpha: 0.95, head: 0 },
  bright: { trail: 40, life: [1.1, 1.7], speed: [60, 95],  alpha: 1.0,  head: 26 },
  rare:   { trail: 62, life: [1.9, 2.6], speed: [38, 58],  alpha: 1.0,  head: 44 },
}
const GLINTS = {
  common: { size: [16, 24], life: [0.7, 1.3] },
  bright: { size: [28, 40], life: [1.1, 1.8] },
  rare:   { size: [54, 72], life: [2.4, 3.4] },
}

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const _v = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3()

export class ShootingStars {
  constructor() {
    this.group       = new THREE.Group()
    this._meteors    = []
    this._glints     = []
    this._queue      = []                    // a shower's meteors, waiting their turn
    this._nextMeteor = rand(3, 7)
    this._nextGlint  = rand(1, 3)

    this._trailMat = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Vector3(...WHITE) } },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        void main() {
          vAlpha      = alpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        varying float vAlpha;
        void main() {
          // white-hot at the head, the tint along the tail
          gl_FragColor = vec4(mix(tint, vec3(1.0, 0.98, 0.92), vAlpha * vAlpha), vAlpha);
        }
      `,
      transparent: true,
      depthWrite:  false,
      blending:    THREE.AdditiveBlending,
    })
    // Never drawn: a trail with the real layout, so the start-up warm-up compiles the trails' shader
    // (otherwise the first shooting star compiled it on the spot, mid-play).
    const seed = new THREE.BufferGeometry()
    seed.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGS * 3), 3))
    seed.setAttribute('alpha',    new THREE.BufferAttribute(new Float32Array(SEGS), 1))
    const warm = new THREE.Line(seed, this._trailMat)
    warm.visible = false
    this.group.add(warm)

    // One Points object for every sprite: a slot is a glint or a meteor's glowing head.
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SLOTS * 3), 3))
    geo.setAttribute('color',    new THREE.BufferAttribute(new Float32Array(SLOTS * 3), 3))
    geo.setAttribute('spark',    new THREE.BufferAttribute(new Float32Array(SLOTS * 3), 3))   // size px, alpha, rays
    this._sparkGeo = geo
    this._slots    = Array.from({ length: SLOTS }, () => null)      // what holds each slot
    this._sparks   = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { dpr: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        attribute vec3 color;
        attribute vec3 spark;
        uniform float dpr;
        varying vec3  vColor;
        varying float vAlpha;
        varying float vRays;
        void main() {
          vColor = color; vAlpha = spark.y; vRays = spark.z;
          gl_PointSize = spark.x * dpr;
          gl_Position  = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3  vColor;
        varying float vAlpha;
        varying float vRays;
        void main() {
          vec2  uv   = gl_PointCoord - vec2(0.5);
          float d    = length(uv);
          float glow = pow(max(0.0, 1.0 - d * 2.0), 2.6);
          float core = pow(max(0.0, 1.0 - d * 5.0), 1.5);
          // four thin rays, fading to nothing before the edge of the sprite
          float fade = max(0.0, 1.0 - d * 2.0);
          float rays = (exp(-abs(uv.y) * 70.0) + exp(-abs(uv.x) * 70.0)) * fade * fade;
          float a    = (glow * 0.55 + core + rays * vRays * 0.9) * vAlpha;
          gl_FragColor = vec4(mix(vColor, vec3(1.0), core), a);
        }
      `,
      transparent: true,
      depthWrite:  false,
      blending:    THREE.AdditiveBlending,
    }))
    this._sparks.frustumCulled = false       // the slots move every frame; the bounds would be stale
    this.group.add(this._sparks)
  }

  // ── where things appear ─────────────────────────────────────────────────────
  /** A point on the sky behind screen position (x, y) in -1..1, in this group's space. */
  _skyPoint(camera, x, y, out) {
    _v.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
    out.copy(camera.position).addScaledVector(_v, SKY_R)
    return this.group.worldToLocal(out)
  }
  /** A direction across the screen at `angle` (0 = right, -PI/2 = straight down). */
  _screenDir(camera, angle, out) {
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    return out.copy(_right).multiplyScalar(Math.cos(angle)).addScaledVector(_up, Math.sin(angle)).normalize()
  }

  _slot(owner) {
    const i = this._slots.indexOf(null)
    if (i >= 0) this._slots[i] = owner
    return i
  }
  _setSpark(i, p, color, size, alpha, rays) {
    const g = this._sparkGeo.attributes
    g.position.setXYZ(i, p.x, p.y, p.z)
    g.color.setXYZ(i, color[0], color[1], color[2])
    g.spark.setXYZ(i, size, alpha, rays)
  }
  _freeSlot(i) {
    if (i < 0) return
    this._slots[i] = null
    this._sparkGeo.attributes.spark.setXYZ(i, 0, 0, 0)
  }

  // ── shooting stars ──────────────────────────────────────────────────────────
  _meteor(camera, tier, { origin, dir, tint } = {}) {
    const k = METEORS[tier]
    origin = origin || this._skyPoint(camera, rand(-0.95, 0.95), rand(0.05, 0.98), new THREE.Vector3())
    dir    = dir    || this._screenDir(camera, -Math.PI / 2 + rand(-1.15, 1.15), new THREE.Vector3())
    tint   = tint   || (tier === 'rare' ? pick(RARE_TINTS) : tier === 'bright' ? GOLD : WHITE)

    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(SEGS * 3)
    for (let i = 0; i < SEGS; i++) pos.set([origin.x, origin.y, origin.z], i * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('alpha',    new THREE.BufferAttribute(new Float32Array(SEGS), 1))
    const mat = this._trailMat.clone()
    mat.uniforms.tint.value.set(...tint)
    const line = new THREE.Line(geo, mat)
    line.frustumCulled = false
    this.group.add(line)

    const m = { k, line, geo, origin, dir, tint, age: 0, life: rand(...k.life), speed: rand(...k.speed), slot: -1 }
    if (k.head) m.slot = this._slot(m)
    this._meteors.push(m)
  }

  _rollMeteor(camera) {
    const r = Math.random()
    if (r < 0.03) {
      // a shower: the same radiant and heading, a moment apart
      const at  = this._skyPoint(camera, rand(-0.6, 0.6), rand(0.45, 0.95), new THREE.Vector3())
      const dir = this._screenDir(camera, -Math.PI / 2 + rand(-0.9, 0.9), new THREE.Vector3())
      const n = 5 + Math.floor(Math.random() * 4)
      for (let i = 0; i < n; i++) {
        const origin = at.clone().add(new THREE.Vector3(rand(-26, 26), rand(-18, 18), rand(-26, 26)))
        this._queue.push({ wait: i * rand(0.12, 0.34), tier: Math.random() < 0.2 ? 'bright' : 'common', origin, dir: dir.clone() })
      }
    }
    else if (r < 0.10) this._meteor(camera, 'rare')
    else if (r < 0.32) this._meteor(camera, 'bright')
    else               this._meteor(camera, 'common')
  }

  // ── glints ──────────────────────────────────────────────────────────────────
  _rollGlint(camera) {
    const r = Math.random()
    const tier = r < 0.04 ? 'rare' : r < 0.24 ? 'bright' : 'common'
    const k = GLINTS[tier]
    const g = {
      glint: true, age: 0, life: rand(...k.life), size: rand(...k.size),
      color: tier === 'common' ? WHITE : pick([GOLD, ICE, tier === 'rare' ? pick(RARE_TINTS) : WHITE]),
      p: this._skyPoint(camera, rand(-1, 1), rand(-0.5, 1), new THREE.Vector3()),
      flicker: rand(18, 30),
    }
    g.slot = this._slot(g)
    if (g.slot >= 0) this._glints.push(g)
  }

  update(dt, camera) {
    if (!camera) return
    this.group.updateWorldMatrix(true, false)

    this._nextMeteor -= dt
    if (this._nextMeteor <= 0) { this._rollMeteor(camera); this._nextMeteor = rand(3.5, 10) }
    this._nextGlint -= dt
    if (this._nextGlint <= 0) { this._rollGlint(camera); this._nextGlint = rand(0.9, 3.6) }

    for (let i = this._queue.length - 1; i >= 0; i--) {
      const q = this._queue[i]
      if ((q.wait -= dt) <= 0) { this._meteor(camera, q.tier, q); this._queue.splice(i, 1) }
    }

    for (let i = this._meteors.length - 1; i >= 0; i--) {
      const m = this._meteors[i]
      m.age += dt
      const t    = m.age / m.life
      const env  = t < 0.12 ? t / 0.12 : t > 0.72 ? Math.max(0, 1 - t) / 0.28 : 1      // fade in, hold, fade out
      const dist = m.speed * m.age
      const pos  = m.geo.attributes.position.array, alp = m.geo.attributes.alpha.array
      const hx = m.origin.x + m.dir.x * dist, hy = m.origin.y + m.dir.y * dist, hz = m.origin.z + m.dir.z * dist
      const len = Math.min(m.k.trail, dist)                                           // the tail grows out of the start point
      for (let j = 0; j < SEGS; j++) {
        const f = j / (SEGS - 1), back = f * len
        pos[j*3] = hx - m.dir.x * back; pos[j*3+1] = hy - m.dir.y * back; pos[j*3+2] = hz - m.dir.z * back
        alp[j] = Math.pow(1 - f, 1.6) * env * m.k.alpha
      }
      m.geo.attributes.position.needsUpdate = true
      m.geo.attributes.alpha.needsUpdate    = true
      if (m.slot >= 0) this._setSpark(m.slot, _v.set(hx, hy, hz), m.tint, m.k.head, env, 0.35)

      if (m.age >= m.life) {
        this.group.remove(m.line)
        m.geo.dispose(); m.line.material.dispose()
        this._freeSlot(m.slot)
        this._meteors.splice(i, 1)
      }
    }

    const glints = this._glints
    for (let i = glints.length - 1; i >= 0; i--) {
      const g = glints[i]
      g.age += dt
      const t = g.age / g.life
      if (t >= 1) { this._freeSlot(g.slot); glints.splice(i, 1); continue }
      const swell = Math.pow(Math.sin(Math.PI * t), 1.5)
      const a = swell * (0.86 + 0.14 * Math.sin(g.age * g.flicker))
      this._setSpark(g.slot, g.p, g.color, g.size * (0.55 + 0.45 * swell), a, 1)
    }

    const at = this._sparkGeo.attributes
    at.position.needsUpdate = at.color.needsUpdate = at.spark.needsUpdate = true
  }
}
