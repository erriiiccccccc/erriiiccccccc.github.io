// Sound effects and ambience for the world.
//
// Everything here is synthesised on the Jukebox's AudioContext (see
// jukebox/AudioEngine.js): oscillators for anything with a pitch, filtered
// noise for anything with a texture (wind, ice, embers, sand, waves). No sample
// files, so nothing extra to download and every sound can take its island's
// note.
//
// The world is in one key, G major pentatonic. Each island owns a note (the
// same ones the brand bible lists), and every event reuses it: arriving plays
// the note, diving in plays it with its fifth, a first find plays a little
// arpeggio, and finding all six rolls every island's note into one chord.
//
// Rules this file holds:
//   1. Nothing plays until the context is running, and the context is only
//      ever started from a user gesture (unlock()). Calls before that are
//      silently dropped, never queued.
//   2. The Sound switch in Options mutes all of it; the Volume slider scales
//      all of it, the Jukebox included.
//   3. Effects stay short and quiet. Only the ambience loops.
import { audio } from '../jukebox/AudioEngine.js'

/** Each island's note in Hz (G major pentatonic). */
const ISLAND_NOTE = {
  meadow_island:   783.99,  // G5
  mountain_island: 587.33,  // D5
  arctic_island:   659.25,  // E5
  lava_island:     440.00,  // A4
  desert_island:   493.88,  // B4
  pirate_ship:     392.00,  // G4
}
/** What the ground sounds like underfoot on each island. */
const SURFACE = {
  meadow_island:   'grass',
  mountain_island: 'rock',
  arctic_island:   'snow',
  lava_island:     'rock',
  desert_island:   'sand',
  pirate_ship:     'wood',
  sea:             'water',   // not an island: what main.js passes while he walks on the sea
}

const AMB_LEVEL = 0.35       // ambience bus at rest: about -44 dB, just under the footsteps
const rand = (a, b) => a + Math.random() * (b - a)
const lerpN = (a, b, t) => a + (b - a) * t

class Sfx {
  constructor() {
    this.ctx      = null
    this.volume   = 0.7
    this._duck    = -1         // last ambience target, so we only ramp on change
    this._last    = new Map()  // per-sound throttle
    this._started = false      // the context is running and the fade-in has begun
    this._foot    = false      // which foot stepped last
    /** Called once, the moment sound actually starts (main.js times the loading pops off it). */
    this.onStart  = null
  }

  // ── Setup ─────────────────────────────────────────────────────────────────

  /**
   * Build or wake the shared context. Called once at page load (browsers that
   * allow autoplay for this site start sound straight away) and again from
   * every press or click (everyone else starts on their first one).
   */
  unlock() {
    const ctx = audio.ensure()
    if (!ctx) return
    if (!this.ctx) {
      this._attach(ctx)
      this._startAmbience()
      const started = () => {
        if (this._started || ctx.state !== 'running') return
        this._started = true
        // Sound arrives softly and swells to its level. It starts already
        // audible (about -14 dB) and reaches full level in 1.2 s: an
        // exponential ramp from silence stays inaudible for its first second
        // and a half, which just sounds broken.
        const t = ctx.currentTime
        this.out.gain.cancelScheduledValues(t)
        this.out.gain.setValueAtTime(0.2, t)
        this.out.gain.linearRampToValueAtTime(1, t + 1.2)
        this.onStart?.()
      }
      ctx.addEventListener('statechange', started)
      started()
    }
  }

  /** Wire the effects' buses onto the shared context, into the Jukebox's master (the Volume). */
  _attach(ctx) {
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0.0001   // unlock() fades it in once sound starts
    this.out.connect(audio.master)

    // One small room every effect sits in, so they read as one family.
    this.verbIn  = ctx.createGain()
    this.verb    = ctx.createConvolver()
    this.verb.buffer = this._impulse(1.7)
    this.verbOut = ctx.createGain()
    this.verbOut.gain.value = 0.32
    this.verbIn.connect(this.verb)
    this.verb.connect(this.verbOut)
    this.verbOut.connect(this.out)

    this.amb = ctx.createGain()
    this.amb.gain.value = 0
    this.amb.connect(this.out)

    this._noise = this._noiseBuffer()
    this.setVolume(this.volume)
  }

