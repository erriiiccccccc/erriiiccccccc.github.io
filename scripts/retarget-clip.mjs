// Moves an animation clip from a Mixamo-named skeleton onto Eric's own (Tripo's 41 bones), so it can play on him.
//
// Why: Eric's character and his walk, run and idle clips are on Tripo's own skeleton (Root, Hip, Pelvis,
// L_Thigh ...). Tripo now exports new clips on a Mixamo-style one (mixamorig:Hips ...), and a clip only
// plays on bones with the names it was made for. public/locomotionNEW/climb.glb was made this way, from
// a climb Eric animated in Tripo on Hui Sin's model (kept, not in git, as assets/source/climb-on-huisin.glb).
//
// How: each of Eric's bones turns, in the world, by what its counterpart turned from its own rest pose,
// after the two rest poses are lined up limb by limb (the other rig rests in a T, his arms hang). His hips
// move as the other's do, scaled to his leg length. Twist bones stay at rest. No body is written, only
// his skeleton's nodes and the clip, like walk.glb.
//
//   node scripts/retarget-clip.mjs <clip on the other skeleton.glb> public/locomotionNEW/ericlowpolyskeleton.glb <out clip.glb> [<out: Eric with the clip, to look at in Blender.glb>]
//   node scripts/retarget-clip.mjs assets/source/climb-on-huisin.glb public/locomotionNEW/ericlowpolyskeleton.glb public/locomotionNEW/climb.glb
import fs from 'node:fs'
import * as THREE from 'three'
const [srcF, ericF, outClip, outTest] = process.argv.slice(2)
if (!outClip) { console.error('usage: node scripts/retarget-clip.mjs <clip.glb> <Eric.glb> <out clip.glb> [<out test.glb>]'); process.exit(1) }

function readGlb(f) {
  const b = fs.readFileSync(f), len = b.readUInt32LE(12)
  return { json: JSON.parse(b.slice(20, 20 + len).toString()), bin: b.slice(20 + len + 8, 20 + len + 8 + b.readUInt32LE(20 + len)) }
}
function floats(g, i) {
  const a = g.json.accessors[i], v = g.json.bufferViews[a.bufferView]
  if (a.componentType !== 5126) throw new Error('accessor is not float')
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], off = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || n * 4
  const out = new Float32Array(a.count * n)
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = g.bin.readFloatLE(off + k * stride + c * 4)
  return out
}
function skeleton(g) {
  const nodes = g.json.nodes, parent = new Array(nodes.length).fill(-1)
  nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i }))
  const order = []; const walk = i => { order.push(i); (nodes[i].children || []).forEach(walk) }
  g.json.scenes[0].nodes.forEach(walk)
  const rest = nodes.map(n => ({ t: new THREE.Vector3(...(n.translation || [0, 0, 0])), q: new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), s: new THREE.Vector3(...(n.scale || [1, 1, 1])) }))
  const byName = {}; nodes.forEach((n, i) => { byName[n.name] = i })
  return { nodes, parent, order, rest, byName }
}
/** World matrices for a pose (local TRS per node). */
function fk(sk, local) {
  const world = new Array(sk.nodes.length)
  for (const i of sk.order) {
    const m = new THREE.Matrix4().compose(local[i].t, local[i].q, local[i].s)
    world[i] = sk.parent[i] < 0 ? m : new THREE.Matrix4().multiplyMatrices(world[sk.parent[i]], m)
  }
  return world
}
const posOf = m => new THREE.Vector3().setFromMatrixPosition(m)
const rotOf = m => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return q }

const S = readGlb(srcF), E = readGlb(ericF)
const ss = skeleton(S), es = skeleton(E)

// ── her clip, sampled on its own frames ──
const anim = S.json.animations[0]
let times = null
const chan = {}                                         // node -> { translation, rotation, scale }: (frame) => values
for (const c of anim.channels) {
  const smp = anim.samplers[c.sampler], tin = floats(S, smp.input), out = floats(S, smp.output), step = smp.interpolation === 'STEP'
  if (!times || tin.length > times.length) times = tin
  const n = c.target.path === 'rotation' ? 4 : 3
  ;(chan[c.target.node] ||= {})[c.target.path] = (t) => {
    let k = 0; while (k < tin.length - 1 && tin[k + 1] <= t) k++
    const a = out.subarray(k * n, k * n + n)
    if (step || k === tin.length - 1) return a
    const b = out.subarray(k * n + n, k * n + 2 * n), u = (t - tin[k]) / (tin[k + 1] - tin[k])
    if (n === 4) return new THREE.Quaternion(...a).slerp(new THREE.Quaternion(...b), u).toArray()
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
  }
}
const srcPose = (t) => ss.nodes.map((_, i) => ({
  t: chan[i]?.translation ? new THREE.Vector3(...chan[i].translation(t)) : ss.rest[i].t,
  q: chan[i]?.rotation ? new THREE.Quaternion(...chan[i].rotation(t)).normalize() : ss.rest[i].q,
  s: ss.rest[i].s,
}))

