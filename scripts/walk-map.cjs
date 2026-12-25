// Where can Eric walk? For each island: flood out from where he lands, one small step at a time, with the
// game's own footing rules, and draw what he reaches, what he cannot, and where he can get in but not out.
// usage: node scripts/walk-map.cjs <base, e.g. http://localhost:5173/> <outdir> [island filter] [grid]
// green: he walks there. yellow: tight. orange: ground he cannot reach. grey: under something solid. red: in but not out.
const { chromium } = require('playwright')
const sharp = require('sharp')
const fs = require('fs')
const base = process.argv[2], out = process.argv[3], filter = process.argv[4] || '', G = +(process.argv[5] || 0.15)
;(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
  const p = await (await b.newContext({ viewport: { width: 1366, height: 625 } })).newPage()
  p.on('pageerror', e => console.log('ERR', e.message))
  await p.goto(base, { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => !!window.__ew && document.getElementById('intro-close')?.closest('.is-open'), null, { timeout: 180000 })
  await p.waitForTimeout(800)
  await p.evaluate(() => document.getElementById('intro-close').click())
  await p.waitForTimeout(6000)
  const islands = await p.evaluate(() => {
    const { THREE } = window.__ew
    const spawn = window.__ew.stand.at
    let PG = window.__ew.photoPost.group; while (PG.parent && !PG.parent.isScene) PG = PG.parent
    const nameOf = o => o.userData?.name || o.name || ''
    let model = null
    PG.traverse(o => { if (!model && o.children.filter(c => nameOf(c).includes(':')).length > 10) model = o })
    const T = window.__t = { PG, model, nameOf, spawn }
    T.topOf = (o) => { while (o && o.parent !== model) o = o.parent; return o }
    T.where = (top) => {
      PG.updateMatrixWorld(true)
      const inv = PG.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), ctr = new THREE.Vector3()
      const pts = []
      top.traverse(o => {
        if (!o.isMesh || !o.geometry?.attributes?.position) return
        m.multiplyMatrices(inv, o.matrixWorld)
        const pos = o.geometry.attributes.position, stride = Math.max(1, Math.floor(pos.count / 600))
        for (let i = 0; i < pos.count; i += stride) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(m).clone())
      })
      for (const q of pts) ctr.add(q)
      const d = ctr.clone().normalize()
      let lat = 0
      for (const q of pts) { const al = q.dot(d); lat = Math.max(lat, Math.sqrt(Math.max(0, q.lengthSq() - al * al))) }
      return { dir: d, half: lat }
    }
    return Object.keys(window.__ew.world.dirs)
  })
  for (const isl of islands) {
    if (filter && !isl.includes(filter)) continue
    const t0 = Date.now()
    const r = await p.evaluate(({ isl, G }) => {
      const { THREE, footing: F } = window.__ew, T = window.__t, PG = T.PG
      const place = isl === 'pirate_ship' ? 'pirate' : isl.replace('_island', '')
      const top = T.model.children.find(c => T.nameOf(c) === (place === 'pirate' ? 'pirate:ship' : place + ':island'))
      const w = T.where(top)
      const half = w.half + 1.6, N = Math.ceil(half / G), W = 2 * N + 1
      const c = w.dir.clone()
      const ref = Math.abs(c.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
      const e1 = new THREE.Vector3().crossVectors(c, ref).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1)
      const RG = 11.6
      const dirOf = (i, j) => {
        const x = (i - N) * G, y = (j - N) * G, d = Math.hypot(x, y)
        if (d < 1e-9) return c.clone()
        const a = d / RG
        return c.clone().multiplyScalar(Math.cos(a)).addScaledVector(e1, Math.sin(a) * x / d).addScaledVector(e2, Math.sin(a) * y / d).normalize()
      }
      const cellOf = (dir) => {
        const al = Math.acos(Math.max(-1, Math.min(1, dir.dot(c)))), t = dir.clone().addScaledVector(c, -dir.dot(c))
        if (t.lengthSq() < 1e-12) return [N, N]
        t.normalize()
        return [Math.round(N + al * RG * t.dot(e1) / G), Math.round(N + al * RG * t.dot(e2) / G)]
      }
      // what is under each cell, seen from the sky: 0 nothing, 1 sea, 2 island ground, 3 other ground (dock, ship), +8 a solid prop over it
      const cls = new Uint8Array(W * W)
      const ray = new THREE.Raycaster()
      PG.updateMatrixWorld(true)
      const solids = F.walls.filter(m => F.kind.get(m) === 'solid')
      const q = PG.quaternion.clone()
      const propAt = {}
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const d = dirOf(i, j).applyQuaternion(PG.quaternion)
        ray.set(d.clone().multiplyScalar(40), d.clone().negate()); ray.firstHitOnly = true
        let best = null
        for (const m of F.floors) { const h = ray.intersectObject(m, false)[0]; if (h && (!best || h.distance < best.distance)) best = h }
        let k = 0
        if (best) { const n = T.nameOf(T.topOf(best.object)); k = n === 'planet:sea' || n === 'planet:core' ? 1 : n.endsWith(':island') ? 2 : 3 }
        let sb = null
        for (const m of solids) { const h = ray.intersectObject(m, false)[0]; if (h && (!sb || h.distance < sb.distance)) sb = h }
        if (sb && (!best || sb.distance < best.distance + 0.05)) { k += 8; propAt[j * W + i] = T.nameOf(T.topOf(sb.object)) }
        cls[j * W + i] = k
      }
      // flood from where he lands
      const startDir = isl === 'meadow_island' ? new THREE.Vector3().fromArray(T.spawn) : new THREE.Vector3().fromArray(window.__ew.world.dirs[isl])
      const reached = new Float32Array(W * W).fill(NaN)       // feet height where reached
      const ways = new Uint8Array(W * W)                      // bit per direction he can step
      const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
      let [si, sj] = cellOf(startDir)
      const feetAt = (i, j) => { window.__ew.put(dirOf(i, j).toArray(), 0); const f = F.floorAt(0, 0, Infinity); return f ? f.y : NaN }
      // the landing cell may be under something: take the nearest cell with open ground
      let found = false
      for (let rr = 0; rr < 12 && !found; rr++) for (let dj = -rr; dj <= rr && !found; dj++) for (let di = -rr; di <= rr && !found; di++) {
        const i = si + di, j = sj + dj
        if (Math.max(Math.abs(di), Math.abs(dj)) !== rr || cls[j * W + i] !== 2 && cls[j * W + i] !== 3) continue
        const y = feetAt(i, j)
        if (Number.isFinite(y)) { si = i; sj = j; reached[j * W + i] = y; found = true }
      }
      const queue = [[si, sj]]
      const v = new THREE.Vector3()
      let plans = 0
      while (queue.length) {
        const [i, j] = queue.shift(), id = j * W + i, feet = reached[id]
        window.__ew.put(dirOf(i, j).toArray(), 0)
        for (let k = 0; k < 8; k++) {
          const ni = i + DIRS[k][0], nj = j + DIRS[k][1]
          if (ni < 0 || nj < 0 || ni >= W || nj >= W) continue
          if (Math.hypot(ni - N, nj - N) > N) continue
          v.copy(dirOf(ni, nj)).applyQuaternion(PG.quaternion)
          const ox = v.x * feet, oz = v.z * feet, dist = Math.hypot(ox, oz), dx = ox / dist, dz = oz / dist
          plans++
          const s = F.plan(dx, dz, dist, feet, false)
          if (!s || s.slid) continue
          const f = F.standAt(dx * dist, dz * dist, feet + 0.75, feet)
          if (!f) continue
          ways[id] |= 1 << k
          const nid = nj * W + ni
          if (Number.isNaN(reached[nid])) { reached[nid] = Math.hypot(dist, f.y); queue.push([ni, nj]) }
        }
      }
      // can he get back to the start from each cell he reaches?
      const back = new Uint8Array(W * W)
      const rq = [[si, sj]]; back[sj * W + si] = 1
      while (rq.length) {
        const [i, j] = rq.shift()
        for (let k = 0; k < 8; k++) {
          const pi = i - DIRS[k][0], pj = j - DIRS[k][1]
          if (pi < 0 || pj < 0 || pi >= W || pj >= W) continue
          const pid = pj * W + pi
          if (back[pid] || Number.isNaN(reached[pid]) || !(ways[pid] & (1 << k))) continue
          back[pid] = 1; rq.push([pi, pj])
        }
      }
      PG.quaternion.copy(q); PG.updateMatrixWorld(true)
      // the things on and near this island, and the game's own props
      const things = []
      for (const o of T.model.children) {
        const n = T.nameOf(o)
        if (!n.includes(':') || n.endsWith(':island') || n.startsWith('planet:')) continue
        const ww = T.where(o), [i, j] = cellOf(ww.dir)
        if (i >= 0 && j >= 0 && i < W && j < W) things.push({ n, i, j, half: +ww.half.toFixed(2), kind: F.kind.get((() => { let mm = null; o.traverse(x => { if (!mm && x.isMesh) mm = x }); return mm })()) })
      }
      const inv = PG.matrixWorld.clone().invert()
      const E = window.__ew, built = { JUKEBOX: E.jukebox?.group, BOARD: E.board?.group, HUISIN: E.huiSin?.group, PHOTO: E.photoPost?.group, LUCKY: E.lucky?.group, SIGNPOST: E.waypost?.frame, POLE: E.summit?.frame, CRATER: E.lava?.frame }
      ;(E.cairns?.posts || []).forEach((o, i) => { built['cairn ' + (i + 1)] = o })
      ;(E.lava?.posts || []).forEach((o, i) => { built['column ' + (i + 1)] = o })
      ;(E.lava?.dams || []).forEach((o, i) => { built['.' + ' '.repeat(i)] = o })
      for (const [n, o] of Object.entries(built)) {
        if (!o) continue
        const [i, j] = cellOf(o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).normalize())
        if (i >= 0 && j >= 0 && i < W && j < W) things.push({ n, i, j, half: 0, kind: 'block' })
      }
      return { W, N, G, cls: [...cls], reached: [...reached].map(x => Number.isNaN(x) ? null : +x.toFixed(3)), ways: [...ways], back: [...back], start: [si, sj], things, plans, propAt }
    }, { isl, G })
    // draw
    const { W, cls, reached, ways, back, things, start } = r, S = 6
    const px = Buffer.alloc(W * S * W * S * 3)
    let nReach = 0, nTrap = 0, nBlockedGround = 0, nTight = 0
    const traps = [], tight = []
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const id = j * W + i, k = cls[id] & 7, solid = cls[id] & 8, re = reached[id] !== null
      let col
      const nways = [0, 1, 2, 3, 4, 5, 6, 7].filter(b => ways[id] & (1 << b)).length
      if (re && !back[id]) { col = [255, 40, 40]; nTrap++; traps.push([i, j]) }
      else if (re && k === 1) col = [40, 90, 160]
      else if (re) { col = nways <= 3 ? [230, 200, 60] : [70, 170, 90]; if (nways <= 3) { nTight++; tight.push([i, j]) } nReach++ }
      else if (solid) col = [120, 120, 130]
      else if (k === 2 || k === 3) { col = [235, 130, 40]; nBlockedGround++ }
      else if (k === 1) col = [20, 40, 80]
      else col = [0, 0, 0]
      if (i === start[0] && j === start[1]) col = [255, 255, 255]
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = ((j * S + y) * W * S + i * S + x) * 3; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2] }
    }
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${W * S}">` + things.map(t =>
      `<circle cx="${t.i * S + 3}" cy="${t.j * S + 3}" r="2.5" fill="${t.kind === 'through' ? '#fff' : t.kind === 'block' ? '#f0f' : '#000'}"/><text x="${t.i * S + 7}" y="${t.j * S + 6}" font-family="Arial" font-size="11" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">${esc(t.n.replace(/^[a-z]+:/, ''))}</text>`).join('') + '</svg>'
    await sharp(px, { raw: { width: W * S, height: W * S, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(`${out}/${isl}.png`)
    fs.writeFileSync(`${out}/${isl}.json`, JSON.stringify({ W, N: r.N, G: r.G, start, things, traps, tight, propAt: r.propAt }))
    console.log(isl.padEnd(16), `grid ${W}x${W}`, 'reached', nReach, '| trap cells', nTrap, '| ground not reached', nBlockedGround, '| tight cells', nTight, '|', ((Date.now() - t0) / 1000).toFixed(0) + 's', r.plans, 'steps tried')
  }
  await b.close()
})().catch(e => { console.log('FAILED', e.message); process.exit(1) })
