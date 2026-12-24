import * as THREE from 'three'

// ─── States ──────────────────────────────────────────────────────────────────
const ANIM_STATE = {
  IDLE:      'idle',
  WALK:      'walk',
  RUN:       'run',
  JUMP:      'jump',
  WALK_JUMP: 'walkJump',
  RUN_JUMP:  'runJump',
  EMOTE:     'emote',
  CLIMB:     'climb',
  SEATED:    'seated',
}

// (a climb is off the ground too: nothing else takes over until the game says he has landed)
const AIRBORNE = new Set([ANIM_STATE.JUMP, ANIM_STATE.WALK_JUMP, ANIM_STATE.RUN_JUMP, ANIM_STATE.CLIMB])

// The part of the climb clip that is the climb: it opens with a beat of standing and ends with a second of it.
const CLIMB_FROM = 0.3, CLIMB_TO = 2.2, CLIMB_FPS = 24

// ─── Crossfade durations (seconds) ───────────────────────────────────────────
// Keys are FROM_TO using state names uppercased.
const FADE = {
  // Ground locomotion
  IDLE_TO_WALK:       0.20,
  WALK_TO_IDLE:       0.30,
  WALK_TO_RUN:        0.20,
  RUN_TO_WALK:        0.25,
  RUN_TO_IDLE:        0.10,
  IDLE_TO_RUN:        0.22,

  // Jump departures — crisp
  IDLE_TO_JUMP:       0.12,
  WALK_TO_WALKJUMP:   0.10,
  RUN_TO_RUNJUMP:     0.08,

  // Landing recovery — long enough to feel like weight
  JUMP_TO_IDLE:       0.38,
  JUMP_TO_WALK:       0.28,
  JUMP_TO_RUN:        0.22,
  WALKJUMP_TO_IDLE:   0.35,
  WALKJUMP_TO_WALK:   0.25,
  WALKJUMP_TO_RUN:    0.20,
  RUNJUMP_TO_IDLE:    0.32,
  RUNJUMP_TO_WALK:    0.25,
  RUNJUMP_TO_RUN:     0.18,

  // Emotes
  IDLE_TO_EMOTE:      0.20,
  EMOTE_TO_IDLE:      0.28,

  // Up onto the ship: he is standing by the end of the clip, so coming out of it is gentle
  CLIMB_TO_IDLE:      0.30,
  CLIMB_TO_WALK:      0.25,
  CLIMB_TO_RUN:       0.22,
}

const fadeDur = (from, to) =>
  FADE[`${from.toUpperCase()}_TO_${to.toUpperCase()}`] ?? 0.22

// ─── Emote config ─────────────────────────────────────────────────────────────
const EMOTE_DELAY_MIN = 9
const EMOTE_DELAY_MAX = 16

export class AnimationController {
  constructor() {
    this.mixer  = null
    this.ready  = false

    // Single source of truth — only this class writes _state
    this._state  = ANIM_STATE.IDLE
    this._action = null   // currently active AnimationAction

    // Pending 'finished' listener for a one-shot emote
    // Stored so we can cleanly remove it if something interrupts mid-play
    this._finishCb = null

    this._idleTimer  = 0
    this._emoteDelay = this._randEmoteDelay()

    // Random idle-variation clips (idleagree / idlecall / idlegreet). Played
    // occasionally while standing still on the globe. Suppressed in the explore
    // view via `emotesEnabled` so the inspected character just stands calmly.
    this._emotes = []
    this._named  = {}     // the same clips by name, cut to the gesture (see loadGlbClips)
    this.emotesEnabled = true

    // Eric's rig has walk, run and climb clips; idle is his bind pose held still. There are no jump
    // clips yet, so a jump keeps whatever was playing (the state machine no-ops on a missing action).
    this._anims = { idle: null, walk: null, run: null, jump: null, walkJump: null, runJump: null }
    this._loops = null    // how far his walk and run loops go in a second, if they are played as fast as he is going (gait.js)
    this._climb = null    // { action, times, rise }: the climb clip and how far up he is at each of its moments
  }

