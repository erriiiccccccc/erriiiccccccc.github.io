/**
 * npm run world: Blender file -> the game.
 *
 *   assets/source/world.blend  --(export.py: checks names)-->  assets/source/world.glb
 *   then `npm run optimize:world -- small` writes public/world.glb
 *   then `npm run world:map` redraws the Island Map's flat map of the planet
 *   then `npm run capture:loader` retakes the loading screen's picture of the planet, so it never shows the old one
 *
 * Blender is found on PATH, or in its usual Windows / macOS folder, or at BLENDER=<path>.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const blend = join(root, 'assets', 'source', 'world.blend')
const glb = join(root, 'assets', 'source', 'world.glb')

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

const run = spawnSync(blender, ['-b', blend, '-P', join(root, 'scripts', 'world', 'export.py'), '--', glb], { encoding: 'utf8', maxBuffer: 1 << 26 })
const lines = (run.stdout || '').split(/\r?\n/).filter(l => l.startsWith('WORLD '))
console.log(lines.map(l => l.slice(6)).join('\n'))
if (run.status !== 0 || !lines.some(l => l.startsWith('WORLD OK'))) {
  console.error('\nExport stopped. Fix the names above in Blender, save, and run again.')
  process.exit(1)
}
execFileSync(process.execPath, [join(root, 'scripts', 'optimize-world.mjs'), process.argv[2] || 'small'], { stdio: 'inherit', cwd: root })
// the Island Map's picture of the planet is drawn from the same file
execFileSync(process.execPath, [join(root, 'scripts', 'world', 'map.mjs')], { stdio: 'inherit', cwd: root })
// and so is the picture of the planet that the loading screen flies toward
execFileSync(process.execPath, [join(root, 'scripts', 'capture-loader-planet.mjs')], { stdio: 'inherit', cwd: root })
