// The Pirate Ship, alive: she rocks at her mooring, her sails fill and her flag flies.
//
// The ship is the sixth island and comes from the world file as `pirate:ship`, with her cloth as
// separate sheets (`pirate:sail_1`..., biggest first, and `pirate:flag`: scripts/world/ship.py put
// them up). This reads them once the world is in:
//   - her own frame is worked out from her shape (keel, beam, which end is the bow), so nothing here
//     depends on where she is moored or which way she lies;
//   - every `pirate:` object, and `rig` (a group for what the game builds on her deck: the cannon),
//     then rocks together about her waterline, a few degrees, slowly;
//   - the sails get Eric's photographs and the flag Malaysia's colours (scene/Cloth.js).
// He walks through the cloth (character/Footing.js knows `sail` and `flag`), and the deck he stands
// on is felt where it is each frame, so the rocking carries him.
import * as THREE from 'three'
import { blankCloth, clothMaterial, clothTime, clothWind, compassTexture, malaysiaFlagTexture } from './Cloth.js'

const RAD = Math.PI / 180
const ROLL = 1.5 * RAD, PITCH = 0.55 * RAD, HEAVE = 0.03     // how far she rocks at her mooring: side to side, bow to stern, up and down
// With him aboard she is a boat with someone on her: she rocks more and a little quicker, leans toward the
// side he stands on, and the water answers along her hull.
const ABOARD = { roll: 4.4 * RAD, pitch: 1.5 * RAD, heave: 0.055, quicker: 1.45, lean: 1.7 * RAD, settle: 1.6 }
const SAIL_GRID = [30, 22], FLAG_GRID = [26, 12]                // squares across and up each sheet
const BELLY = 0.07                                            // how far a sail bows out, as a share of its width
const EASE_IN = 5                                             // seconds from still to full motion once the world opens

// What is printed on each sail, biggest first. A file under public/, or 'compass' for the inked rose.
export const SAIL_PRINTS = ['pirate/sail-paraglide.webp', 'compass', 'pirate/sail-fishing.webp']

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _v = new THREE.Vector3()
const _ray = new THREE.Raycaster()

