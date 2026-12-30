// The Typing Desk's ticket: a signed note of when a visitor sat down, handed out by the board.
//
// A score is only taken with a ticket that is at least a whole run old (so a script cannot post the
// moment it loads), not older than two hours, and not already on the board (one ticket, one score).
// It is signed with a key only the server has, so one cannot be made up. Server only: the page never
// loads this file.
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { TYPING } from './clean.mjs'

const MAX_AGE = 2 * 60 * 60 * 1000
const sign = (secret, body) => createHmac('sha256', secret).update(body).digest('hex').slice(0, 32)   // (hex: a dash here would be read as the ticket's own divider)

/** The signing key, made from a secret the server already holds (never the secret itself). `what`: whose tickets (the summit logbook has its own). */
export const ticketKey = (secret, what = 'typing-desk-ticket') => createHash('sha256').update(`${what}:${secret}`).digest()

export function newTicket(key, now = Date.now()) {
  const body = `${now.toString(36)}-${randomBytes(6).toString('hex')}`
  return `${body}-${sign(key, body)}`
}

/**
 * @param {number} [minAge]  how old it must be, ms (the desk: a whole run)
 * @returns {{ ok: true, nonce: string } | { ok: false, error: string }}
 */
export function readTicket(key, ticket, now = Date.now(), minAge = TYPING.secs * 1000) {
  const [t, nonce, mac, ...more] = String(ticket || '').slice(0, 80).split('-')
  if (!t || !nonce || !mac || more.length || !/^[0-9a-f]{12}$/.test(nonce)) return { ok: false, error: 'no ticket' }
  const want = Buffer.from(sign(key, `${t}-${nonce}`)), got = Buffer.from(mac)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, error: 'no ticket' }
  const age = now - parseInt(t, 36)
  if (!(age >= minAge)) return { ok: false, error: 'too soon' }
  if (age > MAX_AGE) return { ok: false, error: 'old ticket' }
  return { ok: true, nonce }
}