  /** 0 to 1. Scales everything, the Jukebox included: it's the shared master's level. */
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.ctx) audio.master.gain.setTargetAtTime(0.9 * this.volume, this.ctx.currentTime, 0.03)
  }

  get live() {
    return !!this.ctx && audio.soundOn && this.ctx.state === 'running'
  }

  _ok() { return this.live }

  /** Drop a sound if the same one fired less than `ms` ago. */
  _throttle(key, ms) {
    const now = performance.now()
    if (now - (this._last.get(key) ?? -1e9) < ms) return true
    this._last.set(key, now)
    return false
  }

  // ── Building blocks ───────────────────────────────────────────────────────

  _route(node, verb = 0.25, pan = 0, dest = this.out) {
    let tail = node
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner()
      p.pan.value = pan
      node.connect(p)
      tail = p
    }
    tail.connect(dest)
    if (verb > 0) {
      const s = this.ctx.createGain()
      s.gain.value = verb
      tail.connect(s)
      s.connect(this.verbIn)
    }
  }

  /** A pitched blip: attack, then an exponential fall. `to` glides the pitch. */
  tone(freq, { at = 0, type = 'sine', a = 0.006, d = 0.5, gain = 0.08, to = null, verb = 0.25, pan = 0, dest } = {}) {
    const ctx = this.ctx
    const t = ctx.currentTime + at
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
    o.connect(g)
    this._route(g, verb, pan, dest)
    o.start(t)
    o.stop(t + a + d + 0.05)
  }

  /**
   * Filtered noise with an envelope: attack, optional hold, then a fall.
   * `f` is the filter's centre/cutoff and `fTo` glides it over the sound.
   */
  noise({ at = 0, a = 0.004, hold = 0, d = 0.2, gain = 0.1, type = 'lowpass', f = 1000, fTo = null, q = 0.7, verb = 0.2, pan = 0, dest } = {}) {
    const ctx = this.ctx
    const t = ctx.currentTime + at
    const end = t + a + hold + d
    const src = ctx.createBufferSource()
    src.buffer = this._noise
    src.loop = true
    const fl = ctx.createBiquadFilter()
    fl.type = type
    fl.Q.value = q
    fl.frequency.setValueAtTime(f, t)
    if (fTo) fl.frequency.exponentialRampToValueAtTime(fTo, end)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + a)
    if (hold) g.gain.setValueAtTime(gain, t + a + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    src.connect(fl).connect(g)
    this._route(g, verb, pan, dest)
    src.start(t, rand(0, 0.9))
    src.stop(end + 0.05)
  }

  /** Tiny high clicks scattered over `span` seconds: ice, embers, sizzle. */
  _crackle(n, span, { at = 0, lo = 3000, hi = 7000, gain = [0.04, 0.1], d = [0.008, 0.03], verb = 0.15 } = {}) {
    for (let i = 0; i < n; i++) {
      this.noise({
        at: at + Math.pow(Math.random(), 1.4) * span,
        a: 0.001, d: rand(d[0], d[1]), gain: rand(gain[0], gain[1]),
        type: 'bandpass', f: rand(lo, hi), q: 2.5, verb, pan: rand(-0.4, 0.4),
      })
    }
  }

  /** A soft bell: the note plus a quiet, quickly fading overtone. */
  _bell(f, { at = 0, gain = 0.07, d = 1.0, verb = 0.45 } = {}) {
    this.tone(f, { at, type: 'triangle', gain, d, verb })
    this.tone(f * 2, { at, gain: gain * 0.28, d: d * 0.45, verb })
  }

  _noiseBuffer() {
    const rate = this.ctx.sampleRate
    const buf = this.ctx.createBuffer(1, rate, rate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < rate; i++) data[i] = Math.random() * 2 - 1
    return buf
  }

  _impulse(seconds) {
    const rate = this.ctx.sampleRate
    const len = Math.floor(rate * seconds)
    const buf = this.ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
    }
    return buf
  }

  // ── The world ─────────────────────────────────────────────────────────────

  /** Stepping onto an island: its note, once. */
  arrive(island) {
    if (!this._ok() || this._throttle('arrive:' + island, 1500)) return
    const f = ISLAND_NOTE[island] ?? 523.25
    this._bell(f, { gain: 0.06, d: 1.1 })
  }

  /** First time an island is found: a rising arpeggio on its note. All six: the whole chord. */
  found(island, count, total = 6) {
    if (!this._ok()) return
    const f = ISLAND_NOTE[island] ?? 523.25
    if (count < total) {
      ;[1, 1.5, 2].forEach((m, i) => this._bell(f * m, { at: i * 0.09, gain: 0.065, d: 0.9 }))
      this.tone(f * 4, { at: 0.27, gain: 0.012, d: 0.6, verb: 0.6 })
      return
    }
    const chord = Object.values(ISLAND_NOTE).sort((a, b) => a - b)
    chord.forEach((n, i) => this._bell(n, { at: i * 0.07, gain: 0.05, d: 2.2, verb: 0.6 }))
    this.tone(98, { a: 0.3, d: 2.4, gain: 0.07, verb: 0.4 })              // G2 underneath
    this.tone(196, { at: 0.42, a: 0.2, d: 2.0, gain: 0.035, verb: 0.5 })  // G3
    this._crackle(10, 1.2, { at: 0.5, lo: 6000, hi: 9000, gain: [0.01, 0.025], verb: 0.6 })
  }

  /** The flag reaches the top of the pole on Mountain: a short call on two horns, and a shimmer after it. */
  fanfare() {
    if (!this._ok()) return
    const horn = (f, at, d, gain = 0.03) => {
      this.tone(f, { at, type: 'sawtooth', a: 0.02, d, gain: gain * 0.45, verb: 0.45 })
      this.tone(f, { at, type: 'triangle', a: 0.015, d, gain, verb: 0.45 })
    }
    const D = 293.66
    horn(D, 0, 0.16); horn(D, 0.15, 0.14); horn(D * 1.5, 0.3, 0.2); horn(D * 2, 0.5, 1.3, 0.036)
    horn(D * 1.25, 0.5, 1.2, 0.02); horn(D * 1.5, 0.5, 1.2, 0.02)
    ;[4, 5, 6, 8].forEach((m, i) => this._bell(D * m, { at: 0.62 + i * 0.07, gain: 0.02, d: 1.4, verb: 0.6 }))
  }

  /** Lava erupts: the ground growls, the pool roars, rock rattles back down. */
  rumble() {
    if (!this._ok() || this._throttle('rumble', 3000)) return
    this.noise({ a: 0.5, hold: 0.9, d: 2.2, gain: 0.2, type: 'lowpass', f: 95, fTo: 60, q: 1.1, verb: 0.5 })
    this.tone(46, { a: 0.4, d: 2.6, gain: 0.11, to: 34, verb: 0.3 })
    this.noise({ at: 0.55, a: 0.05, hold: 0.3, d: 1.4, gain: 0.09, type: 'bandpass', f: 520, fTo: 180, q: 0.6, verb: 0.5 })
    this._crackle(16, 1.6, { at: 0.9, lo: 500, hi: 1800, gain: [0.015, 0.04], d: [0.02, 0.06], verb: 0.4 })
  }

  /** A basalt column lights as he passes: a low stone note, lower the older the layer. */
  basalt(n = 0) {
    if (!this._ok() || this._throttle('basalt', 250)) return
    const f = 220 * Math.pow(2, -[0, 2, 3, 5, 7, 8, 10, 12, 14][Math.max(0, Math.min(8, n))] / 12)
    this._bell(f, { gain: 0.05, d: 1.5, verb: 0.55 })
    this.tone(f / 2, { a: 0.03, d: 0.9, gain: 0.03, verb: 0.4 })
    this.noise({ d: 0.18, gain: 0.02, type: 'bandpass', f: 2400, q: 1.5, verb: 0.3 })
  }

  /**
   * A stepping stone in the lava takes his weight: a knock of stone on stone, the thick rock under it giving, and a
   * soft note of its own (five of them, in the columns' key), so a crossing is a few notes long. `level`: 1 out in the flow.
   */
  stoneStep(n = 0, level = 1) {
    if (!this._ok() || this._throttle('stone-step', 90)) return
    const k = 0.45 + 0.55 * level, f = 440 * Math.pow(2, [0, 3, 5, 7, 10][((n % 5) + 5) % 5] / 12)
    this.tone(150, { a: 0.002, d: 0.1, gain: 0.07 * k, to: 82, verb: 0.2 })
    this.noise({ a: 0.001, d: 0.03, gain: 0.03 * k, type: 'bandpass', f: 1500, q: 1.1, verb: 0.2 })
    if (level > 0.1) this.noise({ at: 0.03, a: 0.05, d: 0.3, gain: 0.03 * level, type: 'lowpass', f: 320, fTo: 130, q: 0.9, verb: 0.25 })   // (one set in the bank has no rock under it to give)
    this._bell(f, { gain: 0.016 * k, d: 0.7, verb: 0.5 })
  }

  /** One pull on the halyard: the block squeaks and the cloth snaps. */
  haul(n = 0) {
    if (!this._ok()) return
    this.tone(1250 + (n % 3) * 90, { type: 'triangle', a: 0.01, d: 0.07, gain: 0.03, to: 1500, verb: 0.2 })
    this.noise({ at: 0.05, d: 0.09, gain: 0.07, type: 'bandpass', f: 900, q: 0.8, verb: 0.2 })
  }

  /** Confetti: two soft pops, then paper in the air. */
  confetti() {
    if (!this._ok()) return
    for (const at of [0, 0.07]) {
      this.noise({ at, d: 0.12, gain: 0.1, type: 'lowpass', f: 1600, fTo: 300, verb: 0.3 })
      this.tone(180, { at, d: 0.1, gain: 0.05, to: 70 })
    }
    this._crackle(14, 1.4, { at: 0.1, lo: 4000, hi: 8000, gain: [0.006, 0.016], verb: 0.4 })
  }

  /** Teleport and hop: a swell of air that rises and falls with the 1.1 s warp. */
  warp() {
    if (!this._ok() || this._throttle('warp', 300)) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this._noise
    src.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.4
    bp.frequency.setValueAtTime(320, t)
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.55)
    bp.frequency.exponentialRampToValueAtTime(420, t + 1.15)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.45)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
    src.connect(bp).connect(g)
    this._route(g, 0.35)
    src.start(t, rand(0, 0.5))
    src.stop(t + 1.25)
    this.tone(220, { a: 0.4, d: 0.5, gain: 0.018, to: 880, verb: 0.4 })
  }

  /**
   * One footstep. The ground decides the sound; pitch and level wobble a
   * little. `side` is -1 for the left foot, 1 for the right (a touch of pan).
   */
  footstep(island, sprint, side) {
    if (!this._ok()) return
    this._foot = !this._foot
    const pan = 0.08 * (side ?? (this._foot ? -1 : 1))
    const k = rand(0.85, 1.15)
    const v = 0.75 * (sprint ? 1.15 : 1) * rand(0.8, 1.1)
    switch (SURFACE[island] || 'grass') {
      case 'snow':
        this.noise({ a: 0.006, d: 0.09, gain: 0.12 * v, type: 'bandpass', f: 2400 * k, q: 0.9, verb: 0.05, pan })
        this._crackle(3, 0.06, { lo: 3500, hi: 6000, gain: [0.025, 0.05], verb: 0.02 })
        break
      case 'rock':
        this.noise({ a: 0.002, d: 0.05, gain: 0.18 * v, type: 'lowpass', f: 800 * k, verb: 0.08, pan })
        this.tone(130 * k, { a: 0.002, d: 0.04, gain: 0.05 * v, verb: 0.05, pan })
        break
      case 'sand':
        this.noise({ a: 0.012, d: 0.08, gain: 0.055 * v, type: 'highpass', f: 1800 * k, verb: 0.03, pan })
        break
      case 'wood':
        this.tone(175 * k, { type: 'triangle', a: 0.002, d: 0.07, gain: 0.05 * v, to: 140 * k, verb: 0.12, pan })
        this.noise({ a: 0.002, d: 0.03, gain: 0.03 * v, type: 'lowpass', f: 1200, verb: 0.05, pan })
        break
      case 'water':
        // a drop into still water: a short note that falls, with a little wet air round it
        this.tone(620 * k, { a: 0.003, d: 0.09, gain: 0.035 * v, to: 330 * k, verb: 0.2, pan })
        this.noise({ a: 0.004, d: 0.07, gain: 0.05 * v, type: 'bandpass', f: 1500 * k, q: 1.2, verb: 0.12, pan })
        break
      default: // grass
        this.noise({ a: 0.006, d: 0.07, gain: 0.16 * v, type: 'lowpass', f: 1200 * k, verb: 0.04, pan })
    }
  }

  jump() {
    if (!this._ok()) return
    this.tone(260, { a: 0.01, d: 0.14, gain: 0.03, to: 540, verb: 0.15 })
    this.noise({ a: 0.01, d: 0.08, gain: 0.035, type: 'bandpass', f: 900, verb: 0.1 })
  }

  land(island) {
    if (!this._ok() || this._throttle('land', 120)) return
    this.tone(95, { a: 0.002, d: 0.14, gain: 0.06, to: 50, verb: 0.1 })
    this.noise({ a: 0.002, d: 0.1, gain: 0.05, type: 'lowpass', f: 450, verb: 0.08 })
    if (SURFACE[island] === 'snow') this._crackle(4, 0.08, { lo: 3500, hi: 6000, gain: [0.015, 0.03] })
    if (SURFACE[island] === 'water') this.noise({ a: 0.006, d: 0.22, gain: 0.07, type: 'bandpass', f: 1100, fTo: 500, q: 0.8, verb: 0.2 })
  }

  /** The cork comes out of the bottle, and the paper is unrolled. */
  uncork() {
    if (!this._ok()) return
    this.tone(210, { a: 0.002, d: 0.09, gain: 0.07, to: 520, verb: 0.2 })
    this.noise({ at: 0.11, a: 0.02, d: 0.16, gain: 0.03, type: 'highpass', f: 2600, verb: 0.08 })
  }

  // ── Desert: the camp and the phone in the dunes ───────────────────────────

  /** A second or so of lava going into the sea: a steady hiss, with water spitting on hot rock. */
  hiss(level = 1) {
    if (!this._ok()) return
    this.noise({ a: 0.45, hold: 0.5, d: 0.8, gain: 0.02 * level, type: 'highpass', f: 3600 + Math.random() * 900, q: 0.4, verb: 0.2 })
    this.noise({ a: 0.5, hold: 0.4, d: 0.9, gain: 0.012 * level, type: 'bandpass', f: 900 + Math.random() * 300, q: 0.5, verb: 0.15 })
    this._crackle(2 + Math.floor(Math.random() * 4), 1.2, { lo: 4500, hi: 9000, gain: [0.004 * level, 0.016 * level], d: [0.005, 0.02], verb: 0.2 })
  }
  /** A second or so of the fire: it breathes low, and spits. */
  campfire(level = 1) {
    if (!this._ok()) return
    this.noise({ a: 0.5, hold: 0.4, d: 0.9, gain: 0.014 * level, type: 'lowpass', f: 240 + Math.random() * 120, verb: 0.05 })
    this._crackle(2 + Math.floor(Math.random() * 5), 1.1, { lo: 1400, hi: 5200, gain: [0.008 * level, 0.04 * level], d: [0.006, 0.026], verb: 0.12 })
    if (Math.random() < 0.18) this.noise({ at: Math.random(), a: 0.001, d: 0.07, gain: 0.06 * level, type: 'bandpass', f: 700, q: 1.2, verb: 0.2 })
  }
  /** It catches. */
  fireCatch() {
    if (!this._ok()) return
    this.noise({ a: 0.35, d: 1.1, gain: 0.05, type: 'lowpass', f: 260, fTo: 900, verb: 0.15 })
    this._crackle(16, 1.7, { lo: 1200, hi: 5200, gain: [0.01, 0.045], verb: 0.12 })
  }
  /** A lazy chord on the guitar, thumb down across the strings: `n` of four. */
  strum(n = 0) {
    if (!this._ok()) return
    const CHORDS = [[110, 164.81, 196, 261.63, 329.63], [87.31, 130.81, 174.61, 220, 329.63], [130.81, 164.81, 196, 246.94, 329.63], [98, 146.83, 196, 246.94, 293.66]]      // Am7, Fmaj7, Cmaj7, G
    CHORDS[n % 4].forEach((f, i) => {
      const at = i * 0.052 + Math.random() * 0.008, g = 0.05 - i * 0.004, pan = -0.15 + i * 0.07
      this.noise({ at, a: 0.001, d: 0.022, gain: 0.02, type: 'bandpass', f: 2300, q: 1, verb: 0.05, pan })
      this.tone(f, { at, type: 'triangle', a: 0.003, d: 2.5 - i * 0.16, gain: g, verb: 0.3, pan })
      this.tone(f * 2.003, { at, a: 0.002, d: 1.1, gain: g * 0.42, verb: 0.3, pan })
      this.tone(f * 3.01, { at, a: 0.002, d: 0.45, gain: g * 0.2, verb: 0.2, pan })
    })
  }
  /** The old bell, once: ring ring. `level`: how near he is. */
  phoneRing(level = 1) {
    if (!this._ok()) return
    for (const start of [0, 0.62]) for (let i = 0; i < 10; i++) {
      const f = i % 2 ? 1174 : 987, at = start + i * 0.042
      this.tone(f, { at, type: 'triangle', a: 0.001, d: 0.13, gain: 0.034 * level, verb: 0.55 })
      this.tone(f * 2.76, { at, a: 0.001, d: 0.07, gain: 0.012 * level, verb: 0.5 })
    }
  }
  /** The receiver comes off its hook: somebody's static, or only the dial tone. */
  phonePick(live) {
    if (!this._ok()) return
    this.noise({ a: 0.001, d: 0.03, gain: 0.08, type: 'bandpass', f: 1900, q: 1.4, verb: 0.15 })
    this.noise({ at: 0.09, a: 0.001, d: 0.04, gain: 0.05, type: 'bandpass', f: 1100, q: 1.4, verb: 0.15 })
    if (live) {
      this.noise({ at: 0.2, a: 0.1, hold: 0.7, d: 3.4, gain: 0.016, type: 'bandpass', f: 1700, q: 0.9, verb: 0.1 })
      this._crackle(12, 3.2, { at: 0.3, lo: 900, hi: 3200, gain: [0.006, 0.02], verb: 0.1 })
    } else for (const f of [350, 440]) this.tone(f, { at: 0.35, a: 0.03, d: 2.6, gain: 0.02, verb: 0.06 })
    this.noise({ at: 0.25, a: 0.25, d: 0.8, gain: 0.02, type: 'bandpass', f: 520, fTo: 760, q: 9, verb: 0.4 })      // the door, by itself
  }
  /** A syllable from the other end: there is a voice in it, but nobody's. */
  phoneVoice(n) {
    if (!this._ok()) return
    const f = 128 * [1, 1.12, 0.94, 1.06, 0.89][n % 5]
    this.tone(f, { type: 'sawtooth', a: 0.012, d: 0.075, gain: 0.011, to: f * 0.93, verb: 0.35 })
    this.noise({ a: 0.01, d: 0.05, gain: 0.012, type: 'bandpass', f: 1300 + (n % 4) * 260, q: 3, verb: 0.2 })
  }
  /** They have gone. */
  phoneDead() {
    if (!this._ok()) return
    this.noise({ a: 0.001, d: 0.04, gain: 0.07, type: 'bandpass', f: 1500, q: 1.2, verb: 0.1 })
    this.tone(400, { at: 0.12, type: 'sine', a: 0.01, d: 1.1, gain: 0.018, verb: 0.05 })
  }
  phoneDown() {
    if (!this._ok()) return
    this.noise({ a: 0.001, d: 0.045, gain: 0.06, type: 'bandpass', f: 1000, q: 1.2, verb: 0.2 })
  }

  // ── The Pirate Ship's cannon ──────────────────────────────────────────────

  /** The fuse is lit: it spits for half a second. */
  fuse() {
    if (!this._ok()) return
    this.noise({ a: 0.02, hold: 0.36, d: 0.12, gain: 0.03, type: 'highpass', f: 4200, verb: 0.05 })
    this._crackle(16, 0.5, { lo: 3800, hi: 8000, gain: [0.012, 0.035], verb: 0.05 })
  }

  /** The shot: a thump you feel, the crack on top of it, and the shell whistling away. */
  cannon() {
    if (!this._ok()) return
    this.tone(120, { type: 'sine', a: 0.002, d: 0.6, gain: 0.3, to: 34, verb: 0.3 })
    this.noise({ a: 0.001, d: 0.09, gain: 0.26, type: 'lowpass', f: 2600, fTo: 500, verb: 0.3 })
    this.noise({ at: 0.03, a: 0.01, d: 0.8, gain: 0.1, type: 'lowpass', f: 420, fTo: 90, verb: 0.55 })
    this.tone(880, { at: 0.08, type: 'sine', a: 0.05, d: 0.75, gain: 0.014, to: 1900, verb: 0.5 })
  }

  /**
   * A shell bursts overhead: a soft boom that rolls, then whatever the show does after.
   * @param {'crackle'|'fizz'|'pop'|'tips'|'strobe'|'sweep'|'glint'|''} tail  the sparks' own sound (every show has one
   *        that fits what it does: Eric, 30 Dec 2026: "make sure cannon fireworks will have all the required sounds")
   */
  burst(tail = '', level = 1, big = false) {
    if (!this._ok() || this._throttle('burst', 70)) return                 // (a volley is many at once: the ear takes them as one)
    const g = level, low = big ? 0.8 : 1
    this.tone(86 * low, { type: 'sine', a: 0.003, d: big ? 1.0 : 0.7, gain: 0.2 * g, to: 40 * low, verb: 0.6 })
    this.noise({ a: 0.002, d: 0.16, gain: 0.15 * g, type: 'lowpass', f: 1800, fTo: 380, verb: 0.6 })
    this.noise({ at: 0.05, a: 0.03, d: big ? 2.0 : 1.3, gain: 0.05 * g, type: 'lowpass', f: 300, fTo: 80, verb: 0.8 })
    if (level < 0.9 && this._throttle('burst-tail', 420)) return           // (and their tails would only be hiss on hiss)
    if (big) this.noise({ at: 0.4, a: 0.8, hold: 1.4, d: 2.2, gain: 0.016 * g, type: 'highpass', f: 4400, verb: 0.55 })      // a great crown's tails hang and fall for seconds
    if (tail === 'crackle') this._crackle(46, big ? 2.2 : 1.25, { at: 0.5, lo: 2600, hi: 7500, gain: [0.012 * g, 0.045 * g], verb: 0.45 })
    else if (tail === 'fizz') this.noise({ at: 0.25, a: 0.5, hold: 0.5, d: 1.5, gain: 0.02 * g, type: 'highpass', f: 5200, verb: 0.5 })
    else if (tail === 'tips') {            // the palm: its fronds hiss out, and crackle where they end
      this.noise({ at: 0.15, a: 0.3, hold: 0.4, d: 0.8, gain: 0.016 * g, type: 'highpass', f: 4800, verb: 0.5 })
      this._crackle(34, 0.9, { at: 1.15, lo: 2800, hi: 7600, gain: [0.012 * g, 0.042 * g], verb: 0.45 })
    } else if (tail === 'strobe') {        // lights that blink where they hang: dry ticks, far apart, for as long as they do
      for (let i = 0; i < 26; i++) this.noise({ at: 0.35 + i * 0.085 + Math.random() * 0.06, a: 0.0005, d: 0.022, gain: (0.016 + Math.random() * 0.022) * g, type: 'highpass', f: 5200 + Math.random() * 2600, verb: 0.35 })
    } else if (tail === 'sweep') {         // the ghost: a colour crossing the dark ball, and another after it
      for (const [at, f] of [[0.3, 900], [1.15, 1300]]) this.noise({ at, a: 0.3, hold: 0.1, d: 0.5, gain: 0.022 * g, type: 'bandpass', f, fTo: f * 3.2, q: 1.6, verb: 0.6 })
    } else if (tail === 'glint') {         // a shape drawn in the sky: a few bright glints as it hangs there
      for (let i = 0; i < 9; i++) this.tone(2300 + Math.random() * 2600, { at: 0.3 + i * 0.13 + Math.random() * 0.08, type: 'sine', a: 0.002, d: 0.16, gain: (0.004 + Math.random() * 0.005) * g, verb: 0.7 })
    }
    else if (tail === 'pop') for (let i = 0; i < 5; i++) this.noise({ at: 0.62 + i * 0.045 + Math.random() * 0.05, a: 0.001, d: 0.09, gain: 0.07 * g, type: 'bandpass', f: 1300 + Math.random() * 900, verb: 0.5 })
  }

  /** What a bigger show wants heard besides its bursts (scene/fireworkShows.js names them). */
  showCue(name) {
    if (!this._ok()) return
    if (name === 'gun') {                   // one of her guns going off in a show: the cannon's thump, smaller and drier
      if (this._throttle('fw-gun', 80)) return
      this.tone(108, { type: 'sine', a: 0.002, d: 0.3, gain: 0.13, to: 44, verb: 0.35 })
      this.noise({ a: 0.001, d: 0.07, gain: 0.11, type: 'lowpass', f: 2200, fTo: 520, verb: 0.35 })
    } else if (name === 'pop') {            // a small flower opening
      if (this._throttle('fw-pop', 45)) return
      this.noise({ a: 0.001, d: 0.1, gain: 0.06, type: 'bandpass', f: 900 + Math.random() * 900, q: 0.9, verb: 0.55 })
      this.tone(150 + Math.random() * 40, { type: 'sine', a: 0.002, d: 0.16, gain: 0.05, to: 70, verb: 0.5 })
    } else if (name === 'salute') {         // a white crack: sharp, dry, with the sky's echo after it
      if (this._throttle('fw-salute', 60)) return
      this.noise({ a: 0.0005, d: 0.045, gain: 0.2, type: 'highpass', f: 1400, verb: 0.35 })
      this.tone(170, { type: 'sine', a: 0.001, d: 0.18, gain: 0.12, to: 60, verb: 0.6 })
      this.noise({ at: 0.03, a: 0.02, d: 0.5, gain: 0.03, type: 'lowpass', f: 700, fTo: 160, verb: 0.8 })
    } else if (name === 'sizzle') {         // the falls: gold pouring for as long as the line burns
      this.noise({ a: 0.6, hold: 2.6, d: 1.6, gain: 0.03, type: 'highpass', f: 4600, verb: 0.4 })
      this._crackle(70, 3.8, { at: 0.2, lo: 3200, hi: 8000, gain: [0.008, 0.028], verb: 0.4 })
    } else if (name === 'climb') {          // the ladder: a roar that climbs with it
      this.noise({ a: 0.5, hold: 2.0, d: 1.2, gain: 0.05, type: 'bandpass', f: 300, fTo: 1500, q: 0.8, verb: 0.5 })
      this._crackle(90, 3.2, { at: 0.3, lo: 2400, hi: 7000, gain: [0.01, 0.035], verb: 0.4 })
    } else if (name === 'rung') {           // and each few rungs catching
      this.noise({ a: 0.002, d: 0.12, gain: 0.05, type: 'bandpass', f: 1500 + Math.random() * 1500, q: 1.2, verb: 0.4 })
    } else if (name === 'roar') {           // a dragon going by: low, breathing
      if (this._throttle('fw-roar', 300)) return
      this.noise({ a: 0.25, hold: 0.2, d: 0.7, gain: 0.045, type: 'bandpass', f: 180, fTo: 520, q: 1.1, verb: 0.55 })
      this._crackle(14, 0.9, { lo: 2800, hi: 6500, gain: [0.006, 0.02], verb: 0.4 })
    }
  }

  /** A show that is not a common one has just opened: one, two or three bells going up, by its tier (1 Rare, 2 Epic, 3 Legendary). */
  rareShow(tier = 1) {
    if (!this._ok()) return
    const notes = [[0, 7], [0, 7, 12], [0, 4, 7, 12, 16]][Math.min(2, tier - 1)]
    notes.forEach((n, i) => this._bell(587.33 * Math.pow(2, n / 12), { at: 0.25 + i * 0.11, gain: 0.03 + tier * 0.006, d: 1.1 + tier * 0.3 }))
  }

  // ── The message leaves (islands/messageLeaves.js) ─────────────────────────

  /** Paper folding. */
  crinkle() {
    if (!this._ok()) return
    for (let i = 0; i < 7; i++) this.noise({ at: i * 0.06 + Math.random() * 0.02, a: 0.003, d: 0.035, gain: 0.03, type: 'highpass', f: 3200, fTo: 5200, verb: 0.08 })
  }
  /** The telescope: a constellation gets its name. Two soft bells, a step further up the scale each time. */
  star(n = 0) {
    if (!this._ok()) return
    const f = 523.25 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][n % 10] / 12)
    this._bell(f, { gain: 0.05, d: 1.3 })
    this._bell(f * 1.5, { at: 0.13, gain: 0.034, d: 1.6 })
  }
  /** The wax goes on. */
  seal() {
    if (!this._ok()) return
    this.tone(900, { type: 'triangle', a: 0.003, d: 0.05, gain: 0.035, to: 500, verb: 0.1 })
  }
  whoosh() {
    if (!this._ok()) return
    this.noise({ a: 0.12, d: 0.6, gain: 0.035, type: 'bandpass', f: 380, fTo: 1900, q: 1.4, verb: 0.2 })
  }
  // Meadow's two games, which play by themselves. `level`: 0..1 by how near he is.
  /** The basketball on the court. */
  ball(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.tone(168, { a: 0.002, d: 0.11, gain: 0.085 * level, to: 74, verb: 0.2 })
    this.noise({ a: 0.001, d: 0.045, gain: 0.04 * level, type: 'bandpass', f: 620, fTo: 380, q: 0.9, verb: 0.2 })
  }
  /** Nothing but net. */
  swish(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.noise({ a: 0.018, d: 0.3, gain: 0.05 * level, type: 'highpass', f: 3200, fTo: 1300, verb: 0.25 })
    this.noise({ at: 0.05, a: 0.02, d: 0.16, gain: 0.022 * level, type: 'bandpass', f: 900, fTo: 500, q: 1.2, verb: 0.2 })
  }
  /** Off the rim. */
  rim(level = 1) {
    if (!this._ok() || level < 0.03) return
    for (const [f, g, d] of [[523, 0.05, 0.3], [787, 0.03, 0.22], [1296, 0.018, 0.14]]) this.tone(f, { type: 'triangle', a: 0.002, d, gain: g * level, verb: 0.3 })
    this.noise({ a: 0.001, d: 0.05, gain: 0.04 * level, type: 'bandpass', f: 1500, q: 1.5, verb: 0.2 })
  }
  /** A dunk: the hands on the rim, the rim springing back, the net. */
  slam(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.tone(120, { a: 0.002, d: 0.2, gain: 0.13 * level, to: 48, verb: 0.3 })
    for (const [f, g, at] of [[392, 0.045, 0], [588, 0.03, 0.02], [392, 0.02, 0.16], [588, 0.012, 0.3]]) this.tone(f, { at, type: 'triangle', a: 0.002, d: 0.26, gain: g * level, verb: 0.35 })
    this.noise({ at: 0.03, a: 0.02, d: 0.32, gain: 0.05 * level, type: 'highpass', f: 2800, fTo: 1200, verb: 0.25 })
  }
  /** A racket meets the shuttle: `hard` 0 a touch at the net, 1 a smash. */
  shuttle(level = 1, hard = 0.4) {
    if (!this._ok() || level < 0.03) return
    this.tone(lerpN(820, 1250, hard), { a: 0.001, d: lerpN(0.05, 0.035, hard), gain: lerpN(0.03, 0.075, hard) * level, to: lerpN(420, 520, hard), type: 'triangle', verb: 0.22 })
    this.noise({ a: 0.001, d: lerpN(0.03, 0.05, hard), gain: lerpN(0.02, 0.075, hard) * level, type: 'bandpass', f: lerpN(2200, 3400, hard), q: 1.1, verb: 0.22 })
    if (hard > 0.7) this.noise({ at: -0, a: 0.03, d: 0.16, gain: 0.03 * level, type: 'bandpass', f: 1400, fTo: 3600, q: 1.6, verb: 0.2 })
  }
  // ── Lava's forge, hot spring, obsidian and stone ──
  /** The hammer on hot iron: a dull knock, a short ring under it. */
  forgeTink(level = 1) {
    if (!this._ok() || level < 0.03) return
    const k = 0.97 + Math.random() * 0.06
    this.tone(190, { a: 0.001, d: 0.09, gain: 0.1 * level, to: 110, verb: 0.2 })
    for (const [f, g, d] of [[1480, 0.032, 0.13], [2310, 0.018, 0.08]]) this.tone(f * k, { type: 'triangle', a: 0.001, d, gain: g * level, verb: 0.3 })
    this.noise({ a: 0.001, d: 0.035, gain: 0.06 * level, type: 'bandpass', f: 3200, q: 0.9, verb: 0.25 })
  }
  /** The hammer on the bare anvil: `big` 0 a tap as it rebounds, 1 a full blow that rings on, as in the films. */
  anvil(level = 1, big = 0) {
    if (!this._ok() || level < 0.03) return
    const long = lerpN(0.22, 1, big), loud = lerpN(0.45, 1, big) * level, verb = lerpN(0.3, 0.7, big)
    for (const [f, g, d] of [[1174, 0.07, 2.6], [1181, 0.03, 2.4], [2724, 0.04, 1.7], [4350, 0.022, 1.0], [6340, 0.01, 0.6]]) this.tone(f, { a: 0.001, d: d * long, gain: g * loud, verb })
    if (big > 0.1) this.tone(160, { a: 0.001, d: 0.12, gain: 0.12 * loud * big, to: 70, verb: 0.3 })
    this.noise({ a: 0.001, d: 0.03, gain: 0.07 * loud, type: 'bandpass', f: 4200, q: 0.8, verb })
  }
  /** The bell on Mountain's flagpole: bronze, tuned to the fanfare's D, a long ring. */
  summitBell(level = 1) {
    if (!this._ok() || level < 0.03) return
    const D = 587.33
    for (const [m, g, d] of [[0.5, 0.05, 4.2], [1, 0.085, 3.4], [1.26, 0.035, 2.2], [1.5, 0.03, 2.0], [2, 0.05, 1.6], [3.01, 0.018, 0.9], [4.1, 0.01, 0.6]]) this.tone(D * m, { a: 0.002, d, gain: g * level, verb: 0.65 })
    this.tone(D * 1.004, { a: 0.002, d: 3.0, gain: 0.03 * level, verb: 0.65 })                       // a slow beat against the prime: it sings
    this.noise({ a: 0.001, d: 0.035, gain: 0.05 * level, type: 'bandpass', f: 2600, q: 0.7, verb: 0.5 })
  }
  /** The goat: a short flat "meh-eh-eh", through the nose. */
  bleat(level = 1) {
    if (!this._ok() || level < 0.03) return
    const f0 = 470 + Math.random() * 50
    for (let i = 0; i < 7; i++) {
      const f = f0 * (1 - i * 0.012), at = i * 0.07
      this.tone(f, { at, a: 0.012, d: 0.075, gain: 0.03 * level * (i ? 1 : 1.3), type: 'sawtooth', to: f * 0.965, verb: 0.2 })
      this.tone(f * 2.02, { at, a: 0.012, d: 0.06, gain: 0.011 * level, type: 'square', verb: 0.2 })
    }
    this.tone(f0 * 0.9, { at: 0.49, a: 0.02, d: 0.16, gain: 0.02 * level, type: 'sawtooth', to: f0 * 0.74, verb: 0.2 })
  }
  /** Hooves on rock: a goat lands. */
  hoof(level = 1) {
    if (!this._ok() || level < 0.03) return
    for (const at of [0, 0.035]) this.noise({ at, a: 0.001, d: 0.03, gain: 0.05 * level, type: 'bandpass', f: 1900 + Math.random() * 500, q: 2.2, verb: 0.25 })
    this.tone(150, { a: 0.001, d: 0.05, gain: 0.04 * level, to: 90 })
  }
  /** The forge has stopped, and turned to look: the air goes low and thin. */
  stare(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.tone(49, { a: 0.9, d: 1.9, gain: 0.07 * level, to: 46, verb: 0.4 })
    for (const f of [1397, 1405]) this.tone(f, { at: 0.3, a: 1.1, d: 1.3, gain: 0.004 * level, verb: 0.6 })
  }
  /** Hot iron goes into the trough. */
  quench(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.noise({ a: 0.03, hold: 0.45, d: 1.3, gain: 0.07 * level, type: 'highpass', f: 2600, fTo: 4800, q: 0.5, verb: 0.3 })
    this.noise({ a: 0.05, hold: 0.3, d: 0.9, gain: 0.035 * level, type: 'bandpass', f: 700, fTo: 380, q: 0.7, verb: 0.2 })
    this._crackle(9, 1.3, { lo: 3000, hi: 8000, gain: [0.008 * level, 0.03 * level], d: [0.006, 0.02], verb: 0.25 })
  }
  /** One push of the bellows: it breathes out. */
  bellows(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.noise({ a: 0.16, hold: 0.1, d: 0.34, gain: 0.05 * level, type: 'bandpass', f: 340, fTo: 760, q: 0.6, verb: 0.2 })
    this.noise({ at: 0.1, a: 0.2, d: 0.5, gain: 0.02 * level, type: 'lowpass', f: 220, verb: 0.1 })
  }
  /** Obsidian rings as he passes: glass, one note for each spray. */
  glass(n = 0, level = 1) {
    if (!this._ok() || level < 0.03) return
    const f = 1568 * Math.pow(2, [0, 3, 7, 10, 12, 15, 19][n % 7] / 12)
    for (const [k, g, d, at] of [[1, 0.035, 1.6, 0], [2.01, 0.014, 1.0, 0], [1.5, 0.018, 1.3, 0.09], [2.99, 0.006, 0.6, 0.09]]) this.tone(f * k, { at, a: 0.004, d, gain: g * level, verb: 0.7 })
    this.noise({ a: 0.001, d: 0.02, gain: 0.012 * level, type: 'highpass', f: 7000, verb: 0.5 })
  }
  /** The stone the volcano threw comes down. */
  thud(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.tone(92, { a: 0.002, d: 0.34, gain: 0.2 * level, to: 40, verb: 0.35 })
    this.noise({ a: 0.001, d: 0.12, gain: 0.1 * level, type: 'lowpass', f: 900, fTo: 200, verb: 0.3 })
    this._crackle(7, 0.5, { at: 0.05, lo: 700, hi: 2600, gain: [0.01 * level, 0.04 * level], d: [0.01, 0.04], verb: 0.3 })
  }
  /** The spouter by the hot spring goes off: a gurgle, then water thrown up and falling back. */
  spout(level = 1) {
    if (!this._ok() || level < 0.03) return
    for (let i = 0; i < 5; i++) this.tone(150 + Math.random() * 120, { at: i * 0.14, a: 0.01, d: 0.09, gain: 0.03 * level, to: 320 + Math.random() * 200, verb: 0.2 })
    this.noise({ at: 0.75, a: 0.25, hold: 1.5, d: 1.1, gain: 0.06 * level, type: 'bandpass', f: 1500, fTo: 2600, q: 0.5, verb: 0.3 })
    this.noise({ at: 0.9, a: 0.4, hold: 1.2, d: 1.4, gain: 0.03 * level, type: 'highpass', f: 5200, verb: 0.3 })
  }
  /** He steps into the hot spring (or out of it). */
  wade(level = 1) {
    if (!this._ok() || level < 0.03) return
    this.noise({ a: 0.02, d: 0.3, gain: 0.05 * level, type: 'bandpass', f: 900, fTo: 420, q: 0.8, verb: 0.3 })
    for (let i = 0; i < 4; i++) this.tone(420 + Math.random() * 500, { at: 0.05 + i * 0.07, a: 0.004, d: 0.06, gain: 0.014 * level, to: 900 + Math.random() * 600, verb: 0.3 })
  }
  /** The letter lands inside the phone box. */
  thunk() {
    if (!this._ok()) return
    this.tone(190, { a: 0.003, d: 0.1, gain: 0.09, to: 80, verb: 0.2 })
    this.noise({ a: 0.002, d: 0.05, gain: 0.05, type: 'lowpass', f: 700, fTo: 300, verb: 0.2 })
  }
  /** Something in there wants out. */
  rattle() {
    if (!this._ok()) return
    for (const at of [0.08, 0.16, 0.22, 0.36, 0.43]) this.noise({ at, a: 0.002, d: 0.045, gain: 0.035, type: 'highpass', f: 1800, fTo: 2600, verb: 0.2 })
  }
  /** The door is thrown open. */
  bang() {
    if (!this._ok()) return
    this.tone(130, { a: 0.002, d: 0.24, gain: 0.18, to: 42, verb: 0.3 })
    this.noise({ a: 0.001, d: 0.09, gain: 0.12, type: 'bandpass', f: 900, fTo: 500, q: 0.8, verb: 0.3 })
    this.noise({ at: 0.02, a: 0.01, d: 0.5, gain: 0.02, type: 'highpass', f: 2400, fTo: 5000, verb: 0.2 })
  }
  /** Wings: `n` strokes, `rate` a second. */
  flaps(n, rate, level = 1) {
    if (!this._ok()) return
    for (let i = 0; i < n; i++) this.noise({ at: i / rate, a: 0.012, d: 0.07, gain: 0.06 * level * (1 - i / n * 0.6), type: 'lowpass', f: 900, fTo: 300, verb: 0.15 })
  }
  coo(at = 0, level = 1) {
    if (!this._ok()) return
    this.tone(300, { at, a: 0.02, d: 0.14, gain: 0.02 * level, to: 345, verb: 0.3 })
    this.tone(385, { at: at + 0.15, a: 0.03, d: 0.3, gain: 0.03 * level, to: 400, verb: 0.3 })
    this.tone(335, { at: at + 0.47, a: 0.03, d: 0.24, gain: 0.024 * level, to: 285, verb: 0.3 })
  }
  /** The pigeon jumps to lightspeed: a whine that climbs while it gathers itself, then the thump of it going and the air closing behind. */
  hyperjump() {
    if (!this._ok()) return
    this.tone(190, { type: 'sawtooth', a: 0.07, d: 0.4, gain: 0.014, to: 1700, verb: 0.35 })
    this.tone(95, { type: 'sine', a: 0.08, d: 0.42, gain: 0.05, to: 430, verb: 0.2 })
    this.noise({ a: 0.3, d: 0.16, gain: 0.03, type: 'bandpass', f: 500, fTo: 4600, q: 1.3, verb: 0.3 })
    this.tone(96, { at: 0.45, type: 'sine', a: 0.003, d: 0.75, gain: 0.15, to: 30, verb: 0.5 })
    this.noise({ at: 0.45, a: 0.002, d: 0.55, gain: 0.05, type: 'lowpass', f: 3200, fTo: 180, verb: 0.6 })
  }
  /** Gone, a glint in the sky: Desert's own note and its fifth, high up. */
  sent() {
    if (!this._ok()) return
    const f = ISLAND_NOTE.desert_island * 2
    this._bell(f, { gain: 0.035, d: 0.9, verb: 0.6 })
    this._bell(f * 1.5, { at: 0.09, gain: 0.03, d: 1.1, verb: 0.6 })
  }
  /** The door swings to. */
  creak() {
    if (!this._ok()) return
    this.tone(190, { type: 'sawtooth', a: 0.06, d: 0.5, gain: 0.009, to: 150, verb: 0.25 })
    this.tone(90, { at: 0.55, a: 0.003, d: 0.09, gain: 0.07, to: 50, verb: 0.2 })
  }

  /** A dolphin goes back into the sea, some way off. */
  splash(big = false) {
    if (!this._ok() || this._throttle('splash', 90)) return
    this.noise({ a: 0.012, d: big ? 0.42 : 0.26, gain: big ? 0.05 : 0.03, type: 'bandpass', f: 1500, fTo: 520, q: 0.7, verb: 0.3 })
    this.noise({ at: 0.03, a: 0.02, d: 0.3, gain: big ? 0.03 : 0.016, type: 'highpass', f: 3800, verb: 0.25 })
  }

  // ── Fishing on Arctic ─────────────────────────────────────────────────────

  /** The line is let down into the hole, over `span` seconds. */
  fishLower(span = 2.4) {
    if (!this._ok()) return
    // the reel paying out: slow, soft clicks that come a little faster as the line runs
    for (let t = 0.15, i = 0; t < span; t += 0.2 - 0.07 * Math.min(1, t / span) + 0.02 * Math.sin(i * 0.9), i++) this.noise({ at: t, a: 0.001, d: 0.014, gain: 0.011 + 0.003 * (i % 2), type: 'bandpass', f: 2300 + 250 * (i % 2), q: 5, verb: 0.08 })
  }
  /** Something small (or not) goes into the water. */
  fishPlop(big = false) {
    if (!this._ok()) return
    this.tone(big ? 210 : 330, { to: big ? 520 : 760, a: 0.004, d: big ? 0.16 : 0.1, gain: big ? 0.07 : 0.05, verb: 0.35 })
    this.noise({ at: 0.02, a: 0.006, d: big ? 0.34 : 0.16, gain: big ? 0.036 : 0.016, type: 'bandpass', f: 1400, fTo: 600, q: 0.8, verb: 0.35 })
  }
  fishNibble() {
    if (!this._ok()) return
    this.tone(480, { to: 760, a: 0.003, d: 0.05, gain: 0.026, verb: 0.3 })
  }
  /** The float goes under: a plop and two soft bells, easy to hear and nothing to jump at. */
  fishBite() {
    if (!this._ok()) return
    this.fishPlop()
    this._bell(783.99, { at: 0.08, gain: 0.034, d: 0.7 }); this._bell(1046.5, { at: 0.22, gain: 0.034, d: 0.9 })
  }
  /** The reel, clicking round for `span` seconds. */
  fishReel(span = 1.8) {
    if (!this._ok()) return
    for (let t = 0, i = 0; t < span; t += 0.052 + 0.018 * Math.sin(i * 0.7), i++) this.noise({ at: t, a: 0.001, d: 0.012, gain: 0.02 + 0.006 * (i % 3), type: 'bandpass', f: 2700 + 300 * (i % 2), q: 5, verb: 0.08 })
  }
  /** It is up. A fish has three soft notes; a boot has two, going the other way. */
  fishUp(boot = false) {
    if (!this._ok()) return
    if (boot) { this.tone(233.08, { type: 'triangle', d: 0.24, gain: 0.05, verb: 0.3 }); this.tone(174.61, { at: 0.2, type: 'triangle', d: 0.5, gain: 0.05, verb: 0.3 }); return }
    [523.25, 659.25, 987.77].forEach((f, i) => this._bell(f, { at: i * 0.1, gain: 0.034, d: 1 + i * 0.2 }))
  }

  // ── Loading into the world ────────────────────────────────────────────────

  /**
   * One balloon pop on the loading bar. `frac` is how full the bar is (0 to 1):
   * the pitch climbs the world's scale as it fills. A pop is a tiny bright
   * snap of air plus a rubbery "bloop" that bends up into its note.
   */
  loadPop(frac, at = 0) {
    if (!this._ok()) return
    const SCALE = [392, 440, 493.88, 587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51]
    const f = SCALE[Math.min(SCALE.length - 1, Math.floor(frac * SCALE.length))]
    const pan = rand(-0.3, 0.3)
    const v = 0.55 + 0.45 * frac          // the pops grow as the bar fills
    this.noise({ at, a: 0.001, d: 0.025, gain: 0.09 * v, type: 'bandpass', f: 1800 + frac * 1600, q: 1.2, verb: 0.1, pan })
    this.tone(f * 0.6, { at, a: 0.003, d: 0.11, gain: 0.06 * v, to: f, verb: 0.25, pan })
    this.tone(f * 2, { at: at + 0.005, a: 0.002, d: 0.05, gain: 0.012 * v, verb: 0.2, pan })
  }

  /**
   * The welcome as the world opens: a soft low bloom, air rising, a warm
   * G major chord swelling in, and a sparkle climbing over the top.
   */
  welcome() {
    if (!this._ok() || this._throttle('welcome', 3000)) return
    this.tone(98, { a: 0.05, d: 1.6, gain: 0.08, to: 82, verb: 0.3 })
    this.noise({ a: 0.5, d: 1.4, gain: 0.06, type: 'bandpass', f: 600, fTo: 3000, q: 0.8, verb: 0.5 })
    for (const [f, g] of [[196, 0.04], [246.94, 0.03], [293.66, 0.03], [392, 0.035], [440, 0.02], [587.33, 0.02]]) {
      this.tone(f, { type: 'triangle', a: 0.45, d: 2.6, gain: g, verb: 0.6 })
      this.tone(f * 1.004, { a: 0.5, d: 2.4, gain: g * 0.6, verb: 0.6 })   // slight detune: warmth
    }
    ;[783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this._bell(f, { at: 0.35 + i * 0.11, gain: 0.03, d: 1.2, verb: 0.6 }))
  }

  // ── Panels ────────────────────────────────────────────────────────────────

  /** A panel opening. Each shell has its own texture, all over the island's note and fifth. */
  open(shell, island) {
    if (!this._ok() || this._throttle('open', 250)) return
    const f = ISLAND_NOTE[island] ?? 523.25
    switch (shell) {
      case 'cinema':   // Mountain: an old TV powering on
        this.tone(60, { a: 0.25, d: 0.7, gain: 0.07, verb: 0.1 })
        this.tone(120, { a: 0.25, d: 0.55, gain: 0.03, verb: 0.1 })
        this.noise({ at: 0.12, a: 0.05, d: 0.3, gain: 0.03, type: 'bandpass', f: 2000, fTo: 6000, q: 1.2, verb: 0.2 })
        this.tone(7800, { at: 0.1, a: 0.15, d: 0.5, gain: 0.004, verb: 0 })
        this.noise({ at: 0.38, a: 0.002, d: 0.07, gain: 0.12, type: 'lowpass', f: 900, verb: 0.2 })
        break
      case 'frost':    // Arctic: ice crackling over, a cold breath, a glassy shimmer
        this._crackle(16, 0.75, { lo: 3000, hi: 7500, gain: [0.03, 0.09] })
        this.noise({ a: 0.2, d: 0.6, gain: 0.03, type: 'bandpass', f: 1800, q: 0.6, verb: 0.3 })
        this.tone(f * 2, { at: 0.25, a: 0.25, d: 1.0, gain: 0.018, verb: 0.6 })
        this.tone(f * 3, { at: 0.35, a: 0.3, d: 0.9, gain: 0.01, verb: 0.6 })
        break
      case 'eruption': // Lava: a rumble from below, then embers fizzing up
        this.noise({ a: 0.08, d: 1.0, gain: 0.3, type: 'lowpass', f: 150, fTo: 90, verb: 0.15 })
        this.tone(48, { a: 0.05, d: 0.9, gain: 0.09, to: 36, verb: 0.1 })
        this.noise({ at: 0.05, a: 0.1, d: 0.5, gain: 0.05, type: 'bandpass', f: 400, fTo: 2400, q: 1, verb: 0.25 })
        this._crackle(22, 0.9, { at: 0.1, lo: 4000, hi: 8500, gain: [0.025, 0.07] })
        break
      case 'mirage':   // Desert: a hot wind shimmering past
        this.noise({ a: 0.35, hold: 0.2, d: 0.7, gain: 0.12, type: 'bandpass', f: 500, fTo: 1300, q: 3.5, verb: 0.3 })
        this.tone(f * 2, { at: 0.15, a: 0.4, d: 1.0, gain: 0.014, verb: 0.5 })
        this.tone(f * 2 * 1.006, { at: 0.15, a: 0.4, d: 1.0, gain: 0.014, verb: 0.5 })
        break
      case 'night':    // Pirate: a slow ocean swell as the world falls away
        this.noise({ a: 0.7, d: 1.1, gain: 0.15, type: 'lowpass', f: 280, fTo: 900, verb: 0.3 })
        this.noise({ at: 0.9, a: 0.5, d: 0.9, gain: 0.08, type: 'lowpass', f: 250, fTo: 700, verb: 0.3 })
        this.tone(f / 2, { at: 0.2, a: 0.5, d: 1.4, gain: 0.045, verb: 0.5 })
        break
      default:         // Meadow (About) and anything else: a little bloom
        this.tone(f * 4, { at: 0.2, gain: 0.012, d: 0.6, verb: 0.6 })
    }
    this._bell(f, { at: 0.05, gain: 0.045, d: 0.9 })
    this._bell(f * 1.5, { at: 0.13, gain: 0.032, d: 0.9 })
  }

  /** A panel closing: shorter, softer versions of the way in. */
  close(shell, island) {
    if (!this._ok() || this._throttle('close', 200)) return
    const f = ISLAND_NOTE[island] ?? 523.25
    switch (shell) {
      case 'cinema':   // the TV switching off
        this.tone(1400, { a: 0.003, d: 0.22, gain: 0.025, to: 90, verb: 0.1 })
        this.noise({ at: 0.24, a: 0.001, d: 0.03, gain: 0.05, type: 'lowpass', f: 1500, verb: 0.15 })
        break
      case 'frost':
        this._crackle(6, 0.25, { lo: 3500, hi: 7000, gain: [0.02, 0.05] })
        break
      case 'eruption':
        this.tone(70, { a: 0.003, d: 0.25, gain: 0.06, to: 45, verb: 0.1 })
        this.noise({ a: 0.003, d: 0.3, gain: 0.09, type: 'lowpass', f: 200, verb: 0.1 })
        this._crackle(5, 0.3, { at: 0.1, lo: 4000, hi: 8000, gain: [0.015, 0.04] })
        break
      case 'mirage':
        this.noise({ a: 0.05, d: 0.35, gain: 0.07, type: 'bandpass', f: 1200, fTo: 500, q: 3, verb: 0.25 })
        break
      case 'night':
        this.noise({ a: 0.15, d: 0.5, gain: 0.09, type: 'lowpass', f: 700, fTo: 250, verb: 0.25 })
        break
    }
    this.tone(f * 1.5, { type: 'triangle', d: 0.25, gain: 0.025, verb: 0.35 })
    this.tone(f, { at: 0.07, type: 'triangle', d: 0.4, gain: 0.028, verb: 0.35 })
  }

  // ── Interface ─────────────────────────────────────────────────────────────

  click() {
    if (!this._ok() || this._throttle('click', 40)) return
    this.tone(1900, { a: 0.002, d: 0.03, gain: 0.02, verb: 0 })
  }

  /** Chat: a message leaves (a quick rising blip) and one arrives (two soft bells). */
  msgOut() {
    if (!this._ok() || this._throttle('msgOut', 80)) return
    this.tone(540, { a: 0.004, d: 0.11, gain: 0.03, to: 1180, verb: 0.12 })
  }
  msgIn() {
    if (!this._ok() || this._throttle('msgIn', 120)) return
    this._bell(1318.5, { gain: 0.03, d: 0.45, verb: 0.3 })
    this._bell(1760, { at: 0.08, gain: 0.026, d: 0.55, verb: 0.3 })
  }

  /**
   * Eric talking: a short, round blip per syllable, the way game characters murmur. Mostly one note
   * (around D4, a step up on vowels, a hair of drift), so it reads as a voice and not a tune. Only
   * every second letter sounds: about fifteen a second, the pace of speech.
   *
   * It sits where laptop and phone speakers can play it. The first version was pitched near 130 Hz,
   * which small speakers drop, so all that came through was a click (measured: audible for 19 ms of
   * each tick). This one carries for about 50 ms and peaks about 3 dB above the chat's send blip.
   * @param {string} ch the letter just typed
   * @param {number} n  which letter of the line it is, from 0
   */
  talk(ch = 'a', n = 0) {
    if (n % 2 || !this._ok() || this._throttle('talk', 40)) return
    const vowel = 'aeiou'.includes(String(ch).toLowerCase())
    const f = 294 * (vowel ? 1.122 : 1) * (1 + (Math.random() - 0.5) * 0.04)
    // the body: a round blip that falls a little, like a syllable
    this.tone(f, { type: 'triangle', a: 0.005, d: 0.09, gain: 0.05, to: f * 0.9, verb: 0.06 })
    // an octave on top and a soft edge, so it carries on small speakers
    this.tone(f * 2, { type: 'sine', a: 0.004, d: 0.055, gain: 0.02, to: f * 1.8, verb: 0 })
    this.tone(f, { type: 'square', a: 0.003, d: 0.03, gain: 0.005, to: f * 0.9, verb: 0 })
  }

  /**
   * Hui Sin's voice: the same babble as Eric's, pitched up for her. Each letter has its own note on a
   * small sing-song scale, so a sentence lilts up and down instead of sitting on one tone.
   */
  talkHer(ch = 'a', n = 0) {
    if (!this._ok() || this._throttle('talkHer', 52)) return
    const c = String(ch).toLowerCase(), i = Math.max(0, c.charCodeAt(0) - 97) % 26
    const step = [0, 2, 4, 7, 9][i % 5] + ('aeiou'.includes(c) ? 3 : 0)
    const f = 494 * Math.pow(2, step / 12) * (1 + (Math.random() - 0.5) * 0.03)
    // the body: a short round syllable that lifts at the end
    this.tone(f, { type: 'triangle', a: 0.004, d: 0.07, gain: 0.045, to: f * 1.07, verb: 0.06 })
    // a bright octave on top, and the same soft edge Eric's has
    this.tone(f * 2, { type: 'sine', a: 0.003, d: 0.045, gain: 0.016, to: f * 2.12, verb: 0 })
    this.tone(f, { type: 'square', a: 0.003, d: 0.025, gain: 0.003, to: f * 1.05, verb: 0 })
  }

  /** Lucky says hello: two short woofs, the second a touch higher. */
  bark() {
    if (!this._ok() || this._throttle('bark', 400)) return
    for (const [at, f] of [[0, 300], [0.2, 335]]) {
      this.tone(f, { at, type: 'sawtooth', a: 0.008, d: 0.11, gain: 0.035, to: f * 0.5, verb: 0.15 })
      this.tone(f * 0.5, { at, type: 'triangle', a: 0.008, d: 0.13, gain: 0.05, to: f * 0.3, verb: 0.15 })
      this.noise({ at, a: 0.004, d: 0.07, gain: 0.03, type: 'bandpass', f: 900, fTo: 500, q: 1.2, verb: 0.15 })
    }
  }

  /** Lucky, pleased with a pat: two short high yips. */
  yip() {
    if (!this._ok() || this._throttle('yip', 300)) return
    for (const [at, f] of [[0, 520], [0.13, 650]]) {
      this.tone(f, { at, type: 'sawtooth', a: 0.006, d: 0.07, gain: 0.02, to: f * 0.72, verb: 0.15 })
      this.tone(f * 0.5, { at, type: 'triangle', a: 0.006, d: 0.085, gain: 0.034, to: f * 0.4, verb: 0.15 })
    }
  }

  /** His paws scrabbling at the snow. */
  dig() {
    if (!this._ok() || this._throttle('dig', 900)) return
    for (let i = 0; i < 8; i++) this.noise({ at: i * 0.14 + Math.random() * 0.03, a: 0.01, d: 0.09, gain: 0.028, type: 'bandpass', f: 2600, fTo: 1500, q: 0.9, verb: 0.1 })
  }

  /** Something small dropped in the snow. */
  plop() {
    if (!this._ok()) return
    this.noise({ a: 0.004, d: 0.12, gain: 0.05, type: 'lowpass', f: 700, fTo: 240, verb: 0.15 })
    this.tone(150, { a: 0.004, d: 0.1, gain: 0.04, to: 90, verb: 0.1 })
  }

  /** On rises, off falls. */
  toggle(on) {
    if (!this._ok()) return
    const [a, b] = on ? [1300, 1950] : [1950, 1300]
    this.tone(a, { a: 0.002, d: 0.04, gain: 0.02, verb: 0 })
    this.tone(b, { at: 0.045, a: 0.002, d: 0.05, gain: 0.02, verb: 0 })
  }

  // ── Ambience ──────────────────────────────────────────────────────────────

  /** Soft wind that wanders, and a low hum of space under it. Runs forever, very quietly. */
  _startAmbience() {
    const ctx = this.ctx
    const wind = ctx.createBufferSource()
    wind.buffer = this._noise
    wind.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 420
    bp.Q.value = 0.6
    const wg = ctx.createGain()
    wg.gain.value = 0.03
    // two slow wobbles: one moves the wind's pitch, one its strength
    const lfo1 = ctx.createOscillator(); lfo1.frequency.value = 0.06
    const lfo1g = ctx.createGain();      lfo1g.gain.value = 200
    lfo1.connect(lfo1g).connect(bp.frequency)
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.09
    const lfo2g = ctx.createGain();      lfo2g.gain.value = 0.014
    lfo2.connect(lfo2g).connect(wg.gain)
    wind.connect(bp).connect(wg).connect(this.amb)

    const hum = ctx.createGain()
    hum.gain.value = 0.012
    for (const fr of [55, 82.41]) {
      const o = ctx.createOscillator()
      o.frequency.value = fr
      o.connect(hum)
      o.start()
    }
    const lfo3 = ctx.createOscillator(); lfo3.frequency.value = 0.11
    const lfo3g = ctx.createGain();      lfo3g.gain.value = 0.005
    lfo3.connect(lfo3g).connect(hum.gain)
    hum.connect(this.amb)

    wind.start(0, rand(0, 0.9)); lfo1.start(); lfo2.start(); lfo3.start()
    this.amb.gain.setValueAtTime(0, ctx.currentTime)
    this.amb.gain.linearRampToValueAtTime(AMB_LEVEL, ctx.currentTime + 3)
    this._duck = AMB_LEVEL
  }

  /**
   * Call every frame. The ambience steps aside for the Jukebox and dips while
   * a panel is open; it only ramps when the target actually changes.
   */
  tick({ panelOpen = false } = {}) {
    if (!this.ctx || !this.amb || this._duck < 0) return
    const target = audio.playing ? 0 : panelOpen ? AMB_LEVEL * 0.45 : AMB_LEVEL
    if (target === this._duck) return
    this._duck = target
    this.amb.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35)
  }

  /** Background tab: park the context; back again: wake it if Sound is on. */
  setHidden(hidden) {
    if (!this.ctx) return
    if (hidden) { if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {}) }
    else if (audio.soundOn && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }
}

export const sfx = new Sfx()
