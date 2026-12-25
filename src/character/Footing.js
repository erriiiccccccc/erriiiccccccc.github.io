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
// Walls are felt with his whole body, not with a few rays: he is a rounded post (a capsule) as tall
// as he is, and wherever a step would leave that post inside something, he is pushed back out of it
// the short way. So a thin leg or a branch cannot slip past him, he slides round things instead of
// catching on them, and if he ever ends up inside something (set down there after a fall) he is eased
// out. He can never be held in from the inside: a way in is always a way out.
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
  sail: THROUGH, flag: THROUGH,        // cloth: the masts and yards they hang from are part of the ship and stay solid
  cargo: THROUGH, rigging: THROUGH,   // the ship's barrels, crates and ropes: her deck is too small to walk round them
}
// What is too tall to step onto but is meant to be stood on. Walk into one and he climbs it (main.js).
const CLIMB = { 'pirate:ship': 'ship', 'meadow:dock': 'dock' }     // (the dock from the water: between it and the jet skis there is no other way out)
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
const BODY_TOP = 1.6 * SIZE           // his body is felt up to a little above this (his hair brushes under things)
const FOOT_CLEAR = 0.05              // a solid thing is felt from this far above his feet; the ground from STEP up, so a step is still a step
const PUSH_MAX = 0.12                // the furthest he is moved out of something in one frame (set down inside a thing, he glides out, he does not jump)
const AROUND = [0.87, -0.87]         // stopped by an edge too tall: the ways either side that are tried before giving up
const COS_SLOPE = Math.cos(MAX_SLOPE * Math.PI / 180), TAN_SLOPE = Math.tan(MAX_SLOPE * Math.PI / 180)

export const FLOOR_LAYER = 1, WALL_LAYER = 2

