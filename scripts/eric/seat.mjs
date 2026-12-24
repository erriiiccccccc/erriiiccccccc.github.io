// His fishing clips, four files in assets/source (not in git), made into one small one: public/locomotionNEW/seat.glb.
//
//   node scripts/eric/seat.mjs
//
// The fishing clips were made standing up. He sits: so the sitting clip has him below the waist and a fishing clip
// from the waist up, and his head can also come from the clip in which he looks about. Nothing is posed here, each
// bone only keeps the clip it is wanted from: sit (hips and legs), wait, cast (waist, arms and head), look (head).
import { readdirSync } from 'node:fs'
import { prune, resample, dedup } from '@gltf-transform/functions'
import { read, write } from './rig.mjs'

const SRC = new URL('../../assets/source/', import.meta.url)
const FROM = { sit: 'eric-sit.glb', wait: 'eric-fish-wait.glb', cast: 'eric-fish-cast.glb', look: 'eric-sit-looking.glb' }
const missing = Object.values(FROM).filter(f => !readdirSync(SRC).includes(f))
if (missing.length) { console.error('Not in assets/source: ' + missing.join(', ')); process.exit(1) }

const out = await read(new URL(FROM.sit, SRC)), root = out.getRoot(), buffer = root.listBuffers()[0]
const nodes = Object.fromEntries(root.listNodes().map(n => [n.getName(), n]))
const under = (name) => { const s = new Set(); (function go(n) { s.add(n.getName()); n.listChildren().forEach(go) })(nodes[name]); return s }
const upper = under('Waist'), head = under('NeckTwist01')
const keeps = { sit: b => !upper.has(b), wait: b => upper.has(b), cast: b => upper.has(b), look: b => head.has(b) }
root.listAnimations().forEach(a => a.dispose())

for (const [name, file] of Object.entries(FROM)) {
  const src = (await read(new URL(file, SRC))).getRoot().listAnimations()[0], an = out.createAnimation(name)
  for (const c of src.listChannels()) {
    const bone = c.getTargetNode().getName(), path = c.getTargetPath()
    if (!keeps[name](bone) || !(path === 'rotation' || (path === 'translation' && bone === 'Hip'))) continue
    const s = c.getSampler(), copy = (a) => out.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buffer)
    const to = out.createAnimationSampler().setInput(copy(s.getInput())).setOutput(copy(s.getOutput())).setInterpolation(s.getInterpolation())
    an.addSampler(to).addChannel(out.createAnimationChannel().setTargetNode(nodes[bone]).setTargetPath(path).setSampler(to))
  }
}
await out.transform(resample({ tolerance: 4e-4 }), dedup(), prune({ keepLeaves: true }))
await write('seat.glb', out)
console.log('seat.glb: ' + root.listAnimations().map(a => `${a.getName()} ${a.listChannels().length} bones`).join(', '))
