import { defineConfig, loadEnv } from 'vite'
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { fetchTravelStats } from './scripts/travel-utils.mjs'
import { cleanName, cleanImage, cleanCover, cleanPattern, MAX_PATTERN_BYTES, typingBoard, placeScore, TYPING } from './api/_shelf/clean.mjs'
import { cleanScore } from './api/_shelf/typingRun.mjs'
import { ticketKey, newTicket, readTicket } from './api/_shelf/typingTicket.mjs'
import { LOGBOOK, emptyBook, readBook, shownBook, sign as signBook } from './api/_shelf/logbook.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT_PATH   = join(__dirname, 'public', 'travel-stats.json')

// Dev stand-in for api/gallery.mjs (Vercel Blob). Drawings are kept as data
// URLs in a gitignored JSON file so the whole doodle-wall flow is testable
// with `npm run dev`, no Blob token needed. Posts are checked by the live
// functions' own rules (api/_shelf/clean.mjs).
const DEV_GALLERY_DIR  = join(__dirname, '.gallery-dev')
const DEV_GALLERY_FILE = join(DEV_GALLERY_DIR, 'index.json')

// Same idea for api/jukebox.mjs. Patterns are tiny, so the whole shelf fits in
// one gitignored JSON file and the pattern rides back as a data: URL — which
// is exactly the shape the real thing has, an immutable public URL holding
// nothing but the pattern.
const DEV_JUKEBOX_DIR  = join(__dirname, '.jukebox-dev')
const DEV_JUKEBOX_FILE = join(DEV_JUKEBOX_DIR, 'index.json')

// And for api/typing.mjs: both boards in one gitignored JSON file.
const DEV_TYPING_DIR  = join(__dirname, '.typing-dev')
// And for api/logbook.mjs: the summit logbook, one gitignored JSON file as the real one is one blob.
const DEV_LOGBOOK_DIR = join(__dirname, '.logbook-dev')
const DEV_LOGBOOK_FILE = join(DEV_LOGBOOK_DIR, 'summit.json')
const DEV_TYPING_FILE = join(DEV_TYPING_DIR, 'index.json')

function readDevStore(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) }
  catch { return [] }
}

function writeDevStore(dir, file, items) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(file, JSON.stringify(items, null, 2))
}

function readDevGallery() { return readDevStore(DEV_GALLERY_FILE) }
function writeDevGallery(items) { writeDevStore(DEV_GALLERY_DIR, DEV_GALLERY_FILE, items) }

function readDevJukebox() { return readDevStore(DEV_JUKEBOX_FILE) }
function writeDevJukebox(items) { writeDevStore(DEV_JUKEBOX_DIR, DEV_JUKEBOX_FILE, items) }

function patternUrl(pattern) {
  return `data:application/json;base64,${Buffer.from(JSON.stringify(pattern), 'utf8').toString('base64')}`
}

