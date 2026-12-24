// What floats on the sea, moving.
//
// The world file holds each of these as a still model: `sea:cruise_ship`, `sea:orca`, `sea:fishing_boat`,
// the two `sea:jetski`s and the three `sea:iceberg`s. Here they come alive:
//   the cruise ship   sails a slow loop right round the planet (data/seaRoutes.js), riding the water's
//                     own rises and dips, with a ring off her bow now and then
//   the orca          swims a lane along the channel between Arctic and Mountain: up from below, its
//                     back and fin rolling through the surface, one leap clear of the water on the way,
//                     down again at the far end, and back the other way a few seconds later (it turns
//                     round under water, where nobody sees)
//   the fishing boat, the jet skis: rock where they are
//   the icebergs      rock, turn, and sail out from the shore to wander about, each in its own patch of open water
//
// Nothing here is special to walking: these are the same meshes the walking rules (character/Footing.js)
// feel with Eric's body, so whatever comes at him pushes him aside, and nothing can hold him.
//
// The sea is not a ball (it is a low, lumpy shape, 9.7 to 12.9 from the centre), so nothing here assumes
// a sea level: the water's height is read off the sea itself, along the ways once at the start, and on
// the spot for a ring.
//
// Until start() everything stays exactly as the world file has it, apart from the ship, which is set
// at the head of her loop straight away (she is parked pointing at Desert's shore, and has to face
// along her way before anyone sees her). So the planet looks the same at the end of every load.
import * as THREE from 'three'
import { CRUISE_ROUTE, ORCA_LANE } from '../data/seaRoutes.js'

const RAD = Math.PI / 180
const ROAM = [0.35, 0.7, 1.1]            // how far an iceberg may wander about its patch of open water: the widest that fits

// ── the ship ──
const SHIP_SPEED = 0.45              // world units a second: a lap of her 75 unit loop takes about 2 min 50 s
const SHIP_HALF = 2.4                // how far fore and aft of her middle the water is read, for her pitch
const SHIP_BEAM = 0.6                // and either side, for her roll
const SHIP_BOW = 3.2                 // her bow, from her middle
const SHIP_SAMPLES = 288             // points round the loop where the water is read

// ── the orca ──
const ORCA_SPEED = 2.0               // units a second along its lane
const ORCA_ROLL = 2.5                // seconds from one roll of its back through the surface to the next
const ORCA_FIN_UP = 0.6              // how far its fin stands out of the water at the top of a roll
const ORCA_FIN_DIP = 0.5             // how far the fin's tip goes under between rolls
const ORCA_DEEP = 0.9                // out of sight: the fin's tip this far under
const ORCA_LEAP = 1.25               // its middle this far above the water at the top of the leap
const ORCA_AIR = 1.35                // seconds in the air
const ORCA_AWAY = [2.5, 5]           // seconds under, between one length of the lane and the next
const ORCA_SINK = 1.8                // at the very start: seconds to slide under from how the world file poses it

// ── what only rocks: how far it rises and falls (units), rolls and pitches (degrees), and how long a rise takes (seconds) ──
const BOB = {
  fishing_boat: { heave: 0.035, roll: 3.2, pitch: 1.8, time: 3.1 },
  jetski:       { heave: 0.018, roll: 2.6, pitch: 1.6, time: 2.3 },
  iceberg:      { heave: 0.07, roll: 3.2, pitch: 2.6, time: 5.2, drift: true, turn: 24 },   // and sails out to open water and wanders there (`giveRoom`), turning this much
}
const EASE_IN = 4                    // seconds for the rocking to grow from nothing once the world opens

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _x = new THREE.Vector3()
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3()
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion()
const _m = new THREE.Matrix4(), _box = new THREE.Box3()
const X_AXIS = new THREE.Vector3(1, 0, 0), Z_AXIS = new THREE.Vector3(0, 0, 1)
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000 }

