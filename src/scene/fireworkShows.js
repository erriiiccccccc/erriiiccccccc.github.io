// Fireworks, as numbers only: what each kind of shell does once it is in the sky.
//
// Nothing here knows about three.js or the page. A FireworkSim is a few thousand sparks in flat
// arrays: where each is, how fast it goes, what colour it is now and how big. scene/Fireworks.js
// draws them in the world; the page Eric picked the shows from draws the very same numbers, which is
// why this file imports nothing.
//
// Lengths are the world's units, times are seconds, +Y is up (the caller turns that to wherever up
// is). A shell is `launch`ed from the cannon's mouth, climbs trailing sparks, and at the end of its
// fuse bursts into its show. `SHOWS` is the list; add one by adding a function to it.
//
// Since 30 Dec 2026 a show can be more than one burst (Eric: "huge combo of fireworks", "those china
// videos", "disneyland type"): it can ask for something `after` a while, send more shells up off the
// water (`rise`), and say what should be heard (`cue`). Every show has a tier, and `Luck` at the foot
// of this file deals them: the rare ones are rare, and firing again and again brings them nearer.

const TAU = Math.PI * 2

// star, the short-lived spark a star sheds behind it, the shell on its way up, and the white flash of a burst
const STAR = 0, EMBER = 1, SHELL = 2, FLASH = 3

/** Colours that look right together, each [r, g, b] in 0..1 (they are added to the sky, so they are bright). */
export const PAL = {
  gold: [1.0, 0.74, 0.28], amber: [1.0, 0.52, 0.14], white: [1.0, 0.97, 0.9], silver: [0.82, 0.9, 1.0],
  rose: [1.0, 0.3, 0.52], red: [1.0, 0.16, 0.14], violet: [0.68, 0.4, 1.0], blue: [0.26, 0.5, 1.0],
  cyan: [0.3, 0.92, 1.0], mint: [0.4, 1.0, 0.66], lime: [0.72, 1.0, 0.3], yellow: [1.0, 0.9, 0.2],
  navy: [0.12, 0.2, 0.85], pink: [1.0, 0.56, 0.8], ember: [1.0, 0.36, 0.08], deep: [0.07, 0.1, 0.34],
}
// pairs for the shows that take two colours: shell, heart
const PAIRS = [['rose', 'gold'], ['cyan', 'white'], ['violet', 'mint'], ['red', 'gold'], ['blue', 'silver'], ['lime', 'cyan'], ['amber', 'rose']]

