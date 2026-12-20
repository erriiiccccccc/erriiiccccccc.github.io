// The shape the Doodle Wall (api/gallery.mjs) and the Jukebox (api/jukebox.mjs) share.
//
// Storage is Vercel Blob and there is no database: everything a card needs is encoded in its own
// pathname, so listing a shelf is a single list() call.
//
// Ids are an INVERTED timestamp (INV_BASE - Date.now()) plus a nonce. Blob list() returns pathnames
// in lexicographic order, so inverting means the newest come back first and a capped list() is "the
// newest N" instead of "the oldest N frozen forever once the shelf fills up".
//
// Reports are additive blobs rather than a counter, which keeps writes conflict-free across concurrent
// lambdas. Two flags and an item stops being listed (the blob stays, so nothing is destroyed by a pile-on).
import { put, list } from '@vercel/blob'
import { cleanName } from './clean.mjs'

export const HIDE_AT  = 2          // flags needed before an item is hidden
const FLAG_LIMIT      = 1000
const INV_BASE        = 10_000_000_000_000   // comfortably past any real timestamp: ids stay positive + fixed width
const ID_RE           = /^[a-z0-9-]+$/i

export const encName = (name) => Buffer.from(name, 'utf8').toString('base64url')
const decName = (seg) => { try { return Buffer.from(seg, 'base64url').toString('utf8') } catch { return '' } }
/** A name segment of a pathname, decoded and cleaned again (the store is trusted, but only just). */
export const nameOf = (seg) => cleanName(decName(seg))
export const validId = (id) => ID_RE.test(String(id || ''))

/** `<prefix><id>__<a>__<b>….<ext>` → [id, a, b, …] */
export function segments(pathname, prefix) {
  const rest = pathname.slice(prefix.length)
  const cut  = rest.lastIndexOf('.')
  return (cut > 0 ? rest.slice(0, cut) : rest).split('__')
}

export function newId() {
  const inv = String(INV_BASE - Date.now()).padStart(14, '0')
  return `${inv}-${Math.random().toString(36).slice(2, 8)}`
}

/** The real posting time, from an inverted id. */
export function idToTimestamp(id) {
  const inv = Number(String(id).split('-')[0])
  if (!Number.isFinite(inv)) return 0
  const at = INV_BASE - inv
  return at > 0 && at < INV_BASE ? at : 0
}

/** How many times each id has been flagged. */
export async function flagCounts(prefix) {
  const flags = await list({ prefix, limit: FLAG_LIMIT })
  const n = new Map()
  for (const b of flags.blobs) {
    const [id] = segments(b.pathname, prefix)
    if (id) n.set(id, (n.get(id) || 0) + 1)
  }
  return n
}

/** Flag one: `{ id }`. */
export async function report(prefix, body) {
  const id = String(body.id || '').slice(0, 64)
  if (!validId(id)) return { status: 400, json: { error: 'bad id' } }
  const nonce = Math.random().toString(36).slice(2, 10)
  await put(`${prefix}${id}__${nonce}.json`, JSON.stringify({ id, at: Date.now() }), {
    access:          'public',
    contentType:     'application/json',
    addRandomSuffix: false,
  })
  return { status: 200, json: { ok: true } }
}

/** Write one item, public and cached for a year (an item never changes once written). */
export const store = (pathname, data, contentType) => put(pathname, data, {
  access:             'public',
  contentType,
  addRandomSuffix:    false,
  cacheControlMaxAge: 31_536_000,
})

// Short edge cache so a busy shelf does not re-list per visitor, but a new item still shows up for
// everyone within a few seconds.
export const LIST_CACHE = 'public, s-maxage=10, stale-while-revalidate=60'

class BadBody extends Error {}
async function readBody(req) {
  try {
    if (req.body && typeof req.body === 'object') return req.body
    if (typeof req.body === 'string') return JSON.parse(req.body)
    const chunks = []
    for await (const c of req) chunks.push(c)
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
  } catch {
    throw new BadBody()
  }
}

/**
 * The function itself. `routes.GET(action, query)` and `routes.POST(action, body)` return
 * `{ status, json, cdn? }`; `cdn` is the edge's Cache-Control for that answer.
 */
export function serve(name, routes) {
  return async function handler(req, res) {
    // erriiiccccccc.github.io has no functions of its own, so it borrows these.
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'content-type')
    res.setHeader('Cache-Control', 'no-store')

    if (req.method === 'OPTIONS') return res.status(204).end()
    // No Blob store bound: say so plainly and let the client fall back to its own shelf.
    if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(501).json({ error: `${name}-not-configured` })
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      return res.status(405).json({ error: 'method not allowed' })
    }

    try {
      const action = String(req.query?.action || '')
      const r = req.method === 'GET'
        ? await routes.GET(action, req.query || {})
        : await routes.POST(action, await readBody(req))
      if (r.cdn) res.setHeader('Vercel-CDN-Cache-Control', r.cdn)
      return res.status(r.status).json(r.json)
    } catch (err) {
      if (err instanceof BadBody) return res.status(400).json({ error: 'expected a JSON body' })
      console.error(`[${name}]`, err)      // the details stay in the logs, not in the answer
      return res.status(500).json({ error: `${name} failed` })
    }
  }
}
