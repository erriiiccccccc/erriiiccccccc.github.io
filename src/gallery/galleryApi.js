// Doodle wall data layer.
//
// Live drawings live in Vercel Blob behind /api/gallery. If it doesn't answer (offline, a local
// build, the API not set up) the wall falls back to this browser's own drawings, so the whole
// feature still works end to end.
import { cleanName, localShelf } from '../data/localShelf.js'

/** Longest a stored drawing may be, as a data URL. Mirrors the server cap. */
const MAX_DATA_URL = 2_600_000   // ~1.95MB decoded, under the server's 2MB

// localStorage is ~5MB and a doodle is ~60KB, so twelve of your own at most
const { endpoint, readLocal, writeLocal, readHidden, addHidden } = localShelf({ api: 'gallery', localKey: 'ew_doodles_v1', hiddenKey: 'ew_doodles_hidden_v1', localMax: 12 })

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * @returns {Promise<{ items: Array<{id,url,name,at,mine?:boolean}>, offline: boolean }>}
 */
export async function fetchDoodles() {
  try {
    const res = await fetch(endpoint(), { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data.items)) throw new Error('bad payload')
    const mine   = new Set(readLocal().map(d => d.id))
    const hidden = new Set(readHidden())
    return {
      items: data.items
        .filter(d => !hidden.has(d.id))
        .map(d => ({ ...d, mine: mine.has(d.id) })),
      offline: false,
    }
  } catch {
    const hidden = new Set(readHidden())
    return {
      items: readLocal().filter(d => d.url && !hidden.has(d.id)).map(d => ({ ...d, mine: true })),
      offline: true,
    }
  }
}

/**
 * @param {{ name: string, dataUrl: string }} doodle
 * @returns {Promise<{ item: object, offline: boolean }>}
 */
export async function postDoodle({ name, dataUrl }) {
  const clean = cleanName(name)
  if (dataUrl.length > MAX_DATA_URL) throw new Error('too-big')

  try {
    const res = await fetch(endpoint(), {
      method:  'POST',
      headers: { 'content-type': 'application/json' },
      body:    JSON.stringify({ name: clean, image: dataUrl }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!data.item) throw new Error('bad payload')
    // Remember our own ids so the wall can mark them on the next load. No url
    // is stored: once it is live, the blob is the only source of truth.
    writeLocal([{ id: data.item.id, at: data.item.at, name: clean }, ...readLocal()])
    return { item: data.item, offline: false }
  } catch (err) {
    if (err.message === 'too-big') throw err
    const item = {
      id:   `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      url:  dataUrl,
      name: clean,
      at:   Date.now(),
    }
    writeLocal([item, ...readLocal()])
    return { item, offline: true }
  }
}

/**
 * Flag a drawing. It disappears for you straight away and stays gone; it takes
 * a second person's flag before it stops being listed for everyone.
 */
export async function reportDoodle(id) {
  addHidden(id)
  try {
    const res = await fetch(`${endpoint()}?action=report`, {
      method:  'POST',
      headers: { 'content-type': 'application/json' },
      body:    JSON.stringify({ id }),
    })
    return res.ok
  } catch { return false }
}
