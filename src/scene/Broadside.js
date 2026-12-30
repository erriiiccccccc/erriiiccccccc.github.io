// The guns in the Pirate Ship's hull, going off.
//
// They are part of her one mesh and have always stood out of her side; since 30 Dec 2026 the big
// firework shows fire them (Eric: "alot of these fireworks seem to require more than one cannons").
// Nothing of the guns is built here, only what a shot looks like at each mouth: a flash, and smoke
// rolled out over the water. The shell itself is scene/Fireworks.js, and scene/PirateShip.js finds
// where the mouths are (`gunPorts`). `group` goes into her rig, so it all rocks with her.
import * as THREE from 'three'
import { flashTexture, puffTexture } from './Cannon.js'

const PUFFS = 5

export class Broadside {
  /**
   * @param {{x: number, y: number, z: number}[]} ports  the face of each muzzle, in the ship's own frame
   * @param {number} side  which way they point: 1 starboard (+X), -1 port
   */
  constructor(ports, side = 1) {
    this.group = new THREE.Group()
    this.group.name = 'broadside'
    this._out = new THREE.Vector3(side, 0, 0)
    this.guns = ports.map((p) => {
      const at = new THREE.Vector3(p.x, p.y, p.z)
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
      flash.position.copy(at).addScaledVector(this._out, 0.14)
      flash.renderOrder = 6
      flash.visible = false
      this.group.add(flash)
      const smoke = []
      for (let i = 0; i < PUFFS; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: 0xe9e4dc, transparent: true, opacity: 0, depthWrite: false }))
        s.visible = false
        s.renderOrder = 5
        s.userData = { v: new THREE.Vector3(), age: 0, life: 1, grow: 1 }
        this.group.add(s)
        smoke.push(s)
      }
      return { at, flash, smoke }
    })
    this.group.traverse(o => { if (o.isSprite) o.raycast = () => {} })
  }

  get count() { return this.guns.length }

  /** Where gun `i`'s mouth is now, in the world. */
  mouth(i, out) {
    this.group.updateWorldMatrix(true, false)
    return out.copy(this.guns[i].at).applyMatrix4(this.group.matrixWorld)
  }

  /** Gun `i` goes off. `calm`: reduced motion, so the flash only. */
  fire(i, calm = false) {
    const g = this.guns[i]
    if (!g) return
    g.flash.visible = true
    g.flash.material.opacity = 1
    g.flash.material.rotation = Math.random() * 6
    g.flash.scale.setScalar(0.62)
    if (calm) return
    for (const s of g.smoke) {
      const u = s.userData
      s.visible = true
      u.age = 0; u.life = 1.2 + Math.random() * 1.0; u.grow = 0.5 + Math.random() * 0.5
      s.position.copy(g.at).addScaledVector(this._out, 0.1 + Math.random() * 0.2)
      u.v.copy(this._out).multiplyScalar(1 + Math.random() * 2.2)
      u.v.x += (Math.random() - 0.5) * 0.5; u.v.y += Math.random() * 0.9; u.v.z += (Math.random() - 0.5) * 0.8
      s.material.opacity = 0
    }
  }

  update(dt) {
    for (const g of this.guns) {
      const fl = g.flash
      if (fl.visible) {
        fl.material.opacity = Math.max(0, fl.material.opacity - dt * 7)
        fl.scale.setScalar(fl.scale.x + dt * 3)
        if (fl.material.opacity <= 0) fl.visible = false
      }
      for (const s of g.smoke) {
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
    }
  }
}
