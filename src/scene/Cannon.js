// The Pirate Ship's gun: a bronze naval cannon on an oak truck carriage.
//
// It stands by the rail with its muzzle over the sea. Fired, it swings its muzzle up to the sky, the
// fuse at its vent sputters, and it goes off: a flash, a roll of smoke, the whole carriage thrown
// back on its trucks and rolling forward again. What leaves the muzzle is a firework shell
// (scene/Fireworks.js); this file only says when, from where and which way (`onFire`).
//
// Built by hand, in the world's units (Eric is 1.65 tall; the gun is 1.3 long and comes up to his
// waist). The barrel is one turned profile, breech to muzzle, the way a real one is drawn: cascabel,
// base ring, two reinforces with their rings, the chase, the swell of the muzzle. The group's origin
// is on the deck under the carriage; +Z is where the muzzle points at rest, +Y is up.
import * as THREE from 'three'
import { canvasTexture, grain, mat, reflection } from './propKit.js'

const LEN = 1.25                     // breech face to muzzle face
const TRUN = 0.42                    // the trunnions, this far along from the breech
const TRUN_H = 0.66                  // and this high above the deck
const REST = 5 * Math.PI / 180       // the muzzle's tilt as it stands
const AIMED = 52 * Math.PI / 180     // and when it is about to fire
const T_AIM = 0.9, T_FUSE = 0.55     // seconds to swing up, then for the fuse to burn
const T_HOLD = 2.6                   // how long it stays up after the shot before coming down (a show that goes on asks for longer)
const T_LOWER = 1.3
const READY = 1.5                    // after the shot, how soon it can be fired again

// the barrel's outline: [how far along from the breech face, radius]
const BARREL = [
  [-0.148, 0], [-0.143, 0.022], [-0.128, 0.044], [-0.108, 0.052], [-0.088, 0.046], [-0.074, 0.031], [-0.058, 0.03],   // the cascabel's knob and neck
  [-0.046, 0.07], [-0.03, 0.118], [-0.012, 0.152], [0, 0.163], [0.03, 0.163], [0.036, 0.151],                          // the breech swells to the base ring
  [0.05, 0.148], [0.36, 0.138], [0.364, 0.148], [0.392, 0.148], [0.398, 0.134],                                         // first reinforce and its ring
  [0.41, 0.132], [0.65, 0.121], [0.654, 0.13], [0.676, 0.13], [0.682, 0.117],                                           // second reinforce and its ring
  [0.7, 0.115], [1.06, 0.094], [1.066, 0.1], [1.082, 0.1], [1.088, 0.095],                                              // the chase, and the astragal before the muzzle
  [1.11, 0.099], [1.155, 0.121], [1.19, 0.13], [1.222, 0.128], [1.24, 0.118], [1.25, 0.106],                            // the muzzle's swell and lip
  [1.25, 0.074],
]