  // ─── Load from pre-parsed GLB clips (Tripo rig) ──────────────────────────────
  // The Tripo locomotion exports are one clip per GLB and share the model's
  // skeleton/bone names, so the clips bind directly. Only idle/walk/run exist
  // for this rig — jump/bridge/emote states are absent and degrade gracefully
  // (the state machine no-ops on null actions).
  loadGlbClips(root, clips) {
    this.mixer = new THREE.AnimationMixer(root)

    // Idle = the model's clean bind pose, held static. The Tripo idle clip is
    // choppy, so instead we pin every bone at its bind transform (a 1s loop that
    // never moves). It still crossfades like a normal action.
    const idleClip = clips.idle || this._makeBindPoseClip(root)
    this._anims.idle = this.mixer.clipAction(idleClip)

    for (const key of ['walk', 'run']) {
      const clip = clips[key]
      if (!clip) continue
      if (!clips.loops) this._stripRootMotion([clip])      // (the clean loops keep his hips: they rise and fall there)
      this._anims[key] = this.mixer.clipAction(clip)
    }

    this._loops = clips.loops || null

    // Random idle variations — strip root motion so they play in place
    if (Array.isArray(clips.emotes)) {
      this._stripRootMotion(clips.emotes)
      this._emotes = clips.emotes.map(c => this.mixer.clipAction(c))
    }
    // The same clips by name, for the About screen's emote buttons. Each of Eric's clips opens with a
    // few seconds of standing still before the gesture, which is right for an idle variation and
    // wrong for a button, so a named emote is the stretch of the clip where the gesture is.
    for (const [name, e] of Object.entries(clips.named || {})) {
      if (!e?.clip) continue
      const cut = THREE.AnimationUtils.subclip(e.clip, name, Math.round(e.from * 30), Math.round(e.to * 30), 30)
      this._stripRootMotion([cut])
      this._named[name] = this.mixer.clipAction(cut)
    }

    if (clips.climb) this._setupClimb(root, clips.climb)

    this._anims.idle.setLoop(THREE.LoopRepeat)
    this._anims.idle.play()
    this._action = this._anims.idle

    this._state = ANIM_STATE.IDLE
    this.ready  = true
  }

  // The climb clip carries him up by moving his hips. The game has to do that part itself, because how
  // high he climbs depends on what he is climbing. So the steady rise is taken out of the clip (he tucks,
  // reaches and pushes on the spot) and kept as a curve from 0 to 1 that the game lifts him by.
  _setupClimb(root, clip) {
    const cut = THREE.AnimationUtils.subclip(clip, 'climb', Math.round(CLIMB_FROM * CLIMB_FPS), Math.round(CLIMB_TO * CLIMB_FPS), CLIMB_FPS)
    const hip = root.getObjectByName('Hip'), track = cut.tracks.find(t => t.name === 'Hip.position')
    if (!hip || !track) return
    // which way is up, in the space his hips move in
    const q = new THREE.Quaternion()
    for (let o = hip.parent; o && o !== root.parent; o = o.parent) q.premultiply(o.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q.invert())
    const v = track.values, n = track.times.length, rise = new Float32Array(n)
    const height = i => (v[i * 3] - v[0]) * up.x + (v[i * 3 + 1] - v[1]) * up.y + (v[i * 3 + 2] - v[2]) * up.z
    const top = height(n - 1)
    if (!(top > 0)) return
    let most = 0
    for (let i = 0; i < n; i++) {
      most = Math.max(most, Math.min(1, height(i) / top))
      rise[i] = most
      v[i * 3] -= up.x * most * top; v[i * 3 + 1] -= up.y * most * top; v[i * 3 + 2] -= up.z * most * top
    }
    this._climb = { action: this.mixer.clipAction(cut), times: track.times, rise }
  }

