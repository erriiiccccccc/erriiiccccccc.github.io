import * as THREE from 'three'
import { SIZE } from '../character/size.js'

// ─── Spherical orbit camera (Genshin / Fortnite style) ───────────────────────
//
// The pivot is the character's world position.
// The camera sits on a sphere of radius DIST centred on that pivot.
// (yaw, pitch) are the two spherical angles.
// Camera always looks at the pivot → character is always centred on screen.
//
// Tweak these three numbers:
const DIST        = 14.5   // orbit radius (world units from character)
const PITCH_DEF   = 0.5    // default pitch in radians (~29° above horizon) on a wide screen
const PITCH_TALL  = 0.7    // and on a tall one (a phone held upright, ~40°): it sees so little to either side that the
                           // ground ahead of him is worth more than the sky, and its lower half is under the controls
/** How far above the horizon the camera rests, for a screen of this shape. */
const restPitch = (aspect) => THREE.MathUtils.lerp(PITCH_TALL, PITCH_DEF, THREE.MathUtils.smoothstep(aspect, 0.6, 1.3))
const PITCH_MIN   = 0.05   // max looking up   (~3°)
const PITCH_MAX   = 1.1    // max looking down  (~63°)
const PITCH_OVER  = 1.16   // where it goes by itself when a mountain is between it and him: up high (~66°)...
const DIST_OVER   = 9.5    // ...and in closer, so it looks down on him from this side of the peak, not over the top of it

// Exponential lerp: each frame move (1 - exp(-k * dt)) toward target — lower k = slower.
const LERP_ORBIT_INTRO   = 3.5   // loading shot → gameplay orbit (position + look pivot)
const LERP_ORBIT_PLAY    = 12    // full gameplay follow
const INTRO_CLOSE_SQ     = 22    // camera “close enough” to start easing into play lerp (dist² to target)
const INTRO_K_BLEND_SEC  = 0.9   // seconds to ramp k from intro → play (avoids one-frame k jump at reveal)

// Exponential lerp peaks in velocity on frame 1 — it can't ease IN. Without this,
// the camera arrival would lurch off the line ~5× faster than the planet's gentle
// glide-in (handing off from triggerArrival). So for the first INTRO_LAUNCH_SEC we
// ramp k up from INTRO_LAUNCH_K0×intro → full, giving a soft start that roughly
// matches the planet's arrival speed, then the natural exp ease-out settles it.
const INTRO_LAUNCH_SEC   = 0.55  // seconds to ramp the intro k from launch floor → full
const INTRO_LAUNCH_K0    = 0.4   // fraction of intro k at the very first frame

const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const ORBIT_FOV = 65
const WORLD_UP = new THREE.Vector3(0, 1, 0)

