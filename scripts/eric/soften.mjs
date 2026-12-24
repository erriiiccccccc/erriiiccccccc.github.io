// Makes Eric's baggy clothes bend better: public/locomotionNEW/ericlowpolyskeleton.glb -> eric.glb. The same
// mesh, texture and bones; standing still he looks the same. What changes is which bones hold what.
//
//   The cloth    where a bend stretches or crushes it badly (measured in his own clips), the hold passes from
//                one bone to the next over several points and not between two neighbours.
//   The shoes    are pieces of their own that go up inside the trouser legs. They belong to the feet, laces
//                too (the left ones hung on his shin). The part hidden in the trouser leg is drawn in, so
//                that it no longer comes out through the cloth behind when he lifts his heel.
//
//   node scripts/eric/soften.mjs
import { rig, clip, turnAt, write } from './rig.mjs'

const CLIPS = ['walk.glb', 'jog.glb', 'sprint.glb', 'climb.glb', 'idlegreet.glb', 'idlecall.glb']
const ROUNDS = 10            // how far a hard change of hold is spread
const R = await rig(), B = R.names.length, bone = Object.fromEntries(R.names.map((n, i) => [n, i]))
const rest = R.skin(), h = (i) => (rest[i][1] - R.low) * R.scale
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// points that share a place are one point (the mesh is cut along its texture's seams), and the pieces it is made of
const at = new Map(), id = R.pos.map((p) => { const k = p.map(v => v.toFixed(5)).join(); if (!at.has(k)) at.set(k, at.size); return at.get(k) }), N = at.size
const next = [...Array(N)].map(() => new Set()), up = [...Array(N).keys()], top = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a }
for (let t = 0; t < R.idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = id[R.idx[t + a]], y = id[R.idx[t + b]]; if (x === y) continue; next[x].add(y); next[y].add(x); up[top(x)] = top(y) }
const one = [...Array(N)]; id.forEach((k, i) => { one[k] ??= i })                       // one of the mesh's points for each
const hold = one.map(i => { const v = new Float64Array(B); R.w[i].forEach((w, a) => { v[R.j[i][a]] += w }); return v })
const pieces = new Map(); for (let k = 0; k < N; k++) { const p = top(k); if (!pieces.has(p)) pieces.set(p, []); pieces.get(p).push(k) }
const list = [...pieces.values()].map(ks => ({ ks, lo: Math.min(...ks.map(k => h(one[k]))), hi: Math.max(...ks.map(k => h(one[k]))) }))
const cloth = list.filter(p => p.lo < 0.2 && p.hi > 1).sort((a, b) => b.ks.length - a.ks.length)[0]
const shod = list.filter(p => p.hi < 0.22), side = (k) => rest[one[k]][0] * Math.sign(R.by.L_Foot.getWorldPosition(R.root.position.clone()).x) > 0 ? 'L' : 'R'

// ── the shoes ──
let laces = 0, drawn = 0
for (const s of 'LR') {
  const mine = shod.filter(p => side(p.ks[0]) === s).sort((a, b) => b.ks.length - a.ks.length), shoe = mine[0], ankle = R.by[s + '_Foot'].getWorldPosition(R.root.position.clone())
  const shin = R.names.map((n, i) => n.startsWith(s + '_Calf') || n.startsWith(s + '_Thigh') ? i : -1).filter(i => i >= 0), foot = bone[s + '_Foot']
  for (const k of shoe.ks) {
    const v = hold[k], y = h(one[k]), keep = 0.75 * smooth(0.115, 0.18, y)                 // only its very top, inside the trouser leg, gives with the shin
    let w = 0; for (const b of shin) { w += v[b]; v[b] = 0 }
    const rest1 = 1 - w; v.forEach((x, b) => { if (rest1 > 0) v[b] = x / rest1 * (1 - keep) }); if (rest1 <= 0) v[foot] = 1 - keep
    v[bone[s + '_CalfTwist02']] += keep
  }
  for (const p of mine.slice(1)) { laces++; for (const k of p.ks) {                       // each lace goes with the bit of shoe it lies on
    const a = rest[one[k]]; let best = null, d = Infinity
    for (const q of shoe.ks) { const b = rest[one[q]], l = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (l < d) { d = l; best = q } }
    hold[k].set(hold[best])
  } }
  // and what is up the trouser leg behind is drawn in
  const inShoe = new Set(shoe.ks)
  id.forEach((k, i) => { if (!inShoe.has(k)) return; const p = R.pos[i], q = rest[i], y = h(i), by = 0.16 * smooth(0.1, 0.15, y) * smooth(0.02, -0.035, (q[2] - ankle.z) * R.scale); if (by <= 0) return; drawn++; p[0] += (ankle.x - q[0]) * by * 0.8; p[2] += (ankle.z - q[2]) * by })
}

