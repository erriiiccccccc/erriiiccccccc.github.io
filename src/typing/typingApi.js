// The Typing Desk's two boards (keyboards, phones): /api/typing, or the dev server's stand-in.
// If it does not answer, a run is still shown to the one who typed it: it just goes on no board.
import { cleanName, localShelf } from '../data/localShelf.js'

const { endpoint } = localShelf({ api: 'typing', localKey: 'ew_typing_v1', hiddenKey: 'ew_typing_hidden_v1', localMax: 1 })
const NAME_KEY = 'ew_typing_name'
const EMPTY = { keys: [], phone: [] }
let _boards = null

export const lastName = () => { try { return cleanName(localStorage.getItem(NAME_KEY)) } catch { return '' } }

/** @returns {Promise<{ keys: object[], phone: object[], offline: boolean }>} */
export async function fetchBoards() {
  try {
    const res = await fetch(endpoint(), { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data.keys) || !Array.isArray(data.phone)) throw new Error('bad payload')
    return (_boards = { keys: data.keys, phone: data.phone, offline: false })
  } catch { return { ...(_boards || EMPTY), offline: !_boards } }
}

/** Would this speed be shown on that board as it was last seen? (So a run that would not is never sent.) */
export function wouldPlace(board, wpm, show = 10) {
  const rows = _boards?.[board]
  return !rows || rows.length < show || wpm > rows[rows.length - 1].wpm
}

/**
 * @param {string} name
 * @param {'keys'|'phone'} board
 * @param {object} counts  Run.counts()
 * @returns {Promise<{ ok: boolean, place?: number|null, stored?: boolean, best?: object|null, keys?: object[], phone?: object[], error?: string }>}
 */
export async function postScore(name, board, counts) {
  const clean = cleanName(name)
  if (!clean) return { ok: false, error: 'name' }
  try { localStorage.setItem(NAME_KEY, clean) } catch { /* private window: he types it again next time */ }
  try {
    const res = await fetch(endpoint(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: clean, board, ...counts }) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, error: res.status === 422 ? 'refused' : res.status === 409 ? 'rude' : 'failed', why: data.error }
    if (Array.isArray(data.keys) && Array.isArray(data.phone)) _boards = { keys: data.keys, phone: data.phone, offline: false }
    return { ok: true, ...data }
  } catch { return { ok: false, error: 'offline' } }
}
