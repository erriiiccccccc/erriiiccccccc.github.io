// The loading screen's stand-in picture: public/loader-planet.webp.
//
// While world.glb downloads, the loading camera flies toward a picture of the planet; once the real
// planet is ready it takes the picture's place (src/scene/LoaderApproach.js). For that hand-over to be
// invisible the picture has to BE the real planet as the loading view shows it: same pose, same lights,
// the islands still unfound, seen from the exact spot where the camera parks. So it isn't drawn by
// hand. This opens the game with ?loaderShot, lets it load, and the page renders the planet at the
// moment of the hand-over on a transparent background (shootLoaderPlanet in main.js).
//
// A picture is only right until the planet changes: a new world.glb, or a change to anything the game
// builds on it (the Jukebox, the Doodle Wall, their sizes). Two things keep it from going stale:
//   `npm run world` retakes it as its last step;
//   `npm test` takes a fresh one and fails if the picture in public/ no longer matches it.
//
//   npm run capture:loader               retake it
//   npm run test:loader                  check it (changes nothing)
//   EW_URL=http://localhost:5173/ ...    use a dev server that is already running; otherwise one is
//                                        started here and stopped again
import { chromium } from 'playwright'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { stat, writeFile } from 'node:fs/promises'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'loader-planet.webp')
const CHECK = process.argv.includes('--check')
const WEBP = { quality: 84, alphaQuality: 90, effort: 6 }

// How different two pictures of the same planet may be. Measured in squares of 48 pixels, on colour
// as it lands on a dark sky (0 to 255). Two takes of an unchanged planet come out the same (0.00 in
// their worst square); the picture from before the Jukebox and the igloo were resized scored 92.9.
const SQUARE = 48, WORST_ALLOWED = 4

/** Take the picture: a PNG of the planet from a dev server (ours, or the one at EW_URL). */
async function take() {
  let server = null, base = process.env.EW_URL
  if (!base) {
    const { createServer } = await import('vite')
    server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5188, strictPort: false, open: false } })
    await server.listen()
    base = server.resolvedUrls.local[0]
  }
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--mute-audio'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    page.on('pageerror', e => console.error('page error:', String(e).slice(0, 300)))
    const url = new URL(base)
    url.searchParams.set('loaderShot', '1')
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => typeof window.__loaderShot === 'string', null, { timeout: 180000 })
    const dataUrl = await page.evaluate(() => window.__loaderShot)
    if (!dataUrl.startsWith('data:image/png;base64,')) throw new Error('the page did not return a picture (is this the dev server?)')
    return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
  } finally {
    await browser.close()
    await server?.close()
  }
}

/** The picture as the loading screen shows it: its colour over black, weighted by how solid it is. */
async function onSky(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const px = new Float32Array(info.width * info.height * 3)
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    const a = data[i + 3] / 255
    px[j] = data[i] * a; px[j + 1] = data[i + 1] * a; px[j + 2] = data[i + 2] * a
  }
  return { px, w: info.width, h: info.height }
}

/** The biggest average difference in any one square, and where it is. */
function worstSquare(a, b) {
  let worst = 0, at = [0, 0]
  for (let y = 0; y < a.h; y += SQUARE) for (let x = 0; x < a.w; x += SQUARE) {
    let sum = 0, n = 0
    for (let yy = y; yy < Math.min(y + SQUARE, a.h); yy++) for (let xx = x; xx < Math.min(x + SQUARE, a.w); xx++) {
      const k = (yy * a.w + xx) * 3
      sum += Math.abs(a.px[k] - b.px[k]) + Math.abs(a.px[k + 1] - b.px[k + 1]) + Math.abs(a.px[k + 2] - b.px[k + 2]); n += 3
    }
    if (sum / n > worst) { worst = sum / n; at = [x, y] }
  }
  return { worst, at }
}

const png = await take()
const { width, height } = await sharp(png).metadata()
const webp = await sharp(png).webp(WEBP).toBuffer()

if (CHECK) {
  // the fresh one goes through the same squeeze as the saved one, so only the planet can differ
  const [now, saved] = await Promise.all([onSky(webp), onSky(OUT)])
  if (now.w !== saved.w || now.h !== saved.h) {
    console.error(`LOADER PICTURE STALE: it is ${saved.w}x${saved.h}, the game now takes ${now.w}x${now.h}. Run: npm run capture:loader`)
    process.exit(1)
  }
  const { worst, at } = worstSquare(now, saved)
  if (worst > WORST_ALLOWED) {
    console.error(`LOADER PICTURE STALE: public/loader-planet.webp is not the planet as it is now (differs by ${worst.toFixed(1)} at ${at.join(', ')}; ${WORST_ALLOWED} allowed).`)
    console.error('The loading screen would show the old planet and jump to the new one. Run: npm run capture:loader')
    process.exit(1)
  }
  console.log(`LOADER PICTURE OK  matches the planet as it is now (worst square differs by ${worst.toFixed(2)}; ${WORST_ALLOWED} allowed)`)
} else {
  // the squeezed picture itself, as it is: handing it back to sharp to save would squeeze it a second time, at sharp's own
  // setting, and the check above (which squeezes once) then finds a difference in a planet that has not changed
  await writeFile(OUT, webp)
  const { size } = await stat(OUT)
  console.log(`public/loader-planet.webp  ${width}x${height}  ${(size / 1024).toFixed(0)} KB`)
}
