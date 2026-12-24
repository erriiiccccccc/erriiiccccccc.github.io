// Makes the loops Eric moves with, out of his own walk and run clips (public/locomotionNEW/walk.glb, run.glb):
//
//   jog.glb     what he does when he walks: half his walk, half his run
//   sprint.glb  what he does with Shift: his run
//
// The two clips as Tripo made them hold about two strides each, but not exactly two, so they jumped where
// they looped; they keep his hips at one height, so he glided (in the run his shoes never came within 5 cm of
// the ground). Here the two strides of a clip are averaged into one that ends exactly where it begins, both
// start with the left foot furthest forward (so one can be mixed with or faded to the other in step), and his
// hips rise and fall by just what puts the standing foot on the ground. No bone is given a pose of its own:
// every angle is from his clips.
//
//   node scripts/eric/gait.mjs            writes both, and says how fast each covers ground
import { T, rig, clip, turnAt, write } from './rig.mjs'

const KEYS = 24                       // key poses in a stride
const JOG = 0.3                       // how much of the walk is his run (none of it, and he shuffles)
const HANG = 0.05                     // how high he floats between one foot and the next, running

const R = await rig()
const turns = (c, time) => R.joints.map(o => { const k = c.tr[o.name]?.rotation; return k ? turnAt(k, time) : o.quaternion.clone() })
const mix = (a, b, k) => a.map((q, i) => q.clone().slerp(b[i], k))
const wear = (pose) => { R.toRest(); pose.forEach((q, i) => R.joints[i].quaternion.copy(q)) }
/** Where each shoe is: how high its lowest point is off the ground, and how far forward it is. */
function shoes(pose) {
  wear(pose)
  const out = {}
  for (const s of 'LR') { const p = R.skin(R.shoe[s]); out[s] = { y: (Math.min(...p.map(q => q[1])) - R.low) * R.scale, z: p.reduce((a, q) => a + q[2], 0) / p.length * R.scale } }
  return out
}
const apart = (a, b) => Math.sqrt(a.reduce((s, q, i) => s + q.angleTo(b[i]) ** 2, 0) / a.length) * 57.3

/** One stride of a clip, as a function of 0..1: its strides averaged, closed, starting with the left foot furthest forward. */
function stride(c, guess, wraps) {
  // how long a stride really is: the shift that brings every bone back best
  let T0 = guess, best = Infinity
  for (let p = guess * 0.9; p <= guess * 1.1; p += 0.004) {
    let s = 0, n = 0
    for (let t = 0; t + p <= c.len; t += 0.02) { s += apart(turns(c, t), turns(c, t + p)); n++ }
    if (n && s / n < best) { best = s / n; T0 = p }
  }
  if (wraps) T0 = c.len / 2
  const at = (u) => mix(turns(c, u * T0), turns(c, Math.min(c.len, (u + 1) * T0)), 0.5)
  const a0 = at(0), a1 = at(1)
  const closed = (u) => { u -= Math.floor(u); return at(u).map((q, i) => { const slip = a0[i].clone().multiply(a1[i].clone().invert()); return new T.Quaternion().slerp(slip, u).multiply(q) }) }
  let start = 0, far = -Infinity
  for (let i = 0; i < 96; i++) { const z = shoes(closed(i / 96)).L.z; if (z > far) { far = z; start = i / 96 } }
  console.log(`  a stride is ${T0.toFixed(3)} s; its two strides differ by ${best.toFixed(1)} degrees; the loop missed by ${apart(a0, a1).toFixed(1)}, now 0`)
  return { len: T0, at: (u) => closed(u + start) }
}