// ── the cloth ── where does it fold badly?
const E = []; for (const k of cloth.ks) for (const b of next[k]) if (b > k) E.push([k, b])
const far = (p, [a, b]) => Math.hypot(p[one[a]][0] - p[one[b]][0], p[one[a]][1] - p[one[b]][1], p[one[a]][2] - p[one[b]][2]), L = E.map(e => far(rest, e)), sore = new Float64Array(N)
for (const f of CLIPS) { const c = await clip(f); for (let i = 0; i < 12; i++) {
  R.toRest(); R.joints.forEach(o => { const t = c.tr[o.name]?.rotation; if (t) o.quaternion.copy(turnAt(t, i / 12 * c.len)) })
  const p = R.skin(); E.forEach((e, n) => { const l = far(p, e); if (Math.max(l, L[n]) * R.scale < 0.01) return; const s = Math.abs(Math.log((l + 1e-6) / (L[n] + 1e-6))); for (const k of e) sore[k] = Math.max(sore[k], s) })
} }
R.toRest()
// (not round his waist: hoodie and trousers meet there, and passing the hold between them made his climb worse)
let ease = sore.map((s, k) => one[k] !== undefined && /Spine|Waist|Pelvis|Hip|Clavicle/.test(R.boss(one[k])) ? 0 : smooth(0.3, 0.75, s))
for (let pass = 0; pass < 3; pass++) { const was = ease.slice(); for (const k of cloth.ks) for (const b of next[k]) if (!/Spine|Waist|Pelvis|Hip/.test(R.boss(one[k]))) ease[k] = Math.max(ease[k], was[b] * 0.82) }       // and a little way round it
const feet = R.names.map((n, i) => /Foot|Toe/.test(n) ? i : -1).filter(i => i >= 0)
for (const k of cloth.ks) for (const b of feet) if (hold[k][b]) { hold[k][bone[R.names[b][0] + '_CalfTwist02']] += hold[k][b]; hold[k][b] = 0 }       // a trouser leg is never held by a foot
for (let pass = 0; pass < ROUNDS; pass++) {
  const was = hold.map(v => v.slice())
  for (const k of cloth.ks) { if (ease[k] < 0.01) continue
    const m = new Float64Array(B); let n = 0
    for (const b of next[k]) { const l = 1 / (1e-4 + Math.hypot(...[0, 1, 2].map(c => rest[one[k]][c] - rest[one[b]][c])));  n += l; was[b].forEach((x, i) => { m[i] += x * l }) }
    if (n) hold[k] = was[k].map((x, i) => x + (m[i] / n - x) * 0.6 * ease[k])
  }
}

// ── back onto the mesh: the four that hold each point most ──
const W = R.prim.getAttribute('WEIGHTS_0'), J = R.prim.getAttribute('JOINTS_0'), P = R.prim.getAttribute('POSITION')
const four = hold.map(v => { const o = [...v.keys()].filter(i => v[i] > 1e-4).sort((a, b) => v[b] - v[a]).slice(0, 4); while (o.length < 4) o.push(-1); const s = o.reduce((a, i) => a + (i < 0 ? 0 : v[i]), 0); return { j: o.map(i => Math.max(0, i)), w: o.map(i => i < 0 ? 0 : v[i] / s) } })
const touched = new Set([...cloth.ks.filter(k => ease[k] >= 0.01), ...shod.flatMap(p => p.ks)])
const wa = new Float32Array(R.n * 4)
for (let i = 0; i < R.n; i++) { const k = id[i]; if (touched.has(k)) { wa.set(four[k].w, i * 4); J.setElement(i, four[k].j) } else wa.set(R.w[i], i * 4); P.setElement(i, R.pos[i]) }
W.setArray(wa).setNormalized(false)
await write('eric.glb', R.doc)
console.log(`eric.glb: ${touched.size} of ${N} points held differently, ${laces} laces tied to their shoes, ${drawn} points drawn in inside the trouser legs`)
