// Desert's five tumbleweeds, from the world file, on the wind. They lie where they were put until
// somebody stands on the island. Then the gusts take them: they roll, hop, glance off the rocks, the
// cacti and the tent, skip out of his way if he walks into one, and when one goes over the edge
// another comes in on the side the wind blows from.
//
// They live on the island's own map: x and y of a point on the ground, in planet space (the island is
// round the planet's +Z). `ground(x, y)`: how far the sand is from the planet's middle there, or null.
import * as THREE from 'three'
import { V, clamp, rnd } from './lowpoly.js'

const _up = V(), _q = new THREE.Quaternion(), _axis = V(), _step = V()
const R = 13.3
const EDGE = 12.75, BEACH = 12.95          // the sand below EDGE is on its way into the sea; BEACH is where one can roll in

/** The point of the planet over map x, y, `h` from its middle. */
export function onMap(x, y, h, out = V()) { return out.set(x, y, Math.sqrt(Math.max(0, R * R - x * x - y * y))).multiplyScalar(h / R) }

export class Tumbleweeds {
  /**
   * @param {THREE.Object3D[]} props  the tumbleweeds
   * @param {THREE.Object3D} planet
   * @param {{ground: (x: number, y: number) => number|null, solid: {x: number, y: number, r: number}[], wind: number[]}} o
   */
  constructor(props, planet, { ground, solid, wind }) {
    this.ground = ground; this.solid = solid; this.wind = wind
    this.group = new THREE.Group()
    this.group.name = 'tumbleweeds'
    planet.add(this.group)
    planet.updateMatrixWorld(true)
    const box = new THREE.Box3(), c = V(), size = V()
    this.list = props.map((o) => {
      box.setFromObject(o); box.getCenter(c); box.getSize(size)
      const ball = new THREE.Group()                                       // turns about its middle; the prop hangs in it as it was
      ball.position.copy(planet.worldToLocal(c))
      this.group.add(ball); ball.updateWorldMatrix(true, false)
      ball.attach(o)
      const p = ball.position, k = R / p.length()
      return { ball, r: Math.min(size.x, size.y, size.z) * 0.46, x: p.x * k, y: p.y * k, vx: 0, vy: 0, h: 0, vh: 0, size: 1, gone: 0, own: rnd(0.75, 1.2), side: rnd(-1, 1) }
    })
    this._t = rnd(50)
  }

  /** In again from the side the wind blows from. */
  _enter(b) {
    const [wx, wy] = this.wind
    for (let tries = 0; tries < 12; tries++) {
      const along = rnd(-3.6, 3.4)
      for (let s = -8; s < 0; s += 0.3) {
        const x = wx * s - wy * along, y = wy * s + wx * along, g = this.ground(x, y)
        if (g !== null && g > BEACH && !this.solid.some(q => Math.hypot(q.x - x, q.y - y) < q.r + 0.5)) {
          Object.assign(b, { x, y, vx: wx * 1.2, vy: wy * 1.2, h: 0.2, vh: 0, size: 0, gone: 0 })
          return
        }
      }
    }
    b.gone = 2
  }

  /**
   * @param {number} blow  0 the island is asleep, 1 it is awake
   * @param {{x: number, y: number}|null} him  where he stands on the map, if he is on the island
   */
  update(dt, blow, him) {
    this._t += dt
    const gust = clamp(0.45 + 0.6 * Math.sin(this._t * 0.31) + 0.35 * Math.sin(this._t * 0.83 + 1), 0, 1.25)
    for (const b of this.list) {
      if (b.gone > 0) { if ((b.gone -= dt * blow) <= 0) this._enter(b); continue }
      const [wx, wy] = this.wind, want = 2.1 * gust * b.own * blow
      const grip = b.h > 0.02 ? 0.35 : 0.9                                  // in the air nothing slows it, on the sand the ground does
      b.side += (Math.sin(this._t * 0.5 + b.own * 40) - b.side) * dt
      b.vx += ((wx - wy * b.side * 0.35) * want - b.vx) * grip * dt; b.vy += ((wy + wx * b.side * 0.35) * want - b.vy) * grip * dt
      if (blow < 0.5) { const k = Math.exp(-dt * 1.4); b.vx *= k; b.vy *= k }
      const x0 = b.x, y0 = b.y
      b.x += b.vx * dt; b.y += b.vy * dt
      // what it runs into it glances off
      for (const q of this.solid) {
        const dx = b.x - q.x, dy = b.y - q.y, l = Math.hypot(dx, dy) || 1, gap = q.r + b.r - l
        if (gap <= 0) continue
        const nx = dx / l, ny = dy / l, into = b.vx * nx + b.vy * ny
        const out = Math.min(gap, Math.max(dt * 1.2, -into * dt + dt * 0.2))          // (one that lay against a rock is eased off it, not thrown)
        b.x += nx * out; b.y += ny * out
        if (into < 0) { b.vx -= nx * into * 1.45; b.vy -= ny * into * 1.45 }
        b.vx += -ny * dt * 1.4 * (b.side < 0 ? -1 : 1); b.vy += nx * dt * 1.4 * (b.side < 0 ? -1 : 1)     // and works its way round
      }
      if (him) {
        const dx = b.x - him.x, dy = b.y - him.y, l = Math.hypot(dx, dy) || 1
        if (l < b.r + 0.34) { b.vx += dx / l * 9 * dt * 6; b.vy += dy / l * 9 * dt * 6; if (b.h < 0.02) b.vh = 1.5 }
      }
      const fast = Math.hypot(b.vx, b.vy)
      if (fast > 4) { b.vx *= 4 / fast; b.vy *= 4 / fast }
      if (b.h <= 0 && fast > 0.7 && Math.random() < dt * fast * 0.9) b.vh = rnd(0.5, 1.5)            // it hops when it is going
      b.vh -= 6 * dt; b.h += b.vh * dt
      if (b.h < 0) { b.h = 0; b.vh = b.vh < -0.6 ? -b.vh * 0.42 : 0 }

      const g = this.ground(b.x, b.y)
      const over = g === null || g < EDGE
      b.size = clamp(b.size + (over ? -dt * 3 : dt * 2.5), 0, 1)
      if (over && b.size === 0) { b.gone = rnd(1.5, 7); b.ball.visible = false; continue }
      b.ball.visible = true
      b.g = b.g === undefined || over ? (g ?? b.g) : b.g + ((g ?? b.g) - b.g) * Math.min(1, dt * 9)     // up and down the steps in the sand without a jolt
      b.ball.scale.setScalar(Math.max(b.size, 0.001))
      onMap(b.x, b.y, b.g + b.r * 0.94 + b.h, b.ball.position)
      // it rolls exactly as far as it goes
      _step.set(b.x - x0, b.y - y0, 0)
      const d = _step.length()
      if (d > 1e-6) {
        _up.copy(b.ball.position).normalize()
        _axis.crossVectors(_up, _step).normalize()
        b.ball.quaternion.premultiply(_q.setFromAxisAngle(_axis, d / b.r))
      }
    }
  }
}
