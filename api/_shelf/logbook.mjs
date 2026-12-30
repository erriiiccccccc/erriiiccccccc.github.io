// The summit logbook's rules: what a signature may be and how the book takes it. Shared by the function
// (api/logbook.mjs) and the dev server's stand-in, so both keep the same book.
//
// The whole book is one small file: every name with the moment it was signed, oldest first. Nothing is ever
// taken out of it (Eric, 30 Dec 2026: "no need last 20 we want all").
import { cleanName, rudeName } from './clean.mjs'

export const LOGBOOK = {
  perDay: 40,          // signatures the book takes in any 24 hours: each one is a write, and the store has few a month
  minName: 2,
  wait: 2500,          // a ticket must be this old (ms): nobody signs the moment the book opens
  keepUsed: 120,       // how many used tickets the book remembers
}
const DAY = 24 * 60 * 60 * 1000

export const emptyBook = () => ({ v: 1, names: [], used: [] })

/** The stored file, read back: anything that is not a name and a time is left out. */
export function readBook(text) {
  try {
    const b = JSON.parse(text)
    if (Array.isArray(b?.names)) {
      return {
        v: 1,
        names: b.names.filter(r => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1])).map(([n, at]) => [n, at]),
        used: Array.isArray(b.used) ? b.used.filter(x => typeof x === 'string').slice(-LOGBOOK.keepUsed) : [],
      }
    }
  } catch { /* an empty or broken file is an empty book */ }
  return emptyBook()
}

/** What the page is given: every name, oldest first. */
export const shownBook = (book) => ({ names: book.names, total: book.names.length })

/**
 * Put a name in the book.
 * @returns {{ status: number, stored?: boolean, already?: boolean, entry?: [string, number], book?: object, error?: string }}
 */
export function sign(book, rawName, nonce, now = Date.now()) {
  const name = cleanName(rawName)
  if (name.length < LOGBOOK.minName || !/\p{L}/u.test(name) || rudeName(name)) return { status: 400, error: 'name' }
  if (book.used.includes(nonce)) return { status: 403, error: 'used ticket' }
  const today = book.names.filter(([, at]) => now - at < DAY)
  const same = today.find(([n]) => n.toLowerCase() === name.toLowerCase())
  if (same) return { status: 200, stored: false, already: true, entry: same, book }        // the same name twice in a day is one signature
  if (today.length >= LOGBOOK.perDay) return { status: 429, error: 'full today' }
  const entry = [name, now]
  return { status: 201, stored: true, entry, book: { v: 1, names: [...book.names, entry], used: [...book.used, nonce].slice(-LOGBOOK.keepUsed) } }
}
