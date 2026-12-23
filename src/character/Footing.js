// What Eric can walk on, what he steps over, and what stops him.
//
// Everything in the world file is one of three kinds, read from its name (assets/README.md):
//   ground    the islands, the ship, the dock, the sea. He walks on it. A gentle slope is a slope, a
//             low edge is a step, a steep face is a wall, and a drop is a drop: he can walk off it
//             but not back up it. What he can jump onto, he can stand on. A narrow gap in it (between
//             two planks of the dock) is closed: he walks over it.
//   solid     every other prop: trees, boulders, the igloo, the bear, the boats. A wall, whatever its
//             shape, and never something to stand on.
//   through   small things lying about that are not worth being stopped by: the tumbleweeds, the skull,
//             the stones and small rocks on Desert, the foxes, the snowman and the fishing spot on Arctic.
// A prop added to the world later is solid until KINDS says otherwise, so nothing turns into a
// ramp by accident.
//
// The props the game builds itself (the Jukebox, the Doodle Wall, Hui Sin, her photo, Lucky while
// he waits) take no rays, so each is a shape on the ground he cannot step into (block()).
//
// Eric stands still at the top of the world and the planet turns under him, so everything here is
// measured where he is: up is +Y, he is at x = z = 0, and the ground nearby is as good as flat.
import * as THREE from 'three'
import { SIZE } from './size.js'

export const GROUND = 'ground', SOLID = 'solid', THROUGH = 'through'

// By full name first, then by the item's name with any "_3" taken off. Anything not here is solid.
const KINDS = {
  'pirate:ship': GROUND, 'planet:sea': GROUND, 'planet:core': GROUND,
  island: GROUND, dock: GROUND,
  tumbleweed: THROUGH, skull: THROUGH, rock_group: THROUGH,
  'desert:big_rock_4': THROUGH, 'desert:big_rock_5': THROUGH, 'desert:big_rock_6': THROUGH,   // the three small ones
  fox: THROUGH, snowman: THROUGH, chair: THROUGH, fishing_bucket: THROUGH, fishing_rod: THROUGH,
}
// What is too tall to step onto but is meant to be stood on. Walk into one and he climbs it (main.js).
const CLIMB = { 'pirate:ship': 'ship' }
export const CLIMB_MAX = 1.7         // the tallest climb (the ship's deck is about 1.1 above the water)

export function kindOf(name) {
  if (KINDS[name]) return KINDS[name]
  const item = name.slice(name.indexOf(':') + 1).replace(/_\d+$/, '')
  return KINDS[item] || SOLID
}

// In the world's units. Eric is 2.2 x SIZE tall and the world is small beside him: a fox is 0.45 high,
// the igloo 1.3, a tree 2.15, and an island rises about 1.5 out of the sea over all its plates.
const STEP = 0.25                    // the tallest edge he walks up without a jump (his jump clears about 0.45); the world's edges do not shrink with him
const MAX_SLOPE = 50                 // degrees: ground steeper than this is a wall (the islands' banks are about 33)
const RADIUS = 0.3 * SIZE            // how close his middle gets to a wall
const REACH = 1.0 * SIZE             // the ground is looked for from this far above his feet, so a sail or an arch overhead is not ground
const GAP = [0.09, 0.2]              // a gap in the ground is closed when there is level ground this near on both sides of it
                                     // (two tries a side: the dock's planks are 0.15 wide, and one try can land in the next gap)
const GAP_DROP = 0.1                 // and only a fall of more than this counts as a gap
const GAP_WAYS = [[1, 0], [0, 1], [0.7071, 0.7071], [0.7071, -0.7071]]
const HEIGHTS = [0.12, 0.32, 0.9 * SIZE, 1.6 * SIZE] // where on his body a wall is felt for; the lowest only feels solid things, so a step is still a step
const FAN = [0, -0.52, 0.52, -1.05, 1.05]   // and in which directions, either side of the way he is going
const COS_SLOPE = Math.cos(MAX_SLOPE * Math.PI / 180), TAN_SLOPE = Math.tan(MAX_SLOPE * Math.PI / 180)

export const FLOOR_LAYER = 1, WALL_LAYER = 2

const _down = new THREE.Vector3(0, -1, 0)
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3()
const _ax = new THREE.Vector3(), _az = new THREE.Vector3(), _ay = new THREE.Vector3(), _bp = new THREE.Vector3()

