// The hand-over itself: the last frame of the loading screen against the first frame of the real planet.
//
// The loading screen shows a picture of the planet (public/loader-planet.webp) and, once the world is
// ready, the real planet takes its place (revealRealPlanet in main.js). `npm run test:loader` checks
// that the saved picture is still a picture of this planet. This checks the swap as the visitor gets
// it: with ?handover the page draws the frame before the swap and the frame after it, on its own
// canvas at the loading camera, and hands both back. If the two differ, something jumps: a prop the
// picture does not have, one drawn twice, one that only appears once the real planet is in.
//
//   npm run test:handover                 check it at a laptop size and a phone size
//   EW_URL=http://localhost:5173/ ...     use a dev server that is already running
// The two frames are saved in .walk/ (handover-<size>-before.png, -after.png, and -diff.png, which is
// white where they differ) so a failure can be looked at.
import { chromium } from 'playwright'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdirSync } from 'node:fs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, '.walk')
// Both frames are first shrunk to a quarter, which takes out what does not count: the picture is a squeezed
// webp stretched over the screen, so every hard edge is a pixel off. Then squares of 6 (24 pixels of screen),
// colour 0 to 255. A clean hand-over measures about 2.5; the lava's glow showing through the picture's rim measured 8 on a laptop and 17 on a phone.
const SHRINK = 4, SQUARE = 6, WORST_ALLOWED = 4.5
const SIZES = [[1366, 625], [390, 844]]

const raw = async (png) => { const m = await sharp(png).metadata(); const { data, info } = await sharp(png).removeAlpha().resize(Math.round(m.width / SHRINK), Math.round(m.height / SHRINK), { kernel: 'cubic' }).raw().toBuffer({ resolveWithObject: true }); return { px: data, w: info.width, h: info.height } }

let server = null, base = process.env.EW_URL, bad = 0
if (!base) {
  const { createServer } = await import('vite')
  server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5189, strictPort: false, open: false } })
  await server.listen()
  base = server.resolvedUrls.local[0]
}
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--mute-audio'] })
try {
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    page.on('pageerror', e => console.error('page error:', String(e).slice(0, 300)))
    const url = new URL(base)
    url.searchParams.set('handover', '1')
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__handover?.after, null, { timeout: 180000 })
    const shots = await page.evaluate(() => window.__handover)
    await page.close()
    const [before, after] = [shots.before, shots.after].map(u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'))
    const [a, b] = await Promise.all([raw(before), raw(after)])
    let worst = 0, at = [0, 0]
    const diff = Buffer.alloc(a.w * a.h)
    for (let y = 0; y < a.h; y += SQUARE) for (let x = 0; x < a.w; x += SQUARE) {
      let sum = 0, n = 0
      for (let yy = y; yy < Math.min(y + SQUARE, a.h); yy++) for (let xx = x; xx < Math.min(x + SQUARE, a.w); xx++) {
        const k = (yy * a.w + xx) * 3, d = Math.abs(a.px[k] - b.px[k]) + Math.abs(a.px[k + 1] - b.px[k + 1]) + Math.abs(a.px[k + 2] - b.px[k + 2])
        sum += d; n += 3; diff[yy * a.w + xx] = Math.min(255, d * 4)
      }
      if (sum / n > worst) { worst = sum / n; at = [x * SHRINK, y * SHRINK] }
    }
    const tag = `handover-${w}x${h}`
    await Promise.all([
      sharp(before).toFile(join(OUT, tag + '-before.png')), sharp(after).toFile(join(OUT, tag + '-after.png')),
      sharp(diff, { raw: { width: a.w, height: a.h, channels: 1 } }).resize(a.w * SHRINK, a.h * SHRINK, { kernel: 'nearest' }).png().toFile(join(OUT, tag + '-diff.png')),
    ])
    if (worst > WORST_ALLOWED) { bad++; console.error(`HAND-OVER JUMPS at ${w}x${h}: the real planet differs from the loading picture by ${worst.toFixed(1)} at ${at.join(', ')} (${WORST_ALLOWED} allowed). Look at .walk/${tag}-before.png, -after.png and -diff.png`) }
    else console.log(`HAND-OVER OK at ${w}x${h}  (worst square differs by ${worst.toFixed(2)} at ${at.join(', ')}; ${WORST_ALLOWED} allowed)`)
  }
} finally {
  await browser.close()
  await server?.close()
}
if (bad) { console.error('If the picture is simply old: npm run capture:loader. If it is fresh, something is drawn in one frame and not the other.'); process.exit(1) }
