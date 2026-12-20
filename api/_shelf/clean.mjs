// What the Doodle Wall and the Jukebox are willing to store, shared by api/gallery.mjs,
// api/jukebox.mjs and their dev stand-ins in vite.config.js, so localhost checks a post
// exactly the way the live site does. No imports: the dev server loads this as it is.
// (A folder starting with _ is never turned into a function of its own.)

export const MAX_NAME = 24

/** A visitor's name or a record's title: letters, digits, spaces and a little punctuation. */
export function cleanName(raw) {
  return String(raw || '')
    .replace(/[^\p{L}\p{N} '._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
}

// ── The Doodle Wall ─────────────────────────────────────────────────────────
export const MAX_IMAGE_BYTES = 2_000_000     // decoded

const MAGIC = {
  png:  (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
}

/**
 * A posted drawing: a png, webp or jpeg data URL whose bytes really are that kind of picture.
 * @returns {{ ok: true, type: string, ext: string, bytes: Buffer } | { ok: false, status: number, error: string }}
 */
export function cleanImage(raw) {
  const image = String(raw || '')
  const match = /^data:image\/(png|webp|jpeg);base64,/.exec(image)
  if (!match) return { ok: false, status: 400, error: 'expected a png/webp/jpeg data url' }
  const bytes = Buffer.from(image.slice(match[0].length), 'base64')
  if (!bytes.length) return { ok: false, status: 400, error: 'empty image' }
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, status: 413, error: 'image too large' }
  if (!MAGIC[match[1]](bytes)) return { ok: false, status: 400, error: 'not a picture' }
  return { ok: true, type: `image/${match[1]}`, ext: match[1] === 'jpeg' ? 'jpg' : match[1], bytes }
}

// ── The Jukebox ─────────────────────────────────────────────────────────────
export const MAX_PATTERN_BYTES = 8_192      // serialised
const STEPS = 16, BPM_MIN = 70, BPM_MAX = 140
const LANE_ROWS = { lead: 8, bass: 5, drums: 3 }
const MOODS = ['dreamy', 'warm', 'night']
const COVERS = ['sunset', 'ocean', 'meadow', 'night', 'plum']

export const cleanCover = (k) => (COVERS.includes(k) ? k : 'sunset')

export function clampBpm(n) {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v)) return 96
  return v < BPM_MIN ? BPM_MIN : v > BPM_MAX ? BPM_MAX : v
}

/**
 * Coerce a posted pattern into one we are willing to store, or null. Mirrors normalizePattern() in
 * src/jukebox/pattern.js. Nothing here trusts the client: out-of-range cells are dropped, unknown moods
 * fall back, duplicates collapse.
 */
export function cleanPattern(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const root = Number(raw.root)
  const out = {
    v:    1,
    bpm:  clampBpm(raw.bpm),
    root: Number.isFinite(root) ? Math.min(84, Math.max(36, Math.round(root))) : 57,
    mood: MOODS.includes(raw.mood) ? raw.mood : 'dreamy',
    lanes: {},
  }

  let cells = 0
  for (const [lane, rows] of Object.entries(LANE_ROWS)) {
    const seen = new Set()
    const kept = []
    const pairs = Array.isArray(raw.lanes?.[lane]) ? raw.lanes[lane] : []
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length < 2) continue
      const step = Math.trunc(Number(pair[0]))
      const row  = Math.trunc(Number(pair[1]))
      if (!(step >= 0 && step < STEPS && row >= 0 && row < rows)) continue
      const key = step * 100 + row
      if (seen.has(key)) continue
      seen.add(key)
      kept.push([step, row])
      cells++
    }
    kept.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    out.lanes[lane] = kept
  }

  // An empty loop is nothing to listen to, and a full one is not a loop.
  if (cells === 0 || cells > STEPS * (8 + 5 + 3)) return null
  return out
}
