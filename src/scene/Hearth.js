// The igloo's warm doorway.
//
// The world file draws the igloo's doorway as one dark panel at the back of its tunnel. Here that
// panel becomes firelight seen from outside: a bright heart low down where the fire is, amber up the
// walls, embers at the edges, all of it breathing the way a fire does. A small warm light at the
// tunnel's mouth carries it out onto the snow and up the inside of the arch.
//
// It is dark until he steps onto the island (Eric, 30 Dec 2026: "light inside the igloo shouldnt be on until we
// step foot onto it"): then the fire catches, and it dies down again a while after he has gone.
import * as THREE from 'three'

const REACH = 3.4                    // how far the light at the mouth carries over the snow
const BRIGHT = 5.2                   // and how strong it is

const _v = new THREE.Vector3()

// a fire never repeats: three slow waves that drift past each other, and a quick shiver on top
const flicker = (t) => 1 + 0.075 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1.7) + 0.05 * Math.sin(t * 2.3 + 0.4) + 0.03 * Math.sin(t * 13.7)

export class Hearth {
  constructor() {
    this.light = new THREE.PointLight(0xff9440, 0, REACH, 1.7)
    this.light.name = 'hearth'
    this.material = new THREE.ShaderMaterial({
      name: 'arctic:igloo.fire',
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uGain: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec2 aDoor;
        varying vec2 vDoor;
        void main() { vDoor = aDoor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uGain;
        varying vec2 vDoor;                                    // x: -1 to 1 across the doorway, y: 0 at the snow to 1 at the top of the arch
        void main() {
          vec2 p = vDoor;
          // the fire is low, a little off to one side; its light climbs the back wall and thins toward the arch
          float sway = 0.05 * sin(uTime * 1.7) + 0.03 * sin(uTime * 4.1 + 1.0);
          float heart = exp(-((p.x + 0.12 - sway) * (p.x + 0.12 - sway) * 3.0 + (p.y - 0.14) * (p.y - 0.14) * 7.0));
          float wall = exp(-(p.x * p.x * 0.9 + p.y * p.y * 1.5));
          float flick = 1.0 + 0.075 * sin(uTime * 9.1) * sin(uTime * 5.3 + 1.7) + 0.05 * sin(uTime * 2.3 + 0.4) + 0.03 * sin(uTime * 13.7);
          vec3 ember = vec3(0.62, 0.17, 0.04), flame = vec3(1.0, 0.56, 0.17), core = vec3(1.0, 0.90, 0.64);
          vec3 col = mix(ember, flame, smoothstep(0.08, 0.85, wall));
          col = mix(col, core, smoothstep(0.25, 1.0, heart));
          float lum = (0.36 + 0.72 * wall + 0.80 * heart) * flick;
          gl_FragColor = vec4(col * lum * uGain + vec3(0.016, 0.019, 0.028) * (1.0 - uGain), 1.0);      // (unlit: the dark of the tunnel)
        }`,
    })
    // the island's dimming looks for these on every material it owns; the fire burns the same either way
    this.material.color = new THREE.Color(1, 1, 1)
    this.material._origColor = new THREE.Color(1, 1, 1)
    this.ready = false
    this.lit = 0                       // 0 dark, 1 burning
    this._t = Math.random() * 20
  }

  /**
   * Find the doorway in the igloo and light it.
   * @param {THREE.Object3D} igloo   the world's `arctic:igloo`
   * @param {THREE.Object3D} planet  the planet group: the light is added to it
   * @returns {boolean} false if the igloo has no doorway panel (then nothing changes)
   */
  read(igloo, planet) {
    const meshes = []
    igloo?.traverse(o => { if (o.isMesh) meshes.push(o) })
    if (meshes.length < 2) return false
    // the doorway is the small dark panel; everything else is snow blocks
    const door = meshes.find(m => /dark/i.test(m.material?.name || '')) || meshes.reduce((a, b) => (a.geometry.attributes.position.count < b.geometry.attributes.position.count ? a : b))
    const dome = meshes.find(m => m !== door)
    planet.updateWorldMatrix(true, false); door.updateWorldMatrix(true, false); dome.updateWorldMatrix(true, false)
    const toPlanet = new THREE.Matrix4().copy(planet.matrixWorld).invert()
    const M = new THREE.Matrix4().multiplyMatrices(toPlanet, door.matrixWorld)
    const pos = door.geometry.attributes.position, pts = []
    for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(M))
    const centre = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length)
    const up = centre.clone().normalize()
    // which way is out: from the middle of the dome to the doorway, flat on the ground
    dome.geometry.computeBoundingBox()
    const middle = dome.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(_m.multiplyMatrices(toPlanet, dome.matrixWorld))
    const out = centre.clone().sub(middle); out.addScaledVector(up, -out.dot(up)).normalize()
    const across = new THREE.Vector3().crossVectors(up, out)
    // each corner of the panel: how far across, how far up
    let lo = Infinity, hi = -Infinity, wide = 0
    for (const p of pts) { _v.copy(p).sub(centre); lo = Math.min(lo, _v.dot(up)); hi = Math.max(hi, _v.dot(up)); wide = Math.max(wide, Math.abs(_v.dot(across))) }
    const aDoor = new Float32Array(pos.count * 2)
    pts.forEach((p, i) => { _v.copy(p).sub(centre); aDoor[i * 2] = _v.dot(across) / wide; aDoor[i * 2 + 1] = (_v.dot(up) - lo) / (hi - lo) })
    door.geometry.setAttribute('aDoor', new THREE.BufferAttribute(aDoor, 2))
    door.material = this.material
    door.castShadow = false
    this.door = door

    // the light: at the tunnel's mouth, knee high
    const foot = centre.clone().addScaledVector(up, lo)
    this.light.position.copy(foot).addScaledVector(out, (hi - lo) * 0.62).addScaledVector(up, (hi - lo) * 0.36)
    planet.add(this.light)
    this.frame = { foot, out, up, across, height: hi - lo, width: wide * 2 }
    this.ready = true
    this.update(0, true)
    return true
  }

  /**
   * @param {boolean} calm reduced motion: a steady glow
   * @param {boolean} on   he is on the island: the fire is lit
   */
  update(dt, calm = false, on = true) {
    if (!this.ready) return
    // it catches in a second or so, with a flare as it does, and dies down more slowly
    const to = on ? 1 : 0
    if (this.lit !== to) { this.lit += Math.sign(to - this.lit) * dt / (on ? 1.3 : 3.2); if ((to - this.lit) * (on ? 1 : -1) <= 0) this.lit = to }
    if (this.lit === 0) { this.material.uniforms.uGain.value = 0; this.light.intensity = 0; return }
    if (!calm) this._t += dt
    const k = this.lit * this.lit * (3 - 2 * this.lit), flare = on && !calm ? 0.35 * Math.sin(Math.min(1, this.lit) * Math.PI) : 0
    this.material.uniforms.uTime.value = calm ? 3.1 : this._t
    this.material.uniforms.uGain.value = k * (1 + flare)
    this.light.intensity = BRIGHT * k * (1 + flare) * (calm ? 1 : flicker(this._t))
  }
}
const _m = new THREE.Matrix4()
