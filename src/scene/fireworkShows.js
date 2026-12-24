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

const TAU = Math.PI * 2

// star, the short-lived spark a star sheds behind it, the shell on its way up, and the white flash of a burst
const STAR = 0, EMBER = 1, SHELL = 2, FLASH = 3

/** Colours that look right together, each [r, g, b] in 0..1 (they are added to the sky, so they are bright). */
export const PAL = {
  gold: [1.0, 0.74, 0.28], amber: [1.0, 0.52, 0.14], white: [1.0, 0.97, 0.9], silver: [0.82, 0.9, 1.0],
  rose: [1.0, 0.3, 0.52], red: [1.0, 0.16, 0.14], violet: [0.68, 0.4, 1.0], blue: [0.26, 0.5, 1.0],
  cyan: [0.3, 0.92, 1.0], mint: [0.4, 1.0, 0.66], lime: [0.72, 1.0, 0.3], yellow: [1.0, 0.9, 0.2],
  navy: [0.12, 0.2, 0.85],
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
    this.face = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 }   // the viewer's right and up: flat shapes (the heart) face them
    this.gravity = 3.2
  }

  get busy() { return this.count > 0 }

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
    this.spawn(SHELL, from[0], from[1], from[2], dir[0] * speed, dir[1] * speed, dir[2] * speed,
      PAL.white, PAL.gold, fuse, 0.34, 0.55, 0.55, 0.012, 0.4, (sim, x, y, z) => sim.burst(s.key, x, y, z))
  }

  /** A show, bursting at a point. */
  burst(show, x, y, z) {
    const s = SHOWS.find(k => k.key === show) || SHOWS[0]
    // the flash: one big white spark that is gone in a blink
    this.spawn(FLASH, x, y, z, 0, 0, 0, PAL.white, s.flash || PAL.gold, 0.22, 5.5, 0, 0)
    s.make(this, x, y, z)
    this.onBurst?.(s, x, y, z)
  }

  /** A star thrown from a point. Most shows are a few hundred of these. */
  star(x, y, z, vx, vy, vz, c0, c1, o = {}) {
    return this.spawn(STAR, x, y, z, vx, vy, vz, c0, c1, o.life ?? 1.7, o.size ?? 0.3, o.drag ?? 1.5, o.grav ?? 0.5, o.trail ?? 0, o.tw ?? 0, o.then ?? null, o.split ?? 0)
  }

  step(dt) {
    this.time += dt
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

// ── the shows ────────────────────────────────────────────────────────────────
// Each: key, the name Eric sees, a line about it, and make(sim, x, y, z).
export const SHOWS = [
  {
    key: 'peony', name: 'Peony', blurb: 'The classic: a round ball of colour with a bright heart of another.',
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
    key: 'chrysanthemum', name: 'Chrysanthemum', blurb: 'Every star drags a tail of gold glitter behind it.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd, tip = PAL[pick(r, ['rose', 'cyan', 'violet', 'mint', 'red'])]
      for (const d of ball(150, r)) {
        const v = 6.9 * jit(r, 0.1)
        sim.star(x, y, z, d[0] * v, d[1] * v, d[2] * v, PAL.gold, tip, { life: 2.0 * jit(r, 0.2), size: 0.3, drag: 1.45, grav: 0.55, trail: 0.02, tw: 0.9 })
      }
    },
  },
  {
    key: 'willow', name: 'Golden willow', blurb: 'Slow gold that hangs in the air and weeps down like branches.',
    flash: PAL.gold,
    make(sim, x, y, z) {
      const r = sim.rnd
      for (const d of ball(105, r)) {
        const v = 5.0 * jit(r, 0.22)
        sim.star(x, y, z, d[0] * v, d[1] * v + 0.9, d[2] * v, PAL.gold, PAL.amber, { life: 3.5 * jit(r, 0.25), size: 0.27, drag: 1.25, grav: 0.62, trail: 0.016, tw: 0.4 })
      }
    },
  },
  {
    key: 'palm', name: 'Palm', blurb: 'A few thick comets arc out like fronds, then crackle at their tips.',
    flash: PAL.amber,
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
    key: 'crossette', name: 'Crossette', blurb: 'Each star flies out, then splits four ways into a little cross.',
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
    key: 'heart', name: 'Heart', blurb: 'A heart, drawn in the sky and turned to face whoever fired it.',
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
    key: 'jalur', name: 'Jalur Gemilang', blurb: "Malaysia's colours: red and white stripes round a blue heart, and a yellow star that crackles.",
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
]
