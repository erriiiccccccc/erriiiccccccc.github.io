/**
 * Walk test: a scripted visitor goes round the whole world and reports anything broken.
 *
 *   npm run walk              every size below
 *   npm run walk -- 390x844   just the sizes named (comma separated)
 *
 * It starts its own dev server (the dev build exposes window.__ew, which lets the script warp instead
 * of walking), then at each screen size: closes the intro, dives into all six islands, plays every
 * project on Mountain, opens each Meadow close-up (Jukebox, Doodle Wall, Lucky) and the Island Map,
 * sits him down to fish, looks through the telescope, opens a project from its cairn and a role
 * from its basalt column, and (with a keyboard) walks the clear ways to the crater and the flag, which F raises.
 *
 * A run fails on: a page error, a console error, a request that failed or came back 4xx/5xx, a step
 * that threw, a project whose clip did not play, or text inside a panel that is cut off or off screen.
 * A picture of every step is saved in .walk/ for a look by eye.
 *
 * Runs on your machine only (it needs a real GPU and about three minutes); nothing here runs on GitHub.
 * The contact form's send is stubbed, so no email goes out.
 */
import { chromium } from 'playwright'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createServer } from 'node:net'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, '.walk')
const ALL_SIZES = [[1536, 703], [1280, 585], [390, 844], [844, 390]]      // two laptops, a phone upright, a phone on its side
const want = process.argv[2] ? process.argv[2].split(',') : null
// Any size can be asked for by name, not only the usual four: `node scripts/walk.mjs 667x375` walks a small phone on its side.
const SIZES = want ? want.map(s => s.split('x').map(Number)) : ALL_SIZES
if (SIZES.some(([w, h]) => !(w >= 280 && h >= 280))) { console.error('Sizes are given as WIDTHxHEIGHT, with commas between them. The usual ones: ' + ALL_SIZES.map(s => s.join('x')).join(', ')); process.exit(1) }

// Runs in the page: text inside any open panel that is cut off, or off screen with no way to scroll to it.
const AUDIT = () => {
  const vw = innerWidth, vh = innerHeight, bad = []
  const roots = [...document.querySelectorAll('#world-panel, #about-overlay, .cu, [id^="cu-"], #map-overlay, #stargaze.is-open, #typing.is-open')].filter(r => r.offsetParent !== null || getComputedStyle(r).position === 'fixed')
  const scrolls = (e) => {
    for (let p = e.parentElement; p; p = p.parentElement) {
      const c = getComputedStyle(p)
      if ((c.overflowY === 'auto' || c.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1) return true
      if ((c.overflowX === 'auto' || c.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true
    }
    return false
  }
  for (const r of roots) for (const e of r.querySelectorAll('*')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    if (e.closest('.sr-only')) continue                                  // for screen readers: clipped on purpose
    const cs = getComputedStyle(e)
    if (cs.textOverflow === 'ellipsis') continue                         // a visitor's own title, shortened with an ellipsis by design
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue
    const b = e.getBoundingClientRect()
    if (!b.width || !b.height) continue
    // the Typing Desk's words roll through a window three lines high: the lines still to come are below it on purpose
    const win = e.closest('.td-lines')?.parentElement.getBoundingClientRect()
    if (win && (b.top >= win.bottom - 1 || b.bottom <= win.top + 1)) continue
    let hidden = false
    for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.visibility === 'hidden' || +c.opacity < 0.05 || c.display === 'none') { hidden = true; break } }
    if (hidden) continue
    const label = (e.className?.toString().slice(0, 30) || e.tagName) + ' "' + e.textContent.trim().slice(0, 28) + '"'
    if (cs.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 3)) bad.push('cut off: ' + label)
    else if ((b.right > vw + 2 || b.left < -2 || b.bottom > vh + 2 || b.top < -2) && !scrolls(e)) bad.push(`off screen: ${label} [${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)}]`)
  }
  return bad.slice(0, 12)
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
    s.on('error', reject)
  })
}
async function waitFor(url) {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) return } catch { /* not up yet */ } await sleep(500) }
  throw new Error('Dev server did not start: ' + url)
}