// ── whose bone is whose ──
const M = 'mixamorig:'
const MAP = { Hip: 'Hips', Waist: 'Spine', Spine01: 'Spine1', Spine02: 'Spine2', NeckTwist01: 'Neck', Head: 'Head' }
for (const [e, m] of [['L', 'Left'], ['R', 'Right']]) Object.assign(MAP, {
  [`${e}_Clavicle`]: `${m}Shoulder`, [`${e}_Upperarm`]: `${m}Arm`, [`${e}_Forearm`]: `${m}ForeArm`, [`${e}_Hand`]: `${m}Hand`,
  [`${e}_Thigh`]: `${m}UpLeg`, [`${e}_Calf`]: `${m}Leg`, [`${e}_Foot`]: `${m}Foot`, [`${e}_ToeBase`]: `${m}ToeBase`,
})
// a limb bone points at the next joint down; these are lined up between the two rest poses
const NEXT = { Clavicle: 'Upperarm', Upperarm: 'Forearm', Forearm: 'Hand', Thigh: 'Calf', Calf: 'Foot', Foot: 'ToeBase' }
const SAME_AS = { Hand: 'Forearm', ToeBase: 'Foot' }    // an end bone takes the correction of the bone above it

const sRestW = fk(ss, ss.rest), eRestW = fk(es, es.rest)
const sI = n => { const i = ss.byName[M + n]; if (i === undefined) throw new Error('no ' + n + ' in the clip'); return i }
const eI = n => { const i = es.byName[n]; if (i === undefined) throw new Error('no ' + n + ' on Eric'); return i }
// Both rest poses must face the same way. An older Mixamo file, brought through Blender, rests a quarter turn
// away from its own clips: without this his trunk and head come out turned by that much. Turn her rest pose
// about the upright until her hips' left-to-right line lies along his.
{
  const across = (w, l, r) => posOf(w[l]).sub(posOf(w[r])).setY(0).normalize()
  const turn = new THREE.Quaternion().setFromUnitVectors(across(sRestW, sI('LeftUpLeg'), sI('RightUpLeg')), across(eRestW, eI('L_Thigh'), eI('R_Thigh')))
  const deg = 2 * Math.acos(Math.min(1, Math.abs(turn.w))) * 180 / Math.PI
  if (deg > 5) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(turn)
    for (const i of ss.order) sRestW[i] = new THREE.Matrix4().multiplyMatrices(m, sRestW[i])
    console.log('her rest pose faced', deg.toFixed(0), 'degrees away from his: turned to match')
  }
}
// same side, same way round?
const side = (w, i) => posOf(w[i]).x
console.log('left thigh x: hers', side(sRestW, sI('LeftUpLeg')).toFixed(3), 'his', side(eRestW, eI('L_Thigh')).toFixed(3),
  '| toes point (z): hers', (posOf(sRestW[sI('LeftToeBase')]).z - posOf(sRestW[sI('LeftFoot')]).z).toFixed(3), 'his', (posOf(eRestW[eI('L_ToeBase')]).z - posOf(eRestW[eI('L_Foot')]).z).toFixed(3))
if (Math.sign(side(sRestW, sI('LeftUpLeg'))) !== Math.sign(side(eRestW, eI('L_Thigh')))) throw new Error('left and right are swapped between the two skeletons')

const fix = {}                                          // Eric bone -> C: his rest direction turned onto hers
for (const eName of Object.keys(MAP)) {
  const part = eName.slice(2), next = NEXT[part]
  if (!/^[LR]_/.test(eName) || !next) continue
  const pre = eName.slice(0, 2)
  const de = posOf(eRestW[eI(pre + next)]).sub(posOf(eRestW[eI(eName)])).normalize()
  const ds = posOf(sRestW[sI(MAP[pre + next])]).sub(posOf(sRestW[sI(MAP[eName])])).normalize()
  fix[eName] = new THREE.Quaternion().setFromUnitVectors(de, ds)
  console.log('line up', eName.padEnd(12), 'by', (2 * Math.acos(Math.min(1, Math.abs(fix[eName].w))) * 180 / Math.PI).toFixed(0), 'degrees')
}
for (const eName of Object.keys(MAP)) { const part = eName.slice(2); if (SAME_AS[part]) fix[eName] = fix[eName.slice(0, 2) + SAME_AS[part]] }

const hipE = eI('Hip'), hipS = sI('Hips')
// Her movement is scaled to his size by hip height. An older Mixamo file rests with its hips at the origin
// and its feet below the ground; for such a rig her rest pose is first stood on the ground (her lowest
// joint at 0, where her clips put her feet), or every frame would lift him by her leg length.
const hipRestS = posOf(sRestW[hipS])
const lowS = Math.min(...Object.values(ss.byName).map(i => posOf(sRestW[i]).y))
const onGround = Math.abs(lowS) < (hipRestS.y - lowS) * 0.25
if (!onGround) hipRestS.y -= lowS
const k = posOf(eRestW[hipE]).y / hipRestS.y
console.log('hips: hers', hipRestS.y.toFixed(3), onGround ? '' : '(rest pose stood on the ground, it was ' + (-lowS).toFixed(3) + ' under it)', 'his', posOf(eRestW[hipE]).y.toFixed(3), 'so her movement times', k.toFixed(3), '| frames', times.length, 'length', times[times.length - 1].toFixed(2))

