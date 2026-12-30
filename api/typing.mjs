// Vercel serverless function: the Typing Desk's two leaderboards (keyboards and phones).
//
// GET  /api/typing     both boards, twenty places each
// POST /api/typing     { start: true }: sit down, get a ticket
//                      { name, board, ticket, seed, keys, at }: put a run up (the run itself, key by key)
//
//   typing/board/<keys|phone>/<inverted speed>__<id>__<base64url name>__<acc>__<raw>__<con>__<ticket>.json
//
// There is no database: a run is one tiny blob and everything a row needs is in its pathname, so both
// boards are a single list() call. The speed comes first in the name, inverted, so the listing is
// already fastest first. Only the best 25 of a board are kept, and one per name: a run that does not
// make it is never written, and the ones it pushes out are deleted. Nothing here grows.
//
// Against made-up scores: the run is sent whole and played again here on the words its seed deals, so
// the speed is the board's own sum (_shelf/typingRun.mjs: the caps, and a rhythm no script has); and a
// score needs a ticket from this server that is a whole run old and not yet used (_shelf/typingTicket.mjs).
import { list, del } from '@vercel/blob'
import { cleanBoard, typingBoard, placeScore, TYPING } from './_shelf/clean.mjs'
import { cleanScore } from './_shelf/typingRun.mjs'
import { ticketKey, newTicket, readTicket } from './_shelf/typingTicket.mjs'
import { serve, segments, nameOf, encName, newId, idToTimestamp, store } from './_shelf/serve.mjs'

const PREFIX = 'typing/board/'
const INV = 100_000                 // speeds are stored in hundredths, inverted, five digits wide
const LIST_LIMIT = 200
// a board changes only when someone beats it: the edge keeps one answer for half a minute
const BOARD_CACHE = 'public, s-maxage=30, stale-while-revalidate=600'

export const config = { maxDuration: 20 }

const hundredths = (n) => String(Math.round(n * 100))
function row(b) {
  const [board, rest = ''] = b.pathname.slice(PREFIX.length).split('/')
  const [inv, id, name = '', acc, raw, con, ticket = ''] = segments(rest, '')
  const wpm = (INV - Number(inv)) / 100
  if (!id || !(wpm > 0)) return null
  return { board: cleanBoard(board), id, name: nameOf(name), wpm, acc: Number(acc) / 100 || 0, raw: Number(raw) / 100 || 0, con: Number(con) / 100 || 0, at: idToTimestamp(id), ticket, url: b.url }
}
const shown = ({ id, name, wpm, acc, raw, con, at }) => ({ id, name, wpm, acc, raw, con, at })

async function stored() {
  const all = (await list({ prefix: PREFIX, limit: LIST_LIMIT })).blobs.map(row).filter(r => r && r.name)
  return { keys: all.filter(r => r.board === 'keys'), phone: all.filter(r => r.board === 'phone') }
}
const boards = (s) => ({ keys: typingBoard(s.keys).map(shown), phone: typingBoard(s.phone).map(shown) })

async function listBoards() {
  return { status: 200, json: boards(await stored()), cdn: BOARD_CACHE }
}

const key = () => ticketKey(process.env.BLOB_READ_WRITE_TOKEN)

async function postScore(body) {
  if (body?.start === true) return { status: 200, json: { ticket: newTicket(key()) } }
  const ticket = readTicket(key(), body?.ticket)
  if (!ticket.ok) return { status: 403, json: { error: ticket.error } }
  const run = cleanScore(body)
  if (!run.ok) return { status: run.status, json: { error: run.error } }
  const { board, name, wpm, acc, raw, con } = run.score
  const s = await stored()
  if ([...s.keys, ...s.phone].some(r => r.ticket === ticket.nonce)) return { status: 403, json: { error: 'used ticket' } }
  const id = newId()
  const entry = { board, id, name, wpm, acc, raw, con, at: idToTimestamp(id) }
  const placed = placeScore(s[board], entry)
  if (placed.store) {
    const inv = String(INV - Math.round(wpm * 100)).padStart(5, '0')
    await store(`${PREFIX}${board}/${inv}__${id}__${encName(name)}__${hundredths(acc)}__${hundredths(raw)}__${hundredths(con)}__${ticket.nonce}.json`, JSON.stringify(shown(entry)), 'application/json')
    if (placed.drop.length) await del(placed.drop.map(e => e.url)).catch(err => console.error('[typing] could not clear old runs', err))
    s[board] = [...s[board].filter(e => !placed.drop.includes(e)), entry]
  }
  return { status: placed.store ? 201 : 200, json: { stored: placed.store, place: placed.place, score: shown(entry), best: placed.best ? shown(placed.best) : null, show: TYPING.show, ...boards(s) } }
}

export default serve('typing', { GET: listBoards, POST: (action, body) => postScore(body) })