let _bronze = null, _end = null, _puff = null, _flash = null
/** Bronze that has been at sea: warm where hands and rope polish it, greener and duller in the hollows. */
function bronzeTexture() {
  if (_bronze) return _bronze
  return (_bronze = canvasTexture(128, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, h, 0, 0)       // v runs breech (bottom) to muzzle (top)
    g.addColorStop(0, '#b98a4c'); g.addColorStop(0.3, '#c2955a'); g.addColorStop(0.62, '#b08046'); g.addColorStop(1, '#c79c60')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    let seed = 5
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    // verdigris weeping round the barrel in soft bands, and a few darker runs along it
    for (let i = 0; i < 26; i++) {
      const y = rnd() * h, t = 6 + rnd() * 26
      const b = x.createLinearGradient(0, y - t, 0, y + t)
      const tone = rnd() < 0.55 ? '74, 122, 104' : '70, 46, 24'
      b.addColorStop(0, `rgba(${tone}, 0)`); b.addColorStop(0.5, `rgba(${tone}, ${0.07 + rnd() * 0.13})`); b.addColorStop(1, `rgba(${tone}, 0)`)
      x.fillStyle = b; x.fillRect(0, y - t, w, t * 2)
    }
    for (let i = 0; i < 900; i++) {
      x.fillStyle = rnd() < 0.5 ? `rgba(60, 40, 20, ${rnd() * 0.12})` : `rgba(255, 226, 170, ${rnd() * 0.1})`
      x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 5)
    }
  }))
}
/** The end of a log: rings, a pale heart, a few checks running out to the rim. For the faces of the trucks. */
function endGrainTexture() {
  if (_end) return _end
  return (_end = canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#a9743f'; x.fillRect(0, 0, w, h)
    let seed = 9
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let r = 124; r > 2; r -= 2.2 + rnd() * 3.4) {
      x.strokeStyle = `rgba(${70 + rnd() * 30}, ${40 + rnd() * 18}, 18, ${0.18 + rnd() * 0.32})`
      x.lineWidth = 0.8 + rnd() * 1.8
      x.beginPath(); x.ellipse(w / 2 + (rnd() - 0.5) * 2, h / 2 + (rnd() - 0.5) * 2, r, r * (0.97 + rnd() * 0.05), rnd(), 0, Math.PI * 2); x.stroke()
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2, r0 = 20 + rnd() * 50, r1 = 95 + rnd() * 30
      x.strokeStyle = `rgba(50, 28, 12, ${0.25 + rnd() * 0.3})`; x.lineWidth = 0.8 + rnd() * 1.4
      x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); x.lineTo(w / 2 + Math.cos(a + 0.04) * r1, h / 2 + Math.sin(a + 0.04) * r1); x.stroke()
    }
    const g = x.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 128)
    g.addColorStop(0, 'rgba(40, 20, 8, 0)'); g.addColorStop(1, 'rgba(40, 20, 8, 0.4)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
  }))
}
export function puffTexture() {
  if (_puff) return _puff
  return (_puff = canvasTexture(96, 96, (x, w, h) => {
    let seed = 3
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 9; i++) {
      const cx = w / 2 + (rnd() - 0.5) * 30, cy = h / 2 + (rnd() - 0.5) * 30, r = 18 + rnd() * 16
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g; x.fillRect(0, 0, w, h)
    }
  }))
}
export function flashTexture() {
  if (_flash) return _flash
  return (_flash = canvasTexture(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.2, 'rgba(255,226,150,0.9)'); g.addColorStop(0.5, 'rgba(255,150,50,0.35)'); g.addColorStop(1, 'rgba(255,90,20,0)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.translate(w / 2, h / 2)
    x.fillStyle = 'rgba(255,240,200,0.8)'
    for (let i = 0; i < 9; i++) {
      x.rotate(Math.PI * 2 / 9 + (i % 2) * 0.2)
      x.beginPath(); x.moveTo(0, -3); x.lineTo(40 + (i % 3) * 14, 0); x.lineTo(0, 3); x.fill()
    }
  }))
}

const ease = (t) => t * t * t * (t * (6 * t - 15) + 10)

export class Cannon {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'cannon'
    this.onFire = null               // (muzzle, dir): world-space point and unit vector, the moment it goes off
    this.onFuse = null               // the fuse is lit (for its sound)
    this._elev = REST
    this._t = -1                     // seconds since it was fired; below zero: at rest
    this._from = REST
    this._shot = false
    this._hold = T_HOLD              // how long it stays up after this shot
    this._kick = 0; this._kickV = 0  // the carriage's recoil along its own Z, and how fast
    this._time = 0

    const env = reflection()
    const bronze = new THREE.MeshStandardMaterial({ color: 0xffffff, map: bronzeTexture(), metalness: 1, roughness: 0.36, envMap: env, envMapIntensity: 1.25 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xe0b04e, metalness: 1, roughness: 0.24, envMap: env, envMapIntensity: 1.3 })
    const iron = new THREE.MeshStandardMaterial({ color: 0x30333a, metalness: 0.85, roughness: 0.46, envMap: env, envMapIntensity: 0.9 })
    const soot = mat(0x0c0a09, { rough: 1 })
    const woodMap = grain().clone(); woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping; woodMap.repeat.set(1.6, 1.6); woodMap.needsUpdate = true
    const oak = mat(0xa56c3a, { rough: 0.78, map: woodMap })
    const oakDark = mat(0x7d4f29, { rough: 0.85, map: woodMap })
    const endGrain = mat(0xffffff, { rough: 0.85, map: endGrainTexture() })
    const hemp = mat(0xcbb489, { rough: 1 })