  // ─── In the fishing chair ──────────────────────────────────────────────────
  // seat.glb (scripts/eric/seat.mjs) has him in pieces: his hips and legs sitting, and three clips for the rest
  // of him. Each clip that has his head is split at the neck, so his head can look about while his hands wait.
  setupSeat(root, clips) {
    const by = Object.fromEntries(clips.map(c => [c.name, c]))
    if (!this.mixer || !by.sit || !by.wait || !by.cast) return
    const neck = new Set()
    root.getObjectByName('NeckTwist01')?.traverse(o => neck.add(o.name))
    const part = (clip, name, head) => {
      const c = clip.clone(); c.name = name
      c.tracks = c.tracks.filter(t => neck.has(t.name.split('.')[0]) === head)
      return this.mixer.clipAction(c)
    }
    const waits = part(by.wait, 'waitArms', false), waitHead = part(by.wait, 'waitHead', true)
    this._seat = {
      legs: this.mixer.clipAction(by.sit), on: new Set(),
      sets: { wait: [waits, waitHead], look: [waits, by.look ? part(by.look, 'lookHead', true) : waitHead], cast: [part(by.cast, 'castArms', false), part(by.cast, 'castHead', true)] },
    }
  }

  get canSit() { return !!this._seat && !AIRBORNE.has(this._state) }

  /** Down onto the seat, and there until `stand`. */
  sit(fade = 0.5) {
    if (!this.canSit || this._state === ANIM_STATE.SEATED) return
    this._clearFinishCb()
    this._action?.fadeOut(fade)
    this._seat.legs.reset().setEffectiveWeight(1).fadeIn(fade).play()
    this._state = ANIM_STATE.SEATED
    this.seat('wait', { fade })
  }

  /** What the rest of him does while he sits: wait, look or cast. */
  seat(name, { fade = 0.4, from = 0, speed = 1, once = false } = {}) {
    if (this._state !== ANIM_STATE.SEATED) return
    const { sets, on } = this._seat, want = new Set(sets[name])
    for (const a of on) if (!want.has(a)) { a.fadeOut(fade); on.delete(a) }
    for (const a of want) {
      if (on.has(a)) continue
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once
      a.time = from; a.setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play()
      on.add(a)
    }
  }
  /** How far into its clip that is, in seconds. */
  seatTime(name) { return this._seat.sets[name][0].time }

  /** Up again. */
  stand(fade = 0.4) {
    if (this._state !== ANIM_STATE.SEATED) return
    for (const a of [this._seat.legs, ...this._seat.on]) a.fadeOut(fade)
    this._seat.on.clear()
    this._action = this._anims.idle
    this._action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play()
    this._state = ANIM_STATE.IDLE
  }

  /** Does he have a climb clip? */
  get canClimb() { return !!this._climb }

  /**
   * Start the climb. From here until the game reports him landed (update's `airborne` false), the clip owns him.
   * @returns {boolean} false if he has no climb clip, or is already off the ground
   */
  triggerClimb(pace = 1) {
    if (!this.ready || !this._climb || AIRBORNE.has(this._state)) return false
    this._clearFinishCb()
    this._crossFadeOnce(this._climb.action, 0.15, pace)
    this._climb.action.setEffectiveTimeScale(pace)     // (the crossfade would stretch the clip to match the one it follows)
    this._state = ANIM_STATE.CLIMB
    return true
  }

  /** How far up the climb has taken him, 0 to 1, read from where the clip is now; and whether the clip is over. */
  climbNow() {
    const c = this._climb, t = c.action.time, T = c.times
    let i = 0
    while (i < T.length - 2 && T[i + 1] <= t) i++
    const u = Math.min(1, Math.max(0, (t - T[i]) / (T[i + 1] - T[i])))
    return { rise: c.rise[i] + (c.rise[i + 1] - c.rise[i]) * u, over: c.action.paused || t >= T[T.length - 1] - 1e-3 }
  }

