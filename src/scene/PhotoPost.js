// A photo on a post in the snow beside Hui Sin: Eric and his friends on a
// glacier in Iceland, a print pinned to a wooden board with snow lying along
// its top. It is part of the island, so it is there when you walk past, and it
// is in the picture when you talk to her (islands/arcticStage.js).
//
// The group's origin is the snow under the post, +Y up, +Z the way the board faces.
import * as THREE from 'three'

const BOARD_W = 0.72, BOARD_H = 0.9, BOARD_Y = 0.98
const PRINT_W = 0.58, PRINT_H = 0.725

/** The print: the photo in a white border, the place written under it. */
function makePrint(url, caption) {
  const c = document.createElement('canvas')
  c.width = 400; c.height = 500
  const x = c.getContext('2d')
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  let img = null
  const draw = () => {
    x.fillStyle = '#fbfaf5'
    x.fillRect(0, 0, 400, 500)
    if (img) {
      // the photo is taller than its window: keep the faces, lose some ice off the top and bottom
      const w = img.naturalWidth, h = w * (384 / 356)
      x.drawImage(img, 0, (img.naturalHeight - h) * 0.5, w, h, 22, 22, 356, 384)
    } else {
      x.fillStyle = '#cfe3ee'
      x.fillRect(22, 22, 356, 384)
    }
    x.fillStyle = '#26324a'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = `italic 400 56px 'Instrument Serif', Georgia, serif`
    x.fillText(caption, 200, 453)
    tex.needsUpdate = true
  }
  draw()
  const im = new Image()
  im.decoding = 'async'
  im.onload = () => { img = im; draw() }
  im.src = url
  // the caption's own typeface may land after the first draw
  document.fonts?.load?.(`italic 56px 'Instrument Serif'`).then(draw, () => {})
  return tex
}

export class PhotoPost {
  /**
   * @param {string} url       the photo
   * @param {string} caption   written under it
   */
  constructor(url, caption = '') {
    this.group = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a44, roughness: 0.92, flatShading: true })
    const dark = new THREE.MeshStandardMaterial({ color: 0x70492e, roughness: 0.95, flatShading: true })
    const snow = new THREE.MeshStandardMaterial({ color: 0xf2f6fc, roughness: 1, flatShading: true })
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; this.group.add(m); return m }

    // the post, sunk a little into the snow, and a low drift round its foot
    add(new THREE.BoxGeometry(0.09, 1.3, 0.09), dark, 0, 0.5, 0)
    const drift = add(new THREE.IcosahedronGeometry(0.2, 0), snow, 0.02, 0, 0.02)
    drift.scale.set(1.15, 0.38, 1)
    drift.castShadow = false
    // the board, two planks of it, a hair apart
    add(new THREE.BoxGeometry(BOARD_W, BOARD_H * 0.5 - 0.008, 0.05), wood, 0, BOARD_Y + BOARD_H * 0.25, 0.07)
    add(new THREE.BoxGeometry(BOARD_W, BOARD_H * 0.5 - 0.008, 0.05), wood, 0, BOARD_Y - BOARD_H * 0.25, 0.07).rotation.z = 0.006
    // snow lying along the top of it
    const cap = add(new THREE.BoxGeometry(BOARD_W + 0.05, 0.075, 0.12), snow, 0, BOARD_Y + BOARD_H * 0.5 + 0.03, 0.07)
    cap.rotation.z = -0.025
    add(new THREE.IcosahedronGeometry(0.075, 0), snow, -0.17, BOARD_Y + BOARD_H * 0.5 + 0.065, 0.07).scale.set(1.5, 0.7, 0.8)

    // the print, pinned on a little crooked. It carries some of its own light so the faces
    // read on the shaded side of the board too.
    const tex = makePrint(url, caption)
    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(PRINT_W, PRINT_H),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.42 }),
    )
    print.position.set(0.005, BOARD_Y - 0.015, 0.0965)
    print.rotation.z = -0.045
    this.group.add(print)
    add(new THREE.IcosahedronGeometry(0.02, 0), new THREE.MeshStandardMaterial({ color: 0xd8453c, roughness: 0.5, flatShading: true }), 0.01, BOARD_Y + PRINT_H * 0.5 - 0.045, 0.105).castShadow = false

    this.group.traverse(o => { if (o.isMesh) o.raycast = () => {} })     // never ground, never an obstacle
  }
}
