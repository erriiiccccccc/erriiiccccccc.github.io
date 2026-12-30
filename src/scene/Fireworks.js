// Fireworks in the world's sky: the sparks of scene/fireworkShows.js, drawn as points of light.
//
// One draw for every spark there is. Each is a soft round glow with a hot middle, added to the sky
// behind it, so where sparks cross they get brighter and the Glow pass makes the bright ones bleed.
// `group` goes into the planet's group, set where the shells come from with +Y pointing to the sky
// there; everything is in that group's own space, so a shell fired over the ship stays over the ship
// while the planet turns under Eric.
import * as THREE from 'three'
import { FireworkSim, SHOWS, TIERS, LUCK, Luck } from './fireworkShows.js'

export { SHOWS, TIERS, LUCK, Luck }

export class Fireworks {
  constructor() {
    this.sim = new FireworkSim(16000)            // (the Grand Finale's last three shells are about this many sparks)
    this.group = new THREE.Group()
    this.group.name = 'fireworks'
    const geo = new THREE.BufferGeometry()
    this._pos = new THREE.BufferAttribute(this.sim.pos, 3).setUsage(THREE.DynamicDrawUsage)
    this._col = new THREE.BufferAttribute(this.sim.out, 3).setUsage(THREE.DynamicDrawUsage)
    this._size = new THREE.BufferAttribute(this.sim.size, 1).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', this._pos)
    geo.setAttribute('aColor', this._col)
    geo.setAttribute('aSize', this._size)
    geo.setDrawRange(0, 0)
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uScale: { value: 600 }, uGain: { value: 1.25 } },
      vertexShader: /* glsl */`
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uScale;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(aSize * uScale / max(-mv.z, 0.1), 900.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uGain;
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          // a hot middle that is nearly white, in a wider glow of the spark's own colour
          float glow = exp(-d * d * 5.0) - 0.0067;
          float core = exp(-d * d * 42.0);
          vec3 c = vColor * glow * uGain + vec3(core) * max(vColor.r, max(vColor.g, vColor.b)) * 0.65;
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    this.points = new THREE.Points(geo, this.material)
    this.points.frustumCulled = false            // the sparks are wherever they are; the mesh has no one place
    this.points.raycast = () => {}
    this.points.renderOrder = 6
    this.points.visible = false
    this.group.add(this.points)
    this._q = new THREE.Quaternion()
    this._r = new THREE.Vector3()
    this._u = new THREE.Vector3()
  }

  /** `(show, x, y, z, part)` when a shell bursts, in the group's own space. `part`: one burst of a bigger show. */
  set onBurst(fn) { this.sim.onBurst = fn }
  /** `(name, x, y, z)`: something a show wants heard that is not a burst. */
  set onCue(fn) { this.sim.onCue = fn }
  /** The ship's guns: `{ n, at(i) => [x, y, z] }` in the group's own space, gun 0 the cannon itself. A show's later shells leave them. */
  set battery(b) { this.sim.battery = b }
  /** `(i, x, y, z, dx, dy, dz)`: a show has fired gun `i`, and which way. */
  set onGun(fn) { this.sim.onGun = fn }

  /** Send a shell up from `from` along `dir` (both in the group's own space; dir a unit vector). */
  launch(show, from, dir, speed, fuse) {
    this.sim.launch(show, [from.x, from.y, from.z], [dir.x, dir.y, dir.z], speed, fuse)
    this.points.visible = true
  }

  /**
   * @param {number} dt
   * @param {THREE.Camera} camera  flat shows turn to face it, and sparks are sized by the height of its picture
   * @param {number} height  of the drawing, in pixels
   */
  update(dt, camera, height) {
    const sim = this.sim
    if (!sim.busy) { if (this.points.visible) { this.points.visible = false; this.points.geometry.setDrawRange(0, 0) } return }
    // the camera's right and up, in the group's own space
    this.group.getWorldQuaternion(this._q).invert()
    this._r.set(1, 0, 0).applyQuaternion(camera.quaternion).applyQuaternion(this._q)
    this._u.set(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(this._q)
    const f = sim.face
    f.rx = this._r.x; f.ry = this._r.y; f.rz = this._r.z; f.ux = this._u.x; f.uy = this._u.y; f.uz = this._u.z
    sim.step(dt)
    this.material.uniforms.uScale.value = height / (2 * Math.tan((camera.fov * Math.PI / 180) / 2))
    this.points.geometry.setDrawRange(0, sim.count)
    for (const a of [this._pos, this._col, this._size]) { a.clearUpdateRanges(); a.addUpdateRange(0, sim.count * a.itemSize); a.needsUpdate = true }
  }
}