export class FireworkSim {
  /** @param {number} max  the most sparks alive at once (the oldest embers give way when it is full) */
  constructor(max = 9000, random = Math.random) {
    this.max = max
    this.rnd = random
    this.count = 0
    this.time = 0
    this.pos = new Float32Array(max * 3)      // drawn as they are
    this.out = new Float32Array(max * 3)      // colour now, already dimmed by how far each has faded
    this.size = new Float32Array(max)         // size now
    this._vel = new Float32Array(max * 3)
    this._c0 = new Float32Array(max * 3)      // colour at birth
    this._c1 = new Float32Array(max * 3)      // colour it cools to
    this._age = new Float32Array(max)
    this._life = new Float32Array(max)
    this._size = new Float32Array(max)
    this._drag = new Float32Array(max)
    this._grav = new Float32Array(max)
    this._trail = new Float32Array(max)       // seconds between the embers it sheds (0: none)
    this._acc = new Float32Array(max)
    this._tw = new Float32Array(max)          // how much it twinkles, 0..1
    this._seed = new Float32Array(max)
    this._kind = new Uint8Array(max)
    this._then = new Array(max).fill(null)    // what happens when it dies or reaches its split time
    this._split = new Float32Array(max)       // age at which `then` runs (0: at death)
    this.onBurst = null                       // (show, x, y, z): a shell has burst (for the sound and the light)
    this.onCue = null                         // (name, x, y, z): something to be heard that is not a burst
    this.face = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 }   // the viewer's right and up: flat shapes (the heart) face them
    this.gravity = 3.2
    this.floor = null                         // how high the water is under the show (set when a shell is launched)
    this.sea = null                           // (x, z) => how high the water is there, where it is not flat (the planet is small)
    this._later = []                          // what is still to happen: { t, fn }
  }

  get busy() { return this.count > 0 || this._later.length > 0 }

  /** Do `fn(sim)` this many seconds from now. */
  after(delay, fn) { this._later.push({ t: this.time + delay, fn }) }

  /** How high the water is under a point: where shells sent up by a show leave from. */
  seaY(x, z) { return this.sea ? this.sea(x, z) : (this.floor ?? 0) }

  /** Something to be heard. */
  cue(name, x = 0, y = 0, z = 0) { this.onCue?.(name, x, y, z) }

  /**
   * A shell that leaves `a` and is at `b` when its fuse ends, where `then(sim, x, y, z)` happens. It climbs the way the
   * cannon's does: fast at first, slowing, shedding sparks.
   */
  rise(a, b, fuse, then, o = {}) {
    const k = 0.55, g = this.gravity * 0.55, E = (1 - Math.exp(-k * fuse)) / k
    return this.spawn(SHELL, a[0], a[1], a[2], (b[0] - a[0]) / E, (b[1] - a[1] + g * fuse / k) / E - g / k, (b[2] - a[2]) / E,
      o.c0 || PAL.white, o.c1 || PAL.gold, fuse, o.size ?? 0.3, k, 0.55, o.trail ?? 0.016, 0.4, then)
  }

  spawn(kind, x, y, z, vx, vy, vz, c0, c1, life, size, drag, grav, trail = 0, tw = 0, then = null, split = 0) {
    let i = this.count
    if (i >= this.max) {
      if (kind === EMBER) return -1          // the sky is full: the smallest sparks are the first to go without
      i = this._oldestEmber()
      if (i < 0) return -1
    } else this.count++
    const j = i * 3
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z
    this._vel[j] = vx; this._vel[j + 1] = vy; this._vel[j + 2] = vz
    this._c0[j] = c0[0]; this._c0[j + 1] = c0[1]; this._c0[j + 2] = c0[2]
    this._c1[j] = c1[0]; this._c1[j + 1] = c1[1]; this._c1[j + 2] = c1[2]
    this._age[i] = 0; this._life[i] = life; this._size[i] = size
    this._drag[i] = drag; this._grav[i] = grav
    this._trail[i] = trail; this._acc[i] = this.rnd() * trail
    this._tw[i] = tw; this._seed[i] = this.rnd() * 1000
    this._kind[i] = kind; this._then[i] = then; this._split[i] = split
    this.out[j] = this.out[j + 1] = this.out[j + 2] = 0; this.size[i] = 0
    return i
  }

  _oldestEmber() {
    let best = -1, most = 0
    for (let i = 0; i < this.count; i += 7) {
      if (this._kind[i] !== EMBER) continue
      const a = this._age[i] / this._life[i]
      if (a > most) { most = a; best = i }
    }
    return best
  }

  /**
   * Send a shell up. It climbs along `dir`, slowing, shedding sparks, and bursts into `show` when its fuse ends.
   * @param {string} show  a key of SHOWS  @param {number[]} from  @param {number[]} dir  unit  @param {number} speed  @param {number} fuse seconds
   */
  launch(show, from, dir, speed = 15, fuse = 1.05) {
    const s = SHOWS.find(k => k.key === show) || SHOWS[0]
    this.floor = from[1] - 1.1                 // the cannon's mouth is about this far over the water
    this.spawn(SHELL, from[0], from[1], from[2], dir[0] * speed, dir[1] * speed, dir[2] * speed,
      PAL.white, PAL.gold, fuse, 0.34, 0.55, 0.55, 0.012, 0.4, (sim, x, y, z) => sim.burst(s.key, x, y, z))
  }

  /** A show, bursting at a point. `part`: it is one burst of a bigger show, not the show the cannon fired. */
  burst(show, x, y, z, part = false) {
    const s = SHOWS.find(k => k.key === show) || SHOWS[0]
    this.flash(x, y, z, s.flash || PAL.gold)
    s.make(this, x, y, z)
    this.onBurst?.(s, x, y, z, part)
  }

  /** The flash of a burst: one big white spark that is gone in a blink. */
  flash(x, y, z, c = PAL.gold, size = 5.5) { this.spawn(FLASH, x, y, z, 0, 0, 0, PAL.white, c, 0.22, size, 0, 0) }

  /** A star thrown from a point. Most shows are a few hundred of these. */
  star(x, y, z, vx, vy, vz, c0, c1, o = {}) {
    return this.spawn(STAR, x, y, z, vx, vy, vz, c0, c1, o.life ?? 1.7, o.size ?? 0.3, o.drag ?? 1.5, o.grav ?? 0.5, o.trail ?? 0, o.tw ?? 0, o.then ?? null, o.split ?? 0)
  }

  step(dt) {
    this.time += dt
    if (this._later.length) {
      const due = this._later.filter(e => e.t <= this.time)
      if (due.length) { this._later = this._later.filter(e => e.t > this.time); for (const e of due) e.fn(this) }
    }
    const { pos, out, size, _vel: vel, _c0: c0, _c1: c1, _age: age, _life: life, _size: sz, _drag: drag, _grav: grav, _trail: trail, _acc: acc, _tw: tw, _seed: seed, _kind: kind, _then: then, _split: split } = this
    const g = this.gravity * dt
    for (let i = 0; i < this.count; i++) {
      const j = i * 3
      age[i] += dt
      const a = age[i] / life[i]
      const fn = then[i]
      if (fn && split[i] > 0 && age[i] >= split[i]) { then[i] = null; fn(this, pos[j], pos[j + 1], pos[j + 2], vel[j], vel[j + 1], vel[j + 2], i); age[i] = life[i] + 1 }
      if (age[i] >= life[i]) {
        if (then[i] && split[i] === 0) { const f = then[i]; then[i] = null; f(this, pos[j], pos[j + 1], pos[j + 2], vel[j], vel[j + 1], vel[j + 2], i) }
        this._drop(i); i--
        continue
      }
      const k = Math.exp(-drag[i] * dt)
      vel[j] *= k; vel[j + 1] = vel[j + 1] * k - g * grav[i]; vel[j + 2] *= k
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt
      // how bright: full for most of its life, then it dies away; embers and the flash fade from the start
      let b
      const what = kind[i]
      if (what === STAR) b = a < 0.62 ? 1 : 1 - (a - 0.62) / 0.38
      else if (what === SHELL) b = 0.9
      else if (what === FLASH) b = (1 - a) * (1 - a)
      else b = (1 - a) * (1 - a)
      if (tw[i] > 0) {
        // twinkle: it goes out and comes back, each spark in its own time, more and more as it ages
        const f = Math.sin(seed[i] * 12.9898 + this.time * (18 + (seed[i] % 13))) * 0.5 + 0.5
        b *= 1 - tw[i] * (f > 0.5 ? 0 : 1) * Math.min(1, a * 1.6)
      }
      const m = Math.min(1, a * 1.25)
      out[j] = (c0[j] + (c1[j] - c0[j]) * m) * b
      out[j + 1] = (c0[j + 1] + (c1[j + 1] - c0[j + 1]) * m) * b
      out[j + 2] = (c0[j + 2] + (c1[j + 2] - c0[j + 2]) * m) * b
      size[i] = sz[i] * (what === FLASH ? 0.5 + a : what === EMBER ? 1 - a * 0.6 : 1)
      if (trail[i] > 0) {
        acc[i] += dt
        while (acc[i] >= trail[i]) {
          acc[i] -= trail[i]
          const r = this.rnd
          const e = what === SHELL ? 0.5 : 0.75
          this.spawn(EMBER, pos[j], pos[j + 1], pos[j + 2],
            vel[j] * 0.06 + (r() - 0.5) * 0.5, vel[j + 1] * 0.06 + (r() - 0.5) * 0.5, vel[j + 2] * 0.06 + (r() - 0.5) * 0.5,
            [out[j] * e + 0.25, out[j + 1] * e + 0.16, out[j + 2] * e + 0.05], PAL.amber,
            (what === SHELL ? 0.45 : sz[i] > 0.4 ? 1.15 : 0.8) * (0.6 + r() * 0.8), sz[i] * 0.55, 2.2, 0.3, 0, tw[i] > 0 ? 0.9 : 0.35)
        }
      }
    }
  }

  _drop(i) {
    const last = --this.count
    if (i === last) return
    const j = i * 3, l = last * 3
    for (const a of [this.pos, this.out, this._vel, this._c0, this._c1]) { a[j] = a[l]; a[j + 1] = a[l + 1]; a[j + 2] = a[l + 2] }
    for (const a of [this.size, this._age, this._life, this._size, this._drag, this._grav, this._trail, this._acc, this._tw, this._seed, this._kind, this._split]) a[i] = a[last]
    this._then[i] = this._then[last]; this._then[last] = null
  }
}

// ── helpers for the shows ────────────────────────────────────────────────────
/** `n` directions spread evenly over a ball (a sunflower's spiral), turned a little at random each time. */
function ball(n, rnd) {
  const dirs = [], turn = rnd() * TAU, tilt = rnd() * 0.6
  const ct = Math.cos(tilt), st = Math.sin(tilt)
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996323 + turn
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    dirs.push([x, y * ct - z * st, y * st + z * ct])
  }
  return dirs
}
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)]
const jit = (rnd, k) => 1 + (rnd() - 0.5) * k

/**
 * The lines a show is laid out along, in the sky's own space: the viewer's right `R` and up `U` and the line toward
 * them `N` (flat shapes face these), and the level line across the picture `H` with the line away from it `D`.
 */
