// Desert's lizard: a rock agama, orange in front and blue behind. It comes out when somebody is on the
// island, lies in the warm doing its press-ups, and darts from one place to the next. Walk up to it and
// it is gone to the far side. Like the tumbleweeds it lives on the island's map (Tumbleweeds.js).
import * as THREE from 'three'
import { Kit, M, V, clamp, flatPaint, hash, lerp, rnd } from './lowpoly.js'
import { onMap } from './Tumbleweeds.js'

const HOT = '#e8622a', HOT2 = '#f08a3c', BLUE = '#2f5f8f', BLUE2 = '#3f7fae', PALE = '#d9b98a'
const _x = V(), _u = V(), _f = V(), _m = new THREE.Matrix4()

/** One stretch of its body: a six-sided tube from z0 to z1. */
function tube(k, z0, w0, h0, y0, z1, w1, h1, y1, back, belly) {
  const ring = (z, w, h, y) => [0, 1, 2, 3, 4, 5].map(i => { const a = (i + 0.5) / 6 * Math.PI * 2; return V(Math.cos(a) * w, y + Math.sin(a) * h, z) })
  const a = ring(z0, w0, h0, y0), b = ring(z1, w1, h1, y1)
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6, up = Math.sin((i + 1) / 6 * Math.PI * 2)
    const c = new THREE.Color(up < -0.4 ? belly : back).offsetHSL(0, 0, (hash(i * 7 + z0 * 91) - 0.5) * 0.09).getHex()
    k.quad(a[i], b[i], b[j], a[j], c)
  }
}

