// Vercel serverless function: the Jukebox, the Doodle Wall's twin.
//
// GET  /api/jukebox                    list every track still on the shelf
// GET  /api/jukebox?action=track&id=   one track's pattern JSON (CORS fallback)
// POST /api/jukebox                    put a new one up  { title, name, cover, pattern }
// POST /api/jukebox?action=report      flag one          { id }
//
//   tunes/track/<id>__<base64url name>__<bpm>__<base64url title>__<cover>.json
//   (older tracks stop after <bpm>: they read as untitled, sunset sleeve)
//   tunes/flags/<id>__<nonce>.json
//   tunes/pinned/<id>__<base64url name>__<bpm>.json
//
// bpm rides in the pathname so a card can show the tempo without fetching a single byte of the
// pattern itself: nobody downloads a pattern they never press play on.
//
// `tunes/pinned/` is how Eric's own loops stay at the top of the shelf however many visitors post
// after him. Nothing writes there through this endpoint: drop the JSON in from the Blob dashboard and
// it is unspoofable by design.
//
// How ids, flags and listing work: _shelf/serve.mjs. What a track may be: _shelf/clean.mjs.
import { list } from '@vercel/blob'
import { cleanName, cleanCover, clampBpm, cleanPattern, MAX_PATTERN_BYTES } from './_shelf/clean.mjs'
import { serve, segments, nameOf, encName, newId, idToTimestamp, flagCounts, report, store, validId, HIDE_AT, LIST_CACHE } from './_shelf/serve.mjs'

const TRACK_PREFIX  = 'tunes/track/'
const FLAG_PREFIX   = 'tunes/flags/'
const PINNED_PREFIX = 'tunes/pinned/'
const SHELF_LIMIT   = 300          // the newest N tracks
const PINNED_LIMIT  = 24

export const config = { maxDuration: 20 }

/** One track's card, from its pathname. */
function card(b, prefix) {
  const [id, name = '', bpm = '', title = '', cover = ''] = segments(b.pathname, prefix)
  return { id, name: nameOf(name), title: nameOf(title), cover: cleanCover(cover), bpm: clampBpm(bpm), url: b.url, at: idToTimestamp(id) }
}
const newestFirst = (a, b) => b.at - a.at

async function listShelf() {
  const [tracks, flagged, pinned] = await Promise.all([
    list({ prefix: TRACK_PREFIX,  limit: SHELF_LIMIT }),
    flagCounts(FLAG_PREFIX),
    list({ prefix: PINNED_PREFIX, limit: PINNED_LIMIT }),
  ])
  const shelf = tracks.blobs
    .map(b => card(b, TRACK_PREFIX))
    .filter(t => t.id && (flagged.get(t.id) || 0) < HIDE_AT)
    .sort(newestFirst)
  // Eric's own loops sit above the shelf and never sink. They cannot be flagged away either: only he
  // can write to that prefix.
  const top = pinned.blobs
    .map(b => ({ ...card(b, PINNED_PREFIX), pinned: true }))
    .filter(t => t.id)
    .sort(newestFirst)
  return { status: 200, json: { items: [...top, ...shelf] }, cdn: LIST_CACHE }
}

async function createTune(body) {
  const name    = cleanName(body.name)
  const title   = cleanName(body.title)
  const cover   = cleanCover(body.cover)
  const pattern = cleanPattern(body.pattern)
  if (!title)   return { status: 400, json: { error: 'a record needs a name' } }
  if (!pattern) return { status: 400, json: { error: 'expected a pattern with at least one note' } }

  const json = JSON.stringify(pattern)
  if (Buffer.byteLength(json, 'utf8') > MAX_PATTERN_BYTES) return { status: 413, json: { error: 'pattern too large' } }

  const id   = newId()
  const blob = await store(`${TRACK_PREFIX}${id}__${encName(name)}__${pattern.bpm}__${encName(title)}__${cover}.json`, json, 'application/json')
  return { status: 201, json: { item: { id, name, title, cover, bpm: pattern.bpm, url: blob.url, at: idToTimestamp(id) } } }
}

/**
 * Hand back one track's pattern from this origin.
 *
 * The shelf normally fetches the blob URL straight from the CDN, which does send
 * `access-control-allow-origin: *`. This exists because that is the one assumption in the whole
 * feature that only breaks on the Pages host, where it cannot be caught before shipping: if the CDN
 * ever stops being CORS-open, the client falls back here and the shelf keeps working.
 */
async function readTune(id) {
  if (!validId(id)) return { status: 400, json: { error: 'bad id' } }

  const hits = await Promise.all([
    list({ prefix: `${TRACK_PREFIX}${id}__`,  limit: 1 }),
    list({ prefix: `${PINNED_PREFIX}${id}__`, limit: 1 }),
  ])
  const blob = hits[0].blobs[0] || hits[1].blobs[0]
  if (!blob) return { status: 404, json: { error: 'no such track' } }

  const res = await fetch(blob.url)
  if (!res.ok) return { status: 502, json: { error: 'could not read that track' } }

  const pattern = cleanPattern(await res.json())
  if (!pattern) return { status: 422, json: { error: 'that track is unplayable' } }
  // a pattern never changes once written, so this answer can sit at the edge forever
  return { status: 200, json: { pattern }, cdn: 'public, s-maxage=31536000, immutable' }
}

export default serve('jukebox', {
  GET: (action, query) => (action === 'track' ? readTune(query.id) : listShelf()),
  POST: (action, body) => (action === 'report' ? report(FLAG_PREFIX, body) : createTune(body)),
})
