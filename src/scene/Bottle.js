// A message in a bottle, adrift.
//
// Sea-green glass with a cork in it and a rolled note inside, tied with red thread. It lies on its
// side in the water the way an empty bottle does, neck a little up, rocking and slowly turning, and
// now and then the light catches it: that glint is the only thing that gives it away from a distance.
// There is one at most, it is not always there, and it is never in the same place twice (main.js
// decides when and where).
//
// The group's origin is on the waterline and its +Y points up out of the water. Lives in the planet's
// own space: add `bottle.group` to the planet group.
import * as THREE from 'three'
import { canvasTexture, mat, reflection } from './propKit.js'

const LENGTH = 0.5                   // cork to base, in the world's units (a big bottle: it has to be seen from a few steps off)
const LIE = 68 * Math.PI / 180       // how far it leans over from standing
const RISE = 1.4                     // seconds to bob up when it is set adrift, and to slip under when it is taken

let _glint = null
/** A four-pointed star of light, soft at the middle. */
function glintTexture() {
  if (_glint) return _glint
  return (_glint = canvasTexture(96, 96, (x, w, h) => {
    const cx = w / 2, cy = h / 2
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, w * 0.22)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
    x.fillStyle = 'rgba(255,255,255,0.95)'
    for (const turn of [0, Math.PI / 2]) {
      x.save(); x.translate(cx, cy); x.rotate(turn)
      x.beginPath(); x.moveTo(-w * 0.48, 0); x.quadraticCurveTo(0, -h * 0.035, w * 0.48, 0); x.quadraticCurveTo(0, h * 0.035, -w * 0.48, 0); x.fill()
      x.restore()
    }
  }))
}

let _cork = null
/** Cork: warm tan, flecked with its darker grain and a few pale pits. */
function corkTexture() {
  if (_cork) return _cork
  return (_cork = canvasTexture(64, 64, (x, w, h) => {
    x.fillStyle = '#b08a5a'; x.fillRect(0, 0, w, h)
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 150; i++) {
      x.fillStyle = rnd() < 0.7 ? `rgba(92, 58, 28, ${0.25 + rnd() * 0.4})` : `rgba(226, 196, 150, ${0.3 + rnd() * 0.4})`
      x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.2, 1 + rnd() * 1.4)
    }
  }))
}

/**
 * Sea glass. Thin and clear where you look straight through it, thick and green at its edges, which
 * is the whole look of a bottle: the stock material cannot do that, so its last line is given a
 * little more to say (how see-through it is follows the angle you see the wall at).
 */
