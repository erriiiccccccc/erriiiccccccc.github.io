// Vercel serverless function: the logbook at the top of Mountain. Visitors sign it; every signature is kept.
//
// GET  /api/logbook     the whole book: { names: [[name, when], ...], total }
// POST /api/logbook     { start: true }: the book is opened, get a ticket
//                       { name, ticket }: sign it
//
// The book is ONE blob, logbook/summit.json, written again with each signature. That is on purpose: the
// store's free plan counts every listing and every write (2,000 a month between all of the site's shelves,
// as of Dec 2026), and going over shuts the store for 30 days. Read this way the book costs no listing at
// all, and a signature costs one write. At most 40 are taken in any 24 hours (_shelf/logbook.mjs).
//
// Two people signing at the same moment: the write only goes through if the book is still the one that was
// read (its ETag), and is tried again on the fresh book if not. Nobody's name is lost.
import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { serve } from './_shelf/serve.mjs'
import { LOGBOOK, emptyBook, readBook, shownBook, sign } from './_shelf/logbook.mjs'
import { ticketKey, newTicket, readTicket } from './_shelf/typingTicket.mjs'

const PATH = 'logbook/summit.json'
// the book changes only when somebody signs: the edge keeps one answer for five minutes (the page adds the
// visitor's own new signature itself)
const BOOK_CACHE = 'public, s-maxage=300, stale-while-revalidate=86400'

export const config = { maxDuration: 20 }

/** `fresh`: straight from the store, not from its cache (before a write). */
async function load(fresh) {
  const r = await get(PATH, { access: 'public', useCache: !fresh })
  if (!r || r.statusCode !== 200) return { book: emptyBook(), etag: null }
  return { book: readBook(await new Response(r.stream).text()), etag: r.blob.etag }
}

async function listBook() {
  return { status: 200, json: shownBook((await load(false)).book), cdn: BOOK_CACHE }
}

const key = () => ticketKey(process.env.BLOB_READ_WRITE_TOKEN, 'summit-logbook-ticket')

async function postName(body) {
  if (body?.start === true) return { status: 200, json: { ticket: newTicket(key()) } }
  const ticket = readTicket(key(), body?.ticket, Date.now(), LOGBOOK.wait)
  if (!ticket.ok) return { status: 403, json: { error: ticket.error } }
  for (let tries = 0; tries < 3; tries++) {
    const { book, etag } = await load(true)
    const r = sign(book, body?.name, ticket.nonce)
    if (!r.stored) return { status: r.status, json: r.error ? { error: r.error } : { stored: false, already: true, entry: r.entry, ...shownBook(r.book) } }
    try {
      await put(PATH, JSON.stringify(r.book), {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),          // the very first signature may not write over a book begun a moment ago
      })
      return { status: 201, json: { stored: true, entry: r.entry, ...shownBook(r.book) } }
    } catch (err) {
      // somebody signed between the read and the write: read the book again and sign that one
      if (!(err instanceof BlobPreconditionFailedError) && !/already exists|precondition/i.test(String(err?.message))) throw err
    }
  }
  return { status: 503, json: { error: 'busy' } }
}

export default serve('logbook', { GET: listBook, POST: (action, body) => postName(body) })