export class Footing {
  constructor() {
    this.floors = []                 // meshes he can stand on
    this.walls = []                  // meshes that can stop him (ground included: its steep faces)
    this.kind = new Map()            // mesh -> kind
    this.climb = new Map()           // mesh -> which climbable thing it is part of
    this.touched = null              // { label, nx, nz }: the climbable thing the last step ran into, if any
    this._climbs = new Map()         // that thing -> its meshes
    this._land = { x: 0, z: 0, dist: 0, rise: 0 }
    this._wallMesh = null
    this._k = 1
    this.blocks = []                 // the game's own props
    this.ready = false
    this._ray = new THREE.Raycaster()
    this._near = []
    this._wallN = new THREE.Vector3()
    this._out = { x: 0, z: 0, dist: 0, slid: false }
    this._floor = { y: 0, steep: false, object: null }
  }

  /** Sort the world's objects into kinds. `nameOf(object)` gives the name as written in the world file. */
  read(model, nameOf) {
    this.floors.length = this.walls.length = 0
    this.kind.clear()
    this.climb.clear()
    this._climbs.clear()
    for (const top of model.children) {
      const name = nameOf(top)
      if (!name.includes(':')) continue                    // not from the world file
      const kind = kindOf(name)
      top.traverse(o => {
        if (!o.isMesh) return
        this.kind.set(o, kind)
        if (CLIMB[name]) {
          this.climb.set(o, CLIMB[name])
          if (!this._climbs.has(CLIMB[name])) this._climbs.set(CLIMB[name], [])
          this._climbs.get(CLIMB[name]).push(o)
        }
        o.layers.disable(FLOOR_LAYER); o.layers.disable(WALL_LAYER)
        if (kind === THROUGH) return
        o.layers.enable(WALL_LAYER)
        this.walls.push(o)
        if (kind !== GROUND) return
        o.layers.enable(FLOOR_LAYER)
        this.floors.push(o)
        // he stands on this from the first frame, so its collision tree cannot wait its turn
        if (o.geometry && !o.geometry.boundsTree) { try { o.geometry.computeBoundsTree() } catch { /* a plain raycast still works */ } }
      })
    }
    for (const m of this.walls) if (m.geometry && !m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    this.ready = this.floors.length > 0
    return this.ready
  }

  /**
   * One of the game's own props: a shape on the ground he cannot walk into.
   * @param {() => THREE.Object3D | null | undefined} get   the prop, once it exists; its origin is its foot, +Y up
   * @param {{ r?: number, w?: number, d?: number, x?: number, z?: number, when?: () => boolean }} shape
   *   a circle of radius `r`, or a box `w` wide (its X) and `d` deep (its Z), moved by `x`, `z` in its own
   *   space, so it grows and shrinks with the prop. `when` says whether it counts right now.
   */
  block(get, shape) {
    this.blocks.push({ get, r: shape.r || 0, hw: (shape.w || 0) / 2, hd: (shape.d || 0) / 2, x: shape.x || 0, z: shape.z || 0, when: shape.when || null })
  }

  /**
   * The ground under a point near him.
   * @param {number} fromY  look down from this height; Infinity looks from the sky (after a warp, when where he stands is not known)
   * @returns {{ y: number, steep: boolean, object: THREE.Mesh } | null}
   */
  floorAt(x, z, fromY, among = this.floors) {
    const ray = this._ray
    ray.firstHitOnly = true
    ray.near = 0
    ray.far = Infinity
    ray.ray.origin.set(x, Number.isFinite(fromY) ? fromY : 1e3, z)
    ray.ray.direction.copy(_down)
    let best = null
    for (const m of among) {
      const hits = ray.intersectObject(m, false)
      if (hits.length && (!best || hits[0].distance < best.distance)) best = hits[0]
    }
    if (!best) return null
    const f = this._floor
    f.y = best.point.y
    f.object = best.object
    f.steep = best.face ? _n.copy(best.face.normal).transformDirection(best.object.matrixWorld).y < COS_SLOPE : false
    return f
  }

  /**
   * The ground he stands on at a point: floorAt, with narrow gaps closed. Where the ground found is a
   * fall from `feet`, and there is level ground at one height on both sides of the point, he is on that.
   * @param {number} feet  how high his feet are now
   */
  standAt(x, z, fromY, feet) {
    const f = this.floorAt(x, z, fromY)
    const y0 = f ? f.y : -Infinity
    if (!Number.isFinite(feet) || y0 > feet - GAP_DROP) return f
    const steep0 = f ? f.steep : false, object0 = f ? f.object : null
    for (const [ax, az] of GAP_WAYS) {
      const ya = this._side(x, z, ax, az, fromY, y0)
      if (ya === null) continue
      const yb = this._side(x, z, -ax, -az, fromY, y0)
      if (yb === null || Math.abs(yb - ya) > 0.12) continue
      this._floor.y = (ya + yb) / 2                         // _floor is now the ground on the second side
      return this._floor
    }
    if (!f) return null
    f.y = y0; f.steep = steep0; f.object = object0       // floorAt keeps one answer: put the first back
    return f
  }

  /** Ground to stand on a little way off to one side, higher than `y0`: its height, or null. */
  _side(x, z, ax, az, fromY, y0) {
    for (const g of GAP) {
      const a = this.floorAt(x + ax * g, z + az * g, fromY)
      if (a && !a.steep && a.y >= y0 + GAP_DROP) return a.y
    }
    return null
  }

  /**
   * He wants to go `dist` along (dx, dz), a unit direction on the flat. Where can he actually go?
   * @param {number} feet      how high his feet are now
   * @param {boolean} inAir    mid jump
   * @returns {{ x: number, z: number, dist: number, slid: boolean } | null}  the same step, a slide along the wall in the way, or null: stopped
   */
  plan(dx, dz, dist, feet, inAir) {
    const out = this._out
    out.x = dx; out.z = dz; out.dist = dist; out.slid = false
    this.touched = null
    if (!this.ready) return out
    this._gather(feet, dist)
    if (this._wall(dx, dz, dist, feet, inAir)) {
      // turn the step along the wall: what is left of it once the part going into the wall is taken off
      const n = this._wallN, into = dx * n.x + dz * n.z
      const label = this._wallMesh && this.climb.get(this._wallMesh)
      if (label && into < -0.5) this.touched = { label, nx: n.x, nz: n.z }     // walked fairly squarely up against it
      const sx = dx - n.x * into, sz = dz - n.z * into, len = Math.hypot(sx, sz)
      if (len < 0.15) return null                          // square on: nowhere to slide
      dx = sx / len; dz = sz / len; dist *= len
      if (this._wall(dx, dz, dist, feet, inAir)) return null
      out.x = dx; out.z = dz; out.dist = dist; out.slid = true
    }
    // and the ground where that step ends
    const f = this.standAt(dx * dist, dz * dist, feet + REACH, feet)
    if (f) {
      const rise = f.y - feet
      if (rise > STEP + dist * TAN_SLOPE) return null      // an edge too tall to step up
      if (f.steep && rise > 0.05) return null              // up a face too steep to stand on (down one is a drop, and allowed)
    }
    return out
  }

  /**
   * Where a climb from here would set him down: the nearest place on top of the thing, the way (dx, dz),
   * that is flat, has room to stand a little further in, and has nothing over it up to his head.
   * @returns {{ x: number, z: number, dist: number, rise: number } | null}  a unit direction, how far, and how far up
   */
  landing(dx, dz, feet, label) {
    const on = this._climbs.get(label)
    if (!on) return null
    const from = feet + CLIMB_MAX
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
      const c = Math.cos(turn), s = Math.sin(turn), x = dx * c - dz * s, z = dx * s + dz * c
      for (let d = 0.45; d <= 2.4; d += 0.1) {
        const a = this.floorAt(x * d, z * d, from, on)
        if (!a || a.steep) continue
        const top = a.y, rise = top - feet
        if (rise < 0.2) continue
        const b = this.floorAt(x * (d + 0.3), z * (d + 0.3), from, on)
        if (!b || b.steep || Math.abs(b.y - top) > 0.15) continue          // an edge or a rail, not a place to stand
        const head = this.floorAt(x * (d + 0.15), z * (d + 0.15), top + 2.3 * SIZE, on)
        if (!head || head.y > top + 0.2) continue                         // a mast, a sail or a cabin is in the way
        const L = this._land
        L.x = x; L.z = z; L.dist = d + 0.15; L.rise = rise
        return L
      }
    }
    return null
  }