function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({
    color: 0x49b592, roughness: 0.05, metalness: 0, transparent: true, opacity: 1, depthWrite: false,
    envMap: reflection(), envMapIntensity: 1.9, emissive: 0x0f4a3a, emissiveIntensity: 0.3,
  })
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.7);
      float shine = smoothstep(0.55, 1.0, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
      gl_FragColor.a = clamp(mix(0.16, 0.82, edge) + shine * 0.6, 0.0, 1.0) * opacity;`)
  }
  m.customProgramCacheKey = () => 'bottle-glass'
  return m
}

export class Bottle {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'bottle'
    this.group.visible = false
    this.out = false                 // adrift, and there to be read
    this._t = Math.random() * 10
    this._show = 0                   // 0 under the water, 1 afloat
    this._want = 0

    // everything is built standing on its base, then the body is laid over
    const body = this._body = new THREE.Group()
    const k = LENGTH / 0.5
    // the glass: base, belly, shoulder, neck, lip (radius, height)
    const shape = [[0, 0], [0.074, 0], [0.086, 0.012], [0.088, 0.03], [0.088, 0.225], [0.08, 0.262], [0.052, 0.31], [0.034, 0.345], [0.031, 0.43], [0.038, 0.44], [0.038, 0.462], [0.03, 0.466]]
      .map(([r, y]) => new THREE.Vector2(r * k, y * k))
    const glass = new THREE.Mesh(new THREE.LatheGeometry(shape, 44), glassMaterial())
    glass.renderOrder = 4
    // the inside of the far wall, drawn first and darker: it is what gives the glass its thickness
    const back = new THREE.Mesh(glass.geometry, new THREE.MeshStandardMaterial({
      color: 0x1c6b56, roughness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.BackSide,
    }))
    back.renderOrder = 2
    // the note: a sheet of cream paper rolled up, standing in the belly; you see the turns of it at each end
    const paperMat = mat(0xf6ecd2, { rough: 0.92, side: THREE.DoubleSide })
    const roll = new THREE.Group()
    for (const [r, tone] of [[0.047, 0xf6ecd2], [0.036, 0xeadcb8], [0.025, 0xdcc99c]]) {
      const turn = new THREE.Mesh(new THREE.CylinderGeometry(r * k, (r + 0.003) * k, 0.2 * k, 22, 1, true), tone === 0xf6ecd2 ? paperMat : mat(tone, { rough: 0.95, side: THREE.DoubleSide }))
      roll.add(turn)
    }
    // the loose edge of the sheet, lifted a little off the roll
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.0505 * k, 0.0535 * k, 0.2 * k, 8, 1, true, 0, 0.9), paperMat)
    roll.add(edge)
    roll.position.y = 0.135 * k
    // a turn of red thread round its middle, knotted, the two ends loose
    const threadMat = mat(0xb5332b, { rough: 0.7 })
    const thread = new THREE.Mesh(new THREE.TorusGeometry(0.0495 * k, 0.0055 * k, 8, 28), threadMat)
    thread.rotation.x = Math.PI / 2
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0095 * k, 10, 8), threadMat)
    knot.position.set(0.052 * k, 0, 0)
    thread.add(knot)
    for (const sgn of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.CylinderGeometry(0.0032 * k, 0.0032 * k, 0.03 * k, 6), threadMat)
      end.position.set(0.056 * k, 0.008 * k * sgn, 0.012 * k)
      end.rotation.set(0.9 * sgn, 0, -0.5)
      thread.add(end)
    }
    thread.position.y = 0.14 * k
    // the cork: pushed half in, its top proud of the lip and a little rounded
    const corkMat = mat(0xffffff, { rough: 0.95, map: corkTexture() })
    const cork = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.026, 0], [0.0325, 0.062], [0.031, 0.07], [0.024, 0.075], [0, 0.076]].map(([r, y]) => new THREE.Vector2(r * k, y * k)), 18), corkMat)
    cork.position.y = 0.422 * k
    body.add(back, roll, thread, cork, glass)
    // laid over, about the middle of its length, so that it turns and rocks about where it floats
    const lay = new THREE.Group()
    body.position.y = -LENGTH * 0.42
    lay.add(body)
    lay.rotation.z = LIE
    lay.position.y = 0.035 * k       // most of the belly under, the shoulder and neck dry
    this._lay = lay
    this.group.add(lay)

    this._glint = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glintTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }))
    this._glint.position.set(-0.08 * k, 0.16 * k, 0.02)
    this._glint.renderOrder = 5
    this.group.add(this._glint)

    this._mats = []
    this.group.traverse(o => {
      o.raycast = () => {}           // never ground, never in the way: he walks through it
      if (o.isMesh) this._mats.push(o.material)
    })
    this._opacity = this._mats.map(m => (m.transparent ? m.opacity : 1))
  }

  /** Set it adrift: `at` on the water and `normal` the way the water faces there, both in the planet's own space. */
  place(at, normal) {
    this.group.position.copy(at)
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize())
    this.group.rotateY(Math.random() * Math.PI * 2)
    this.group.visible = true
    this.out = true
    this._want = 1
  }

  /** Read, and gone: it slips under. */
  takeAway() {
    this.out = false
    this._want = 0
  }

  /** @param {number} dt  @param {boolean} calm  reduced motion: it floats still, and the glint only glows */
  update(dt, calm = false) {
    if (!this.group.visible) return
    this._t += dt
    this._show += Math.sign(this._want - this._show) * Math.min(Math.abs(this._want - this._show), dt / RISE)
    if (this._show <= 0 && !this._want) { this.group.visible = false; return }
    const e = this._show * this._show * (3 - 2 * this._show), t = this._t, k = calm ? 0 : 1
    const lay = this._lay
    lay.position.y = 0.035 - (1 - e) * 0.45 + 0.022 * Math.sin(t * 1.9) * k
    lay.rotation.z = LIE + 0.14 * Math.sin(t * 1.3 + 0.5) * k
    lay.rotation.x = 0.1 * Math.sin(t * 1.7) * k
    this.group.rotateY(0.12 * dt * k)
    this._mats.forEach((m, i) => { if (m.transparent) m.opacity = this._opacity[i] * e })
    // the light catches it: a quick flare every few seconds, at an angle of its own each time
    const beat = (t % 3.4) / 3.4, flare = calm ? 0.35 : Math.pow(Math.max(0, Math.sin(Math.min(1, beat / 0.22) * Math.PI)), 2)
    this._glint.material.opacity = flare * e
    this._glint.material.rotation = Math.floor(t / 3.4) * 0.9
    this._glint.scale.setScalar(0.3 + 0.5 * flare)
  }
}
