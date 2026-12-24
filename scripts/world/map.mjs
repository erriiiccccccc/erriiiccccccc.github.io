/**
 * npm run world:map: the flat world map the Island Map screen shows, drawn from the Blender file.
 *
 *   assets/source/world.blend  --(map.py)-->  public/world-map.webp  +  src/data/worldMap.json
 *
 * `npm run world` runs this too, so the map never shows an island where it used to be.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const blend = join(root, 'assets', 'source', 'world.blend')

function findBlender() {
  if (process.env.BLENDER && existsSync(process.env.BLENDER)) return process.env.BLENDER
  if (spawnSync('blender', ['--version'], { stdio: 'ignore' }).status === 0) return 'blender'
  const home = 'C:/Program Files/Blender Foundation'
  if (existsSync(home)) {
    const newest = readdirSync(home).filter(d => existsSync(join(home, d, 'blender.exe'))).sort().pop()
    if (newest) return join(home, newest, 'blender.exe')
  }
  const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
  return existsSync(mac) ? mac : null
}

if (!existsSync(blend)) { console.error('Missing', blend); process.exit(1) }
const blender = findBlender()
if (!blender) { console.error('Blender not found. Put it on PATH or set BLENDER=<path to blender>.'); process.exit(1) }

const tmp = mkdtempSync(join(tmpdir(), 'world-map-'))
const png = join(tmp, 'map.png')
try {
  // drawn at twice the size it is shown, then brought down, so every edge is smooth
  const run = spawnSync(blender, ['-b', blend, '-P', join(root, 'scripts', 'world', 'map.py'), '--', png, join(root, 'src', 'data', 'worldMap.json'), '2800', ...process.argv.slice(2)], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const line = (run.stdout || '').split(/\r?\n/).find(l => l.startsWith('MAP OK'))
  if (run.status !== 0 || !line) { console.error((run.stdout || '').split(/\r?\n/).slice(-12).join('\n'), run.stderr || ''); process.exit(1) }
  console.log(line)
  const info = await sharp(png).resize({ width: 1400 }).webp({ quality: 84 }).toFile(join(root, 'public', 'world-map.webp'))
  console.log('public/world-map.webp', info.width, 'x', info.height, Math.round(info.size / 1024) + ' KB')
} finally { rmSync(tmp, { recursive: true, force: true }) }
