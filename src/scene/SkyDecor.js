import * as THREE from 'three'
import { Sun } from './Sun.js'
import { Nebula } from './Nebula.js'
import { CelestialBodies } from './CelestialBodies.js'

// Thin coordinator for sky content. Critical atmosphere (sun, nebula, planets)
// boots immediately; aurora / asteroids / flyers / comet load after first reveal.
export class SkyDecor {
  constructor(skyTier = 'standard') {
    this.group = new THREE.Group()
    this._skyTier = skyTier
    this._deferredEnabled = false

    this.sun = new Sun()
    this.nebula = new Nebula()
    this.bodies = new CelestialBodies()

    this.asteroids = null
    this.flyers = null
    this.comet = null
    this.aurora = null
    /** (groups) => Promise: get the deferred extras onto the GPU before they appear. */
    this.prepare = null

    this._critical = [this.sun, this.nebula, this.bodies]
    for (const c of this._critical) this.group.add(c.group)

    this._applyTierVisibility()
  }

  setSkyTier(tier) {
    this._skyTier = tier || 'standard'
    this._applyTierVisibility()
  }

  /** Load non-critical sky systems after the experience is Live. */
  async enableDeferred(tier) {
    if (this._deferredEnabled) {
      this.setSkyTier(tier)
      return
    }
    this._deferredEnabled = true
    this._skyTier = tier || this._skyTier

    if (this._skyTier === 'minimal') {
      this._applyTierVisibility()
      return
    }

    const [{ Asteroids }, { Flyers }, { Comet }, { Aurora }] = await Promise.all([
      import('./Asteroids.js'),
      import('./Flyers.js'),
      import('./Comet.js'),
      import('./Aurora.js'),
    ])

    this.asteroids = new Asteroids()
    this.flyers = new Flyers()
    this.comet = new Comet()
    this.aurora = new Aurora()

    for (const c of [this.asteroids, this.flyers, this.comet, this.aurora]) {
      c.group.visible = false
      this.group.add(c.group)
    }
    // They fade in, so they're made transparent first: three.js builds a different shader for a
    // transparent material, and the one compiled below has to be the one they're drawn with.
    const fading = this._hideDeferred()
    // compile their shaders and upload their textures before any of them is drawn (set by main.js)
    if (this.prepare) await this.prepare([this.asteroids, this.flyers, this.comet, this.aurora].map(c => c.group))
    this._applyTierVisibility()
    this._fadeIn(fading)
  }

  /** Every material of the extras made transparent at opacity 0. @returns {Map} material → the opacity it ends at */
  _hideDeferred() {
    const fading = new Map()
    for (const c of [this.asteroids, this.flyers, this.comet, this.aurora]) {
      c.group.traverse(obj => {
        for (const m of [].concat(obj.material || [])) {
          if (!('opacity' in m) || fading.has(m)) continue
          fading.set(m, m.opacity)
          m.transparent = true
          m.opacity = 0
        }
      })
    }
    return fading
  }

  _fadeIn(fading) {
    const start = performance.now()
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 900)
      for (const [m, to] of fading) m.opacity = to * t
      if (t < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  _applyTierVisibility() {
    const tier = this._skyTier
    // minimal: sun only; standard: sun+nebula+bodies; full: + deferred when loaded
    this.sun.group.visible = true
    this.nebula.group.visible = tier !== 'minimal'
    this.bodies.group.visible = tier !== 'minimal'

    const showExtra = tier === 'full' || tier === 'standard'
    if (this.asteroids) this.asteroids.group.visible = showExtra && tier === 'full'
    if (this.flyers) this.flyers.group.visible = showExtra
    if (this.comet) this.comet.group.visible = showExtra && tier === 'full'
    if (this.aurora) this.aurora.group.visible = showExtra
  }

  update(dt, time, reducedMotion = false) {
    for (const c of this._critical) c.update(dt, time, reducedMotion)
    if (this.asteroids?.group.visible) this.asteroids.update(dt, time, reducedMotion)
    if (this.flyers?.group.visible) this.flyers.update(dt, time, reducedMotion)
    if (this.comet?.group.visible) this.comet.update(dt, time, reducedMotion)
    if (this.aurora?.group.visible) this.aurora.update(dt, time, reducedMotion)
  }
}