/** A point on a way (a list of unit directions, evenly spaced), `u` from 0 to 1 along it. A loop wraps; a lane stops at its ends. */
function onWay(way, u, loop, out) {
  const n = way.length, span = loop ? n : n - 1
  const f = (loop ? ((u % 1) + 1) % 1 : Math.min(1, Math.max(0, u))) * span
  const i = Math.min(span - (loop ? 0 : 1), Math.floor(f)), t = f - i
  const at = (k) => way[loop ? ((k % n) + n) % n : Math.min(n - 1, Math.max(0, k))]
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), t2 = t * t, t3 = t2 * t
  for (let k = 0; k < 3; k++) {
    out.setComponent(k, 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3))
  }
  return out.normalize()
}

/** Round off a list of numbers that goes round in a circle (the water's facets make corners; a hull would not feel them). */
function soften(list, reach, loop) {
  const n = list.length, out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let sum = 0, k = 0
    for (let j = -reach; j <= reach; j++) {
      const at = loop ? ((i + j) % n + n) % n : i + j
      if (at < 0 || at >= n) continue
      sum += list[at]; k++
    }
    out[i] = sum / k
  }
  return out
}

export class Afloat {
  /** @param {import('./Ripples.js').Ripples} [ripples]  where a bow wave or a splash is drawn */
  constructor(ripples = null) {
    this.ripples = ripples
    this.ready = false
    this.started = false
    this.time = 0                    // seconds since the world opened
    this.ship = null
    this.orca = null
    this.bobbers = []
    this.normal = new THREE.Vector3(0, 1, 0)     // which way the water faced at the last seaRadius(), in the planet's space
    this._sea = []
    this._ray = new THREE.Raycaster()
    this._ray.firstHitOnly = true
    this._ray.layers.enableAll()
    this._toModel = new THREE.Matrix4()
    this._modelQ = new THREE.Quaternion()
  }

  /**
   * Find the floating things in the world. `model` is the world (a child of `planet`, the group that turns);
   * `nameOf(object)` gives a name as the world file writes it.
   */
  read(model, planet, nameOf) {
    this.planet = planet
    planet.updateMatrixWorld(true)
    model.updateMatrix()
    this._toModel.copy(model.matrix).invert()
    this._modelQ.copy(model.quaternion).invert()
    this._sea.length = 0
    for (const top of model.children) if (nameOf(top) === 'planet:sea') top.traverse(o => { if (o.isMesh) this._sea.push(o) })
    if (!this._sea.length) return false
    for (const top of model.children) {
      const name = nameOf(top)
      if (!name.startsWith('sea:')) continue
      const item = name.slice(4).replace(/_\d+$/, '')
      const home = this._home(top)
      if (item === 'cruise_ship') this.ship = this._readShip(top, home)
      else if (item === 'orca') this.orca = this._readOrca(top, home)
      else if (BOB[item]) this.bobbers.push(this._readBobber(top, home, BOB[item], hash(name)))
    }
    if (this.ship) this._sail(0)                   // facing along her way before she is ever seen
    this.ready = true
    return true
  }

  /** The world has opened: from now on things move. */
  start() { this.started = true }

  /**
   * How far the water is from the planet's centre along a direction (a unit vector in the planet's own
   * space), or null where there is none. Leaves the way the water faces there in `normal`.
   */
  seaRadius(dir) {
    const planet = this.planet
    _d.copy(dir).transformDirection(planet.matrixWorld)
    _o.setFromMatrixPosition(planet.matrixWorld).addScaledVector(_d, 40)
    this._ray.set(_o, _d.negate())
    this._ray.far = 40
    let best = null
    for (const m of this._sea) {
      const hit = this._ray.intersectObject(m, false)[0]
      if (hit && (!best || hit.distance < best.distance)) best = hit
    }
    if (!best) return null
    if (best.face) {
      this.normal.copy(best.face.normal).transformDirection(best.object.matrixWorld)
        .applyQuaternion(planet.getWorldQuaternion(_q2).invert())
    } else this.normal.copy(dir)
    return planet.worldToLocal(_v.copy(best.point)).length()
  }