const _down = new THREE.Vector3(0, -1, 0)
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3()
const _seg = new THREE.Line3(), _box = new THREE.Box3(), _tp = new THREE.Vector3(), _cp = new THREE.Vector3()
const _inv = new THREE.Matrix4(), _inv3 = new THREE.Matrix3(), _v = new THREE.Vector3()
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
    this._px = 0; this._pz = 0       // how far the last body check moved him out of things
    this._cx = 0; this._cz = 0       // the part of that owed to something he can climb, and which thing
    this._climbLabel = null
    this._noTree = new WeakSet()
    this._k = 1
    this.blocks = []                 // the game's own props
    this.ready = false
    this._ray = new THREE.Raycaster()
    this._near = []
    this._out = { x: 0, z: 0, dist: 0, slid: false }
    this._floor = { y: 0, steep: false, object: null, nx: 0, ny: 1, nz: 0 }   // (and which way the ground faces there)
    this.water = new Set()           // the sea's meshes: ground, but water
  }

  /** Sort the world's objects into kinds. `nameOf(object)` gives the name as written in the world file. */
  read(model, nameOf) {
    this.floors.length = this.walls.length = 0
    this.kind.clear()
    this.climb.clear()
    this._climbs.clear()
    this.water.clear()
    for (const top of model.children) {
      const name = nameOf(top)
      if (!name.includes(':')) continue                    // not from the world file
      const kind = kindOf(name)
      top.traverse(o => {
        if (!o.isMesh) return
        this.kind.set(o, kind)
        if (name === 'planet:sea') this.water.add(o)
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

  /** Ground the game builds itself (Mountain's peak, Lava's volcano): stood on and walked like the world's own, its steep faces walls. */
  ground(mesh) {
    this.kind.set(mesh, GROUND)
    mesh.layers.enable(WALL_LAYER); mesh.layers.enable(FLOOR_LAYER)
    if (!this.walls.includes(mesh)) this.walls.push(mesh)
    if (!this.floors.includes(mesh)) this.floors.push(mesh)
    if (!mesh.geometry.boundsTree) { try { mesh.geometry.computeBoundsTree() } catch { /* a plain raycast still works */ } }
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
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
    if (best.face) _n.copy(best.face.normal).transformDirection(best.object.matrixWorld); else _n.set(0, 1, 0)
    f.steep = _n.y < COS_SLOPE
    f.nx = _n.x; f.ny = _n.y; f.nz = _n.z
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
    const nx0 = f ? f.nx : 0, ny0 = f ? f.ny : 1, nz0 = f ? f.nz : 0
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
    f.nx = nx0; f.ny = ny0; f.nz = nz0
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
    // where the step would put him, and where he is once pushed out of whatever that is inside
    let tx = dx * dist, tz = dz * dist
    const pushed = this._pushOut(tx, tz, feet, inAir)
    if (pushed) {
      let px = this._px, pz = this._pz
      const len = Math.hypot(px, pz), most = dist + PUSH_MAX
      if (len > most) { px *= most / len; pz *= most / len }
      // walked fairly squarely up against something he can climb
      const c = Math.hypot(this._cx, this._cz)
      if (c > 1e-5 && dist > 0 && (dx * this._cx + dz * this._cz) / c < -0.5) this.touched = { label: this._climbLabel, nx: this._cx / c, nz: this._cz / c }
      tx += px; tz += pz
      const left = Math.hypot(tx, tz)
      if (left < 1e-5) return null                         // square on: nowhere to go
      out.x = tx / left; out.z = tz / left; out.dist = left; out.slid = true
    }
    if (out.dist <= 0) return out
    // and the ground where that step ends
    if (this._groundOk(out.x * out.dist, out.z * out.dist, out.dist, feet)) return out
    // an edge too tall: rather than stop dead, go along it if either side is open
    for (const turn of AROUND) {
      const c = Math.cos(turn), sn = Math.sin(turn), ax = out.x * c - out.z * sn, az = out.x * sn + out.z * c, d = out.dist * 0.5
      if (!this._groundOk(ax * d, az * d, d, feet) || this._pushOut(ax * d, az * d, feet, inAir)) continue
      out.x = ax; out.z = az; out.dist = d; out.slid = true
      return out
    }
    return null
  }

  /** Can he stand where this step ends? Not if it is an edge too tall to step up, or up a face too steep to stand on. */
  _groundOk(x, z, dist, feet) {
    const f = this.standAt(x, z, feet + REACH, feet)
    if (!f) return true
    const rise = f.y - feet
    if (rise > STEP + dist * TAN_SLOPE) return false
    if (f.steep && rise > 0.05) return false               // (down a steep face is a drop, and allowed)
    return true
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

  /**
   * Stand his body at (x, z): is it inside anything? If so, how far along the flat it has to move to be
   * out is left in _px, _pz (and the part of that owed to something he can climb in _cx, _cz).
   * @returns {boolean} whether he had to be moved
   */
  _pushOut(x, z, feet, inAir) {
    this._px = this._pz = this._cx = this._cz = 0
    this._climbLabel = null
    let any = false
    for (let pass = 0; pass < 4; pass++) {
      let moved = false
      for (const m of this._near) {
        const tree = this._treeOf(m)
        if (!tree) continue
        const ground = this.kind.get(m) === GROUND
        const e = m.matrixWorld.elements, scale = (Math.hypot(e[0], e[1], e[2]) + Math.hypot(e[4], e[5], e[6]) + Math.hypot(e[8], e[9], e[10])) / 3
        const r = RADIUS / scale
        const low = feet + RADIUS + (ground && !inAir ? STEP : FOOT_CLEAR), high = Math.max(low + 0.01, feet + BODY_TOP)
        _inv.copy(m.matrixWorld).invert()
        _inv3.setFromMatrix4(_inv)
        _seg.start.set(x + this._px, low, z + this._pz).applyMatrix4(_inv)
        _seg.end.set(x + this._px, high, z + this._pz).applyMatrix4(_inv)
        let mx = 0, mz = 0
        tree.shapecast({
          intersectsBounds: (box) => {
            _box.makeEmpty().expandByPoint(_seg.start).expandByPoint(_seg.end).expandByScalar(r)
            return box.intersectsBox(_box)
          },
          intersectsTriangle: (tri) => {
            const d = tri.closestPointToSegment(_seg, _tp, _cp)
            if (d >= r) return false
            tri.getNormal(_n).transformDirection(m.matrixWorld)
            if (ground && Math.abs(_n.y) >= COS_SLOPE) return false     // ground he can walk on (or its underside)
            // which way is out: from the nearest point of the face to the middle of his body
            if (d > 1e-7) _d.subVectors(_cp, _tp).transformDirection(m.matrixWorld); else _d.copy(_n)
            const flat = Math.hypot(_d.x, _d.z)
            if (flat < 0.3) return false                               // it is over or under him, not beside him
            // along the flat, far enough to be clear of the face (a sloping face needs more than its depth)
            const go = (r - d) * scale / Math.max(flat, 0.5)
            const gx = _d.x / flat * go, gz = _d.z / flat * go
            mx += gx; mz += gz
            _v.set(gx, 0, gz).applyMatrix3(_inv3)
            _seg.start.add(_v); _seg.end.add(_v)
            return false
          },
        })
        if (mx || mz) {
          this._px += mx; this._pz += mz
          const label = this.climb.get(m)
          if (label) { this._cx += mx; this._cz += mz; this._climbLabel = label }
          moved = any = true
        }
      }
      // the game's own props: shapes on the ground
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
        const gap = this._gap(b, x + this._px - _bp.x, z + this._pz - _bp.z, true)
        if (gap >= 0) continue
        this._px -= _n.x * gap; this._pz -= _n.z * gap
        moved = any = true
      }
      if (!moved) break
    }
    return any && Math.hypot(this._px, this._pz) > 1e-6
  }

  /** A mesh's collision tree, built the first time he comes near it if it has not been yet. */
  _treeOf(m) {
    const g = m.geometry
    if (!g) return null
    if (!g.boundsTree && !this._noTree.has(g)) {
      try { g.computeBoundsTree() } catch { /* left without one */ }
      if (!g.boundsTree) this._noTree.add(g)
    }
    return g.boundsTree || null
  }

  /** How far a point (from the prop's middle, on the flat) is outside the prop's shape, his own width counted. Negative: inside. */
  _gap(b, px, pz, wantNormal = false) {
    const k = this._k
    let lx = px * _ax.x + pz * _ax.z - b.x * k, lz = px * _az.x + pz * _az.z - b.z * k
    let gx, gz, gap
    if (b.r) {
      // a circle is round whichever way the prop is turned: measured on the flat itself, not along the prop's
      // own axes. (A bare marker left unturned has axes that lean, and its circle came out a long oval, up
      // to four times its size: that was the unseen wall round every column and cairn.)
      if (!b.x && !b.z) {
        const len = Math.hypot(px, pz) || 1e-6
        if (wantNormal) _n.set(px / len, 0, pz / len)
        return len - b.r * k - RADIUS
      }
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