// ── the clip on Eric, frame by frame ──
const frames = []                                       // per frame: local TRS per Eric node
const eToS = {}; for (const [e, m] of Object.entries(MAP)) eToS[eI(e)] = sI(m)
const sRestQ = sRestW.map(rotOf), eRestQ = eRestW.map(rotOf)
for (const t of times) {
  const sW = fk(ss, srcPose(t))
  const local = es.rest.map(r => ({ t: r.t.clone(), q: r.q.clone(), s: r.s }))
  const world = new Array(es.nodes.length)
  for (const i of es.order) {
    const p = es.parent[i], pW = p < 0 ? new THREE.Matrix4() : world[p]
    const s = eToS[i]
    if (s !== undefined) {
      // in the world: what hers turned by from rest, on his rest pose lined up with hers
      const turned = rotOf(sW[s]).multiply(sRestQ[s].clone().invert())
      const want = turned.multiply(fix[es.nodes[i].name] || new THREE.Quaternion()).multiply(eRestQ[i])
      local[i].q = rotOf(pW).invert().multiply(want).normalize()
      if (i === hipE) {
        const at = posOf(eRestW[i]).add(posOf(sW[s]).sub(hipRestS).multiplyScalar(k))
        local[i].t = at.applyMatrix4(new THREE.Matrix4().copy(pW).invert())
      }
    }
    world[i] = new THREE.Matrix4().multiplyMatrices(pW, new THREE.Matrix4().compose(local[i].t, local[i].q, local[i].s))
  }
  frames.push(local)
}
// keep each bone's turning on the short way round from one frame to the next
for (const i of es.order) for (let f = 1; f < frames.length; f++) if (frames[f][i].q.dot(frames[f - 1][i].q) < 0) { const q = frames[f][i].q; q.set(-q.x, -q.y, -q.z, -q.w) }
const hipY = frames.map((fr, f) => { const w = fk(es, fr); return posOf(w[hipE]).y })
console.log('his hips, height over the clip:', hipY.filter((_, f) => f % 6 === 0 || f === hipY.length - 1).map(v => v.toFixed(2)).join(' '))

// ── write it ──
function withClip(json, bin, nodeOf, name) {
  json = JSON.parse(JSON.stringify(json))
  const parts = [bin], views = json.bufferViews ||= [], accs = json.accessors ||= []
  let at = bin.length
  const add = (arr, type, minmax) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); parts.push(b)
    views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); at += b.length
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type]
    const acc = { bufferView: views.length - 1, componentType: 5126, count: arr.length / n, type }
    if (minmax) { acc.min = [Math.min(...arr)]; acc.max = [Math.max(...arr)] }
    accs.push(acc); return accs.length - 1
  }
  const tAcc = add(new Float32Array(times), 'SCALAR', true)
  const samplers = [], channels = []
  es.nodes.forEach((n, i) => {
    if (eI(n.name) !== i || !es.nodes[i].name || nodeOf(n.name) === undefined || n.mesh !== undefined || es.parent[i] < 0) return
    const q = new Float32Array(frames.length * 4), p = new Float32Array(frames.length * 3)
    frames.forEach((fr, f) => { fr[i].q.toArray(q, f * 4); fr[i].t.toArray(p, f * 3) })
    samplers.push({ input: tAcc, output: add(q, 'VEC4'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: nodeOf(n.name), path: 'rotation' } })
    samplers.push({ input: tAcc, output: add(p, 'VEC3'), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: nodeOf(n.name), path: 'translation' } })
  })
  json.animations = [{ name, samplers, channels }]
  const all = Buffer.concat(parts), pad = (4 - all.length % 4) % 4
  const binOut = Buffer.concat([all, Buffer.alloc(pad)])
  json.buffers = [{ byteLength: binOut.length }]
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)])
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binOut.length, 8)
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4E4F534A, 4)
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binOut.length, 0); bh.writeUInt32LE(0x004E4942, 4)
  return Buffer.concat([head, jh, js, bh, binOut])
}
// the clip alone: his skeleton's nodes, no body
const bare = { asset: { version: '2.0', generator: 'scripts/retarget-clip.mjs (from a Tripo clip on another skeleton)' }, scene: 0, scenes: [{ nodes: E.json.scenes[0].nodes }],
  nodes: E.json.nodes.map(n => { const { mesh, skin, ...rest } = n; return rest }) }
fs.writeFileSync(outClip, withClip(bare, Buffer.alloc(0), n => es.byName[n], 'climb'))
if (outTest) fs.writeFileSync(outTest, withClip(E.json, E.bin, n => es.byName[n], 'climb'))
console.log('wrote', outClip, (fs.statSync(outClip).size / 1024).toFixed(0) + ' KB')