  /**
   * Where may the icebergs go? Each is given a patch of open water of its own near where it was put:
   * no island, no boat, no other iceberg's patch, clear of the liner's loop and the orca's lane, with
   * open water all the way out to it. It sails out there and wanders about in it. (They are drawn
   * hard against Arctic's shore, so there is no room where they lie.) Looking takes about half a
   * second in all, so it is done a sliver at a time: call this each frame, once the world's walls are
   * known, until `roomGiven`.
   * @param {(dir: THREE.Vector3, skip: THREE.Object3D[]) => boolean} seaFirst  is the sea the first thing
   *        under the sky along `dir` (the planet's own space), not counting anything in `skip`?
   * @param {number} [budget]  milliseconds it may take of this frame
   */
  giveRoom(seaFirst, budget = 2) {
    this._looking ||= this._lookForRoom(seaFirst)
    const until = performance.now() + budget
    do { if (this._looking.next().done) { this._looking = null; this.roomGiven = true; return } } while (performance.now() < until)
  }

  * _lookForRoom(seaFirst) {
    const bergs = this.bobbers.filter(b => b.how.drift)
    // how wide each is on the water
    const toPlanet = new THREE.Matrix4().copy(this.planet.matrixWorld).invert()
    for (const b of bergs) {
      if (b.half !== undefined) continue
      let wide = 0
      b.top.updateWorldMatrix(true, true)
      b.top.traverse(o => {
        if (!o.isMesh) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        const { min, max } = o.geometry.boundingBox
        for (let i = 0; i < 8; i++) {
          _v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld).applyMatrix4(toPlanet).sub(b.home.p)
          _v.addScaledVector(b.up, -_v.dot(b.up))
          wide = Math.max(wide, _v.length())
        }
      })
      b.half = wide * 0.8                            // (a box's corners reach further than the ice does)
    }
    const skip = bergs.map(o => o.top), spot = new THREE.Vector3(), probe = new THREE.Vector3()
    for (const b of bergs) {
      const R = b.home.p.length()
      const at = (from, dx, dz, out) => out.copy(from).addScaledVector(b.fwd, dx).addScaledVector(b.side, dz).normalize()
      /** Would it float free with its middle there? */
      const fits = (dir) => {
        if (!seaFirst(dir, skip) || !this.clearOfWays(dir, 1.3 + b.half)) return false
        _c.copy(dir).multiplyScalar(R)
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, r = b.half + 0.3
          if (!seaFirst(at(_c, Math.cos(a) * r, Math.sin(a) * r, _b), skip)) return false
        }
        return true
      }
      // every place it could sail to, and how far it could wander from each
      b.spots = []
      for (const reach of [1.4, 2.1, 2.8, 3.5]) {
        for (let i = 0; i < 12; i++) {
          yield
          const a = i / 12 * Math.PI * 2
          at(b.home.p, Math.cos(a) * reach, Math.sin(a) * reach, spot)
          if (!fits(spot)) continue
          // open water all the way out to it
          let way = true
          for (const f of [0.3, 0.55, 0.8]) way = way && seaFirst(at(b.home.p, Math.cos(a) * reach * f, Math.sin(a) * reach * f, _a), skip)
          if (!way) continue
          spot.multiplyScalar(R)
          const here = spot.clone()
          for (const d of ROAM) {
            let open = true
            for (let j = 0; j < 8 && open; j++) { yield; open = fits(at(here, Math.cos(j / 8 * Math.PI * 2) * d, Math.sin(j / 8 * Math.PI * 2) * d, probe)) }
            if (!open) break
            b.spots.push({ c: here, room: d, reach })
          }
        }
      }
    }
    yield
    this._sharePatches(bergs)
  }

  /** Every iceberg knows where it could go: now share the water out, so that as many as can sail, and none meets another. */
  _sharePatches(bergs) {
    for (const b of bergs) b.spots.push({ c: b.home.p, room: 0, reach: 0 })       // or it stays where it was drawn
    let best = null
    const pick = [], apart = (b, s, o, t) => (!s.room && !t.room) || s.c.distanceTo(t.c) >= s.room + t.room + b.half + o.half + 0.25
    const choose = (i, score) => {
      if (i === bergs.length) { if (!best || score > best.score) best = { score, pick: pick.slice() }; return }
      for (const s of bergs[i].spots) {
        let ok = true
        for (let j = 0; j < i && ok; j++) ok = apart(bergs[i], s, bergs[j], pick[j])
        if (!ok) continue
        pick[i] = s
        choose(i + 1, score + (s.room ? 10 + s.room - s.reach * 0.2 : 0))
      }
    }
    choose(0, 0)
    bergs.forEach((b, i) => {
      const s = best.pick[i]
      b.roam = s.room ? { c: s.c, room: s.room, from: this.time } : null
      b.spots = null
      if (import.meta.env.DEV) console.debug(`[sea] an iceberg ${b.half.toFixed(2)} across ` + (s.room ? `sails ${s.reach} out and wanders ${s.room}` : 'has no open water near it, and only rocks'))
    })
  }

  /** Is this direction at least `room` units from the ship's loop and the orca's lane? (For anything set adrift.) */
  clearOfWays(dir, room) {
    const least = Math.cos(room / 11.5)
    for (const way of [CRUISE_ROUTE, ORCA_LANE]) {
      for (const p of way) if (dir.x * p[0] + dir.y * p[1] + dir.z * p[2] > least) return false
    }
    return true
  }

  /** @param {number} dt  @param {boolean} calm  reduced motion: nothing rocks and the orca does not leap */
  update(dt, calm = false) {
    if (!this.ready || !this.started) return
    this.time += dt
    const k = calm ? 0 : smooth(this.time / EASE_IN)
    for (const b of this.bobbers) this._bob(b, k)
    if (this.ship) {
      const s = this.ship
      s.s += SHIP_SPEED * dt * smooth(this.time / EASE_IN)
      this._sail(k)
      // a ring off her bow every so often
      if (this.ripples && (s.wave -= dt) <= 0 && this.time > EASE_IN) {
        s.wave = 1.15
        this._ring(_a.copy(s.at).addScaledVector(s.fwd, SHIP_BOW / s.r).normalize(), 2.6, 2.6, 0.55)
      }
    }
    if (this.orca) this._swim(this.orca, dt, calm)
  }

  // ── reading ──────────────────────────────────────────────────────────────────────────────────

  /** Where a thing is in the planet's own space, as the world file has it. */
  _home(top) {
    top.updateWorldMatrix(true, false)
    _m.copy(this.planet.matrixWorld).invert().multiply(top.matrixWorld)
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    _m.decompose(p, q, s)
    return { p, q, scale: s.x }
  }

  /** Put a thing at a place and a turn given in the planet's own space. */
  _set(top, p, q) {
    top.position.copy(p).applyMatrix4(this._toModel)
    top.quaternion.copy(this._modelQ).multiply(q)
  }

  _readBobber(top, home, how, seed) {
    const up = home.p.clone().normalize()
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(home.q)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    return { top, home, how, up, fwd, side: new THREE.Vector3().crossVectors(up, fwd), seed: seed * 40 }
  }

  _readShip(top, home) {
    const K = SHIP_SAMPLES
    const h = new Float32Array(K), pitch = new Float32Array(K), roll = new Float32Array(K)
    let length = 0
    for (let k = 0; k < K; k++) {
      const u = k / K
      onWay(CRUISE_ROUTE, u, true, _c)
      _t.subVectors(onWay(CRUISE_ROUTE, u + 0.25 / K, true, _a), onWay(CRUISE_ROUTE, u - 0.25 / K, true, _b))
      _t.addScaledVector(_c, -_t.dot(_c)).normalize()
      _x.crossVectors(_c, _t)
      const rc = this.seaRadius(_c) ?? 11.5
      const read = (along, across) => this.seaRadius(_a.copy(_c).addScaledVector(_t, along / rc).addScaledVector(_x, across / rc).normalize()) ?? rc
      const rf = read(SHIP_HALF, 0), rb = read(-SHIP_HALF, 0), rx = read(0, SHIP_BEAM), rn = read(0, -SHIP_BEAM)
      h[k] = (rf + rb + 2 * rc) / 4
      pitch[k] = Math.atan2(rf - rb, SHIP_HALF * 2)
      roll[k] = Math.atan2(rx - rn, SHIP_BEAM * 2)
      length += Math.acos(Math.min(1, _c.dot(onWay(CRUISE_ROUTE, u + 1 / K, true, _a)))) * rc
    }
    // how high her middle rides above the water: as the world file has her
    const c0 = home.p.clone().normalize(), f0 = new THREE.Vector3(0, 0, 1).applyQuaternion(home.q)
    f0.addScaledVector(c0, -f0.dot(c0)).normalize()
    const r0 = this.seaRadius(c0) ?? home.p.length()
    const fore = this.seaRadius(_a.copy(c0).addScaledVector(f0, SHIP_HALF / r0).normalize()) ?? r0
    const aft = this.seaRadius(_a.copy(c0).addScaledVector(f0, -SHIP_HALF / r0).normalize()) ?? r0
    const ride = home.p.length() - (fore + aft + 2 * r0) / 4
    return {
      top, home, ride, length, s: 0, wave: 2,
      h: soften(soften(h, 5, true), 5, true), pitch: soften(soften(pitch, 6, true), 6, true), roll: soften(soften(roll, 6, true), 6, true),
      at: new THREE.Vector3(), fwd: new THREE.Vector3(), r: 12,
    }
  }

  _readOrca(top, home) {
    // its size, in its own axes (head along +Z, back along +Y), in the world's units
    const box = new THREE.Box3()
    top.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(top.matrixWorld).invert()
    top.traverse(o => {
      if (!o.isMesh) return
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      box.union(_box.copy(o.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld)))
    })
    const top0 = box.max.y * home.scale            // its fin's tip, above its middle
    const n = ORCA_LANE.length, r = new Float32Array(n)
    let length = 0
    for (let i = 0; i < n; i++) {
      _c.fromArray(ORCA_LANE[i])
      r[i] = this.seaRadius(_c) ?? 11.5
      if (i) length += Math.acos(Math.min(1, _c.dot(_a.fromArray(ORCA_LANE[i - 1])))) * r[i]
    }
    const up = home.p.clone().normalize()
    return {
      top, home, up, fin: top0, r: soften(r, 2, false), length,
      side: new THREE.Vector3(1, 0, 0).applyQuaternion(home.q),       // the axis it tips forward about, as it sits
      above: home.p.length() - (this.seaRadius(up) ?? home.p.length()),   // how far its middle sits above the water there
      state: 'home', t: 0, way: -1, s: 0, z: 0, pitch: 0, leapAt: 0, wet: true, rolled: false,
    }
  }

  // ── moving ───────────────────────────────────────────────────────────────────────────────────

  _bob(b, k) {
    const { how, home } = b, t = this.time + b.seed, w = 2 * Math.PI / how.time
    _p.copy(home.p).addScaledVector(b.up, how.heave * Math.sin(w * t) * k)
    _q.setFromAxisAngle(b.fwd, how.roll * RAD * Math.sin(w * t / 1.31 + 1.7) * k)
    _q.multiply(_q2.setFromAxisAngle(b.side, how.pitch * RAD * Math.sin(w * t / 0.83 + 0.6) * k))
    if (how.drift && b.roam) {
      // out to its own patch of open water over the first half minute, then a slow wander about in it
      const { c, room, from } = b.roam
      const e = smooth((this.time - from) / 32) * Math.min(1, k * 4)
      _d.copy(c).addScaledVector(b.fwd, room * Math.sin(t / 4.7)).addScaledVector(b.side, room * 0.85 * Math.sin(t / 6.4 + 2))
      _d.sub(home.p).multiplyScalar(e).add(home.p).normalize()
      // the sea is round: down onto it there, upright
      _p.copy(_d).multiplyScalar(home.p.length() + how.heave * Math.sin(w * t) * k)
      _q.premultiply(_q2.setFromAxisAngle(b.up, how.turn * RAD * Math.sin(t / 8.3 + 1) * e))
      _q.premultiply(_q2.setFromUnitVectors(b.up, _d))
    }
    this._set(b.top, _p, _q.multiply(home.q))
  }

  /** The ship where she is along her loop. `k`: how much she rocks on top of following the water. */
  _sail(k) {
    const s = this.ship, K = SHIP_SAMPLES
    const u = (s.s / s.length) % 1, f = u * K, i = Math.floor(f) % K, j = (i + 1) % K, t = f - Math.floor(f)
    const mix = (list) => list[i] + (list[j] - list[i]) * t
    onWay(CRUISE_ROUTE, u, true, _c)
    _t.subVectors(onWay(CRUISE_ROUTE, u + 0.002, true, _a), onWay(CRUISE_ROUTE, u - 0.002, true, _b))
    _t.addScaledVector(_c, -_t.dot(_c)).normalize()
    _x.crossVectors(_c, _t)
    const w = this.time
    const r = mix(s.h) + s.ride + 0.02 * Math.sin(w * 1.3) * k
    _q.setFromRotationMatrix(_m.makeBasis(_x, _c, _t))          // her own axes: bow +Z, masts +Y
    _q.multiply(_q2.setFromAxisAngle(X_AXIS, -(mix(s.pitch) + 0.5 * RAD * Math.sin(w * 0.9) * k)))
    _q.multiply(_q2.setFromAxisAngle(Z_AXIS, mix(s.roll) + 0.9 * RAD * Math.sin(w * 0.7 + 1) * k))
    this._set(s.top, _p.copy(_c).multiplyScalar(r), _q)
    s.at.copy(_c); s.fwd.copy(_t); s.r = r
  }

  /** A ring on the water at a direction from the planet's centre. */
  _ring(dir, size, life, strength) {
    const r = this.seaRadius(dir)
    if (r === null) return
    this.ripples.spawn(_v.copy(dir).multiplyScalar(r), this.normal, size, life, strength)
  }

  _swim(o, dt, calm) {
    o.t += dt
    if (o.state === 'home') {
      // as the world file has it, half out of the water: it tips forward and slides under
      const e = smooth(o.t / ORCA_SINK), in2 = e * e
      _p.copy(o.home.p).addScaledVector(o.up, -(o.above + o.fin + ORCA_DEEP) * in2)
      _q.setFromAxisAngle(o.side, 0.8 * e).multiply(o.home.q)
      this._set(o.top, _p, _q)
      if (o.t > 0.25 && !o.rolled && this.ripples) { o.rolled = true; this._ring(o.up, 3.4, 2.2, 0.8) }
      if (o.t >= ORCA_SINK) this._under(o, 2)
      return
    }
    if (o.state === 'under') {
      if (o.t < o.wait) return
      // up at one end of the lane, heading for the other
      o.state = 'swim'; o.t = 0; o.s = 0; o.way = -o.way; o.pitch = 0; o.wet = true
      o.z = -(o.fin + ORCA_DEEP)
      o.leapAt = calm ? Infinity : o.length / ORCA_SPEED * (0.32 + 0.3 * Math.random())
      o.top.visible = true
    }
    // ── a length of the lane ──
    const whole = o.length / ORCA_SPEED, wind = 0.55
    const leap = o.t - o.leapAt                                  // seconds into the leap (it starts with the dive that winds it up)
    const cruise = -o.fin + (ORCA_FIN_UP - ORCA_FIN_DIP) / 2 + (calm ? 0 : (ORCA_FIN_UP + ORCA_FIN_DIP) / 2 * Math.sin(o.t * 2 * Math.PI / ORCA_ROLL - 1.2))
    const deep = -(o.fin + ORCA_DEEP), low = -(o.fin + 0.35)
    let z, fast = 1
    if (leap >= 0 && leap < wind + ORCA_AIR + wind) {
      if (leap < wind) z = cruise + (low - cruise) * smooth(leap / wind)
      else if (leap < wind + ORCA_AIR) {
        const tau = leap - wind, g = (ORCA_LEAP - low) / (ORCA_AIR * ORCA_AIR / 8)
        z = low + g * ORCA_AIR / 2 * tau - g * tau * tau / 2
        fast = 1.5
      } else z = low + (cruise - low) * smooth((leap - wind - ORCA_AIR) / wind)
    } else z = cruise
    // up from the deep at the start of the lane, down into it at the end
    z = deep + (z - deep) * smooth(o.t / 1.3) * smooth((whole - o.t) / 1.3)
    const rise = (z - o.z) / Math.max(dt, 1e-4)
    o.z = z
    o.s += ORCA_SPEED * fast * dt
    // its nose follows the way it is going, up or down
    const want = Math.max(-1.05, Math.min(1.05, Math.atan2(rise, ORCA_SPEED * fast)))
    o.pitch += (want - o.pitch) * (1 - Math.exp(-9 * dt))
    const u = Math.min(1, o.s / o.length), along = o.way > 0 ? u : 1 - u
    onWay(ORCA_LANE, along, false, _c)
    _t.subVectors(onWay(ORCA_LANE, along + 0.004, false, _a), onWay(ORCA_LANE, along - 0.004, false, _b)).multiplyScalar(o.way)
    _t.addScaledVector(_c, -_t.dot(_c)).normalize()
    _x.crossVectors(_c, _t)
    const f = along * (o.r.length - 1), i = Math.min(o.r.length - 2, Math.floor(f)), r = o.r[i] + (o.r[i + 1] - o.r[i]) * (f - i)
    _q.setFromRotationMatrix(_m.makeBasis(_x, _c, _t)).multiply(_q2.setFromAxisAngle(X_AXIS, -o.pitch))
    this._set(o.top, _p.copy(_c).multiplyScalar(r + z), _q)
    // the water answers: a splash as it leaves on a leap and as it comes down, a small ring each time its back rolls up
    if (this.ripples) {
      const out = z > -0.2
      if (out !== !o.wet) {
        o.wet = !out
        if (leap >= 0 && leap < wind + ORCA_AIR + wind) {
          this._ring(_c, out ? 3.2 : 4.4, out ? 1.8 : 2.6, 0.95)
          if (!out) this._ring(_a.copy(_c).addScaledVector(_t, 0.8 / r).normalize(), 2.4, 1.9, 0.7)
        }
      }
      const up = z > -o.fin + 0.25
      if (up && !o.rolled && !(leap >= 0 && leap < wind + ORCA_AIR)) this._ring(_c, 2.0, 1.7, 0.5)
      o.rolled = up
    }
    if (o.t >= whole || o.s >= o.length) this._under(o, ORCA_AWAY[0] + Math.random() * (ORCA_AWAY[1] - ORCA_AWAY[0]))
  }

  _under(o, wait) {
    o.state = 'under'; o.t = 0; o.wait = wait
    o.top.visible = false
    // well under, so nothing of it is felt by anyone walking over
    this._set(o.top, _p.copy(o.up).multiplyScalar(o.home.p.length() - 6), o.home.q)
  }
}
