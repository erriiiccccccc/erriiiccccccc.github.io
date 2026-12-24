/**
 * Optimize assets/source/world.glb → public/world.glb
 *
 * Preserves scene-graph names (islands) by disabling flatten/join.
 *
 * Usage:
 *   npm run optimize:world              # fidelity (default — better looks)
 *   npm run optimize:world -- balanced  # smaller file, mild simplify
 *   npm run optimize:world -- small     # smallest (old aggressive pass)
 *
 * Packing the pictures as KTX2 is nearly all of the time (about 20 minutes), and they rarely change. So each
 * packed picture is kept in assets/source/.ktx-cache/, under a hash of the original, and when every picture
 * is already there the build only does the geometry, in seconds. `--fresh` packs them all again.
 *
 * Full guide: assets/README.md
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, copyFileSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const src = join(root, 'assets', 'source', 'world.glb')
const out = join(root, 'public', 'world.glb')
const tmp = join(root, 'assets', 'source', 'world.optimized.tmp.glb')
const packed = join(root, 'assets', 'source', 'world.packed.tmp.glb')     // the source with its pictures already KTX2
const cache = join(root, 'assets', 'source', '.ktx-cache')

/** @type {Record<string, { simplify: boolean, ratio: string, error: string, texSize: string, meshopt: string }>} */
const PRESETS = {
  // Compression only — keep mesh detail. Best when quality matters.
  fidelity: {
    simplify: false,
    ratio: '1',
    error: '0.0001',
    texSize: '2048',
    meshopt: 'medium',
  },
  // Mild decimation — good size/quality balance after a globe update.
  balanced: {
    simplify: true,
    ratio: '0.75',
    error: '0.0005',
    texSize: '1536',
    meshopt: 'medium',
  },
  // Aggressive (what shipped first) — smallest download, softer detail.
  small: {
    simplify: true,
    ratio: '0.55',
    error: '0.001',
    texSize: '1024',
    meshopt: 'medium',
  },
}

const args = process.argv.slice(2), fresh = args.includes('--fresh')
const presetName = (args.find(a => !a.startsWith('--')) || 'fidelity').toLowerCase()
const preset = PRESETS[presetName]
if (!preset) {
  console.error(`Unknown preset "${presetName}". Use: fidelity | balanced | small`)
  process.exit(1)
}

if (!existsSync(src)) {
  console.error('Missing source:', src)
  console.error('1) Export / save your full globe as assets/source/world.glb')
  console.error('2) Re-run: npm run optimize:world')
  process.exit(1)
}

mkdirSync(dirname(out), { recursive: true })

const before = statSync(src).size
console.log(`Preset: ${presetName}`)
console.log(`Source: ${(before / 1e6).toFixed(2)} MB`)

const bin = join(root, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js')
if (!existsSync(bin)) {
  console.error('Missing @gltf-transform/cli — run npm install')
  process.exit(1)
}

function run(cmdArgs) {
  console.log('> gltf-transform', cmdArgs.join(' '))
  execFileSync(process.execPath, [bin, ...cmdArgs], { stdio: 'inherit', cwd: root })
}

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const keyOf = (t) => join(cache, `${createHash('sha256').update(t.getImage()).digest('hex').slice(0, 32)}-${preset.texSize}.ktx2`)

/** The source with every picture swapped for its packed one, or false when any is missing. */
async function packFromCache() {
  const doc = await io.read(src), textures = doc.getRoot().listTextures(), files = textures.map(keyOf)
  const missing = files.filter(f => !existsSync(f)).length
  if (missing) { console.log(`Pictures: ${missing} of ${files.length} not packed before, so all are packed now (about 20 minutes)`); return false }
  textures.forEach((t, i) => t.setImage(new Uint8Array(readFileSync(files[i]))).setMimeType('image/ktx2'))
  doc.createExtension(KHRTextureBasisu).setRequired(true)
  await io.write(packed, doc)
  console.log(`Pictures: all ${files.length} unchanged, taken from the cache`)
  return true
}
/** After a full build: keep each packed picture. They come out in the order they went in. */
async function fillCache(built) {
  const from = (await io.read(src)).getRoot().listTextures(), to = (await io.read(built)).getRoot().listTextures()
  if (from.length !== to.length || from.some((t, i) => t.getName() !== to[i].getName() || to[i].getMimeType() !== 'image/ktx2')) return console.log('Pictures: not kept (some were merged or dropped)')
  mkdirSync(cache, { recursive: true })
  from.forEach((t, i) => writeFileSync(keyOf(t), to[i].getImage()))
  console.log(`Pictures: ${from.length} kept for next time`)
}
if (args.includes('--fill-cache')) { await fillCache(out); process.exit(0) }     // from a source and a build that belong together

const quick = !fresh && await packFromCache()
try {
  // Keep node names / hierarchy so island detection in main.js still works.
  run([
    'optimize', quick ? packed : src, tmp,
    '--flatten', 'false',
    '--join', 'false',
    '--instance', 'false',
    '--palette', 'false',
    '--simplify', String(preset.simplify),
    '--simplify-ratio', preset.ratio,
    '--simplify-error', preset.error,
    '--texture-compress', quick ? 'false' : 'ktx2',
    '--texture-size', preset.texSize,
    '--compress', 'meshopt',
    '--meshopt-level', preset.meshopt,
  ])
} catch (err) {
  console.error('Optimization failed:', err.message)
  process.exit(1)
}

copyFileSync(tmp, out)
if (quick) unlinkSync(packed)
else await fillCache(tmp)
try { unlinkSync(tmp) } catch { /* ignore */ }

const after = statSync(out).size
console.log(`Output: ${(after / 1e6).toFixed(2)} MB (${((1 - after / before) * 100).toFixed(1)}% smaller)`)
console.log('Wrote', out)
console.log('Next: npm run dev  (or npm run build) and eyeball islands / cliffs / textures')