/** The posted JSON, or null if it isn't JSON (the live functions answer that with a 400 too). */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) }
      catch { resolve(null) }
    })
    req.on('error', reject)
  })
}

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 600,   // three's core alone; everything else is far under
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Three's core is one module (about 690 kB minified) and cannot be cut smaller,
          // so its loaders and the collision library ride in their own files beside it.
          if (id.includes('node_modules/three-mesh-bvh')) return 'bvh'
          if (id.includes('node_modules/three/examples/')) return 'three-addons'
          if (id.includes('node_modules/three')) return 'three'
          if (id.includes('node_modules/gsap')) return 'gsap'
          if (id.includes('/islands/')) return 'islands'
          // the Pirate globe and its map data load in idle time, never at startup
          if (id.includes('/travel/TravelGlobe') || /node_modules\/(d3-|world-atlas|topojson-client|internmap)/.test(id)) return 'travel-globe'
          if (id.includes('/travel/')) return 'travel'
          // the Typing Desk: its model, its screen and its test (clean.mjs rides along: the test uses its sums)
          if (id.includes('/scene/Desk') || id.includes('/ui/TypingDesk') || id.includes('/src/typing/') || id.includes('/_shelf/typingRun')) return 'desk'
          // Meadow's code-built things: the tree and its swing, the two games, the grass and the garden path
          if (/\/scene\/(SwingTree|Hoop|Rally|courtKit|MeadowLife|GardenPath)\./.test(id)) return 'meadow'
          // Lava's: the volcano's works, the forge, the hot spring, the obsidian and the stone
          if (/\/scene\/(LavaWorks|Forge|Lagoon|Obsidian|CoolStone)\./.test(id)) return 'lava'
          // Mountain's: the cairns and the flag, base camp, the prayer flags, the goat, the logbook and the paraglider
          if (/\/scene\/(MountainTrail|BaseCamp|PrayerFlags|Goat|SummitBook|Paraglider)\./.test(id)) return 'mountain'
          if (id.includes('/scene/Asteroids') || id.includes('/scene/Flyers')
            || id.includes('/scene/Comet') || id.includes('/scene/Aurora')) {
            return 'sky-deferred'
          }
        },
      },
    },
  },
  plugins: [{
    name: 'travel-stats-api',
    configureServer(server) {
      server.middlewares.use('/api/refresh-travel-stats', async (req, res) => {
        try {
          const stats = await fetchTravelStats()
          writeFileSync(OUT_PATH, JSON.stringify(stats, null, 2))
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(stats))
        } catch (err) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: err.message }))
        }
      })
    }
  }, {
    name: 'doodle-wall-api',
    configureServer(server) {
      server.middlewares.use('/api/gallery', async (req, res) => {
        const send = (code, body) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(body))
        }

        try {
          if (req.method === 'GET') {
            const items = readDevGallery()
              .filter(d => (d.flags || 0) < 2)
              .map(({ id, name, at, dataUrl }) => ({ id, name, at, url: dataUrl }))
              .sort((a, b) => b.at - a.at)
            return send(200, { items })
          }

          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            if (!body) return send(400, { error: 'expected a JSON body' })
            const isReport = /[?&]action=report\b/.test(req.url || '')
            const items = readDevGallery()

            if (isReport) {
              const hit = items.find(d => d.id === body.id)
              if (hit) hit.flags = (hit.flags || 0) + 1
              writeDevGallery(items)
              return send(200, { ok: true })
            }

            const image = cleanImage(body.image)
            if (!image.ok) return send(image.status, { error: image.error })
            const item = {
              id:      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              name:    cleanName(body.name),
              at:      Date.now(),
              dataUrl: body.image,
            }
            writeDevGallery([item, ...items])
            return send(201, { item: { id: item.id, name: item.name, at: item.at, url: item.dataUrl } })
          }

          send(405, { error: 'method not allowed' })
        } catch (err) {
          send(500, { error: err.message })
        }
      })
    }
  }, {
    name: 'jukebox-api',
    configureServer(server) {
      server.middlewares.use('/api/jukebox', async (req, res) => {
        const send = (code, body) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(body))
        }

        try {
          if (req.method === 'GET') {
            const items = readDevJukebox().filter(t => (t.flags || 0) < 2)

            // The CORS fallback path, so it gets exercised locally too.
            const track = /[?&]action=track\b/.test(req.url || '')
            if (track) {
              const id  = decodeURIComponent(/[?&]id=([^&]*)/.exec(req.url || '')?.[1] || '')
              const hit = items.find(t => t.id === id)
              return hit ? send(200, { pattern: hit.pattern }) : send(404, { error: 'no such track' })
            }

            return send(200, {
              items: items
                .map(({ id, name, title, cover, at, bpm, pattern, pinned }) =>
                  ({ id, name, title: title || '', cover: cover || 'sunset', at, bpm, pinned, url: patternUrl(pattern) }))
                .sort((a, b) => b.at - a.at),
            })
          }

          if (req.method === 'POST') {
            const body     = await readJsonBody(req)
            if (!body) return send(400, { error: 'expected a JSON body' })
            const isReport = /[?&]action=report\b/.test(req.url || '')
            const items    = readDevJukebox()

            if (isReport) {
              const hit = items.find(t => t.id === body.id)
              if (hit) hit.flags = (hit.flags || 0) + 1
              writeDevJukebox(items)
              return send(200, { ok: true })
            }

            const title   = cleanName(body.title)
            const pattern = cleanPattern(body.pattern)
            if (!title)   return send(400, { error: 'a record needs a name' })
            if (!pattern) return send(400, { error: 'expected a pattern with at least one note' })
            if (Buffer.byteLength(JSON.stringify(pattern), 'utf8') > MAX_PATTERN_BYTES) return send(413, { error: 'pattern too large' })
            const item = {
              id:   `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              name: cleanName(body.name),
              title,
              cover: cleanCover(body.cover),
              at:   Date.now(),
              bpm:  pattern.bpm,
              pattern,
            }
            writeDevJukebox([item, ...items])
            return send(201, {
              item: { id: item.id, name: item.name, title: item.title, cover: item.cover, at: item.at, bpm: item.bpm, url: patternUrl(pattern) },
            })
          }

          send(405, { error: 'method not allowed' })
        } catch (err) {
          send(500, { error: err.message })
        }
      })
    }
  }, {
    name: 'logbook-api',
    configureServer(server) {
      server.middlewares.use('/api/logbook', async (req, res) => {
        const send = (code, body) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(body))
        }
        try {
          const book = existsSync(DEV_LOGBOOK_FILE) ? readBook(readFileSync(DEV_LOGBOOK_FILE, 'utf8')) : emptyBook()
          if (req.method === 'GET') return send(200, shownBook(book))
          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            if (!body) return send(400, { error: 'expected a JSON body' })
            const key = ticketKey('dev', 'summit-logbook-ticket')
            if (body.start === true) return send(200, { ticket: newTicket(key) })
            const ticket = readTicket(key, body.ticket, Date.now(), LOGBOOK.wait)
            if (!ticket.ok) return send(403, { error: ticket.error })
            const r = signBook(book, body.name, ticket.nonce)
            if (r.error) return send(r.status, { error: r.error })
            if (r.stored) { mkdirSync(DEV_LOGBOOK_DIR, { recursive: true }); writeFileSync(DEV_LOGBOOK_FILE, JSON.stringify(r.book)) }
            return send(r.status, { stored: r.stored, ...(r.already ? { already: true } : {}), entry: r.entry, ...shownBook(r.book) })
          }
          send(405, { error: 'method not allowed' })
        } catch (err) {
          send(500, { error: err.message })
        }
      })
    }
  }, {
    name: 'typing-api',
    configureServer(server) {
      server.middlewares.use('/api/typing', async (req, res) => {
        const send = (code, body) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(body))
        }
        const shown = ({ id, name, wpm, acc, raw, con, at }) => ({ id, name, wpm, acc, raw, con, at })
        const boards = (all) => ({
          keys:  typingBoard(all.filter(r => r.board === 'keys')).map(shown),
          phone: typingBoard(all.filter(r => r.board === 'phone')).map(shown),
        })

        try {
          const all = readDevStore(DEV_TYPING_FILE)
          if (req.method === 'GET') return send(200, boards(all))

          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            if (!body) return send(400, { error: 'expected a JSON body' })
            const key = ticketKey('dev')
            if (body.start === true) return send(200, { ticket: newTicket(key) })
            const ticket = readTicket(key, body.ticket)
            if (!ticket.ok) return send(403, { error: ticket.error })
            const run = cleanScore(body)
            if (!run.ok) return send(run.status, { error: run.error })
            if (all.some(r => r.ticket === ticket.nonce)) return send(403, { error: 'used ticket' })
            const entry  = { ...run.score, ticket: ticket.nonce, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() }
            const mine   = all.filter(r => r.board === entry.board)
            const placed = placeScore(mine, entry)
            const next   = placed.store ? [...all.filter(r => !placed.drop.includes(r)), entry] : all
            if (placed.store) writeDevStore(DEV_TYPING_DIR, DEV_TYPING_FILE, next)
            return send(placed.store ? 201 : 200, { stored: placed.store, place: placed.place, score: shown(entry), best: placed.best ? shown(placed.best) : null, show: TYPING.show, ...boards(next) })
          }

          send(405, { error: 'method not allowed' })
        } catch (err) {
          send(500, { error: err.message })
        }
      })
    }
  }, {
    // Hui Sin in dev: the real api/huisin.mjs, run inside Vite, with the
    // key from .env.local (Vite doesn't put it in process.env on its own).
    name: 'huisin-api',
    configureServer(server) {
      const env = loadEnv('development', __dirname, '')
      for (const k of ['ELM_API_KEY', 'HUISIN_API_KEY', 'HUISIN_BASE_URL', 'HUISIN_MODEL', 'HUISIN_GATE_MODEL', 'HUISIN_DENY', 'HUISIN_CANARY', 'HUISIN_OFF']) {
        if (env[k] && !process.env[k]) process.env[k] = env[k]
      }
      server.middlewares.use('/api/huisin', async (req, res) => {
        try {
          const { default: handler } = await server.ssrLoadModule('/api/huisin.mjs')
          await handler(req, res)
        } catch (err) {
          if (!res.headersSent) { res.statusCode = 500; res.end(String(err?.message || err)) } else res.end()
        }
      })
    },
  }]
})
