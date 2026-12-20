// Vercel serverless function: the Doodle Wall.
//
// GET  /api/gallery                list every drawing that is still standing
// POST /api/gallery                hang a new one up   { name, image }
// POST /api/gallery?action=report  flag one            { id }
//
//   doodles/art/<id>__<base64url name>.<png|webp|jpg>
//   doodles/flags/<id>__<nonce>.json
//
// How ids, flags and listing work: _shelf/serve.mjs. What a drawing may be: _shelf/clean.mjs.
import { list } from '@vercel/blob'
import { cleanName, cleanImage } from './_shelf/clean.mjs'
import { serve, segments, nameOf, encName, newId, idToTimestamp, flagCounts, report, store, HIDE_AT, LIST_CACHE } from './_shelf/serve.mjs'

const ART_PREFIX  = 'doodles/art/'
const FLAG_PREFIX = 'doodles/flags/'
const WALL_LIMIT  = 300           // the newest N drawings

export const config = { maxDuration: 20 }

async function listWall() {
  const [art, flagged] = await Promise.all([
    list({ prefix: ART_PREFIX, limit: WALL_LIMIT }),
    flagCounts(FLAG_PREFIX),
  ])
  const items = art.blobs
    .map(b => {
      const [id, name = ''] = segments(b.pathname, ART_PREFIX)
      return { id, name: nameOf(name), url: b.url, at: idToTimestamp(id) }
    })
    .filter(d => d.id && (flagged.get(d.id) || 0) < HIDE_AT)
    .sort((a, b) => b.at - a.at)
  return { status: 200, json: { items }, cdn: LIST_CACHE }
}

async function createDoodle(body) {
  const name  = cleanName(body.name)
  const image = cleanImage(body.image)
  if (!image.ok) return { status: image.status, json: { error: image.error } }

  const id   = newId()
  const blob = await store(`${ART_PREFIX}${id}__${encName(name)}.${image.ext}`, image.bytes, image.type)
  return { status: 201, json: { item: { id, name, url: blob.url, at: idToTimestamp(id) } } }
}

export default serve('gallery', {
  GET: () => listWall(),
  POST: (action, body) => (action === 'report' ? report(FLAG_PREFIX, body) : createDoodle(body)),
})