function axes(sim) {
  const f = sim.face
  let hx = f.rx, hz = f.rz
  const hl = Math.hypot(hx, hz) || 1
  hx /= hl; hz /= hl
  return {
    R: [f.rx, f.ry, f.rz], U: [f.ux, f.uy, f.uz],
    N: [f.ry * f.uz - f.rz * f.uy, f.rz * f.ux - f.rx * f.uz, f.rx * f.uy - f.ry * f.ux],
    H: [hx, 0, hz], D: [-hz, 0, hx],
  }
}
/** A point (px, py) of a flat shape that leans back from the viewer by `lean` and is rolled by `turn`: its direction in space. */
function lean3(ax, px, py, lean = 0, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), cl = Math.cos(lean), sl = Math.sin(lean)
  const qx = px * c - py * cl * s, qy = px * s + py * cl * c, qz = py * sl
  return [ax.R[0] * qx + ax.U[0] * qy + ax.N[0] * qz, ax.R[1] * qx + ax.U[1] * qy + ax.N[1] * qz, ax.R[2] * qx + ax.U[2] * qy + ax.N[2] * qz]
}
/** A round ball of stars of one colour: the heart of most shells. `o` is a star's, plus `jit` (how uneven) and `lift`. */
function bloom(sim, x, y, z, n, v, c0, c1, o = {}) {
  const r = sim.rnd, life = o.life ?? 1.7
  for (const d of ball(n, r)) {
    const w = v * jit(r, o.jit ?? 0.08)
    sim.star(x, y, z, d[0] * w, d[1] * w + (o.lift ?? 0), d[2] * w, c0, c1, { ...o, life: life * jit(r, 0.2) })
  }
}
/** What a star does when it dies: a little crackle of glitter. */
const crackle = (n = 6, c = PAL.silver, v = 2.1) => (s, px, py, pz) => {
  for (const d of ball(n, s.rnd)) s.star(px, py, pz, d[0] * v, d[1] * v, d[2] * v, PAL.white, c, { life: 0.4 + s.rnd() * 0.35, size: 0.24, drag: 3, grav: 0.3, tw: 1 })
}
/** Sparks thrown up off the water where a shell leaves it. */
function mine(sim, a, c = PAL.gold, n = 14) {
  const r = sim.rnd
  for (let i = 0; i < n; i++) {
    const t = r() * TAU, s = r() * 0.9
    sim.star(a[0], a[1], a[2], Math.cos(t) * s, 2.2 + r() * 2.8, Math.sin(t) * s, PAL.white, c, { life: 0.45 + r() * 0.4, size: 0.22, drag: 1.6, grav: 1, tw: 0.6 })
  }
}
/** A gold crown: long tails that hang and fall a long way, with glitter where they end. `k`: how big. */
function crown(sim, x, y, z, k = 1, n = 140, c = PAL.gold) {
  const r = sim.rnd
  for (const d of ball(n, r)) {
    const v = 8.1 * k * jit(r, 0.14)
    sim.star(x, y, z, d[0] * v, d[1] * v + 0.6, d[2] * v, c, PAL.amber, {
      life: 3.9 * jit(r, 0.2), size: 0.3, drag: 1.22, grav: 0.78, trail: 0.024, tw: 0.5, then: r() < 0.4 ? crackle(3) : null,
    })
  }
}
/** A white crack with nothing after it: the loud ones. */
function salute(sim, x, y, z) {
  sim.flash(x, y, z, PAL.silver, 4)
  bloom(sim, x, y, z, 38, 3.4, PAL.white, PAL.silver, { life: 0.6, size: 0.26, drag: 2.6, grav: 0.3, tw: 1, jit: 0.5 })
  sim.cue('salute', x, y, z)
}
const DEG = Math.PI / 180