    // everything that is thrown back by the shot: the carriage and the barrel on it
    const carriage = this.carriage = new THREE.Group()
    this.group.add(carriage)

    // ── the barrel, swinging on its trunnions ──
    const barrel = this.barrel = new THREE.Group()
    barrel.position.set(0, TRUN_H, 0)
    carriage.add(barrel)
    const turned = new THREE.LatheGeometry(BARREL.map(([y, r]) => new THREE.Vector2(r, y)), 48)
    turned.rotateX(Math.PI / 2).translate(0, 0, -TRUN)
    const tube = new THREE.Mesh(turned, bronze)
    // the bore: black with powder, a hand's length deep before it is lost in the dark
    const bore = new THREE.Mesh(new THREE.LatheGeometry([[0.074, 1.25], [0.07, 1.2], [0.066, 0.95], [0, 0.95]].map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateX(Math.PI / 2).translate(0, 0, -TRUN), soot)
    soot.side = THREE.DoubleSide
    const trunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.64, 24).rotateZ(Math.PI / 2), bronze)
    // the shoulder where each trunnion meets the barrel
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.03, 24).rotateZ(Math.PI / 2), bronze)
      rim.position.x = 0.13 * s
      barrel.add(rim)
    }
    // the dolphins: the two lifting handles on its back
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.0125, 10, 18, Math.PI).rotateY(Math.PI / 2), bronze)
      d.position.set(0.048 * s, 0.118, 0.03)
      d.rotation.z = -0.28 * s
      barrel.add(d)
    }
    // the vent, in its brass pan, and the fuse standing in it
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.016, 16), brass)
    pan.position.set(0, 0.156, 0.09 - TRUN)
    const fuseLine = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.004, 0.03, -0.006), new THREE.Vector3(-0.008, 0.055, -0.02), new THREE.Vector3(0.006, 0.075, -0.045)])
    const fuse = new THREE.Mesh(new THREE.TubeGeometry(fuseLine, 12, 0.005, 6), hemp)
    fuse.position.copy(pan.position).y += 0.006
    this._fuseTip = new THREE.Object3D()
    this._fuseTip.position.copy(fuse.position).add(new THREE.Vector3(0.006, 0.075, -0.045))
    // a boss on the first reinforce, where a founder's mark would go
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 12).scale(1, 0.32, 1.35), brass)
    boss.position.set(0, 0.143, 0.21 - TRUN)
    const bossRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0045, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 1.35), brass)
    bossRing.position.copy(boss.position).y -= 0.004
    barrel.add(tube, bore, trunnion, pan, fuse, boss, bossRing, this._fuseTip)
    this._muzzle = new THREE.Object3D()
    this._muzzle.position.set(0, 0, LEN - TRUN)
    barrel.add(this._muzzle)

    // ── the carriage ──
    // its two cheeks: thick oak, highest at the front where they carry the trunnions, stepping down to the rear
    const side = new THREE.Shape()
    const steps = [[0.28, 0.2], [0.28, 0.6], [0.24, 0.665], [-0.1, 0.665], [-0.13, 0.58], [-0.3, 0.58], [-0.33, 0.5], [-0.49, 0.5], [-0.52, 0.42], [-0.7, 0.42], [-0.72, 0.36], [-0.72, 0.2]]
    steps.forEach(([z, y], i) => (i ? side.lineTo(z, y) : side.moveTo(z, y)))
    // the underside is cut away in two arches over the axletrees
    side.lineTo(-0.6, 0.2); side.quadraticCurveTo(-0.52, 0.255, -0.44, 0.2)
    side.lineTo(0.02, 0.2); side.quadraticCurveTo(0.12, 0.265, 0.22, 0.2)
    side.closePath()
    const cheekGeo = new THREE.ExtrudeGeometry(side, { depth: 0.086, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 2, curveSegments: 8 })
    cheekGeo.rotateY(-Math.PI / 2)                    // the outline lay in XY: stand it along the gun
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, oak)
      cheek.position.x = s * 0.233 + 0.043          // the outline is extruded toward -X from here: centred on the cheek's line
      carriage.add(cheek)
      // the cap square: the iron strap that holds the trunnion down, bolted fore and aft of it
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 16, Math.PI).rotateY(Math.PI / 2), iron)
      cap.position.set(s * 0.233, TRUN_H, 0)
      cap.scale.x = 4.2
      carriage.add(cap)
      for (const z of [-0.088, 0.088]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.012, 0.056), iron)
        tail.position.set(s * 0.233, 0.672, z)
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 8), iron)
        bolt.position.set(s * 0.233, 0.684, z)
        carriage.add(tail, bolt)
      }
      // bolts through the cheek at each step, their heads standing proud
      for (const [z, y] of [[0.2, 0.3], [0.2, 0.52], [-0.2, 0.3], [-0.2, 0.5], [-0.42, 0.3], [-0.62, 0.3]]) {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-s * Math.PI / 2), iron)
        head.position.set(s * 0.285, y, z)
        carriage.add(head)
      }
      // a ring bolt for the tackle
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 18).rotateY(Math.PI / 2), iron)
      eye.position.set(s * 0.296, 0.375, -0.31)
      eye.rotation.x = 0.25
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6).rotateZ(Math.PI / 2), iron)
      shank.position.set(s * 0.288, 0.405, -0.31)
      carriage.add(eye, shank)
    }
    // the transoms that tie the cheeks together: a deep one under the muzzle end, a low one at the tail
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.085), oakDark)
    front.position.set(0, 0.37, 0.215)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.1), oakDark)
    tail.position.set(0, 0.275, -0.655)
    carriage.add(front, tail)
    // the axletrees: square timber under the cheeks, turned round at each end for a truck
    this._wheels = []
    for (const [z, r] of [[0.12, 0.175], [-0.52, 0.145]]) {
      const tree = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.085, 0.1), oakDark)
      tree.position.set(0, r + 0.012, z)
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.86, 16).rotateZ(Math.PI / 2), oakDark)
      arm.position.set(0, r, z)
      carriage.add(tree, arm)
      for (const s of [-1, 1]) {
        const wheel = this._truck(r, oak, endGrain, iron)
        wheel.position.set(s * 0.36, r, z)
        if (s < 0) wheel.rotation.y = Math.PI
        wheel.userData.r = r
        carriage.add(wheel)
        this._wheels.push(wheel)
      }
    }
    carriage.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })

    // ── beside it on the deck: shot in a ring of rope, and the tackle coiled down ──
    const extras = new THREE.Group()
    const ballGeo = new THREE.SphereGeometry(0.07, 20, 14)
    for (const [x, y, z] of [[-0.075, 0.07, -0.043], [0.075, 0.07, -0.043], [0, 0.07, 0.087], [0, 0.185, 0.01]]) {
      const ball = new THREE.Mesh(ballGeo, iron)
      ball.position.set(x, y, z)
      extras.add(ball)
    }
    const garland = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 28).rotateX(Math.PI / 2), hemp)
    garland.position.y = 0.022
    extras.add(garland)
    extras.position.set(-0.62, 0, -0.42)
    const coil = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(0.15 - i * 0.012, 0.02, 8, 30).rotateX(Math.PI / 2), hemp)
      turn.position.set((i % 2) * 0.008, 0.02 + i * 0.036, (i % 2) * -0.006)
      coil.add(turn)
    }
    const end = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.13, 0.095, 0), new THREE.Vector3(0.2, 0.06, 0.05), new THREE.Vector3(0.26, 0.02, 0.03), new THREE.Vector3(0.33, 0.02, -0.04)]), 14, 0.02, 8), hemp)
    coil.add(end)
    coil.position.set(0.66, 0, -0.5)
    this.group.add(extras, coil)
    for (const g of [extras, coil]) g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })

    // ── light and smoke ──
    this._flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    this._flash.position.set(0, 0, LEN - TRUN + 0.16)
    this._flash.scale.setScalar(0.01)
    this._flash.renderOrder = 6
    barrel.add(this._flash)
    this._spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    this._spark.scale.setScalar(0.12)
    this._spark.renderOrder = 6
    this._fuseTip.add(this._spark)
    this._smoke = []
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: 0xe9e4dc, transparent: true, opacity: 0, depthWrite: false }))
      s.visible = false
      s.renderOrder = 5
      s.userData = { v: new THREE.Vector3(), age: 0, life: 1, grow: 1 }
      this.group.add(s)
      this._smoke.push(s)
    }
    this.group.traverse(o => { if (o.isSprite) o.raycast = () => {} })
    this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); this._q = new THREE.Quaternion()
    this._pose()
  }

  /** One truck: a slab of oak cut across the grain, an iron tyre shrunk onto it, its hub and linch pin. */
  _truck(r, oak, endGrain, iron) {
    const g = new THREE.Group()
    const w = 0.08
    // the rim is turned with a small chamfer each side, so its edge catches the light
    const rim = new THREE.Mesh(new THREE.LatheGeometry([[r - 0.012, -w / 2], [r, -w / 2 + 0.012], [r, w / 2 - 0.012], [r - 0.012, w / 2]].map(([x, y]) => new THREE.Vector2(x, y)), 32).rotateZ(Math.PI / 2), oak)
    const face = new THREE.CircleGeometry(r - 0.012, 32)
    const outer = new THREE.Mesh(face, endGrain); outer.rotation.y = Math.PI / 2; outer.position.x = w / 2
    const inner = new THREE.Mesh(face, endGrain); inner.rotation.y = -Math.PI / 2; inner.position.x = -w / 2
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, w * 0.46, 32, 1, true).rotateZ(Math.PI / 2), iron)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.03, 20).rotateZ(-Math.PI / 2), iron)
    hub.position.x = w / 2 + 0.014
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 16).rotateZ(Math.PI / 2), oak)
    cap.position.x = w / 2 + 0.04
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 6), iron)
    pin.position.x = w / 2 + 0.05
    g.add(rim, outer, inner, tyre, hub, cap, pin)
    // four bolts through the slab, and the plate ring they hold
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.006, 6, 28).rotateY(Math.PI / 2), iron)
    ring.position.x = w / 2 + 0.002
    g.add(ring)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.6
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), iron)
      bolt.position.set(w / 2 + 0.003, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62)
      g.add(bolt)
    }
    return g
  }

  /** Is it ready to be fired? */
  get ready() { return this._t < 0 || (this._shot && this._t > T_AIM + T_FUSE + READY) }

  /** Fire it. False if it is still busy with the last shot. */
  fire() {
    if (!this.ready) return false
    // already up from the last shot: straight to the fuse
    const up = this._elev > AIMED - 0.02
    this._from = this._elev
    this._t = up ? T_AIM : 0
    this._shot = false
    this._fuseLit = false
    this._hold = T_HOLD
    return true
  }

  /** Stay up this long after the shot (a show that goes on, and may fire it again). */
  stayUp(seconds) { this._hold = Math.max(T_HOLD, seconds) }

  /** It goes off again where it stands, for a show that fires it more than once: the flash, the smoke, a shorter kick. */
  again(calm = false) { if (this._shot) this._puff(calm, 0.6) }

  /** Where its mouth is now, in the world. */
  mouth(out) {
    this.group.updateWorldMatrix(true, true)
    return this._muzzle.getWorldPosition(out)
  }

  /** Where shells leave it and which way, in the world, as it would stand fully aimed (for aiming the camera). */
  aim(outPoint, outDir) {
    const keep = this.barrel.rotation.x
    this.barrel.rotation.x = -AIMED
    this.group.updateWorldMatrix(true, true)
    this._muzzle.getWorldPosition(outPoint)
    outDir.set(0, 0, 1).applyQuaternion(this._muzzle.getWorldQuaternion(this._q)).normalize()
    this.barrel.rotation.x = keep
    this.barrel.updateWorldMatrix(false, true)
  }

  update(dt, calm = false) {
    this._time += dt
    if (this._t >= 0) {
      this._t += dt
      const t = this._t
      if (t < T_AIM) this._elev = this._from + (AIMED - this._from) * ease(t / T_AIM)
      else if (t < T_AIM + T_FUSE) {
        this._elev = AIMED
        if (!this._fuseLit) { this._fuseLit = true; this.onFuse?.() }
      } else if (!this._shot) {
        this._shot = true
        this._elev = AIMED
        this._bang(calm)
      } else if (t > T_AIM + T_FUSE + this._hold) {
        const k = (t - T_AIM - T_FUSE - this._hold) / T_LOWER
        this._elev = AIMED + (REST - AIMED) * ease(Math.min(1, k))
        if (k >= 1) this._t = -1
      }
    }
    // the recoil: thrown back, hauled forward again by the weight of the gun on the sloping deck of a spring
    if (this._kick !== 0 || this._kickV !== 0) {
      this._kickV += (-70 * this._kick - 9 * this._kickV) * dt
      this._kick += this._kickV * dt
      if (Math.abs(this._kick) < 0.0005 && Math.abs(this._kickV) < 0.005) { this._kick = 0; this._kickV = 0 }
    }
    const fusing = this._t >= T_AIM && !this._shot
    this._spark.material.opacity = fusing ? 0.65 + 0.35 * Math.sin(this._time * 61) * Math.sin(this._time * 37) : 0
    if (fusing) { this._spark.material.rotation = this._time * 9; this._spark.scale.setScalar(0.1 + 0.05 * Math.abs(Math.sin(this._time * 43))) }
    const fl = this._flash.material
    if (fl.opacity > 0) { fl.opacity = Math.max(0, fl.opacity - dt * 7); this._flash.scale.setScalar(this._flash.scale.x + dt * 3.5) }
    for (const s of this._smoke) {
      if (!s.visible) continue
      const u = s.userData
      u.age += dt
      if (u.age >= u.life) { s.visible = false; continue }
      const a = u.age / u.life
      u.v.multiplyScalar(Math.exp(-2.6 * dt)); u.v.y += 0.35 * dt
      s.position.addScaledVector(u.v, dt)
      s.scale.setScalar(u.grow * (0.35 + a * 1.25))
      s.material.opacity = 0.5 * (1 - a) * (1 - a) * Math.min(1, a * 12)
      s.material.rotation += dt * 0.3
    }
    this._pose()
  }

  _pose() {
    this.barrel.rotation.x = -(this._elev + Math.max(0, -this._kickV) * 0.012)
    this.carriage.position.z = this._kick
    for (const w of this._wheels) w.rotation.x = this._kick / w.userData.r
  }

  _bang(calm) {
    this.group.updateWorldMatrix(true, true)
    const at = this._muzzle.getWorldPosition(this._v)
    const dir = this._d.set(0, 0, 1).applyQuaternion(this._muzzle.getWorldQuaternion(this._q)).normalize()
    this.onFire?.(at, dir)
    this._puff(calm, 1)
  }

  /** What a shot looks like: the carriage thrown back, the flash, the smoke. `k`: how hard. */
  _puff(calm, k) {
    this.group.updateWorldMatrix(true, true)
    const at = this._muzzle.getWorldPosition(this._v)
    const dir = this._d.set(0, 0, 1).applyQuaternion(this._muzzle.getWorldQuaternion(this._q)).normalize()
    this._kickV = calm ? 0 : -2.4 * k
    this._flash.material.opacity = 1
    this._flash.material.rotation = Math.random() * 6
    this._flash.scale.setScalar(0.5)
    // smoke: rolled out of the muzzle along the shot, and a wisp from the vent
    const mouth = this.group.worldToLocal(at.clone())
    const way = dir.clone().transformDirection(this.group.matrixWorld.clone().invert())
    this._smoke.forEach((s, i) => {
      const u = s.userData
      s.visible = true
      u.age = 0; u.life = 1.3 + Math.random() * 1.1; u.grow = 0.5 + Math.random() * 0.5
      if (i < 8) {
        s.position.copy(mouth).addScaledVector(way, 0.08 + i * 0.03)
        u.v.copy(way).multiplyScalar(1.2 + Math.random() * 2.6).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9))
      } else {
        this.group.worldToLocal(this._fuseTip.getWorldPosition(s.position))
        u.v.set((Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4)
        u.grow *= 0.45
      }
      s.material.opacity = 0
    })
  }
}
