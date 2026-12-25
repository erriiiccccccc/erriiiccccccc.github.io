// Desert, alive: the campfire and the guitar, the tumbleweeds on the wind, the lizard. One rule for all of
// it: nothing moves until somebody stands on the island, and it settles a while after he has gone.
//
// Everything here is placed on the island's own map: x and y of a point on the ground in planet space, on a
// ball of 13.3 (Tumbleweeds.js, onMap). SOLID was measured off the world file.
import * as THREE from 'three'
import { Campfire } from './Campfire.js'
import { Tumbleweeds, onMap } from './Tumbleweeds.js'
import { Lizard } from './Lizard.js'

const CAMP = { x: -2.95, y: -0.12, seat: [-0.45, 0.9] }        // the fire, and which way from it the stump is: on the level shelf beside the tent.
                                                                // (The stump is on the side away from the signpost: between the two he could wedge himself, 25 Dec 2026)
const WIND = [0.94, -0.34]                                      // the way the sand blows (Weather.js, desert_island)
const SETTLE = 10                                               // seconds it goes on after he has left
const SOLID = [
  { x: -0.09, y: -0.16, r: 1.25 }, { x: -3.8, y: -1.18, r: 0.16 }, { x: 0.25, y: 2.12, r: 0.24 }, { x: 2.38, y: 3.33, r: 0.32 }, { x: -3.0, y: 2.85, r: 0.22 },       // tent, signpost, cacti
  { x: -1.1, y: -3.58, r: 1.6 }, { x: 2.68, y: -2.26, r: 0.66 }, { x: 3.46, y: 2.03, r: 0.62 }, { x: -5.75, y: -0.1, r: 1.05 },                                          // the big rocks, the phone box
  { x: CAMP.x, y: CAMP.y, r: 0.6 }, { x: CAMP.x + CAMP.seat[0], y: CAMP.y + CAMP.seat[1], r: 0.42 },
]
const SMALL = [{ x: 2, y: 2.36, r: 0.26 }, { x: 1.58, y: -0.67, r: 0.16 }, { x: -1.69, y: 1.21, r: 0.2 }, { x: -1.01, y: 1.99, r: 0.44 }]      // the small rocks and the skull: a tumbleweed minds them, the lizard lies on them
const BASK = [[-1.69, 1.21], [2.0, 2.36], [1.58, -0.67], [-2.05, 2.3], [-0.15, 2.62], [-2.35, 0.75], [1.75, 0.9]]

export class DesertLife {
  /**
   * @param {object} o
   * @param {(dir: THREE.Vector3, rocks?: boolean) => THREE.Vector3|null} o.ground  the sand (or the small rocks on it) along a way out from the planet's middle
   * @param {THREE.Object3D[]} o.weeds   the world's tumbleweeds
   * @param {THREE.Object3D} o.planet
   */
  constructor({ ground, weeds, planet }) {
    // how high the ground is, asked for once at each crossing of a fine grid and kept
    const heights = (rocks) => {
      const known = new Map(), S = 0.16, at = (i, j) => {
        const k = i * 4096 + j
        if (!known.has(k)) known.set(k, ground(onMap(i * S, j * S, 13.3, _v), rocks)?.length() ?? null)
        return known.get(k)
      }
      return (x, y) => {
        const i = Math.floor(x / S), j = Math.floor(y / S), u = x / S - i, v = y / S - j
        const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1)
        if (a === null || b === null || c === null || d === null) return a ?? b ?? c ?? d
        return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
      }
    }
    const sand = this.sand = heights(false)
    this.camp = new Campfire()
    const g = this.camp.group, seat = new THREE.Vector3(...CAMP.seat, 0)
    onMap(CAMP.x, CAMP.y, sand(CAMP.x, CAMP.y) - 0.015, g.position)
    // the stump is on its -X side
    const up = g.position.clone().normalize(), x = seat.addScaledVector(up, -seat.dot(up)).normalize().negate(), z = new THREE.Vector3().crossVectors(x, up)
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z))
    this.weeds = weeds.length ? new Tumbleweeds(weeds, planet, { ground: sand, solid: [...SOLID, ...SMALL], wind: WIND }) : null
    this.lizard = new Lizard({ ground: heights(true), solid: SOLID, spots: BASK })
    const lair = new THREE.Group(); lair.name = 'lizard:lair'; lair.add(this.lizard.group)          // main.js moves these into the world's model, whose scale is its own; what is in them stays in planet space
    this.groups = [g, lair, this.weeds?.group].filter(Boolean)
    this.awake = 0; this.blow = 0
  }

  /**
   * @param {boolean} here         he is on the island
   * @param {THREE.Vector3} him    where he is, in planet space
   */
  update(dt, here, him, camera, height, calm) {
    this.awake = here ? SETTLE : Math.max(0, this.awake - dt)
    const on = this.awake > 0
    if (!on && this.camp.lit === 0 && this.blow < 0.01 && this.lizard.out === 0) return
    this.camp.update(dt, on, camera, height, calm)
    const k = 13.3 / him.length(), me = here && him.z > 0 ? _me : null
    if (me) { me.x = him.x * k; me.y = him.y * k }
    this.blow += ((on && !calm ? 1 : 0) - this.blow) * Math.min(1, dt * 0.8)
    if (this.weeds && this.blow > 0.01) this.weeds.update(dt, this.blow, me)
    this.lizard.update(dt, on, me, calm)
  }
}
const _v = new THREE.Vector3(), _me = { x: 0, y: 0 }