// ── the shows ────────────────────────────────────────────────────────────────
// Each: key, its tier (0 Common, 1 Rare, 2 Epic, 3 Legendary), the name a visitor sees, a line about it, and
// make(sim, x, y, z). Also, where they are not the usual: `spread` (how wide the show opens, for the camera), `secs`
// (how long it goes on after its first burst), `flash` (its light's colour), `tail` (its sparks' own sound).
export const SHOWS = [
  {
    key: 'peony', tier: 0, name: 'Peony', blurb: 'The classic: a round ball of colour with a bright heart of another.',
    make(sim, x, y, z) {
      const r = sim.rnd, [a, b] = pick(r, PAIRS)
      for (const d of ball(230, r)) {
        const v = 6.4 * jit(r, 0.08)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL[a], { life: 1.7 * jit(r, 0.25), size: 0.34, drag: 1.55, grav: 0.45, trail: 0.045, tw: 0.25 })
      }
      for (const d of ball(70, r)) {
        const v = 3.1 * jit(r, 0.1)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL[b], { life: 1.45 * jit(r, 0.2), size: 0.3, drag: 1.6, grav: 0.4, tw: 0.5 })
      }
    },
  },
  {
    key: 'chrysanthemum', tier: 0, name: 'Chrysanthemum', blurb: 'Every star drags a tail of gold glitter behind it.',
    flash: PAL.gold, tail: 'crackle',
    make(sim, x, y, z) {
      const r = sim.rnd, tip = PAL[pick(r, ['rose', 'cyan', 'violet', 'mint', 'red'])]
      for (const d of ball(150, r)) {
        const v = 6.9 * jit(r, 0.1)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.gold, tip, { life: 2.0 * jit(r, 0.2), size: 0.3, drag: 1.45, grav: 0.55, trail: 0.02, tw: 0.9 })
      }
    },
  },
  {
    key: 'willow', tier: 0, name: 'Golden willow', blurb: 'Slow gold that hangs in the air and weeps down like branches.',
    flash: PAL.gold, tail: 'fizz',
    make(sim, x, y, z) {
      const r = sim.rnd
      for (const d of ball(105, r)) {
        const v = 5.0 * jit(r, 0.22)
        sim.star(x, y, z, d[0] * v, d[1] * v + 0.9, d[2] * v, PAL.gold, PAL.amber, { life: 3.5 * jit(r, 0.25), size: 0.27, drag: 1.25, grav: 0.62, trail: 0.016, tw: 0.4 })
      }
    },
  },
  {
    key: 'palm', tier: 0, name: 'Palm', blurb: 'A few thick comets arc out like fronds, then crackle at their tips.',
    flash: PAL.amber, tail: 'fizz',
    make(sim, x, y, z) {
      const r = sim.rnd, n = 13, c = PAL[pick(r, ['gold', 'amber', 'lime', 'mint'])]
      const turn = r() * TAU
      for (let i = 0; i < n; i++) {
        const a = turn + i / n * TAU + (r() - 0.5) * 0.2, lift = 0.25 + r() * 0.45
        const v = 6.6 * jit(r, 0.12), h = Math.cos(lift)
        sim.star(x, y, z, Math.cos(a) * h * v, Math.sin(lift) * v + 1.2, Math.sin(a) * h * v, PAL.white, c, {
          life: 1.9 * jit(r, 0.12), size: 0.52, drag: 1.25, grav: 0.75, trail: 0.009,
          then: (s, px, py, pz) => { for (const d of ball(9, s.rnd)) s.star(px, py, pz, d[0] * 2.4, d[1] * 2.4, d[2] * 2.4, PAL.white, PAL.silver, { life: 0.42 + s.rnd() * 0.35, size: 0.26, drag: 3, grav: 0.3, tw: 1 }) },
        })
      }
      for (const d of ball(40, r)) sim.star(x, y, z, d[0] * 2.2, d[1] * 2.2, d[2] * 2.2, PAL.white, PAL.gold, { life: 0.9 * jit(r, 0.4), size: 0.24, drag: 2, grav: 0.3, tw: 1 })
    },
  },
  {
    key: 'crossette', tier: 0, name: 'Crossette', blurb: 'Each star flies out, then splits four ways into a little cross.', tail: 'pop',
    make(sim, x, y, z) {
      const r = sim.rnd, [a, b] = pick(r, PAIRS)
      for (const d of ball(38, r)) {
        const v = 6.6 * jit(r, 0.06)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL[a], {
          life: 1.2, size: 0.36, drag: 1.6, grav: 0.35, trail: 0.03, split: 0.62 * jit(r, 0.08),
          then: (s, px, py, pz, vx, vy, vz) => {
            // four ways, square to the way it was going
            const l = Math.hypot(vx, vy, vz) || 1, fx = vx / l, fy = vy / l, fz = vz / l
            let ax = fy, ay = -fx, az = 0
            if (Math.abs(fz) > 0.9) { ax = 0; ay = fz; az = -fy }
            const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al
            const bx = fy * az - fz * ay, by = fz * ax - fx * az, bz = fx * ay - fy * ax
            for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const w = 3.3
              s.star(px, py, pz, vx * 0.35 + (ax * p + bx * q) * w, vy * 0.35 + (ay * p + by * q) * w, vz * 0.35 + (az * p + bz * q) * w, PAL.white, PAL[b], { life: 0.95 * jit(s.rnd, 0.2), size: 0.3, drag: 2.0, grav: 0.4, trail: 0.03, tw: 0.3 })
            }
          },
        })
      }
    },
  },
  {
    key: 'heart', tier: 1, name: 'Heart', blurb: 'A heart, drawn in the sky and turned to face whoever fired it.',
    flash: PAL.rose,
    make(sim, x, y, z) {
      const r = sim.rnd, f = sim.face, n = 92
      const [a, b] = pick(r, [['rose', 'white'], ['red', 'gold'], ['rose', 'gold']])
      for (const scale of [1, 0.58]) {
        for (let i = 0; i < (scale === 1 ? n : 46); i++) {
          const t = i / (scale === 1 ? n : 46) * TAU
          // the heart curve, about 2 across
          const hx = 16 * Math.pow(Math.sin(t), 3) / 16, hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.15
          const v = 5.1 * scale
          sim.star(x, y, z, (f.rx * hx + f.ux * hy) * v, (f.ry * hx + f.uy * hy) * v, (f.rz * hx + f.uz * hy) * v, PAL.white, PAL[scale === 1 ? a : b],
            { life: 2.1 * jit(r, 0.08), size: scale === 1 ? 0.36 : 0.28, drag: 1.7, grav: 0.16, trail: scale === 1 ? 0.05 : 0, tw: scale === 1 ? 0.2 : 0.7 })
        }
      }
    },
  },
  {
    key: 'jalur', tier: 1, name: 'Jalur Gemilang', blurb: "Malaysia's colours: red and white stripes round a blue heart, and a yellow star that crackles.",
    flash: PAL.yellow,
    make(sim, x, y, z) {
      const r = sim.rnd
      // the stripes: bands of red and white from the top of the ball to the bottom
      for (const d of ball(250, r)) {
        const band = Math.floor((d[1] * 0.5 + 0.5) * 7)
        const v = 6.6 * jit(r, 0.05)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, band % 2 ? PAL.white : PAL.red, { life: 1.9 * jit(r, 0.15), size: 0.33, drag: 1.5, grav: 0.4, trail: 0.05, tw: 0.2 })
      }
      // the canton: a smaller ball of blue
      for (const d of ball(90, r)) {
        const v = 3.6 * jit(r, 0.08)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.blue, PAL.navy, { life: 1.7 * jit(r, 0.15), size: 0.33, drag: 1.55, grav: 0.35 })
      }
      // the star and crescent's yellow: fourteen points, one for each state and the territories
      const turn = r() * TAU
      for (let i = 0; i < 14; i++) {
        const a = turn + i / 14 * TAU, f = sim.face, cx = Math.cos(a), cy = Math.sin(a), v = 1.9
        sim.star(x, y, z, (f.rx * cx + f.ux * cy) * v, (f.ry * cx + f.uy * cy) * v, (f.rz * cx + f.uz * cy) * v, PAL.white, PAL.yellow, {
          life: 1.35, size: 0.4, drag: 1.4, grav: 0.2, trail: 0.02, tw: 0.3,
          then: (s, px, py, pz) => { for (const d of ball(6, s.rnd)) s.star(px, py, pz, d[0] * 1.8, d[1] * 1.8, d[2] * 1.8, PAL.white, PAL.yellow, { life: 0.4 + s.rnd() * 0.3, size: 0.24, drag: 3, grav: 0.3, tw: 1 }) },
        })
      }
    },
  },
  {
    key: 'ring', tier: 0, name: 'Ring', blurb: 'A hoop of colour, tipped back so you see it as a hoop, round a small bright heart.',
    make(sim, x, y, z) {
      const r = sim.rnd, [a, b] = pick(r, PAIRS), ax = axes(sim)
      const lean = 0.45 + r() * 0.55, turn = (r() - 0.5) * 1.1
      for (let i = 0; i < 84; i++) {
        const t = i / 84 * TAU, d = lean3(ax, Math.cos(t), Math.sin(t), lean, turn), v = 6.8 * jit(r, 0.03)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL[a], { life: 1.9 * jit(r, 0.1), size: 0.36, drag: 1.5, grav: 0.3, trail: 0.04, tw: 0.2 })
      }
      bloom(sim, x, y, z, 60, 2.5, PAL.white, PAL[b], { life: 1.5, size: 0.3, drag: 1.6, grav: 0.35, tw: 0.6 })
    },
  },
  {
    key: 'strobe', tier: 0, name: 'Strobe', blurb: 'A cloud of white lights that blink on and off where they hang.',
    flash: PAL.silver, tail: 'fizz',
    make(sim, x, y, z) {
      const r = sim.rnd, c = PAL[pick(r, ['silver', 'white', 'cyan', 'gold'])]
      for (const d of ball(200, r)) {
        const v = 5.9 * (0.3 + r() * 0.7)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, c, { life: 2.9 * jit(r, 0.3), size: 0.3, drag: 1.9, grav: 0.22, tw: 1 })
      }
    },
  },
  {
    key: 'saturn', tier: 1, name: 'Saturn', spread: 5.6, blurb: 'A planet: a ball of one colour with a ring of gold round its middle.',
    make(sim, x, y, z) {
      const r = sim.rnd, a = PAL[pick(r, ['cyan', 'violet', 'rose', 'mint', 'blue'])], ax = axes(sim)
      bloom(sim, x, y, z, 180, 4.5, PAL.white, a, { life: 2.3, size: 0.36, drag: 1.55, grav: 0.3, tw: 0.3, jit: 0.05 })
      const lean = 1.12 + r() * 0.12, turn = (r() - 0.5) * 0.9
      for (let i = 0; i < 100; i++) {
        const t = i / 100 * TAU, d = lean3(ax, Math.cos(t), Math.sin(t), lean, turn), v = 8.0 * jit(r, 0.025)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL.gold, { life: 2.0 * jit(r, 0.08), size: 0.34, drag: 1.55, grav: 0.3, trail: 0.045, tw: 0.25 })
      }
    },
  },
  {
    key: 'kamuro', tier: 1, name: 'Brocade Crown', spread: 7, secs: 4.4, blurb: 'A great gold crown whose tails hang in the air and fall all the way to the sea.',
    flash: PAL.gold, tail: 'crackle', big: true,
    make(sim, x, y, z) { crown(sim, x, y, z, 1, 150) },
  },
  {
    key: 'ghost', tier: 1, name: 'Ghost', spread: 5, blurb: 'A dark ball that a colour crosses from one side to the other, and then a second colour after it.',
    flash: PAL.silver,
    make(sim, x, y, z) {
      const r = sim.rnd, [a, b] = pick(r, [['cyan', 'rose'], ['mint', 'violet'], ['gold', 'cyan'], ['rose', 'lime'], ['violet', 'gold']])
      let ax = [r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5]
      const al = Math.hypot(...ax) || 1
      ax = ax.map(v => v / al)
      for (const d of ball(240, r)) {
        const v = 6.4 * jit(r, 0.04), w = (d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]) * 0.5 + 0.5
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.deep, PAL.deep, {
          life: 3, size: 0.2, drag: 1.5, grav: 0.3, split: 0.28 + w * 0.62,
          then: (s, px, py, pz, vx, vy, vz) => s.star(px, py, pz, vx, vy, vz, PAL.white, PAL[a], {
            life: 1.0, size: 0.36, drag: 1.5, grav: 0.3, split: 0.56,
            then: (q, qx, qy, qz, ux, uy, uz) => q.star(qx, qy, qz, ux, uy, uz, PAL[a], PAL[b], { life: 1.25, size: 0.34, drag: 1.5, grav: 0.3, tw: 0.45 }),
          }),
        })
      }
    },
  },
  {
    key: 'smiley', tier: 1, name: 'Smiley', spread: 5, blurb: 'A face in the sky, smiling at whoever fired it.',
    flash: PAL.yellow,
    make(sim, x, y, z) {
      const r = sim.rnd, f = (px, py, c, o) => { const ax = sim.face; return sim.star(x, y, z, (ax.rx * px + ax.ux * py) * 5.7, (ax.ry * px + ax.uy * py) * 5.7, (ax.rz * px + ax.uz * py) * 5.7, PAL.white, c, o) }
      const face = { life: 2.4, size: 0.36, drag: 1.6, grav: 0.1, trail: 0.06, tw: 0.15 }, part = { life: 2.4, size: 0.34, drag: 1.6, grav: 0.1, tw: 0.3 }
      const c = PAL[pick(r, ['yellow', 'gold', 'lime'])], e = PAL[pick(r, ['cyan', 'white', 'rose'])]
      for (let i = 0; i < 66; i++) { const t = i / 66 * TAU; f(Math.cos(t), Math.sin(t), c, face) }
      for (const sx of [-0.36, 0.36]) for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; f(sx + Math.cos(t) * 0.075, 0.3 + Math.sin(t) * 0.11, e, part) }
      for (let i = 0; i < 19; i++) { const t = (205 + i / 18 * 130) * DEG; f(Math.cos(t) * 0.62, Math.sin(t) * 0.62 + 0.08, c, part) }
    },
  },
  {
    key: 'star', tier: 1, name: 'Five-point Star', spread: 5, blurb: 'A star with five points, drawn in gold, with glitter in its middle.',
    flash: PAL.yellow, tail: 'crackle',
    make(sim, x, y, z) {
      const r = sim.rnd, ax = axes(sim), turn = (r() - 0.5) * 0.35, c = PAL[pick(r, ['gold', 'yellow', 'cyan', 'rose'])]
      const pts = []
      for (let i = 0; i < 10; i++) { const t = (90 + i * 36) * DEG, k = i % 2 ? 0.4 : 1; pts.push([Math.cos(t) * k, Math.sin(t) * k]) }
      for (let i = 0; i < 10; i++) {
        const a = pts[i], b = pts[(i + 1) % 10]
        for (let j = 0; j < 9; j++) {
          const u = j / 9, d = lean3(ax, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0, turn), v = 6.3
          sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, c, { life: 2.3 * jit(r, 0.06), size: 0.36, drag: 1.6, grav: 0.1, trail: 0.055, tw: 0.2 })
        }
      }
      bloom(sim, x, y, z, 60, 1.7, PAL.white, PAL.silver, { life: 1.6, size: 0.26, drag: 1.7, grav: 0.15, tw: 1, jit: 0.6 })
    },
  },
  {
    key: 'blooms', tier: 2, name: 'Thousand Blooms', spread: 6.4, secs: 4, blurb: 'One shell that throws out fifteen more, and each of those opens into a small flower of its own colour.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd, cols = ['rose', 'cyan', 'gold', 'violet', 'mint', 'red', 'lime', 'blue', 'amber', 'pink']
      let i = Math.floor(r() * cols.length)
      for (const d of ball(15, r)) {
        const v = 8.2 * jit(r, 0.22), c = PAL[cols[i++ % cols.length]]
        sim.star(x, y, z, d[0] * v, d[1] * v + 0.7, d[2] * v, PAL.white, PAL.gold, {
          life: 1.5, size: 0.2, drag: 1.5, grav: 0.3, trail: 0.05, split: 0.78 + r() * 0.4,
          then: (s, px, py, pz) => {
            s.flash(px, py, pz, c, 2.2)
            bloom(s, px, py, pz, 54, 3.0, PAL.white, c, { life: 1.35, size: 0.3, drag: 1.9, grav: 0.3, tw: 0.4 })
            s.cue('pop', px, py, pz)
          },
        })
      }
    },
  },
  {
    key: 'galaxy', tier: 2, name: 'Galaxy', spread: 6.6, secs: 4, blurb: 'A spiral of stars with three arms, tipped back like a galaxy seen from far off.',
    flash: PAL.violet, tail: 'fizz',
    make(sim, x, y, z) {
      const r = sim.rnd, ax = axes(sim), lean = 0.85 + r() * 0.2, turn = r() * TAU, wind = r() < 0.5 ? 3.5 : -3.5
      const [a, b] = pick(r, [['violet', 'cyan'], ['rose', 'gold'], ['cyan', 'white'], ['mint', 'blue'], ['pink', 'violet']])
      for (let arm = 0; arm < 3; arm++) {
        for (let i = 0; i < 62; i++) {
          const u = i / 61, rad = 0.14 + 0.86 * u, ang = arm / 3 * TAU + u * wind + (r() - 0.5) * 0.2
          const d = lean3(ax, Math.cos(ang) * rad, Math.sin(ang) * rad, lean, turn), v = 8.6 * jit(r, 0.04)
          sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.white, PAL[u < 0.5 ? a : b], {
            life: 2.7 * jit(r, 0.12), size: 0.36 - 0.1 * u, drag: 1.35, grav: 0.05, tw: 0.25 + 0.5 * u, trail: u > 0.62 ? 0.075 : 0,
          })
        }
      }
      // the dust between the arms, and the bright middle
      for (let i = 0; i < 120; i++) {
        const rad = Math.sqrt(r()) * 0.9, ang = r() * TAU, d = lean3(ax, Math.cos(ang) * rad, Math.sin(ang) * rad, lean, turn), v = 8.6
        sim.star(x, y, z, d[0] * v, d[1] * v + (r() - 0.5) * 0.5, d[2] * v, PAL[b], PAL.deep, { life: 2.3 * jit(r, 0.3), size: 0.2, drag: 1.35, grav: 0.05, tw: 0.9 })
      }
      bloom(sim, x, y, z, 70, 1.5, PAL.white, PAL.gold, { life: 2.2, size: 0.3, drag: 1.6, grav: 0.05, tw: 0.7, jit: 0.7 })
    },
  },
  {
    key: 'jellyfish', tier: 2, name: 'Jellyfish', spread: 6.5, secs: 4.6, blurb: 'A bell of light that opens, and long arms that trail down under it to the water.',
    flash: PAL.cyan, tail: 'fizz',
    make(sim, x, y, z) {
      const r = sim.rnd, [a, b, c] = pick(r, [['cyan', 'violet', 'pink'], ['rose', 'violet', 'cyan'], ['mint', 'cyan', 'rose'], ['violet', 'pink', 'mint']])
      // the bell: the top half of a ball, a little flat, its rim the brightest part
      for (const d of ball(330, r)) {
        if (d[1] < -0.04) continue
        const rim = d[1] < 0.22, v = 5.8 * jit(r, 0.035)
        sim.star(x, y, z, d[0] * v, d[1] * v * 0.78 + 0.5, d[2] * v, PAL.white, PAL[rim ? b : a], { life: 3.5 * jit(r, 0.1), size: rim ? 0.37 : 0.29, drag: 1.6, grav: 0.12, tw: rim ? 0.2 : 0.4, trail: rim ? 0.09 : 0 })
      }
      // the arms: comets let go under it, which wander out a little and fall a long way
      for (let i = 0; i < 15; i++) {
        const t = i / 15 * TAU + r() * 0.3, w = 1.2 + r() * 3.4
        sim.star(x, y, z, Math.cos(t) * w, 0.4 - r() * 1.2, Math.sin(t) * w, PAL.white, PAL[c], { life: 3.7 * jit(r, 0.18), size: 0.42, drag: 0.62, grav: 0.5, trail: 0.011, tw: 0.5, then: crackle(4, PAL[c], 1.4) })
      }
    },
  },
  {
    key: 'falls', tier: 2, name: 'Golden Falls', spread: 9.5, secs: 7, blurb: 'A line of fire lights across the sky and pours gold down to the sea for as long as it burns.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd, { H } = axes(sim), wide = 13, burn = 3.6, top = y + 1.2
      // it lights from the middle out to both ends
      for (let i = 0; i < 46; i++) {
        const u = i / 45 - 0.5
        sim.after(Math.abs(u) * 1.0, s => s.star(x + H[0] * u * wide, top, z + H[2] * u * wide, 0, 0, 0, PAL.white, PAL.gold, { life: burn + 0.5 - Math.abs(u), size: 0.3, drag: 1, grav: 0, tw: 0.35 }))
      }
      for (let k = 0; k < burn / 0.055; k++) {
        sim.after(0.1 + k * 0.055, s => {
          const open = Math.min(1, (k * 0.055 + 0.15) / 0.5)
          for (let i = 0; i < 15; i++) {
            const u = (r() - 0.5) * open
            s.star(x + H[0] * u * wide, top, z + H[2] * u * wide, (r() - 0.5) * 0.3, -0.4 - r() * 1.3, (r() - 0.5) * 0.3, PAL.white, r() < 0.8 ? PAL.gold : PAL.amber,
              { life: 2.7 * (0.65 + r() * 0.7), size: 0.2 + r() * 0.09, drag: 0.8, grav: 1.1, tw: 0.55 })
          }
        })
      }
      sim.cue('sizzle', x, top, z)
    },
  },
  {
    key: 'bouquet', tier: 2, name: 'Bouquet', spread: 9.5, secs: 5.4, blurb: 'The cannon calls, and five shells answer off the water: five flowers at once, each its own colour, and gold over them all.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd, { H } = axes(sim), foot = (px, pz) => [px, sim.seaY(px, pz), pz]
      bloom(sim, x, y, z, 70, 2.6, PAL.white, PAL.gold, { life: 1.1, size: 0.26, drag: 1.8, grav: 0.3, tw: 1, jit: 0.5 })
      const cols = ['rose', 'cyan', 'violet', 'mint', 'red', 'blue', 'lime', 'pink'], from = Math.floor(r() * cols.length)
      const side = [-6.2, -3.1, 0, 3.1, 6.2], up = [-1.6, 0.9, 2.6, 0.9, -1.6]
      side.forEach((sx, i) => sim.after(0.35 + i * 0.1, s => {
        const a = foot(x + H[0] * sx * 0.7, z + H[2] * sx * 0.7), b = [x + H[0] * sx, y + up[i], z + H[2] * sx], c = PAL[cols[(from + i) % cols.length]]
        mine(s, a, c); s.cue('thump', a[0], a[1], a[2])
        s.rise(a, b, 0.85, (q, px, py, pz) => {
          q.flash(px, py, pz, c)
          bloom(q, px, py, pz, 150, 5.6, PAL.white, c, { life: 1.7, size: 0.33, drag: 1.55, grav: 0.42, trail: 0.07, tw: 0.25 })
          bloom(q, px, py, pz, 44, 2.5, PAL.white, PAL.gold, { life: 1.4, size: 0.28, drag: 1.6, grav: 0.4, tw: 0.6 })
          q.onBurst?.(SHOWS[0], px, py, pz, true)
        })
      }))
      sim.after(2.2, s => { const a = foot(x, z), b = [x, y + 3.4, z]; mine(s, a); s.cue('thump', a[0], a[1], a[2]); s.rise(a, b, 0.8, (q, px, py, pz) => { q.flash(px, py, pz); crown(q, px, py, pz, 0.92, 110); q.onBurst?.(SHOWS.find(k => k.key === 'kamuro'), px, py, pz, true) }) })
    },
  },
  {
    key: 'ladder', tier: 3, name: 'Sky Ladder', spread: 12, secs: 9, blurb: 'A ladder of fire that climbs rung by rung from the sea, past where shells burst, up toward the stars.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd, { H } = axes(sim), fl = sim.seaY(x, z)
      bloom(sim, x, y, z, 60, 2.4, PAL.white, PAL.gold, { life: 0.9, size: 0.26, drag: 1.8, grav: 0.3, tw: 1, jit: 0.5 })
      const rungs = 28, gap = 0.5, half = 1.05, each = 0.095, burn = 3.3, t0 = 0.45
      // (a spark of it burns where it is; the big ones at each joint drip fire)
      const spark = (s, px, py, pz, big) => s.star(px, py, pz, (r() - 0.5) * 0.1, 0.04 + r() * 0.08, (r() - 0.5) * 0.1, PAL.white, big ? PAL.gold : PAL.amber,
        { life: burn * (0.9 + r() * 0.2), size: big ? 0.44 : 0.33, drag: 1, grav: 0, tw: 0.4, trail: big ? 0.11 : 0 })
      for (let i = 0; i < rungs; i++) {
        sim.after(t0 + i * each, s => {
          const h = fl + 0.3 + i * gap
          // the two rails, and the rung between them
          for (const sd of [-1, 1]) for (let j = 0; j < 5; j++) spark(s, x + H[0] * sd * half, h + (j / 5) * gap, z + H[2] * sd * half, j === 0)
          for (let j = 1; j < 8; j++) { const u = (j / 8 - 0.5) * 2 * half; spark(s, x + H[0] * u, h, z + H[2] * u, j === 4 && i % 2 === 0) }
          if (i % 4 === 0) s.cue('rung', x, h, z)
        })
      }
      // it is lit to the top: the sky opens over it
      const topT = t0 + rungs * each + 0.25, top = fl + 0.3 + rungs * gap + 1.4
      sim.after(topT, s => {
        s.flash(x, top, z, PAL.white, 8)
        bloom(s, x, top, z, 130, 5.6, PAL.white, PAL.silver, { life: 2.2, size: 0.3, drag: 1.7, grav: 0.2, tw: 1, jit: 0.4 })
        crown(s, x, top, z, 0.82, 120)
        s.onBurst?.(SHOWS.find(k => k.key === 'kamuro'), x, top, z, true)
      })
      sim.cue('climb', x, fl, z)
    },
  },
  {
    key: 'dragons', tier: 3, name: 'Two Dragons', spread: 11, secs: 9, blurb: 'A gold dragon and a red one swim round the sky after a pearl, closer and closer, until they have it.',
    flash: PAL.red,
    make(sim, x, y, z) {
      const r = sim.rnd, { H, D } = axes(sim), turn = r() * TAU, way = r() < 0.5 ? 1 : -1, T = 4.6, tick = 0.02
      const cy = y + 1
      // the pearl they are after: a small bright ball that waits in the middle
      bloom(sim, x, cy, z, 46, 0.5, PAL.white, PAL.rose, { life: T + 0.2, size: 0.3, drag: 2.2, grav: 0, tw: 0.7, jit: 0.9 })
      const head = (k, s) => {
        const th = Math.PI * k + way * TAU * 1.4 * s + turn, rr = 9.4 * Math.pow(1 - s, 0.8) + 1.3 * Math.sin(TAU * 7 * s + k * 2) * (1 - s * 0.75)
        const px = Math.cos(th) * rr, py = Math.sin(th) * rr * 0.56, pz = Math.sin(th * 2 + k) * 1.1 * (1 - s)
        return [x + H[0] * px + D[0] * pz, cy + py, z + H[2] * px + D[2] * pz]
      }
      const skin = [[PAL.gold, PAL.amber, PAL.white], [PAL.red, PAL.ember, PAL.gold]]
      for (let k = 0; k < 2; k++) {
        for (let n = 0; n * tick < T; n++) {
          sim.after(0.25 + n * tick, s => {
            const u = n * tick / T, p = head(k, u), q = head(k, Math.max(0, u - 0.004)), [body, cool, spine] = skin[k]
            // the body: what the head leaves where it has been, thick, and thinner toward the tail as it goes out
            for (let j = 0; j < 4; j++) s.star(p[0] + (r() - 0.5) * 0.72, p[1] + (r() - 0.5) * 0.72, p[2] + (r() - 0.5) * 0.72, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2, body, cool, { life: 1.25 * (0.8 + r() * 0.4), size: 0.4, drag: 1, grav: 0.04, tw: 0.25 })
            s.star(p[0], p[1], p[2], 0, 0, 0, PAL.white, spine, { life: 1.05, size: 0.32, drag: 1, grav: 0 })
            // the head itself, always the brightest thing, and two whiskers thrown back from it
            s.star(p[0], p[1], p[2], 0, 0, 0, PAL.white, spine, { life: 0.08, size: 1.15, drag: 1, grav: 0 })
            if (n % 3 === 0) for (const sd of [-1, 1]) s.star(p[0], p[1], p[2], (q[0] - p[0]) * 26 + D[0] * sd * 1.4, (q[1] - p[1]) * 26 + 1.3, (q[2] - p[2]) * 26 + D[2] * sd * 1.4, PAL.white, body, { life: 0.42, size: 0.24, drag: 1.4, grav: 0.2 })
            // scales that come away and fall
            if (n % 4 === 0) s.star(p[0], p[1], p[2], (r() - 0.5) * 0.8, -0.3, (r() - 0.5) * 0.8, body, cool, { life: 1.0, size: 0.2, drag: 1, grav: 0.7, tw: 1 })
            if (n % 40 === 0) s.cue('roar', p[0], p[1], p[2])
          })
        }
      }
      // they have it
      sim.after(0.25 + T + 0.05, s => {
        s.flash(x, cy, z, PAL.red, 9)
        bloom(s, x, cy, z, 300, 8.7, PAL.white, PAL.red, { life: 2.1, size: 0.34, drag: 1.5, grav: 0.4, trail: 0.06, tw: 0.25 })
        bloom(s, x, cy, z, 110, 4.6, PAL.white, PAL.gold, { life: 1.8, size: 0.32, drag: 1.55, grav: 0.35, tw: 0.6 })
        crown(s, x, cy, z, 1.15, 100)
        s.onBurst?.(SHOWS.find(k => k.key === 'kamuro'), x, cy, z, true)
      })
    },
  },
  {
    key: 'finale', tier: 3, name: 'Grand Finale', spread: 12, secs: 13.5, blurb: 'Everything at once: comets swept across the water, a sky full of shells, white cracks from end to end, and one gold crown over it all.',
    flash: PAL.white,
    make(sim, x, y, z) {
      const r = sim.rnd, { H, D } = axes(sim)
      const sky = (side, up = 0, deep = 0) => [x + H[0] * side + D[0] * deep, y + up, z + H[2] * side + D[2] * deep]
      const foot = (side) => { const px = x + H[0] * side, pz = z + H[2] * side; return [px, sim.seaY(px, pz), pz] }
      const cols = ['rose', 'cyan', 'violet', 'mint', 'red', 'blue', 'lime', 'pink', 'amber']
      // 1. the cannon's own shell: white and gold
      bloom(sim, x, y, z, 190, 6.6, PAL.white, PAL.gold, { life: 1.6, size: 0.33, drag: 1.55, grav: 0.4, trail: 0.07, tw: 0.3 })
      bloom(sim, x, y, z, 60, 3, PAL.white, PAL.silver, { life: 1.3, size: 0.28, drag: 1.6, grav: 0.4, tw: 1 })
      // 2. comets off the water, swept from one end to the other in gold and back again in silver, fanned like a peacock's tail
      const comet = (s, side, c) => {
        const a = foot(side), tilt = side / 8 * 0.62, v = 13.5
        mine(s, a, c, 7)
        s.star(a[0], a[1], a[2], H[0] * Math.sin(tilt) * v, Math.cos(tilt) * v, H[2] * Math.sin(tilt) * v, PAL.white, c, { life: 1.45, size: 0.5, drag: 1.1, grav: 0.8, trail: 0.009, then: crackle(8, c) })
      }
      for (let i = 0; i < 11; i++) {
        sim.after(0.6 + i * 0.1, s => { comet(s, -8 + i * 1.6, PAL.gold); if (i % 2 === 0) s.cue('thump', x, y, z) })
        sim.after(1.9 + i * 0.1, s => { comet(s, 8 - i * 1.6, PAL.silver); if (i % 2 === 0) s.cue('thump', x, y, z) })
      }
      // 3. the volley: thirteen shells, one after another, all over the sky
      for (let i = 0; i < 13; i++) {
        sim.after(2.9 + i * 0.26, s => {
          const side = (i % 2 ? 1 : -1) * (1.5 + r() * 6.5), b = sky(side, (r() - 0.35) * 5.2, (r() - 0.5) * 3), a = foot(side * 0.75), c = PAL[cols[(i * 4 + 1) % cols.length]]
          mine(s, a, c, 8); s.cue('thump', a[0], a[1], a[2])
          s.rise(a, b, 0.72, (q, px, py, pz) => {
            const kind = i % 5
            if (kind === 1) q.burst('ring', px, py, pz, true)
            else if (kind === 3) q.burst('strobe', px, py, pz, true)
            else {
              q.flash(px, py, pz, c)
              bloom(q, px, py, pz, 150, 5.9, PAL.white, c, { life: 1.7, size: 0.33, drag: 1.55, grav: 0.42, trail: 0.085, tw: 0.25 })
              if (kind === 4) bloom(q, px, py, pz, 50, 2.6, PAL.white, PAL.gold, { life: 1.4, size: 0.28, drag: 1.6, grav: 0.4, tw: 0.6 })
              q.onBurst?.(SHOWS[0], px, py, pz, true)
            }
          })
        })
      }
      // 4. the white cracks, walking from one end of the sky to the other
      for (let i = 0; i < 16; i++) sim.after(7.2 + i * 0.085, s => { const b = sky(-8.4 + i * 1.12 + (r() - 0.5), 1.5 + (r() - 0.5) * 4.5, (r() - 0.5) * 2); salute(s, b[0], b[1], b[2]) })
      // 5. the last three, together: a gold crown in the middle, taller and wider than anything before it, and a willow at each hand
      sim.after(8.6, s => {
        for (const side of [-6.6, 0, 6.6]) {
          const a = foot(side * 0.8), b = sky(side, side ? 0.6 : 3.6)
          mine(s, a, PAL.gold, 16)
          s.rise(a, b, 0.9, (q, px, py, pz) => {
            q.flash(px, py, pz, PAL.gold, side ? 5.5 : 9)
            if (side) q.burst('willow', px, py, pz, true)
            else { crown(q, px, py, pz, 1.28, 170); bloom(q, px, py, pz, 90, 4, PAL.white, PAL.silver, { life: 2.4, size: 0.3, drag: 1.7, grav: 0.25, tw: 1, jit: 0.5 }); q.onBurst?.(SHOWS.find(k => k.key === 'kamuro'), px, py, pz, true) }
          }, { size: side ? 0.3 : 0.42 })
        }
        s.cue('thump', x, y, z)
      })
    },
  },
]