function smoothUnit(t) {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** The short way round from angle `from` to angle `to`, in [-π, π]. */
function turnTo(from, to) {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  else if (d < -Math.PI) d += Math.PI * 2
  return d
}

export class Camera {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(ORBIT_FOV, aspect, 0.1, 2000)
    /** A close-up in progress: { getShot, phase: 'in' | 'hold' | 'out', t, dur, fromP, fromL, fromF } */
    this._shot = null
    this._lookNow = new THREE.Vector3()

    this._camPos      = new THREE.Vector3()
    this._pivot       = new THREE.Vector3()
    this._pivotSmooth = new THREE.Vector3()

    // Start camera far out in space so the intro is a zoom-in, not a crawl
    // out from inside the planet. Approximate charY = 25 (PLANET_RADIUS).
    const approxCharY = 25
    const introDistH  = Math.cos(PITCH_DEF) * DIST * 3
    const introDistV  = Math.sin(PITCH_DEF) * DIST * 3
    this.camera.position.set(0, approxCharY + introDistV, introDistH)
    this._pivotSmooth.set(0, approxCharY + 0.75, 0)

    // Spherical angles
    this._yaw   = 0          // driven by heading
    this._pitchRest = restPitch(aspect)
    this._pitch = this._pitchRest  // driven by RMB drag

    this._yawTarget   = 0
    this._pitchTarget = this._pitchRest
    // Tall ground that can come between the camera and him (Mountain's peak, Lava's volcano), and how far the
    // camera has risen to see over it
    this.blockers = []
    this._over = 0
    this._clearFor = 1
    this._sight = new THREE.Raycaster()
    this._sight.firstHitOnly = true

    // Zoom
    this._dist       = DIST
    this._distTarget = DIST
    // Extra height added to the look pivot. Used by the About/explore view to
    // raise the framing so the (taller-than-default) model isn't cut off.
    this._pivotYExtra = 0
    // When a modal is open we suspend mouse / wheel input so the user can
    // interact with the modal without rotating / zooming the planet behind it.
    this._inputEnabled = true

    window.addEventListener('wheel', e => {
      if (!this._inputEnabled) return
      this._distTarget = Math.max(3, Math.min(60, this._distTarget + e.deltaY * 0.02))
    }, { passive: true })

    // Right-click orbit
    this._rmbDown  = false
    this._lastMx   = 0
    this._lastMy   = 0
    this._snapTimer = 0

    window.addEventListener('mousedown', e => {
      if (e.button !== 2 || !this._inputEnabled) return
      this._rmbDown = true
      this._lastMx  = e.clientX
      this._lastMy  = e.clientY
      this._snapTimer = 0
    })
    window.addEventListener('mouseup', e => {
      if (e.button === 2) this._rmbDown = false
    })
    window.addEventListener('mousemove', e => {
      if (!this._rmbDown || !this._inputEnabled) return
      const dx = e.clientX - this._lastMx
      const dy = e.clientY - this._lastMy
      this._yawTarget   -= dx * 0.005
      this._pitchTarget  = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this._pitchTarget + dy * 0.004))
      this._lastMx = e.clientX
      this._lastMy = e.clientY
      this._snapTimer = 0
    })
    // Suppress the native context menu only over the canvas — leaves it intact
    // over input fields / future text content if the design ever adds them.
    window.addEventListener('contextmenu', e => {
      if (e.target && e.target.id === 'canvas') e.preventDefault()
    })

    /** 0→1 after INTRO_CLOSE_SQ crossed; ramps orbit lerp from intro to play without a step. */
    this._introKBlend = 0
    /** Seconds since the camera arrival began — drives the soft launch ramp. */
    this._introElapsed = 0
  }

  resize(aspect) {
    // (a phone turned on its side: the resting angle follows, unless he has it somewhere of his own)
    const rest = restPitch(aspect)
    if (Math.abs(this._pitchTarget - this._pitchRest) < 0.01) this._pitchTarget = rest
    this._pitchRest = rest
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }

  /** With the camera this far (0 to 1) toward its high, close place, is he still hidden from it by tall ground? */
  _hidden(over, lower = 0) {
    const k = over * over * (3 - 2 * over)
    const pitch = this._pitch + Math.max(0, PITCH_OVER - this._pitch) * k - lower, dist = this._dist - Math.max(0, this._dist - DIST_OVER) * k
    const r = this._sight, h = Math.cos(pitch), d = r.ray.direction.set(-Math.sin(this._yaw) * h, Math.sin(pitch), Math.cos(this._yaw) * h)
    r.ray.origin.copy(this._pivot).addScaledVector(d, 0.5)          // (from a little way off him: a wall he is leaning on is not in the way)
    r.far = dist - 0.5
    for (const m of this.blockers) if (m.visible && r.intersectObject(m, false).length) return true
    return false
  }

  /** Enable/disable mouse + wheel input. Use to suspend input while modals are open. */
  setInputEnabled(enabled) {
    this._inputEnabled = !!enabled
    if (!enabled) this._rmbDown = false
  }

  /** Apply touch camera drag (equivalent to RMB drag). Call each frame with accumulated delta. */
  applyTouchDelta(dx, dy) {
    if (!this._inputEnabled) return
    this._yawTarget   -= dx * 0.005
    this._pitchTarget  = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this._pitchTarget + dy * 0.004))
    this._snapTimer    = 0
  }

  // ── Close-ups ────────────────────────────────────────────────────────────
  // The camera leaves its orbit and glides to a fixed shot of something the
  // character is using (the Jukebox, the whiteboard). `getShot` is asked every
  // frame for { pos, look, fov } in world space, so a shot pinned to the
  // planet holds still while the planet turns under a walking character.

  // A shot may carry its own `up` (world space): a prop standing on the curve
  // of the planet isn't level with the world, so the camera rolls to match it.

  /** Glide from wherever the camera is (the orbit, or another shot) to the shot. */
  setShot(getShot, dur = 0.9) {
    this._shot = {
      getShot, phase: 'in', t: 0, dur: Math.max(0.01, dur),
      fromP: this.camera.position.clone(), fromL: this._lookNow.clone(), fromF: this.camera.fov, fromU: this.camera.up.clone(),
    }
  }

  /** Glide back to the orbit behind the character. */
  clearShot(dur = 0.7) {
    if (!this._shot) return
    this._shot = {
      getShot: null, phase: 'out', t: 0, dur: Math.max(0.01, dur),
      fromP: this.camera.position.clone(), fromL: this._lookNow.clone(), fromF: this.camera.fov, fromU: this.camera.up.clone(),
    }
  }

  /** Where the orbit would have the camera right now, what it would look at, and its field of view. */
  get orbit() { return { pos: this._camPos, look: this._pivot, fov: ORBIT_FOV } }
  /** What the camera is looking at this frame. */
  get lookNow() { return this._lookNow }

  // Call once after construction to centre the planet on screen during loading.
  // When update() starts running (sceneStarted) it will smoothly lerp away from here.
  setLoadingView() {
    this.camera.position.set(0, 0, 52)
    this.camera.lookAt(0, 0, 0)
    this._pivotSmooth.set(0, 0, 0)
    this._introKBlend = 0
    this._introElapsed = 0
  }

  /**
   * @param {number}  dt
   * @param {number}  charY    world-space Y of the character's feet
   * @param {number}  heading  the way the character faces, radians
   * @param {boolean} moving
   */
  update(dt, charY, heading = 0, moving = false) {
    // ── Snap yaw back behind character while moving ──────────────────────────
    if (moving && !this._rmbDown) {
      this._snapTimer += dt
      if (this._snapTimer > 0.3) {
        this._yawTarget   += turnTo(this._yawTarget, heading) * (1 - Math.exp(-4 * dt))
        this._pitchTarget += (this._pitchRest - this._pitchTarget) * (1 - Math.exp(-3 * dt))
      }
    } else if (!moving) {
      this._snapTimer = 0
      // Standing still: the yaw target drifts to the heading, so the snap starts from the right angle
      if (!this._rmbDown) this._yawTarget += turnTo(this._yawTarget, heading) * (1 - Math.exp(-2 * dt))
    }

    // ── Smooth all values ────────────────────────────────────────────────────
    this._yaw   += (this._yawTarget   - this._yaw)   * (1 - Math.exp(-14 * dt))
    this._pitch += (this._pitchTarget - this._pitch)  * (1 - Math.exp(-14 * dt))
    this._dist  += (this._distTarget  - this._dist)   * (1 - Math.exp(-8  * dt))

    // ── Pivot = character world position (centre of character body) ──────────
    const pivotY = charY + 0.75 * SIZE + this._pivotYExtra  // about his waist
    this._pivot.set(0, pivotY, 0)

    // ── Spherical → Cartesian ────────────────────────────────────────────────
    // pitch = angle above the horizon
    // yaw   = rotation around world-Y through the pivot
    // Something tall between the usual view and him: the camera goes up and comes in, to look down on him from
    // this side of it, and goes back once the usual view has been clear for a moment (so it does not hunt at a ridge)
    if (this.blockers.length && !this._shot) {
      this._clearFor = this._hidden(0) || this._hidden(0, 0.24) ? 0 : this._clearFor + dt      // (hidden, or only just seen over its top)
      if (this._clearFor === 0) this._over = Math.min(1, this._over + dt * 1.5)
      else if (this._clearFor > 0.35) this._over = Math.max(0, this._over - dt * 0.9)
    } else if (this._over > 0) this._over = Math.max(0, this._over - dt * 0.9)
    const over = this._over * this._over * (3 - 2 * this._over)
    const pitch = this._pitch + Math.max(0, PITCH_OVER - this._pitch) * over, dist = this._dist - Math.max(0, this._dist - DIST_OVER) * over
    const hDist = Math.cos(pitch) * dist   // horizontal reach
    const vDist = Math.sin(pitch) * dist   // vertical rise

    this._camPos.set(
      this._pivot.x - Math.sin(this._yaw) * hDist,
      this._pivot.y + vDist,
      this._pivot.z + Math.cos(this._yaw) * hDist
    )

    const distSq = this.camera.position.distanceToSquared(this._camPos)
    // Once close, ease k up over INTRO_K_BLEND_SEC (hysteresis: keep blending if already started).
    if (distSq < INTRO_CLOSE_SQ || this._introKBlend > 0) {
      this._introKBlend = Math.min(1, this._introKBlend + dt / INTRO_K_BLEND_SEC)
    }

    // Soft launch: for the first INTRO_LAUNCH_SEC, scale k from a low floor up to
    // full so the camera eases IN from the planet's glide speed instead of lurching
    // (exp lerp peaks on frame 1). Once intro→play blending starts this is long past 1.
    this._introElapsed += dt
    const launch = THREE.MathUtils.lerp(
      INTRO_LAUNCH_K0, 1,
      smoothUnit(this._introElapsed / INTRO_LAUNCH_SEC)
    )

    const kOrbit = THREE.MathUtils.lerp(
      LERP_ORBIT_INTRO,
      LERP_ORBIT_PLAY,
      smoothUnit(this._introKBlend)
    ) * launch

    // ── Close-up shot: glide in, hold, or glide back out to the orbit ──
    if (this._shot) {
      const sh = this._shot
      sh.t = Math.min(1, sh.t + dt / sh.dur)
      const k = easeInOutCubic(sh.t)
      let toP, toL, toF, toU = WORLD_UP
      if (sh.phase === 'out') {
        toP = this._camPos; toL = this._pivot; toF = ORBIT_FOV
      } else {
        const s = sh.getShot()
        // a shot that flies its own path (Hui Sin's): the camera is simply put where it says
        if (s.exact) {
          this.camera.position.copy(s.pos)
          this._lookNow.copy(s.look)
          this.camera.up.copy(s.up ?? WORLD_UP)
          if (Math.abs(s.fov - this.camera.fov) > 0.01) { this.camera.fov = s.fov; this.camera.updateProjectionMatrix() }
          this.camera.lookAt(this._lookNow)
          this._pivotSmooth.copy(this._pivot)
          return
        }
        toP = s.pos; toL = s.look; toF = s.fov ?? 40
        if (s.up) toU = s.up
      }
      this.camera.position.lerpVectors(sh.fromP, toP, k)
      this._lookNow.lerpVectors(sh.fromL, toL, k)
      this.camera.up.lerpVectors(sh.fromU, toU, k).normalize()
      const fov = sh.fromF + (toF - sh.fromF) * k
      if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix() }
      this.camera.lookAt(this._lookNow)
      if (sh.t >= 1) {
        if (sh.phase === 'in') sh.phase = 'hold'
        else if (sh.phase === 'out') { this._shot = null; this._pivotSmooth.copy(this._pivot); this.camera.up.copy(WORLD_UP) }
      }
      // keep the orbit's own smoothing settled so the hand-back is seamless
      this._pivotSmooth.copy(this._pivot)
      return
    }

    // ── Follow: the look pivot and the camera ease toward their targets at the same rate ──
    const f = 1 - Math.exp(-kOrbit * dt)
    this._pivotSmooth.lerp(this._pivot, f)
    this.camera.position.lerp(this._camPos, f)
    this.camera.lookAt(this._pivotSmooth)
    this._lookNow.copy(this._pivotSmooth)
  }
}