export class PirateShip {
  constructor() {
    this.ready = false
    this.started = false
    this.rig = new THREE.Group()         // +X across her (starboard), +Y up, +Z toward her bow; its origin at her middle, on the waterline
    this.rig.name = 'pirate-rig'
    this.time = 0
    this._k = 0
    this._tops = []
    this._meshes = []
    this._toModel = new THREE.Matrix4()
    this._modelQ = new THREE.Quaternion()
    this.centre = new THREE.Vector3()    // all in the planet's own space
    this.up = new THREE.Vector3(0, 1, 0)
    this.keel = new THREE.Vector3(0, 0, 1)
    this.across = new THREE.Vector3(1, 0, 0)
    this.half = { length: 1, beam: 1 }
    this._home = new THREE.Quaternion()
    this._aboard = 0; this._swing = 0; this._lean = 0
    this._rollWas = 0; this._rollGoing = 0; this._pitchWas = 0; this._pitchGoing = 0; this._lap = 1
    /** @type {((at: THREE.Vector3, size: number, life: number, strength: number) => void)|null} */
    this.onWash = null
    this._pictures = new Map()
    // the photographs are asked for at once, so they are here long before the world is
    this.pictures = Promise.all(SAIL_PRINTS.filter(f => f !== 'compass').map(file => new Promise(done => {
      new THREE.TextureLoader().load(import.meta.env.BASE_URL + file, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
        this._pictures.set(file, t); done()
      }, undefined, () => done())
    })))
  }

  /**
   * @param {THREE.Object3D} model   the world
   * @param {THREE.Object3D} planet  what it hangs from
   * @param {(o: THREE.Object3D) => string} nameOf
   * @param {(dir: THREE.Vector3) => number|null} seaRadius  how far the water is from the centre along a direction
   */
  read(model, planet, nameOf, seaRadius) {
    this.planet = planet
    planet.updateMatrixWorld(true)
    model.updateMatrix()
    this._toModel.copy(model.matrix).invert()
    this._modelQ.copy(model.quaternion).invert()
    const toPlanet = new THREE.Matrix4().copy(planet.matrixWorld).invert()
    let hull = null
    const sails = []
    for (const top of model.children) {
      const name = nameOf(top)
      if (!name.startsWith('pirate:')) continue
      top.updateWorldMatrix(true, true)
      _m.copy(toPlanet).multiply(top.matrixWorld)
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
      _m.decompose(p, q, s)
      this._tops.push({ top, p, q })
      if (name === 'pirate:ship') hull = top
      else if (/^pirate:sail_\d+$/.test(name)) sails.push([+name.split('_')[1], top])
      else if (name === 'pirate:flag') this.flag = top
    }
    if (!hull) return false

    // her frame, from her shape: the keel is the way she is longest, the bow is her narrow end
    const pts = []
    hull.traverse(o => {
      if (!o.isMesh) return
      this._meshes.push(o)
      const pos = o.geometry.attributes.position
      _m.copy(toPlanet).multiply(o.matrixWorld)
      for (let i = 0; i < pos.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(_m))
    })
    const mid = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length)
    const up = this.up.copy(mid).normalize()
    const e1 = new THREE.Vector3().crossVectors(up, Math.abs(up.y) > 0.9 ? _v.set(1, 0, 0) : _v.set(0, 1, 0)).normalize()
    const e2 = new THREE.Vector3().crossVectors(up, e1)
    let xx = 0, xy = 0, yy = 0
    const flat = pts.map(p => { _v.subVectors(p, mid); const a = _v.dot(e1), b = _v.dot(e2); xx += a * a; xy += a * b; yy += b * b; return [a, b] })
    const turn = 0.5 * Math.atan2(2 * xy, xx - yy)             // the long axis of that spread
    const keel = this.keel.copy(e1).multiplyScalar(Math.cos(turn)).addScaledVector(e2, Math.sin(turn)).normalize()
    let across = this.across.crossVectors(up, keel).normalize()
    const along = flat.map(([a, b]) => a * Math.cos(turn) + b * Math.sin(turn)), beam = flat.map(([a, b]) => -a * Math.sin(turn) + b * Math.cos(turn))
    const lo = Math.min(...along), hi = Math.max(...along), span = hi - lo
    const width = (pick) => { let a = Infinity, b = -Infinity; along.forEach((s, i) => { if (pick(s)) { a = Math.min(a, beam[i]); b = Math.max(b, beam[i]) } }); return b - a }
    if (width(s => s < lo + span * 0.15) < width(s => s > hi - span * 0.15)) keel.negate()
    across = this.across.crossVectors(up, keel).normalize()
    // her middle: halfway along and across, at the water
    const bLo = Math.min(...beam), bHi = Math.max(...beam)
    this.half.length = span / 2
    this.half.beam = (bHi - bLo) / 2
    const long = new THREE.Vector3().copy(e1).multiplyScalar(Math.cos(turn)).addScaledVector(e2, Math.sin(turn))
    const wide = new THREE.Vector3().copy(e1).multiplyScalar(-Math.sin(turn)).addScaledVector(e2, Math.cos(turn))
    const c = this.centre.copy(mid).addScaledVector(long, (lo + hi) / 2).addScaledVector(wide, (bLo + bHi) / 2)
    const dir = c.clone().normalize()
    const water = seaRadius?.(dir)
    let low = Infinity
    for (const p of pts) low = Math.min(low, p.dot(up))
    c.copy(dir).multiplyScalar(water ?? (low + 0.9))
    this.up.copy(dir)
    this.keel.addScaledVector(dir, -this.keel.dot(dir)).normalize()
    this.across.crossVectors(this.up, this.keel).normalize()
    this._home.setFromRotationMatrix(_m.makeBasis(this.across, this.up, this.keel))
    this.rig.position.copy(c)
    this.rig.quaternion.copy(this._home)
    planet.add(this.rig)
    this.rig.updateMatrixWorld(true)

    // the cloth: each sheet is laid again as an even grid between its four corners, with the picture's
    // coordinates on it (the world file is thinned on its way out, and keeps neither)
    sails.sort((a, b) => a[0] - b[0])
    const casts = this._meshes[0]?.castShadow ?? false
    const dress = (mesh, material) => {
      mesh.material = material
      mesh.castShadow = casts; mesh.receiveShadow = false
      mesh.frustumCulled = false                                 // it moves in the wind, past its own box
      mesh.raycast = () => {}                                    // cloth: never ground, never in the way
    }
    this.sails = sails.map(([, top], i) => {
      const mesh = this._firstMesh(top)
      if (!mesh) return null
      const sheet = this._sheet(mesh, toPlanet, 'sail', SAIL_GRID, BELLY)
      const print = SAIL_PRINTS[i] ?? 'compass'
      const map = print === 'compass' ? compassTexture(sheet.wide / sheet.tall) : (this._pictures.get(print) ?? blankCloth())
      dress(mesh, clothMaterial({ map, kind: 'sail', amp: sheet.wide * 0.028, seed: i * 2.3 + 0.7, ink: print === 'compass' ? 1 : 0.95, panels: Math.max(3, Math.round(sheet.wide / sheet.tall * 3.2)) }))
      return { mesh, print, at: sheet.at }
    }).filter(Boolean)
    // a picture that was not here yet takes its place when it comes
    this.pictures.then(() => { for (const s of this.sails) { const t = this._pictures.get(s.print); if (t && s.mesh.material.map !== t) s.mesh.material.map = t } })
    if (this.flag) {
      const mesh = this.flagMesh = this._firstMesh(this.flag)
      if (mesh) {
        const sheet = this._sheet(mesh, toPlanet, 'flag', FLAG_GRID, 0, this.sails[0]?.at)
        dress(mesh, clothMaterial({ map: malaysiaFlagTexture(), kind: 'flag', amp: sheet.wide * 0.075, seed: 1.1 }))
      }
    }
    this.ready = true
    return true
  }

  /**
   * Lay a sheet again: find its four corners, then stretch an even grid between them with u across
   * and v up, in the mesh's own space. A sail bows toward the bow and reads the right way round from
   * there; a flag's u runs from the mast outward (`mast`: a point on the mast's line, in the planet's space).
   * @returns {{ wide: number, tall: number, at: THREE.Vector3 }}  its size in its own units, and its middle in the planet's space
   */
  _sheet(mesh, toPlanet, kind, [nu, nv], belly, mast) {
    const M = new THREE.Matrix4().copy(toPlanet).multiply(mesh.matrixWorld), inv = new THREE.Matrix4().copy(M).invert()
    const pos = mesh.geometry.attributes.position, nor = mesh.geometry.attributes.normal
    const pts = [], n = new THREE.Vector3(), at = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(M))
      at.add(pts[i])
      _v.fromBufferAttribute(nor, i).transformDirection(M)
      n.add(n.dot(_v) < 0 ? _v.negate() : _v)                    // whichever way each faces, they add up along the sheet's own facing
    }
    at.multiplyScalar(1 / pts.length)
    n.normalize()
    const v = new THREE.Vector3().copy(this.up).addScaledVector(n, -this.up.dot(n)).normalize()
    let u = new THREE.Vector3().crossVectors(v, n)
    if (kind === 'sail') { if (n.dot(this.keel) < 0) { n.negate(); u.negate() } }
    else if (mast) {
      // the hoist is the end nearer the mast
      let lo = Infinity, hi = -Infinity
      for (const p of pts) { const a = p.dot(u); lo = Math.min(lo, a); hi = Math.max(hi, a) }
      const m = mast.dot(u)
      if (Math.abs(hi - m) < Math.abs(lo - m)) { n.negate(); u.negate() }
    }
    // the corners: the points furthest out each diagonal way
    let aLo = Infinity, aHi = -Infinity, bLo = Infinity, bHi = -Infinity
    for (const p of pts) { const a = p.dot(u), b = p.dot(v); aLo = Math.min(aLo, a); aHi = Math.max(aHi, a); bLo = Math.min(bLo, b); bHi = Math.max(bHi, b) }
    const corner = (su, sv) => {
      let best = null, top = -Infinity
      for (const p of pts) { const k = su * (p.dot(u) - aLo) / (aHi - aLo) + sv * (p.dot(v) - bLo) / (bHi - bLo); if (k > top) { top = k; best = p } }
      return best
    }
    const tl = corner(-1, 1), bl = corner(-1, -1)
    let tr = corner(1, 1), br = corner(1, -1)
    if (kind === 'flag') {
      // the Jalur Gemilang is twice as long as it is tall: keep the hoist, and run the fly out to suit
      const tall = tl.distanceTo(bl)
      tr = tl.clone().addScaledVector(u, tall * 2); br = bl.clone().addScaledVector(u, tall * 2)
    }
    const wide = tl.distanceTo(tr), P = [], UV = [], I = []
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const a = i / nu, b = j / nv
        _p.copy(bl).multiplyScalar((1 - a) * (1 - b)).addScaledVector(br, a * (1 - b)).addScaledVector(tl, (1 - a) * b).addScaledVector(tr, a * b)
        // held along the yard at its top; fullest a little below the middle
        if (belly) _p.addScaledVector(n, Math.sin(Math.PI * a) * Math.pow(Math.sin(Math.PI * Math.pow(1 - b, 0.75)), 0.9) * belly * wide)
        _p.applyMatrix4(inv)
        P.push(_p.x, _p.y, _p.z); UV.push(a, b)
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i
      I.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1)   // facing the way `n` points
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2))
    g.setIndex(I)
    g.computeVertexNormals()
    mesh.geometry.dispose()
    mesh.geometry = g
    const scale = _v.setFromMatrixScale(M).x
    return { wide: wide / scale, tall: tl.distanceTo(bl) / scale, at }
  }

  _firstMesh(top) {
    let found = null
    top.traverse(o => { if (!found && o.isMesh) found = o })
    return found
  }

  /** The world has opened: from now on she rocks. */
  start() { this.started = true }

  /**
   * How high her deck (or whatever of her is uppermost) stands at a place, in the rig's own space:
   * `x` across from her middle, `z` toward the bow. Null where there is none of her.
   */
  deckAt(x, z) {
    this.rig.updateWorldMatrix(true, false)
    const from = _p.set(x, 30, z).applyMatrix4(this.rig.matrixWorld)
    const down = _v.set(0, -1, 0).transformDirection(this.rig.matrixWorld)
    _ray.set(from, down); _ray.far = 60
    let best = null
    for (const m of this._meshes) { const h = _ray.intersectObject(m, false)[0]; if (h && (!best || h.distance < best.distance)) best = h }
    return best ? 30 - best.distance : null
  }

  /**
   * A place for something to stand at her rail: at `z` (toward the bow from her middle), on the side
   * `sign`, with `room` of level deck inboard of the rail. In the rig's own space; null if there is none.
   */
  cannonSpot(z, sign, room) {
    // the deck in the middle of her, here
    const deck = this.deckAt(0, z) ?? this.deckAt(0.3 * sign, z)
    if (deck === null) return null
    // go outboard until the deck stops being the deck (the rail rises, or she ends)
    let edge = 0
    for (let x = 0.1; x < this.half.beam * 1.2; x += 0.05) {
      const h = this.deckAt(x * sign, z)
      if (h === null || Math.abs(h - deck) > 0.12) break
      edge = x
    }
    if (edge < room) return null
    return { x: (edge - room) * sign, y: deck, z, edge }
  }

  /**
   * The guns in her hull on one side (1: starboard): the face of each muzzle, in her own frame, bow first. They are part
   * of her one mesh, so they are found by their shape: what stands furthest out from her side, between the water and the deck.
   */
  gunPorts(sign = 1) {
    this.rig.updateWorldMatrix(true, false)
    const inv = new THREE.Matrix4().copy(this.rig.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), side = []
    let far = 0
    for (const mesh of this._meshes) {
      const pos = mesh.geometry.attributes.position
      mesh.updateWorldMatrix(true, false)
      m.copy(inv).multiply(mesh.matrixWorld)
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m)
        if (v.x * sign <= 0 || v.y < 0.3 || v.y > 1.3) continue
        side.push(v.clone())
        far = Math.max(far, v.x * sign)
      }
    }
    const faces = side.filter(p => p.x * sign > far - 0.08).sort((a, b) => b.z - a.z), ports = []
    let run = []
    const close = () => {
      if (run.length >= 6) {
        const c = run.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / run.length)
        ports.push({ x: Math.max(...run.map(p => p.x * sign)) * sign, y: c.y, z: c.z })
      }
      run = []
    }
    for (const p of faces) { if (run.length && run[run.length - 1].z - p.z > 0.4) close(); run.push(p) }
    close()
    return ports
  }

  /**
   * @param {number} dt
   * @param {boolean} calm               reduced motion: she lies still
   * @param {THREE.Vector3|null} rider   where he stands on her deck (the planet's own space), or null when he is not aboard
   */
  update(dt, calm = false, rider = null) {
    if (!this.ready) return
    this.time += dt
    clothTime.value = this.time
    clothWind.value = calm ? 0.12 : 1
    if (!this.started) return
    this._k = Math.min(1, this._k + dt / EASE_IN)
    const k = this._k * this._k * (3 - 2 * this._k) * (calm ? 0 : 1)
    // how much she has someone aboard, 0 to 1: it comes on as he steps on and dies away after he leaves
    this._aboard += ((rider ? 1 : 0) - this._aboard) * Math.min(1, dt / ABOARD.settle)
    const a = this._aboard
    this._swing += dt * (1 + (ABOARD.quicker - 1) * a)
    const t = this._swing
    // his weight: the side he stands on goes down a little, slowly, as a hull takes it
    let side = 0
    if (rider) side = Math.max(-1, Math.min(1, _v.subVectors(rider, this.centre).dot(this.across) / this.half.beam))
    this._lean += (side - this._lean) * Math.min(1, dt * 1.3)
    const sway = Math.sin(t * 0.62) * 0.8 + Math.sin(t * 1.03 + 1.2) * 0.2
    const nod = Math.sin(t * 0.47 + 2.1) * 0.75 + Math.sin(t * 0.81) * 0.25
    const roll = (sway * (ROLL + (ABOARD.roll - ROLL) * a) + this._lean * ABOARD.lean * a) * k     // (+: her +across side goes down)
    const pitch = nod * (PITCH + (ABOARD.pitch - PITCH) * a) * k
    const heave = Math.sin(t * 0.55 + 0.6) * (HEAVE + (ABOARD.heave - HEAVE) * a) * k
    if (a > 0.3 && k > 0.5) this._wash(dt, roll, pitch, a)
    // one turn for all of her, about her middle at the waterline
    _q.setFromAxisAngle(this.keel, -roll).multiply(_q2.setFromAxisAngle(this.across, pitch))
    for (const { top, p, q } of this._tops) {
      _p.subVectors(p, this.centre).applyQuaternion(_q).add(this.centre).addScaledVector(this.up, heave)
      top.position.copy(_p).applyMatrix4(this._toModel)
      top.quaternion.copy(this._modelQ).multiply(_q2.copy(_q).multiply(q))
    }
    this.rig.position.copy(this.centre).addScaledVector(this.up, heave)
    this.rig.quaternion.copy(_q).multiply(this._home)
  }

  /**
   * The water along her hull, with him aboard: each time a side comes down a row of rings opens along
   * it, her bow does the same when it dips, and between times the water laps at her here and there.
   * `onWash(at, size, life, strength)` is told where (the planet's own space, on the water); main.js draws the ring.
   */
  _wash(dt, roll, pitch, a) {
    if (!this.onWash) return
    const at = (x, z) => _p.copy(this.centre).addScaledVector(this.across, x).addScaledVector(this.keel, z)
    const { beam, length } = this.half
    // a side has just started back up: it was at its lowest
    const going = Math.sign(roll - this._rollWas)
    if (going && going !== this._rollGoing) {
      const down = -going                                    // the side that was going down until now
      if (this._rollGoing && Math.abs(roll) > 1.2 * RAD) {
        for (const z of [-0.42, -0.08, 0.26]) this.onWash(at(down * beam * 0.98, z * length + (Math.random() - 0.5) * 0.3), 1.5 + Math.random() * 0.5, 2.4, 0.5 * a)
      }
      this._rollGoing = going
    }
    this._rollWas = roll
    const dipping = Math.sign(pitch - this._pitchWas)
    if (dipping && dipping !== this._pitchGoing) {
      if (this._pitchGoing && Math.abs(pitch) > 0.5 * RAD) this.onWash(at(0, (pitch > 0 ? 1 : -1) * length * 0.8), 1.9, 2.6, 0.5 * a)
      this._pitchGoing = dipping
    }
    this._pitchWas = pitch
    if ((this._lap -= dt) <= 0) {
      this._lap = 0.9 + Math.random() * 1.1
      const s = Math.random() < 0.5 ? -1 : 1
      this.onWash(at(s * beam * (0.9 + Math.random() * 0.1), (Math.random() - 0.5) * length * 1.3), 0.8 + Math.random() * 0.5, 1.8, 0.32 * a)
    }
  }
}