// ── which show goes up ───────────────────────────────────────────────────────
// Each show has a tier. The cannon rolls for the tier first and then takes a show from it, and never the same
// show twice running. Two things bring the rare ones nearer, so that firing again is worth it: shots fired one
// after another (a chain) tip the roll a little more each time, and a dry spell ends by itself.

/** The tiers: what each is called, its share of the roll, how much a chained shot adds to it and how far that can go. */
export const TIERS = [
  { key: 'common', name: 'Common', weight: 62, grow: 0, cap: 0, colour: '#F3EEE4' },
  { key: 'rare', name: 'Rare', weight: 26, grow: 2, cap: 20, colour: '#8CC0FF' },
  { key: 'epic', name: 'Epic', weight: 9.5, grow: 1.5, cap: 15, colour: '#CDA6FF' },
  { key: 'legendary', name: 'Legendary', weight: 2.5, grow: 0.6, cap: 7.5, colour: '#FFD166' },
]
export const LUCK = {
  chainGap: 25,      // seconds: a shot fired within this long of the last one carries the chain on
  epicBy: 8,         // an Epic or better at least this often
  legendaryBy: 20,   // a Legendary at least this often
  forget: 3600,      // seconds after the last shot: which shows have been seen is forgotten
}

export class Luck {
  constructor(random = Math.random) {
    this.rnd = random
    this.chain = 0                 // shots fired one after another, this one not counted
    this.seen = new Set()
    this.last = null
    this._at = -Infinity
    this._dry = [0, 0]             // shots since an Epic or better, and since a Legendary
    this._bags = TIERS.map(() => [])
  }