  /** The walls close enough to matter this frame. */
  _gather(feet, dist) {
    const near = this._near
    near.length = 0
    const reach = RADIUS + dist + 0.2
    for (const m of this.walls) {
      const s = m.geometry.boundingSphere
      if (!s) { near.push(m); continue }
      _c.copy(s.center).applyMatrix4(m.matrixWorld)
      const e = m.matrixWorld.elements, scale = Math.hypot(e[0], e[1], e[2])
      _c.y -= feet + 1
      if (_c.length() < s.radius * scale + reach + 1.0) near.push(m)
    }
  }

  /** Is there a wall in the way of this step? If so its outward direction on the flat is left in _wallN. */
  _wall(dx, dz, dist, feet, inAir) {
    const ray = this._ray, N = this._wallN
    let found = false, most = -0.05
    this._wallMesh = null
    ray.firstHitOnly = false
    ray.near = 0
    for (const turn of FAN) {
      const c = Math.cos(turn), s = Math.sin(turn)
      _d.set(dx * c - dz * s, 0, dx * s + dz * c)
      ray.far = RADIUS + dist * Math.max(0, c)
      for (let h = 0; h < HEIGHTS.length; h++) {
        // mid jump his feet are off the ground, so anything at foot height is in the way too
        const low = h === 0, y = feet + (low && inAir ? 0.06 : HEIGHTS[h])
        ray.ray.origin.set(0, y, 0)
        ray.ray.direction.copy(_d)
        for (const m of this._near) {
          const ground = this.kind.get(m) === GROUND
          if (low && ground && !inAir) continue            // a low edge of the ground is a step, not a wall
          for (const hit of ray.intersectObject(m, false)) {
            if (!hit.face) continue
            _n.copy(hit.face.normal).transformDirection(m.matrixWorld)
            if (ground && _n.y >= COS_SLOPE) continue      // a slope he can walk up
            _n.y = 0
            if (_n.lengthSq() < 1e-6) _n.set(-_d.x, 0, -_d.z); else _n.normalize()
            if (_n.dot(_d) > 0) _n.negate()                // a face seen from behind (two-sided things)
            const into = dx * _n.x + dz * _n.z             // how squarely the step runs into it
            if (into < most) { most = into; N.copy(_n); found = true; this._wallMesh = m }
            break
          }
        }
      }
    }
    // the game's own props
    for (const b of this.blocks) {
      if (b.when && !b.when()) continue
      const o = b.get()
      if (!o || !o.parent || !o.visible) continue
      o.matrixWorld.extractBasis(_ax, _ay, _az)
      _bp.setFromMatrixPosition(o.matrixWorld)
      if (Math.abs(_bp.y - feet) > 4) continue             // not on this part of the planet
      this._k = _ax.length()                               // the prop's own size
      _ax.y = 0; _az.y = 0
      if (_ax.lengthSq() < 1e-8 || _az.lengthSq() < 1e-8) continue
      _ax.normalize(); _az.normalize()
      const before = this._gap(b, -_bp.x, -_bp.z)
      const after = this._gap(b, dx * dist - _bp.x, dz * dist - _bp.z, true)
      if (after >= 0 || after >= before - 1e-4) continue   // clear of it, or already inside and on the way out
      const into = dx * _n.x + dz * _n.z
      if (into < most) { most = into; N.copy(_n); found = true; this._wallMesh = null }
    }
    return found
  }

  /** How far a point (from the prop's middle, on the flat) is outside the prop's shape, his own width counted. Negative: inside. */
  _gap(b, px, pz, wantNormal = false) {
    const k = this._k
    let lx = px * _ax.x + pz * _ax.z - b.x * k, lz = px * _az.x + pz * _az.z - b.z * k
    let gx, gz, gap
    if (b.r) {
      const len = Math.hypot(lx, lz) || 1e-6
      gap = len - b.r * k; gx = lx / len; gz = lz / len
    } else {
      const qx = Math.abs(lx) - b.hw * k, qz = Math.abs(lz) - b.hd * k
      if (qx > 0 && qz > 0) { gap = Math.hypot(qx, qz); gx = Math.sign(lx) * qx / gap; gz = Math.sign(lz) * qz / gap }
      else if (qx > qz) { gap = qx; gx = Math.sign(lx) || 1; gz = 0 }
      else { gap = qz; gx = 0; gz = Math.sign(lz) || 1 }
    }
    if (wantNormal) _n.set(_ax.x * gx + _az.x * gz, 0, _ax.z * gx + _az.z * gz).normalize()
    return gap - RADIUS
  }
}
