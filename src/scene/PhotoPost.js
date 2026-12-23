// The photo in the snow beside Hui Sin: Eric and his friends on a glacier in
// Iceland, framed and standing on an easel. It is part of the island, so it is
// there when you walk past, and it is in the picture when you talk to her
// (islands/arcticStage.js). It is not a button and nothing is written on it.
//
// It is built the way a framed photograph is: a walnut moulding with a
// chamfered face and a thin gilt slip inside it, an off-white mount with a cut
// bevel, the print behind that, and glass over it all that catches the light.
// The easel is pale beech: two legs in front, one behind, a ledge the frame
// sits on. Snow lies on what it would lie on.
//
// The group's origin is the snow under the easel, +Y up, +Z the way the photo faces.
import * as THREE from 'three'

const FRAME_W = 0.8, FRAME_H = 0.98         // the frame, outside
const MOULD = 0.078                         // how wide its wood is
const MOUNT = 0.062                         // how wide the mount shows, round the print
const LEDGE_Y = 0.46                        // how high the frame sits
const APEX = new THREE.Vector3(0, 1.6, -0.17)
const CUT = 0.86                              // how much of the photo's width and height the print keeps
const SHARP = '-1.0'                         // how many texture copies finer the print is read (see below)
const FOOT_X = 0.34, FOOT_Z = 0.15, BACK_Z = -0.38

/** Wood grain, running up the picture: long streaks, a few darker ones, a little speckle. */
function makeWood(base, dark, light, seed = 1) {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 512
  const x = c.getContext('2d')
  let s = seed * 9301 + 49297
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  x.fillStyle = base
  x.fillRect(0, 0, 128, 512)
  for (let i = 0; i < 90; i++) {
    const px = rnd() * 128, w = 0.6 + rnd() * 2.6, sway = rnd() * 5, ph = rnd() * 6
    x.strokeStyle = rnd() < 0.55 ? dark : light
    x.globalAlpha = 0.06 + rnd() * 0.2
    x.lineWidth = w
    x.beginPath()
    for (let y = 0; y <= 512; y += 16) { const vx = px + Math.sin(y * 0.012 + ph) * sway; y ? x.lineTo(vx, y) : x.moveTo(vx, y) }
    x.stroke()
  }
  x.globalAlpha = 0.05
  for (let i = 0; i < 500; i++) { x.fillStyle = rnd() < 0.5 ? dark : light; x.fillRect(rnd() * 128, rnd() * 512, 1, 2 + rnd() * 5) }
  x.globalAlpha = 1
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

/** The mount and the print in its window: paper, a cut bevel that catches the light, the photo sitting just behind it. */
function makeMounted(url, w, h, border) {
  const S = 1000                                           // pixels per unit
  const c = document.createElement('canvas')
  c.width = Math.round(w * S); c.height = Math.round(h * S)
  const x = c.getContext('2d')
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 16
  const b = Math.round(border * S), pw = c.width - b * 2, ph = c.height - b * 2
  let img = null
  const draw = () => {
    // the mount: warm white paper, a touch darker toward its edges
    x.fillStyle = '#f3f0e8'
    x.fillRect(0, 0, c.width, c.height)
    const shade = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75)
    shade.addColorStop(0, 'rgba(120,105,80,0)'); shade.addColorStop(1, 'rgba(120,105,80,0.12)')
    x.fillStyle = shade
    x.fillRect(0, 0, c.width, c.height)
    // the print
    if (img) {
      // a print is cut a little tighter than the negative: lose some ice off the top and sides, keep everyone's boots
      const want = pw / ph, got = img.naturalWidth / img.naturalHeight
      let sw = img.naturalWidth * CUT, sh = img.naturalHeight * CUT
      if (got > want) sw = sh * want; else sh = sw / want
      x.imageSmoothingQuality = 'high'
      x.drawImage(img, (img.naturalWidth - sw) * 0.45, img.naturalHeight - sh, sw, sh, b, b, pw, ph)
    } else {
      x.fillStyle = '#9fc3d4'
      x.fillRect(b, b, pw, ph)
    }
    // the mount stands a little proud of the print: its shadow falls along the top and one side
    const top = x.createLinearGradient(0, b, 0, b + 14)
    top.addColorStop(0, 'rgba(10,20,35,0.42)'); top.addColorStop(1, 'rgba(10,20,35,0)')
    x.fillStyle = top; x.fillRect(b, b, pw, 14)
    const side = x.createLinearGradient(b, 0, b + 10, 0)
    side.addColorStop(0, 'rgba(10,20,35,0.3)'); side.addColorStop(1, 'rgba(10,20,35,0)')
    x.fillStyle = side; x.fillRect(b, b, 10, ph)
    // the cut bevel round the window: bright where it faces the light, grey where it does not
    const bev = 5
    x.lineWidth = bev
    x.strokeStyle = '#ffffff'
    x.strokeRect(b - bev / 2, b - bev / 2, pw + bev, ph + bev)
    x.strokeStyle = 'rgba(150,140,120,0.55)'
    x.beginPath(); x.moveTo(b - bev / 2, b + ph + bev / 2); x.lineTo(b - bev / 2, b - bev / 2); x.lineTo(b + pw + bev / 2, b - bev / 2); x.stroke()
    tex.needsUpdate = true
  }
  draw()
  const im = new Image()
  im.decoding = 'async'
  im.onload = () => { img = im; draw() }
  im.src = url
  return tex
}

