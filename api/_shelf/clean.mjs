// What the Doodle Wall and the Jukebox are willing to store, shared by api/gallery.mjs,
// api/jukebox.mjs and their dev stand-ins in vite.config.js, so localhost checks a post
// exactly the way the live site does. No imports: the dev server loads this as it is.
// (A folder starting with _ is never turned into a function of its own.)

const MAX_NAME = 24

/** A visitor's name or a record's title: letters, digits, spaces and a little punctuation. */
export function cleanName(raw) {
  return String(raw || '')
    .replace(/[^\p{L}\p{N} '._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
}

// ── The Doodle Wall ─────────────────────────────────────────────────────────
const MAX_IMAGE_BYTES = 2_000_000     // decoded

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

// ── The Typing Desk ─────────────────────────────────────────────────────────
// One test for the whole world: 10 seconds of common words (Eric, 30 Dec 2026: it was 30). Two boards, one for real keyboards and one
// for phones. The speed is worked out here from what was typed, never taken from the visitor's own sum.
export const TYPING = {
  secs: 10,
  show: 20,                         // places on a board
  keep: 25,                         // how many are stored per board: the rest are deleted
  cap:  { keys: 250, phone: 150 },  // words a minute nobody types for 30 seconds
  burst: 28,                        // keys in one second nobody presses
  minAcc: 75,                       // under this it is mashing, not typing
  minSpread: 0.2,                   // how uneven the gaps between keys must be (spread over average): a hand is about 0.5
}
export const cleanBoard = (b) => (b === 'phone' ? 'phone' : 'keys')
const two = (n) => Math.round(n * 100) / 100

/** How even the typing was, 0 to 100, from the keys pressed in each second (the measure Monkeytype uses). */
export function consistency(perSecond) {
  const n = perSecond.length, mean = perSecond.reduce((a, b) => a + b, 0) / (n || 1)
  if (!n || !mean) return 0
  const cov = Math.sqrt(perSecond.reduce((a, b) => a + (b - mean) ** 2, 0) / n) / mean
  return two(100 * (1 - Math.tanh(cov + cov ** 3 / 3 + cov ** 5 / 5)))
}

/**
 * The numbers of one run, from its counts. `chars`: the letters of the words typed right, with the
 * space after each. `all`: every letter and space as the words stood at the end. `keys`: letter and
 * space presses. `wrong`: the presses that were not the right letter.
 */
export function typingStats({ chars, all, keys, wrong, perSecond }, secs = TYPING.secs) {
  const perMin = 60 / secs / 5
  return {
    wpm: two(chars * perMin),
    raw: two(all * perMin),
    acc: keys ? two((keys - wrong) / keys * 100) : 0,
    con: consistency(perSecond),
  }
}

// Names that never go up on the board: the plain worst of them, read through the usual disguises
// (digits for letters, doubled letters, dots between). A short list on purpose: it will not stop someone set on it,
// and Eric can take any score down from the Blob dashboard.
const RUDE = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'faggot', 'retard', 'rapist', 'pussy', 'whore', 'slut', 'porn', 'nazi', 'hitler', 'pukimak', 'lancau', 'cibai']   // (no words that sit inside ordinary names: Dickens, Babi, grape)
export function rudeName(name) {
  const flat = String(name).toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1')
  return RUDE.some(w => flat.includes(w.replace(/(.)\1+/g, '$1')))
}

// (What a posted run must be to count: `cleanScore` in typingRun.mjs, which plays the run again.)

const fastestFirst = (a, b) => b.wpm - a.wpm || b.acc - a.acc || a.at - b.at
/** One board as it is shown: the best run of each name, fastest first. */
export function typingBoard(list, show = TYPING.show) {
  const seen = new Set()
  return [...list].sort(fastestFirst).filter(e => { const k = e.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, show)
}
/**
 * Where a new run goes among the ones stored on its board. A name keeps only its best; past `keep`
 * places nothing is stored.
 * @returns {{ store: boolean, drop: object[], place: number|null }}  drop: stored ones to delete; place: 1 to `show`, or null
 */
export function placeScore(list, entry) {
  const mine = (e) => e.name.toLowerCase() === entry.name.toLowerCase()
  const best = list.filter(mine).sort(fastestFirst)[0]
  const placeOf = (rows, e) => { const i = typingBoard(rows).indexOf(e); return i < 0 ? null : i + 1 }
  if (best && fastestFirst(best, entry) <= 0) return { store: false, drop: [], place: placeOf(list, best), best }
  const after = [...list.filter(e => !mine(e)), entry].sort(fastestFirst)
  const kept = after.slice(0, TYPING.keep)
  if (!kept.includes(entry)) return { store: false, drop: [], place: null }
  return { store: true, drop: [...list.filter(mine), ...after.slice(TYPING.keep)], place: placeOf(kept, entry) }
}