  // Build a 1-second clip that holds every bone at its current (bind) transform,
  // so "idle" is a perfectly still pose that still crossfades cleanly.
  _makeBindPoseClip(root) {
    const tracks = []
    root.traverse(o => {
      if (!o.isBone) return
      const q = o.quaternion, p = o.position
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${o.name}.quaternion`, [0, 1],
        [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w]
      ))
      tracks.push(new THREE.VectorKeyframeTrack(
        `${o.name}.position`, [0, 1],
        [p.x, p.y, p.z, p.x, p.y, p.z]
      ))
    })
    return new THREE.AnimationClip('idleStatic', 1, tracks)
  }

  // ─── Update ────────────────────────────────────────────────────────────────
  // Call every frame with current physics/input state. `pace`: how fast the ground goes by under him, units a
  // second (below 0: he is backing up).
  update(dt, moving, sprinting, airborne, pace = 0) {
    if (!this.ready || !this.mixer) return
    this._keepPace(pace)
    this.mixer.update(dt)
    if (this._state === ANIM_STATE.SEATED) return

    // ── While airborne: jump owns the state completely ──
    if (AIRBORNE.has(this._state)) {
      // Wait for physics to confirm landing — then recover
      if (!airborne) this._land(moving, sprinting)
      return
    }

    // ── Emote: don't interrupt unless the player moves ──
    if (this._state === ANIM_STATE.EMOTE) {
      if (moving) this._interruptEmote(moving, sprinting)
      return
    }

    // ── Ground locomotion ──
    const desired = moving && sprinting ? ANIM_STATE.RUN
                  : moving              ? ANIM_STATE.WALK
                  :                       ANIM_STATE.IDLE

    if (desired !== this._state) {
      const from = this._state
      this._state = desired
      this._transitionGround(from, desired)
    }

    // ── Idle emote timer (suppressed in the explore view) ──
    if (this._state === ANIM_STATE.IDLE && this.emotesEnabled) {
      this._idleTimer += dt
      if (this._idleTimer >= this._emoteDelay) {
        this._idleTimer  = 0
        this._emoteDelay = this._randEmoteDelay()
        this._playEmote()
      }
    } else {
      this._idleTimer = 0
    }
  }

  // His walk or run at the speed he is really going, backwards if he is backing up. Pushing against a wall or
  // turning on the spot he still steps, slowly.
  _keepPace(pace) {
    const key = this._state === ANIM_STATE.WALK ? 'walk' : this._state === ANIM_STATE.RUN ? 'run' : null
    if (!this._loops || !key || !this._anims[key]) return
    const { covers, most } = this._loops[key], on = this._anims[key], was = this._anims[key === 'walk' ? 'run' : 'walk']
    on.timeScale = Math.min(most, Math.max(0.6, Math.abs(pace) / covers)) * (pace < -0.05 ? -1 : 1)
    if (was?.isRunning()) was.timeScale = on.timeScale * was.getClip().duration / on.getClip().duration      // the one fading out stays in step
  }

  // ─── Jump trigger ──────────────────────────────────────────────────────────
  // Call once on jump keydown. Picks the correct variant based on current
  // locomotion state. Returns false if already airborne (caller should bail).
  triggerJump() {
    if (!this.ready) return false
    if (AIRBORNE.has(this._state) || this._state === ANIM_STATE.SEATED) return false

    // Treat emote as idle for jump purposes
    const from = this._state === ANIM_STATE.EMOTE ? ANIM_STATE.IDLE : this._state
    this._clearFinishCb()

    if (from === ANIM_STATE.RUN) {
      const clip = this._anims.runJump ?? this._anims.jump
      this._crossFadeOnce(clip, fadeDur(ANIM_STATE.RUN, ANIM_STATE.RUN_JUMP), 1.2)
      this._state = ANIM_STATE.RUN_JUMP
    } else if (from === ANIM_STATE.WALK) {
      const clip = this._anims.walkJump ?? this._anims.jump
      this._crossFadeOnce(clip, fadeDur(ANIM_STATE.WALK, ANIM_STATE.WALK_JUMP), 1.3)
      this._state = ANIM_STATE.WALK_JUMP
    } else {
      this._crossFadeOnce(this._anims.jump, fadeDur(ANIM_STATE.IDLE, ANIM_STATE.JUMP), 1.4)
      this._state = ANIM_STATE.JUMP
    }

    return true
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  // Called exactly once when physics says we've touched down.
  _land(moving, sprinting) {
    this._clearFinishCb()
    const to  = moving && sprinting ? ANIM_STATE.RUN
              : moving              ? ANIM_STATE.WALK
              :                       ANIM_STATE.IDLE
    const dur = fadeDur(this._state, to)
    this._state = to
    this._crossFadeLoop(this._anims[to], dur)
  }

  _transitionGround(from, to) {
    this._clearFinishCb()
    this._crossFadeLoop(this._anims[to], fadeDur(from, to))
  }

  /**
   * Play a named emote once (greet, agree, call), then settle back to idle. Only while standing: it
   * never cuts into a walk or a jump. Asking again mid-emote restarts it.
   * @returns {number} how long it runs in seconds, or 0 if it can't play right now
   */
  playEmote(name) {
    const action = this._named[name]
    if (!this.ready || !action) return 0
    if (this._state !== ANIM_STATE.IDLE && this._state !== ANIM_STATE.EMOTE) return 0
    this._clearFinishCb()
    this._runEmote(action)
    return action.getClip().duration
  }

  // Pick a random idle emote and play it once, then return to idle.
  _playEmote() {
    const pool = this._emotes
    if (pool.length) this._runEmote(pool[Math.floor(Math.random() * pool.length)])
  }

  _runEmote(emoteAction) {
    this._state = ANIM_STATE.EMOTE
    if (emoteAction === this._action) { emoteAction.reset(); emoteAction.play() }      // the same one again: from the top
    else this._crossFadeOnce(emoteAction, FADE.IDLE_TO_EMOTE, 1.0)

    this._finishCb = (e) => {
      if (e.action !== emoteAction) return
      this._clearFinishCb()
      // Return to idle only if nothing else took over
      if (this._state === ANIM_STATE.EMOTE) {
        this._state = ANIM_STATE.IDLE
        this._crossFadeLoop(this._anims.idle, FADE.EMOTE_TO_IDLE)
      }
    }
    this.mixer.addEventListener('finished', this._finishCb)
  }

  // Interrupt a playing emote (player started moving)
  _interruptEmote(moving, sprinting) {
    this._clearFinishCb()
    const to = moving && sprinting ? ANIM_STATE.RUN : ANIM_STATE.WALK
    this._state = to
    this._crossFadeLoop(this._anims[to], 0.22)
  }

  // Remove and null the pending finish listener
  _clearFinishCb() {
    if (this._finishCb) {
      this.mixer.removeEventListener('finished', this._finishCb)
      this._finishCb = null
    }
  }

  // Fade into a looping action. Guards against re-triggering the same action.
  _crossFadeLoop(toAction, duration) {
    if (!toAction) return
    if (toAction === this._action) {
      if (!toAction.isRunning()) toAction.play()
      return
    }

    // from one clean loop to the other in step (both begin on the same foot); from standing, off with his feet passing
    const { walk, run } = this._anims, from = this._action
    const inStep = this._loops && (toAction === walk || toAction === run)
    const at = !inStep ? 0 : from === walk || from === run ? from.time / from.getClip().duration : 0.2
    toAction.reset()
    toAction.setLoop(THREE.LoopRepeat)
    toAction.setEffectiveWeight(1)
    toAction.time = at * toAction.getClip().duration
    toAction.play()
    if (inStep) {
      if (from) from.crossFadeTo(toAction, duration, false)
      this._action = toAction
      return
    }
    // warping=true keeps footstep phase stable during speed changes
    if (this._action) this._action.crossFadeTo(toAction, duration, true)
    this._action = toAction
  }

  // Fade into a one-shot action (jump, bridge, emote).
  // clampWhenFinished holds the last frame until something fades it out.
  _crossFadeOnce(toAction, duration, timeScale = 1.0) {
    if (!toAction) return

    toAction.reset()
    toAction.setLoop(THREE.LoopOnce, 1)
    toAction.clampWhenFinished = true
    toAction.timeScale = timeScale
    toAction.setEffectiveWeight(1)
    toAction.play()
    if (this._action) this._action.crossFadeTo(toAction, duration, true)
    this._action = toAction
  }

  // Strip hip root-motion translation so the character doesn't drift on the
  // planet while animations were authored with in-place locomotion.
  _stripRootMotion(clips) {
    for (const clip of clips) {
      clip.tracks = clip.tracks.filter(t => {
        const n = t.name.toLowerCase()
        // Strip root/hip translation so in-place clips never drift the character
        // across the planet (Mixamo "hips", Tripo "Hip"/"Root").
        const isRootPos = n.endsWith('.position') &&
          (n.includes('hips') || n.includes('hip') || n.includes('root'))
        return !isRootPos
      })
    }
  }

  _randEmoteDelay() {
    return EMOTE_DELAY_MIN + Math.random() * (EMOTE_DELAY_MAX - EMOTE_DELAY_MIN)
  }
}