/** What the glass catches: two soft bars of light lying across it at a slant, nothing else. */
function makeSheen() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 256, 256, 0)
  g.addColorStop(0.0, 'rgba(255,255,255,0)')
  g.addColorStop(0.30, 'rgba(255,255,255,0)')
  g.addColorStop(0.40, 'rgba(255,255,255,0.09)')
  g.addColorStop(0.47, 'rgba(255,255,255,0.015)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.05)')
  g.addColorStop(0.64, 'rgba(255,255,255,0)')
  g.addColorStop(1.0, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** A flat ring with square corners: the frame's wood, or the slip inside it. Chamfered all round. */
function ring(w, h, band, depth, bevel) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath()
  const o = new THREE.Path()
  o.moveTo(-w / 2 + band, band); o.lineTo(-w / 2 + band, h - band); o.lineTo(w / 2 - band, h - band); o.lineTo(w / 2 - band, band); o.closePath()
  s.holes.push(o)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1 })
}

const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3()

export class PhotoPost {
  /** @param {string} url   the photo (3 wide by 4 tall) */
  constructor(url) {
    this.group = new THREE.Group()
    const walnutMap = makeWood('#6b3f24', '#2e170b', '#9a633b', 3)
    walnutMap.repeat.set(5, 1.6)
    const beechMap = makeWood('#c79b6b', '#8b6238', '#ead0a6', 7)
    beechMap.repeat.set(1, 2)
    const walnut = new THREE.MeshStandardMaterial({ map: walnutMap, roughness: 0.42, metalness: 0.05 })
    const beech = new THREE.MeshStandardMaterial({ map: beechMap, roughness: 0.7 })
    const gilt = new THREE.MeshStandardMaterial({ color: 0xd9b469, roughness: 0.32, metalness: 0.75, emissive: 0x4a3410, emissiveIntensity: 0.5 })
    const snow = new THREE.MeshStandardMaterial({ color: 0xf4f8fd, roughness: 1, flatShading: true })
    const put = (parent, geo, mat, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; parent.add(m); return m }
    /** A square length of wood from a to b. */
    const beam = (a, b, w, d, mat) => {
      _d.subVectors(b, a)
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, _d.length(), d), mat)
      m.position.copy(a).addScaledVector(_d, 0.5)
      m.quaternion.setFromUnitVectors(_up, _d.clone().normalize())
      m.castShadow = true
      this.group.add(m)
      return m
    }
    const lump = (parent, x, y, z, r, sx, sy, sz) => { const m = put(parent, new THREE.IcosahedronGeometry(r, 1), snow, x, y, z, false); m.scale.set(sx, sy, sz); return m }

    // ── The easel ───────────────────────────────────────────────────────────
    const footL = new THREE.Vector3(-FOOT_X, -0.04, FOOT_Z), footR = new THREE.Vector3(FOOT_X, -0.04, FOOT_Z), footB = new THREE.Vector3(0, -0.04, BACK_Z)
    beam(footL, APEX, 0.046, 0.034, beech)
    beam(footR, APEX, 0.046, 0.034, beech)
    beam(footB, new THREE.Vector3(0, APEX.y - 0.05, APEX.z - 0.012), 0.04, 0.03, beech)
    // where a height on the front legs is, front to back and side to side
    const legZ = (y) => FOOT_Z + (APEX.z - FOOT_Z) * (y / APEX.y)
    const legX = (y) => FOOT_X * (1 - y / APEX.y)
    const lean = Math.atan2(FOOT_Z - APEX.z, APEX.y)           // how far back the front of the easel leans
    // the ledge the frame sits on, with a lip so it cannot slide off, and a brace lower down
    const ledge = put(this.group, new THREE.BoxGeometry(FRAME_W + 0.1, 0.03, 0.085), beech, 0, LEDGE_Y - 0.015, legZ(LEDGE_Y) + 0.05)
    ledge.rotation.x = -lean
    put(this.group, new THREE.BoxGeometry(FRAME_W + 0.1, 0.03, 0.014), beech, 0, LEDGE_Y + 0.008, legZ(LEDGE_Y) + 0.092).rotation.x = -lean
    put(this.group, new THREE.BoxGeometry(legX(0.22) * 2 + 0.05, 0.036, 0.02), beech, 0, 0.22, legZ(0.22) + 0.024).rotation.x = -lean
    // the block at the top that the three legs meet in
    put(this.group, new THREE.BoxGeometry(0.1, 0.085, 0.06), beech, 0, APEX.y - 0.02, APEX.z).rotation.x = -lean

    // ── The framed photo: it rests on the ledge and leans back with the legs ──
    const frame = new THREE.Group()
    frame.position.set(0, LEDGE_Y, legZ(LEDGE_Y) + 0.022)
    frame.rotation.x = -lean
    this.group.add(frame)
    const DEPTH = 0.04
    put(frame, ring(FRAME_W, FRAME_H, MOULD, DEPTH, 0.014), walnut, 0, 0, 0)
    // the gilt slip, set a little back inside the wood
    const slipW = FRAME_W - MOULD * 2 + 0.012, slipH = FRAME_H - MOULD * 2 + 0.012
    put(frame, ring(slipW, slipH, 0.016, DEPTH * 0.55, 0.004), gilt, 0, MOULD - 0.006, 0.004, false)
    // the back board
    put(frame, new THREE.BoxGeometry(FRAME_W - 0.02, FRAME_H - 0.02, 0.012), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95 }), 0, FRAME_H / 2, 0.002)
    // mount and print
    const inW = slipW - 0.03, inH = slipH - 0.03
    const mounted = makeMounted(url, inW, inH, MOUNT)
    const paper = new THREE.MeshStandardMaterial({ map: mounted, roughness: 0.92, emissive: 0xffffff, emissiveMap: mounted, emissiveIntensity: 0.3 })
    // On screen the print is a few times smaller than its picture, and the usual blend between the
    // smaller copies of a texture then reads from one coarser than the screen: that shows as blur.
    // Read one copy finer, so the faces stay crisp.
    paper.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${SHARP} )`))
        .replace('#include <emissivemap_fragment>', THREE.ShaderChunk.emissivemap_fragment.replace('texture2D( emissiveMap, vEmissiveMapUv )', `texture2D( emissiveMap, vEmissiveMapUv, ${SHARP} )`))
    }
    const print = put(frame, new THREE.PlaneGeometry(inW, inH), paper, 0, FRAME_H / 2, 0.016, false)
    print.receiveShadow = true
    // the glass
    const glass = put(frame, new THREE.PlaneGeometry(inW, inH), new THREE.MeshBasicMaterial({ map: makeSheen(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 0, FRAME_H / 2, 0.024, false)
    glass.renderOrder = 2

    // ── Snow, where it would settle ─────────────────────────────────────────
    const topY = FRAME_H + 0.012, topZ = DEPTH / 2 + 0.004
    lump(frame, -0.2, topY, topZ, 0.07, 2.2, 0.42, 0.62)
    lump(frame, 0.06, topY + 0.006, topZ, 0.075, 2.5, 0.5, 0.66)
    lump(frame, 0.27, topY - 0.002, topZ, 0.06, 1.7, 0.36, 0.58)
    lump(this.group, 0, APEX.y + 0.03, APEX.z, 0.045, 1.3, 0.55, 0.9)
    lump(this.group, -(FRAME_W / 2 + 0.015), LEDGE_Y + 0.012, legZ(LEDGE_Y) + 0.06, 0.035, 1.2, 0.5, 1)
    lump(this.group, footL.x, 0, footL.z, 0.11, 1.2, 0.34, 1)
    lump(this.group, footR.x, 0, footR.z, 0.12, 1.1, 0.3, 1.1)
    lump(this.group, 0, 0, BACK_Z, 0.1, 1.1, 0.32, 1)

    this.group.traverse(o => { if (o.isMesh) o.raycast = () => {} })     // never ground, never an obstacle
  }
}