  /** The share of each tier on the next roll, as four numbers that add up to 1. */
  odds(chain = this.chain) {
    const w = TIERS.map(t => t.weight + Math.min(t.cap, t.grow * chain)), all = w.reduce((a, b) => a + b, 0)
    return w.map(v => v / all)
  }

  /** Forget what time has undone: a chain that was left too long, and after an hour what he has seen. */
  settle(now) {
    if (now - this._at > LUCK.chainGap) this.chain = 0
    if (now - this._at > LUCK.forget && this.seen.size) { this.seen.clear(); this._dry = [0, 0] }
  }

  /**
   * The next show. `now` in seconds, on any clock that only goes forward.
   * @returns {{ show: object, tier: object, chain: number, fresh: boolean, seen: number, of: number, sure: boolean }}
   *   `chain`: this shot's place in its chain, from 1; `fresh`: not seen before; `sure`: a dry spell ended it, not the roll
   */
  next(now) {
    this.settle(now)
    let t = 0, sure = false
    const odds = this.odds()
    let roll = this.rnd()
    for (let i = 0; i < odds.length; i++) { if (roll < odds[i]) { t = i; break } roll -= odds[i]; t = i }
    if (this._dry[1] >= LUCK.legendaryBy - 1 && t < 3) { t = 3; sure = true }
    else if (this._dry[0] >= LUCK.epicBy - 1 && t < 2) { t = 2; sure = true }
    const bag = this._bags[t]
    if (!bag.length) {
      bag.push(...SHOWS.filter(s => (s.tier ?? 0) === t).map(s => s.key))
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]] }
      if (bag.length > 1 && bag[bag.length - 1] === this.last) bag.unshift(bag.pop())
    }
    const key = bag.pop(), show = SHOWS.find(s => s.key === key)
    const fresh = !this.seen.has(key)
    this.seen.add(key)
    this.last = key
    this._at = now
    this.chain++
    this._dry[0] = t >= 2 ? 0 : this._dry[0] + 1
    this._dry[1] = t >= 3 ? 0 : this._dry[1] + 1
    return { show, tier: TIERS[t], chain: this.chain, fresh, seen: this.seen.size, of: SHOWS.length, sure }
  }
}