/** What the hips must do so that the standing foot stands, all the way round the stride. */
function rideOf(poses, hang) {
  const s = poses.map(shoes), n = s.length, low = s.map(q => Math.min(q.L.y, q.R.y))
  // a foot is down while it goes back at the pace of the rest of its stance, near the lowest it gets
  const down = s.map((q, i) => { const k = q.L.y < q.R.y ? 'L' : 'R', back = s[(i + 1) % n][k].z - s[(i - 1 + n) % n][k].z; return back < 0 && low[i] < Math.min(...low) + (hang ? 0.05 : 1) })
  let ride = low.map(y => -y)
  if (hang) for (let i = 0; i < n; i++) if (down[i] && !down[(i + 1) % n]) {
    let m = 1; while (!down[(i + m) % n] && m < n) m++
    const a = ride[i], b = ride[(i + m) % n]
    for (let k = 1; k < m; k++) { const u = k / m; ride[(i + k) % n] = a + (b - a) * u + hang * 4 * u * (1 - u) }
  }
  for (let pass = 0; pass < 2; pass++) ride = ride.map((y, i) => (ride[(i - 1 + n) % n] + 2 * y + ride[(i + 1) % n]) / 4)      // no corners
  // how fast the ground goes by under the foot that is down
  const v = []; for (let i = 0; i < n; i++) if (down[i]) { const k = s[i].L.y < s[i].R.y ? 'L' : 'R'; v.push((s[(i - 1 + n) % n][k].z - s[(i + 1) % n][k].z) * n / 2) }
  v.sort((a, b) => a - b)
  return { ride, pace: v[v.length >> 1], stands: down.filter(Boolean).length / n }
}

async function save(name, poses, len, ride) {
  const { doc } = await clip('walk.glb'), root = doc.getRoot(), buf = root.listBuffers()[0], node = Object.fromEntries(root.listNodes().map(n => [n.getName(), n]))
  root.listAnimations().forEach(a => { a.listSamplers().forEach(s => { s.getInput()?.dispose(); s.getOutput()?.dispose(); s.dispose() }); a.listChannels().forEach(c => c.dispose()); a.dispose() })
  const an = doc.createAnimation(name), n = poses.length, time = doc.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Float32Array([...Array(n + 1).keys()].map(i => i / n * len)))
  const put = (bone, path, type, rows) => { const s = doc.createAnimationSampler().setInput(time).setOutput(doc.createAccessor().setType(type).setBuffer(buf).setArray(new Float32Array(rows.flat()))).setInterpolation('LINEAR'); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node[bone]).setTargetPath(path).setSampler(s)) }
  R.joints.forEach((o, b) => {
    const rows = [], last = new T.Quaternion()
    for (let i = 0; i <= n; i++) { const q = poses[i % n][b].clone().normalize(); if (i && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last.copy(q); rows.push(q.toArray()) }
    put(o.name, 'rotation', 'VEC4', rows)
  })
  // up, in the space his hips move in
  R.toRest(); R.root.updateMatrixWorld(true)
  const hip = R.by.Hip, back = hip.parent.matrixWorld.clone().invert(), at = hip.getWorldPosition(new T.Vector3())
  put('Hip', 'translation', 'VEC3', [...Array(n + 1).keys()].map(i => at.clone().add(new T.Vector3(0, ride[i % n] / R.scale, 0)).applyMatrix4(back).toArray()))
  await write(name + '.glb', doc)
}

console.log('walk'); const walk = stride(await clip('walk.glb'), 1.17, true)
console.log('run'); const run = stride(await clip('run.glb'), 0.63, false)
const JOG_LEN = run.len + (walk.len - run.len) * (1 - JOG) * 0.62          // an easy step: nearer his walk's than his run's
for (const [name, k, len, hang] of [['jog', JOG, JOG_LEN, HANG * 0.7], ['sprint', 1, run.len, HANG]]) {
  const poses = [...Array(KEYS).keys()].map(i => k === 1 ? run.at(i / KEYS) : mix(walk.at(i / KEYS), run.at(i / KEYS), k))
  const { ride, pace, stands } = rideOf(poses, hang)
  await save(name, poses, len, ride)
  console.log(`${name}.glb  ${len.toFixed(3)} s a stride, covers ${(pace / len).toFixed(2)} units a second, a foot down ${(stands * 100).toFixed(0)}% of it, hips ${Math.min(...ride).toFixed(3)} to ${Math.max(...ride).toFixed(3)}`)
}