export class Lizard {
  /** @param {{ground: Function, solid: object[], spots: number[][]}} o  `spots`: where it likes to lie, on the map */
  constructor({ ground, solid, spots }) {
    this.ground = ground; this.solid = solid; this.spots = spots
    const g = this.group = new THREE.Group()
    g.name = 'lizard'
    const paint = flatPaint({ roughness: 0.7 })
    this.trunk = new THREE.Group(); g.add(this.trunk)
    const k = new Kit()
    tube(k, 0.115, 0.024, 0.019, 0.055, 0.06, 0.036, 0.026, 0.05, HOT, PALE)       // neck and shoulders
    tube(k, 0.06, 0.036, 0.026, 0.05, -0.02, 0.043, 0.027, 0.046, HOT2, PALE)
    tube(k, -0.02, 0.043, 0.027, 0.046, -0.1, 0.026, 0.021, 0.044, BLUE, PALE)
    for (let i = 0; i < 6; i++) k.add(new THREE.ConeGeometry(0.006, 0.016, 3), M(0, 0.079 - Math.abs(i - 2) * 0.0015, 0.075 - i * 0.026), i < 4 ? HOT : BLUE2)
    this.trunk.add(k.mesh(paint))
    // its head: broad jaws, a blunt nose, an eye each side
    this.head = new THREE.Group(); this.head.position.set(0, 0.057, 0.108); this.trunk.add(this.head)
    const h = new Kit()
    tube(h, 0.034, 0.033, 0.021, 0.006, -0.018, 0.023, 0.018, -0.001, HOT, PALE)          // (its neck goes well back into the shoulders)
    tube(h, 0.078, 0.012, 0.009, 0.0, 0.034, 0.033, 0.021, 0.006, HOT2, PALE)
    h.add(new THREE.CircleGeometry(0.011, 6), M(0, 0, 0.078), HOT)
    for (const s of [-1, 1]) { h.add(new THREE.IcosahedronGeometry(0.0085, 1), M(s * 0.025, 0.0165, 0.04, 1, 0.9, 1.15), HOT2); h.add(new THREE.IcosahedronGeometry(0.0058, 1), M(s * 0.0298, 0.0172, 0.0415), '#17110f'); h.add(new THREE.IcosahedronGeometry(0.0015, 0), M(s * 0.0345, 0.0198, 0.0435), '#fff3d0') }
    this.head.add(h.mesh(paint))
    // a long tail in five pieces, each hung on the last
    this.tail = []
    let on = this.trunk, z = -0.1, y = 0.044
    for (let i = 0; i < 5; i++) {
      const j = new THREE.Group(), L = 0.062, w0 = lerp(0.026, 0.003, i / 5), w1 = lerp(0.026, 0.003, (i + 1) / 5), t = new Kit()
      j.position.set(0, i ? 0 : y, i ? -L : z)
      tube(t, 0.002, w0, w0 * 0.85, 0, -L, w1, w1 * 0.85, 0, i % 2 ? '#8fb7c9' : BLUE2, i % 2 ? '#8fb7c9' : BLUE)
      j.add(t.mesh(paint)); on.add(j); on = j; this.tail.push(j)
    }
    // four legs, elbows out
    this.legs = [[1, 0.06], [-1, 0.06], [1, -0.075], [-1, -0.075]].map(([s, lz], i) => {
      const j = new THREE.Group(), l = new Kit(), hind = i > 1, col = hind ? BLUE2 : HOT2
      j.position.set(s * 0.028, 0.046, lz)
      // thigh, shin and a foot of four long toes, each narrower than the last
      const knee = V(s * 0.046, 0.007, hind ? 0.012 : -0.008), heel = V(s * 0.052, -0.041, hind ? -0.008 : 0.012)
      const limb = (a, b, r0, r1, c) => { const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); l.add(new THREE.CylinderGeometry(r1, r0, d.length(), 6), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), q, V(1, 1, 1)), c, (x, _x, _y, _z, n) => x.offsetHSL(0, 0, (hash(n) - 0.5) * 0.07)) }
      limb(V(-s * 0.006, 0, 0), knee, hind ? 0.0155 : 0.013, 0.0095, col); l.add(new THREE.IcosahedronGeometry(0.0102, 0), M(knee.x, knee.y, knee.z), col)
      limb(knee, heel, 0.0092, 0.006, col)
      for (let n = 0; n < 4; n++) { const a = (n - 1.2) * 0.42, r = 0.021 + (n % 3) * 0.005; limb(heel.clone().add(V(0, -0.002, 0)), heel.clone().add(V(s * Math.sin(a) * r, -0.0045, Math.cos(a) * r)), 0.0042, 0.0018, PALE) }
      j.add(l.mesh(paint)); g.add(j)
      return { j, s, hind }
    })
    g.visible = false
    this.out = 0                                    // 0 under its stone, 1 all the way out
    this.t = rnd(10); this.wait = 1; this.press = 0; this.run = 0; this.heading = 0; this.face = 0
    ;[this.x, this.y] = spots[0]
    this.to = null
  }

  _clear(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1
    return !this.solid.some(q => { const k = clamp(((q.x - x0) * dx + (q.y - y0) * dy) / l2, 0, 1); return Math.hypot(x0 + dx * k - q.x, y0 + dy * k - q.y) < q.r + 0.1 })
  }

  /** Off to another place it can reach in a straight line: the furthest from him, if he is why. */
  _dart(him) {
    let far = this.spots.filter(([x, y]) => Math.hypot(x - this.x, y - this.y) > 0.4 && this._clear(this.x, this.y, x, y))
    if (him) far = far.sort((a, b) => Math.hypot(b[0] - him.x, b[1] - him.y) - Math.hypot(a[0] - him.x, a[1] - him.y)).slice(0, 1)
    this.to = far[Math.floor(Math.random() * far.length)] || null
  }

  update(dt, awake, him, calm) {
    this.out = clamp(this.out + (awake ? dt * 1.2 : -dt * 2), 0, 1)
    const g = this.group
    g.visible = this.out > 0.01
    if (!g.visible) return
    if (!calm) this.t += dt
    const scared = him && Math.hypot(this.x - him.x, this.y - him.y) < 1.25
    if (scared && !this.to && !calm) this._dart(him)
    if (this.to) {
      const dx = this.to[0] - this.x, dy = this.to[1] - this.y, l = Math.hypot(dx, dy)
      this.heading = Math.atan2(dy, dx)
      const v = Math.min(3.1, 0.6 + l * 4)
      this.run += (1 - this.run) * Math.min(1, dt * 14)
      if (l < 0.05) { this.to = null; this.wait = rnd(3, 9) } else { this.x += dx / l * v * dt; this.y += dy / l * v * dt }
    } else {
      this.run += -this.run * Math.min(1, dt * 12)
      if ((this.wait -= dt) <= 0 && !calm) {
        if (Math.random() < 0.55) { this.press = rnd(1.4, 2.6); this.wait = rnd(4, 8) } else this._dart(null)
        if (this.wait <= 0) this.wait = rnd(3, 6)
      }
    }
    this.press = Math.max(0, this.press - dt)
    const turn = Math.atan2(Math.sin(this.heading - this.face), Math.cos(this.heading - this.face))
    this.face += turn * Math.min(1, dt * 16)

    // on the sand, its back to the sky, its nose the way it is going
    const h = this.ground(this.x, this.y)
    if (h !== null) this.h = this.h === undefined ? h : this.h + (h - this.h) * Math.min(1, dt * 14)
    onMap(this.x, this.y, this.h ?? 12, g.position)
    _u.copy(g.position).normalize()
    _f.set(Math.cos(this.face), Math.sin(this.face), 0); _f.addScaledVector(_u, -_f.dot(_u)).normalize()
    _x.crossVectors(_u, _f)
    g.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _u, _f))
    g.scale.setScalar(1.55 * Math.max(0.01, this.out))

    // running: the body swings from side to side, the tail after it, legs in pairs. Lying: breath, a look about, press-ups
    const t = this.t, run = this.run, s = Math.sin(t * 34), up = this.press > 0 ? 0.5 - 0.5 * Math.cos(t * 11) : 0
    this.trunk.rotation.set(-0.16 * up, 0.16 * s * run, 0)
    this.trunk.position.y = 0.026 * up - 0.012 * (1 - run) * (1 - up) + 0.002 * Math.sin(t * 5)
    this.head.rotation.set(-0.25 * up - 0.12 * (1 - run), (1 - run) * 0.6 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1) - 0.2 * s * run, 0)
    this.tail.forEach((j, i) => { j.rotation.set(i ? 0.02 : 0.1 - 0.12 * run, (0.3 * Math.sin(t * 34 - (i + 1) * 0.9)) * run + (1 - run) * 0.22 * Math.sin(t * 0.6 - i * 0.7), 0) })
    this.legs.forEach(({ j, s: side, hind }, i) => { const p = (i === 0 || i === 3) ? s : -s; j.rotation.set(0, side * 0.55 * p * run, side * (0.28 * Math.max(0, -p) * run + (hind ? 0 : -0.35 * up))) })
  }
}
