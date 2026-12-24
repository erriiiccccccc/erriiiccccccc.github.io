// Eric's rig and clips as plain numbers, for the scripts beside this one. Lengths are the game's: he is 1.65 tall.
import * as T from 'three'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
export { T }
export const LOCO = new URL('../../public/locomotionNEW/', import.meta.url)
export const TALL = 1.65
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const pathOf = (f) => decodeURIComponent((f instanceof URL ? f : new URL(f, LOCO)).pathname).replace(/^\/([A-Za-z]:)/, '$1')
export const read = (f) => io.read(pathOf(f))
export const write = (f, doc) => io.write(pathOf(f), doc)

/** His skeleton and skin: `skin(list)` gives where those points of his mesh are in the pose his joints are in now. */
export async function rig(file = 'ericlowpolyskeleton.glb') {
  const doc = await read(file), r = doc.getRoot(), M = new Map(), root = new T.Object3D()
  const make = (n) => {
    const o = new T.Object3D()
    o.name = n.getName(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale())
    M.set(n, o); n.listChildren().forEach(c => o.add(make(c)))
    return o
  }
  r.listScenes()[0].listChildren().forEach(n => root.add(make(n)))
  root.updateMatrixWorld(true)
  const sk = r.listSkins()[0], joints = sk.listJoints().map(n => M.get(n)), ib = sk.getInverseBindMatrices(), inv = joints.map((_, i) => new T.Matrix4().fromArray(ib.getElement(i, [])))
  const prim = r.listMeshes()[0].listPrimitives()[0], P = prim.getAttribute('POSITION'), W = prim.getAttribute('WEIGHTS_0'), J = prim.getAttribute('JOINTS_0'), n = P.getCount()
  const all = [...Array(n).keys()], pos = all.map(i => P.getElement(i, [])), w = all.map(i => W.getElement(i, [])), j = all.map(i => J.getElement(i, []))
  const R = { doc, prim, root, joints, inv, pos, w, j, n, idx: prim.getIndices().getArray(), names: joints.map(o => o.name), by: Object.fromEntries(joints.map(o => [o.name, o])) }
  R.rest = joints.map(o => ({ q: o.quaternion.clone(), p: o.position.clone() }))
  R.toRest = () => R.rest.forEach((q, i) => { joints[i].quaternion.copy(q.q); joints[i].position.copy(q.p) })
  R.skin = (list = all, wt = w) => {
    root.updateMatrixWorld(true)
    const m = joints.map((o, i) => new T.Matrix4().multiplyMatrices(o.matrixWorld, inv[i]).elements)
    return list.map((v) => {
      const [x, y, z] = pos[v]; let X = 0, Y = 0, Z = 0
      for (let a = 0; a < 4; a++) { const s = wt[v][a]; if (!s) continue; const e = m[j[v][a]]; X += s * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += s * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += s * (e[2] * x + e[6] * y + e[10] * z + e[14]) }
      return [X, Y, Z]
    })
  }
  const ys = R.skin().map(p => p[1])
  R.low = Math.min(...ys); R.scale = TALL / (Math.max(...ys) - R.low)
  R.boss = (i) => R.names[j[i][w[i].indexOf(Math.max(...w[i]))]]          // the bone that holds a point most
  R.shoe = { L: [], R: [] }
  for (const i of all) { const m = /^([LR])_(Foot|Toe)/.exec(R.boss(i)); if (m) R.shoe[m[1]].push(i) }
  return R
}

/** A clip's tracks: { bone: { rotation|translation: { t, v } } }, and its length. */
export async function clip(file) {
  const doc = await read(file), an = doc.getRoot().listAnimations()[0], tr = {}
  let len = 0
  for (const c of an.listChannels()) {
    if (c.getTargetPath() === 'scale') continue
    const s = c.getSampler(), t = [...s.getInput().getArray()], o = s.getOutput()
    len = Math.max(len, t[t.length - 1])
    ;(tr[c.getTargetNode().getName()] ??= {})[c.getTargetPath()] = { t, v: [...Array(o.getCount())].map((_, i) => o.getElement(i, [])) }
  }
  return { doc, tr, len }
}
const _b = new T.Quaternion()
/** A rotation track at a time. */
export function turnAt({ t, v }, time, out = new T.Quaternion()) {
  if (time <= t[0]) return out.fromArray(v[0])
  if (time >= t[t.length - 1]) return out.fromArray(v[v.length - 1])
  let i = 0; while (t[i + 1] < time) i++
  return out.fromArray(v[i]).slerp(_b.fromArray(v[i + 1]), (time - t[i]) / (t[i + 1] - t[i]))
}