const PORT = await freePort()
const BASE = `http://127.0.0.1:${PORT}/`
const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: true, cwd: root })
// only the pictures this run retakes, so two runs at different sizes can go side by side
if (!want) rmSync(OUT, { recursive: true, force: true })
else for (const f of existsSync(OUT) ? readdirSync(OUT) : []) if (SIZES.some(([w, h]) => f.startsWith(`${w}x${h}-`))) rmSync(join(OUT, f), { force: true })
mkdirSync(OUT, { recursive: true })

let problems = 0
try {
  await waitFor(BASE)
  // Full Chromium, not the headless shell: the shell has no real GPU path and stalls about once a second.
  const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--disable-blink-features=AutomationControlled'] })
  for (const [w, h] of SIZES) {
    const phone = Math.min(w, h) < 500, tag = `${w}x${h}`
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone })
    const p = await ctx.newPage()
    const errs = []
    p.on('pageerror', e => errs.push('page error: ' + e.message.slice(0, 160)))
    p.on('console', m => { if (m.type() === 'error') errs.push('console error: ' + m.text().slice(0, 160)) })
    // A clip that is dropped because the visitor flicked to the next project is a cancelled request, not a fault.
    p.on('requestfailed', r => { if (!/web3forms|google|flagcdn/.test(r.url()) && !(/\.(webm|mp4)(\?|$)/.test(r.url()) && /ABORTED/.test(r.failure()?.errorText || ''))) errs.push('request failed: ' + r.url().slice(-70)) })
    p.on('response', r => { if (r.status() >= 400) errs.push(`HTTP ${r.status()}: ${r.url().slice(-70)}`) })
    await p.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => /web3forms/.test(String(u)) ? Promise.resolve(new Response('{"success":true}')) : f(u, o) })

    const step = async (name, fn) => {
      const n0 = errs.length
      try { await fn() } catch (e) { errs.push('step threw: ' + e.message.split('\n')[0].slice(0, 140)) }
      const flags = await p.evaluate(AUDIT).catch(e => ['audit failed: ' + e.message.slice(0, 80)])
      await p.screenshot({ path: join(OUT, `${tag}-${name}.png`) })
      const found = [...errs.slice(n0), ...flags]
      problems += found.length
      console.log(`${found.length ? 'FAIL' : ' ok '} [${tag}] ${name}`)
      for (const x of found) console.log('       ' + x)
    }
    const closePanel = async () => {
      await p.keyboard.press('Escape'); await p.waitForTimeout(2200)
      await p.evaluate(() => document.querySelector('#world-panel.is-open .wp-close, #about-overlay.is-open .about-close')?.click())
      await p.waitForTimeout(1200)
    }

    await p.goto(BASE, { waitUntil: 'domcontentloaded' })
    await p.waitForFunction(() => !!window.__ew && document.getElementById('intro-close')?.closest('.is-open'), null, { timeout: 180000 })
    await p.waitForTimeout(800)
    await p.evaluate(() => document.getElementById('intro-close').click())
    await p.waitForTimeout(1500)
    await p.evaluate(() => { const x = document.getElementById('intro-close'); if (x?.closest('.is-open')) x.click() })
    await p.waitForTimeout(3500)
    await step('00-world', async () => {})

    const order = await p.evaluate(() => window.__ew.order)
    let i = 1
    for (const island of order) {
      await step(`0${i++}-${island}`, async () => {
        await p.evaluate(n => window.__ew.dive(n), island)
        await p.waitForTimeout(island === 'meadow_island' ? 5000 : 7500)
        if (island === 'meadow_island') await p.waitForSelector('#about-overlay.is-open', { timeout: 15000 })
        // Arctic opens Hui Sin's stage on the snow (the panel only if her model never loaded)
        else if (island === 'arctic_island') await p.waitForSelector('#hs-stage.is-ready .hss-pill, #world-panel.is-open', { timeout: 15000 })
        else await p.waitForSelector('#world-panel.is-open', { timeout: 15000 })
      })
      if (island === 'mountain_island') {
        await step('05b-project-clips', async () => {
          const res = await p.evaluate(async () => {
            const out = []
            for (let k = 0; k < 40; k++) {
              const tab = document.getElementById('gh-tab-' + k)
              if (!tab) break
              tab.click()
              await new Promise(r => setTimeout(r, 2600))
              const vids = [...document.querySelectorAll('.gh-media video')]
              const live = vids.find(v => !v.paused)
              out.push(live ? (live.classList.contains('is-on') ? 'playing' : 'playing but hidden') : vids.length ? 'paused' : 'cover')
            }
            return out
          })
          const bad = res.map((r, k) => [k + 1, r]).filter(([, r]) => r === 'paused' || r === 'playing but hidden')
          if (!res.length) throw new Error('no project tiles found')
          if (bad.length) throw new Error('project clips not playing: ' + bad.map(([k, r]) => `${k} ${r}`).join(', '))
        })
      }
      await closePanel()
    }

    const pois = await p.evaluate(() => window.__ew.pois.map(x => x.key).filter(k => !['fishing', 'scope', 'desk', 'cairn', 'basalt', 'flagpole', 'logbook', 'paraglider', 'cannon'].includes(k)))
    await p.evaluate(() => window.__ew.dive('meadow_island')); await p.waitForTimeout(4500); await closePanel()
    for (const key of pois) {
      await step(`10-closeup-${key}`, async () => { await p.evaluate(k => window.__ew.openPoi(k), key); await p.waitForTimeout(4500) })
      await p.keyboard.press('Escape'); await p.waitForTimeout(2500)
    }
    // the fishing chair has to be walked to: stand him by it, sit him down, and see that he casts
    await step('11-fishing', async () => {
      await p.evaluate(() => { const at = window.__ew.fishing.spot.frame.position; window.__ew.put([at.x, at.y - 0.5, at.z + 0.6]) })
      await p.waitForFunction(() => window.__ew.anim.canSit, null, { timeout: 15000 }); await p.waitForTimeout(900)
      await p.evaluate(() => window.__ew.openPoi('fishing')); await p.waitForTimeout(7000)
      const state = await p.evaluate(() => window.__ew.fishing.state)
      if (!['cast', 'wait', 'bite'].includes(state)) throw new Error('he is not fishing: ' + state)
    })
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200)
    // the telescope: the sky opens on The Leaf, which names itself, and Escape steps back
    await p.evaluate(() => window.__ew.dive('meadow_island')); await p.waitForTimeout(4500); await closePanel()
    await step('12-telescope', async () => {
      await p.evaluate(() => { localStorage.removeItem('ew-stars'); window.__ew.openPoi('scope') })
      await p.waitForFunction(() => window.__ew.stars?.state === 'on', null, { timeout: 15000 })
      await p.waitForFunction(() => window.__ew.stars.found.has('leaf') && document.querySelector('.sg-card.is-up b')?.textContent === 'The Leaf', null, { timeout: 15000 })
      await p.evaluate(() => window.__ew.stars.look(51, 30)); await p.waitForTimeout(2600)      // an island's: the Warp button is on the card
      if (await p.evaluate(() => document.querySelector('.sg-warp').hidden)) throw new Error('no Warp on an island constellation')
    })
    await p.keyboard.press('Escape'); await p.waitForTimeout(1800)
    if (await p.evaluate(() => window.__ew.stars.isOpen())) { problems++; console.log(`FAIL [${tag}] the telescope's sky did not close`) }
    // the Typing Desk: the test opens on the monitor (a phone: in its panel), two words typed are counted, and Escape steps back.
    // Nothing is put on the board.
    await p.evaluate(() => window.__ew.dive('meadow_island')); await p.waitForTimeout(4500); await closePanel()
    await step('12-desk', async () => {
      await p.evaluate(() => window.__ew.openPoi('desk'))
      await p.waitForFunction(() => window.__ew.typing.isOpen(), null, { timeout: 15000 }); await p.waitForTimeout(1500)
      const words = await p.evaluate(() => { document.querySelector('.td--phone .td-input')?.focus(); return window.__ew.typing.run.words.slice(0, 2) })
      await p.keyboard.type(words.join(' ') + ' ', { delay: 60 }); await p.waitForTimeout(400)
      const got = await p.evaluate(() => ({ typed: window.__ew.typing.run.typed.slice(0, 2), state: window.__ew.typing.run.state }))
      if (got.state !== 'running' || got.typed.join(' ') !== words.join(' ')) throw new Error('the desk did not take the typing: ' + JSON.stringify(got))
    })
    await p.keyboard.press('Escape'); await p.waitForTimeout(1800)
    if (await p.evaluate(() => window.__ew.typing.isOpen() || window.__ew.desk.down.some(d => d > 0.5))) { problems++; console.log(`FAIL [${tag}] the Typing Desk did not close, or a key stayed down`) }
    // a cairn opens the Game Hub at its own project, and a basalt column opens Strata at its own layer
    const standBy = (at) => p.evaluate(([x, y, z]) => {
      const T = window.__ew.THREE, a = new T.Vector3(x, y, z), side = new T.Vector3().crossVectors(a, new T.Vector3(0.3, 1, 0.2)).normalize()
      window.__ew.put(a.addScaledVector(side, 0.8).toArray())
    }, at)
    await step('13-cairn', async () => {
      // (the cairns stand on the outer edge of a ledge round the peak: he stands on the trail beside one, not off its edge)
      await p.evaluate(() => {
        const ew = window.__ew, c = ew.cairns.posts[4].position
        let best = null, d = Infinity
        for (const q of ew.peak.line) { const g = ew.groundAt('mountain_island', q.u, q.v); if (g && g.distanceTo(c) < d) { d = g.distanceTo(c); best = g } }
        ew.put(best.toArray())
      })
      await p.waitForFunction(() => window.__ew.cairns.near >= 0 && window.__ew.near === 'cairn', null, { timeout: 15000 })
      const want = await p.evaluate(() => document.querySelector('#sub-popup .tc-word, #sub-popup .tc-ti')?.textContent.trim())
      await p.evaluate(() => window.__ew.openPoi('cairn'))
      await p.waitForSelector('#world-panel.is-open', { timeout: 15000 }); await p.waitForTimeout(2500)
      const got = await p.evaluate(() => document.querySelector('.gh-title')?.textContent.trim() || '')
      if (!want || got !== want) throw new Error(`the cairn said "${want}" and the Game Hub opened on "${got}"`)
    })
    await closePanel()
    await step('14-basalt', async () => {
      await p.evaluate(() => { const l = window.__ew.lava, a = l.at[5], f = l.faces[5].clone().sub(a).normalize(); window.__ew.put(a.clone().addScaledVector(f, 0.95).toArray()) })
      await p.waitForFunction(() => window.__ew.lava.near === 5 && window.__ew.near === 'basalt', null, { timeout: 15000 })
      await p.evaluate(() => window.__ew.openPoi('basalt'))
      await p.waitForSelector('#world-panel.is-open', { timeout: 15000 }); await p.waitForTimeout(2500)
    })
    await closePanel()
    // the clear ways: hold W from where each island is walked onto, up to its crater and its flag, and he must never stop
    // (points in paces east and north of the island's middle; the last number is how near the end counts as there)
    if (!phone) {
      // (Mountain's way is the trail itself, read from the game: a ledge round the peak, from the shore to the top)
      const trail = await p.evaluate(() => { const L = window.__ew.peak?.line; if (!L) return null; const out = [[L[0].u, L[0].v]]; let d = 0, last = 0; for (let i = 1; i < L.length; i++) { d += Math.hypot(L[i].u - L[i - 1].u, L[i].v - L[i - 1].v); if (d - last > 1.1 || i === L.length - 1) { out.push([L[i].u, L[i].v]); last = d } } return out })
      if (!trail) throw new Error('Mountain has no peak')
      // (the trail comes out on the edge of the flat top: the pole is a few steps on, in the middle)
      trail.push(await p.evaluate(() => window.__ew.pacesAt('mountain_island', window.__ew.summit.foot)))
      const WAYS = [
        ['lava_island', 'the columns to the volcano', [[-7.6, -1.9], [-6.5, -2.0], [-5.9, -1.7], [-5.2, -0.7], [-4.4, 0.5], [-3.3, 1.6], [-2.4, 0.9], [-1.7, 2.3], [-1.6, 3.6], [2.6, 3.1]], 3.4],
        ['lava_island', 'the north shore to the volcano', [[2.25, 6.8], [2.6, 3.1]], 3.4],
        ['mountain_island', 'the trail to the flag', trail, 0.7],
      ]
      await step('15-clear-ways', async () => {
        for (const [isl, name, pts, near] of WAYS) {
          const at = ([u, v]) => p.evaluate(([isl, u, v]) => window.__ew.groundAt(isl, u, v)?.toArray(), [isl, u, v])
          const first = await at(pts[0])
          if (!first) throw new Error(`${name}: its first point is off the island`)
          await p.evaluate(a => window.__ew.put(a, 0), first); await p.waitForTimeout(900)
          for (let k = 1; k < pts.length; k++) {
            const goal = await at(pts[k])
            if (!goal) throw new Error(`${name}: point ${k} is off the island`)
            const want = k === pts.length - 1 ? near : 0.4
            let best = Infinity, stuck = 0, there = false
            await p.keyboard.down('w')
            try {
              for (let n = 0; n < 150 && !there; n++) {
                const d = await p.evaluate(g => window.__ew.faceTo(g), goal)
                if (d < want) there = true
                else { stuck = d > best - 0.02 ? stuck + 1 : 0; best = Math.min(best, d); if (stuck > 6) break; await p.waitForTimeout(160) }
              }
            } finally { await p.keyboard.up('w') }
            if (!there) throw new Error(`${name}: he stopped ${best.toFixed(1)} short of point ${k} of ${pts.length - 1}`)
          }
        }
      })
      // he is at the pole now: walking up to it does nothing, F hauls the flag up
      await step('16-flag', async () => {
        await p.waitForFunction(() => window.__ew.near === 'flagpole', null, { timeout: 15000 })
        if (await p.evaluate(() => window.__ew.summit.raised)) throw new Error('the flag went up before F')
        await p.keyboard.press('f'); await p.waitForTimeout(1500)
        if (!(await p.evaluate(() => window.__ew.summit.raised))) throw new Error('F at the pole did not raise the flag')
        await p.waitForTimeout(8500)
      })
    }
    // the summit logbook: F by it opens the book (nothing is signed), and Escape closes it
    await step('17-logbook', async () => {
      await p.evaluate(() => { const b = window.__ew.book, top = window.__ew.summit.foot; window.__ew.put(b.foot.clone().lerp(top, 0.45).toArray()) })
      await p.waitForFunction(() => window.__ew.near === 'logbook', null, { timeout: 15000 })
      await p.evaluate(() => window.__ew.openPoi('logbook'))
      await p.waitForFunction(() => window.__ew.logbook.isOpen(), null, { timeout: 15000 }); await p.waitForTimeout(1500)
    })
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200)
    if (await p.evaluate(() => window.__ew.logbook.isOpen())) { problems++; console.log(`FAIL [${tag}] the Summit Logbook did not close`) }
    // the paraglider: from beside the wing he flies down and lands by base camp, on his feet and free to walk
    await step('18-paraglider', async () => {
      await p.evaluate(() => { const g = window.__ew.glider, top = window.__ew.summit.foot; window.__ew.put(g.foot.clone().lerp(top, 0.2).toArray()) })
      await p.waitForFunction(() => window.__ew.near === 'paraglider', null, { timeout: 15000 })
      await p.evaluate(() => window.__ew.openPoi('paraglider'))
      await p.waitForFunction(() => window.__ew.glide.state === 'fly' && window.__ew.glide.s > 0.4, null, { timeout: 30000 })
      if (!(await p.evaluate(() => window.__ew.glider.rig.visible))) throw new Error('he is flying with no wing')
    })
    await step('19-landed', async () => {
      await p.waitForFunction(() => !window.__ew.glide.on, null, { timeout: 30000 }); await p.waitForTimeout(1500)
      const off = await p.evaluate(() => { const ew = window.__ew, him = ew.planet.worldToLocal(new ew.THREE.Vector3(0, 12, 0)); return { far: +(him.angleTo(ew.glide.route.land) * 12).toFixed(2), wing: ew.glider.rig.visible } })
      if (off.wing || !(off.far < 0.6)) throw new Error('he did not land where the flight ends: ' + JSON.stringify(off))
    })
    // the cannon: a named show goes up, its card says what it was, and a Legendary is not cut short by another F
    await step('20-cannon', async () => {
      await p.evaluate(() => window.__ew.dive('pirate_ship')); await p.waitForTimeout(4500); await closePanel()
      await p.evaluate(() => { const ew = window.__ew, at = ew.planet.worldToLocal(ew.cannon.group.getWorldPosition(new ew.THREE.Vector3())); ew.put(at.toArray().map(n => n / at.length()), 0) })
      await p.waitForTimeout(2500)
      await p.evaluate(() => window.__ew.fire('kamuro')); await p.waitForTimeout(3600)
      const said = await p.evaluate(() => ({ up: document.body.classList.contains('moment-up'), found: window.__ew.luck.seen.size, sparks: window.__ew.fireworks.sim.count }))
      if (!said.up || said.found !== 1 || !(said.sparks > 500)) throw new Error('the cannon did not show and name its show: ' + JSON.stringify(said))
    })
    await step('21-legendary', async () => {
      await p.waitForFunction(() => window.__ew.cannon.ready && !window.__ew.fireworks.sim.busy, null, { timeout: 30000 })
      await p.evaluate(() => window.__ew.fire('finale')); await p.waitForTimeout(3500)
      const chain = await p.evaluate(() => window.__ew.luck.chain)
      await p.evaluate(() => window.__ew.openPoi('cannon')); await p.waitForTimeout(3600)
      const now = await p.evaluate(() => ({ chain: window.__ew.luck.chain, sparks: window.__ew.fireworks.sim.count, sky: document.body.classList.contains('sky-watch') }))
      if (now.chain !== chain || !now.sky || !(now.sparks > 300)) throw new Error('the Grand Finale was cut short or not watched: ' + JSON.stringify({ chain, ...now }))
    })
    await p.waitForFunction(() => !document.body.classList.contains('sky-watch'), null, { timeout: 40000 }); await p.waitForTimeout(800)
    if (!phone) {
      await step('22-map', async () => { await p.keyboard.press('m'); await p.waitForTimeout(1800) })
      await p.keyboard.press('Escape')
    }
    await ctx.close()
  }
  await browser.close()
} catch (err) {
  console.error(err)
  problems++
} finally {
  // On Windows the server runs under a shell and npx, and killing the shell leaves it running, so the whole tree goes.
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
    else server.kill('SIGTERM')
  } catch { /* already gone */ }
}

console.log(problems ? `\nWALK FAILED: ${problems} problem(s). Pictures are in .walk/` : '\nWALK OK. Pictures are in .walk/')
process.exit(problems ? 1 : 0)
