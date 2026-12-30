// The logbook at the top of Mountain, open: two pages of a book. On the left, where a visitor signs; on the
// right, everybody who has, the newest first, a page at a time. Every signature is kept (api/logbook.mjs).
//
// If the book's function does not answer, the visitor can still read what this browser last saw and their
// own name stays in it here.
import { Modal } from './Modal.js'
import { cleanName, localShelf } from '../data/localShelf.js'

const { endpoint } = localShelf({ api: 'logbook', localKey: 'ew_logbook_v1', hiddenKey: 'ew_logbook_hidden_v1', localMax: 1 })
const MINE_KEY = 'ew_logbook_mine'        // this visitor's own signatures: [[name, when], ...] (a visitor's own posts are kept)
const NAME_KEY = 'ew_typing_name'         // the name he last gave anywhere on the site
const PER_PAGE = 9
const TICKET_AGE = 2700
const INKS = ['#2b3a67', '#1f1a17', '#3d2b1f', '#274b3a', '#5a2333']
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967295 }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const day = (at) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const readMine = () => { try { const a = JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); return Array.isArray(a) ? a.filter(r => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1])) : [] } catch { return [] } }

export class Logbook extends Modal {
  constructor() {
    super('logbook', `
      <div class="logbook" id="logbook-book">
        <button class="overlay-x logbook-x" id="logbook-close" type="button" aria-label="Close the logbook">✕</button>
        <section class="logbook-page logbook-left">
          <p class="logbook-kicker">Mountain Island · the top</p>
          <h2 class="logbook-title" id="logbook-title">Summit Logbook</h2>
          <p class="logbook-lead">You climbed it. Put your name down with everyone else who has.</p>
          <form class="logbook-form" novalidate>
            <label class="logbook-label" for="logbook-name">Sign with your real name</label>
            <div class="logbook-row">
              <input id="logbook-name" class="logbook-name" type="text" maxlength="24" autocomplete="name" spellcheck="false" placeholder="Your real name">
              <button class="logbook-sign" type="submit">Sign</button>
            </div>
            <p class="logbook-status" role="status" aria-live="polite"></p>
          </form>
          <p class="logbook-count"></p>
        </section>
        <section class="logbook-page logbook-right" aria-label="Who has signed">
          <ol class="logbook-list"></ol>
          <nav class="logbook-nav" aria-label="Pages of the logbook">
            <button class="logbook-turn" type="button" data-turn="-1" aria-label="Newer signatures">‹ Newer</button>
            <span class="logbook-pageno"></span>
            <button class="logbook-turn" type="button" data-turn="1" aria-label="Older signatures">Older ›</button>
          </nav>
        </section>
      </div>
    `)
    const q = (s) => this._el.querySelector(s)
    this._name = q('.logbook-name'); this._status = q('.logbook-status'); this._count = q('.logbook-count')
    this._list = q('.logbook-list'); this._pageno = q('.logbook-pageno'); this._button = q('.logbook-sign')
    this._turns = [...this._el.querySelectorAll('.logbook-turn')]
    this._names = []; this._page = 0; this._ticket = null; this._ticketAt = 0; this._busy = false; this._loaded = false
    this.onOpen = null; this.onClose = null; this.onSigned = null
    q('.logbook-form').addEventListener('submit', (e) => { e.preventDefault(); this._sign() })
    for (const b of this._turns) b.addEventListener('click', () => { this._page += Number(b.dataset.turn); this._draw() })
    // Escape and the arrow keys belong to the book while it is open (typing a name must not walk him)
    this._el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); this.close() }
      else if (e.target !== this._name && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { this._page += e.key === 'ArrowRight' ? 1 : -1; this._draw() }
      else if (e.key === 'Tab') this._trap(e)
    })
  }

  open() {
    if (this.isOpen()) return
    super.open()
    // a keyboard goes straight to the name (a moment later, so the F that opened the book is not written in it);
    // a phone waits for a tap, or its keys would cover the book
    if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => { if (this.isOpen()) this._name.focus() }, 90)
    this._say('')
    try { if (!this._name.value) this._name.value = cleanName(localStorage.getItem(NAME_KEY)) } catch { /* private window */ }
    this._page = 0
    this._draw()
    this._load()
    this._ask()
    this.onOpen?.()
  }
  close() {
    const was = this.isOpen()
    super.close()
    if (was) this.onClose?.()
  }

  _trap(e) {
    const stops = [...this._el.querySelectorAll('button:not([disabled]), input')].filter(n => n.offsetParent !== null)
    if (!stops.length) return
    const first = stops[0], last = stops[stops.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  _say(text, bad = false) { this._status.textContent = text; this._status.classList.toggle('is-bad', bad) }

  /** A ticket from the book: it only takes a name with one that is a few seconds old. */
  _ask() {
    if (this._ticket) return
    fetch(endpoint(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"start":true}' })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (d?.ticket) { this._ticket = d.ticket; this._ticketAt = Date.now() } }).catch(() => {})
  }

  async _load() {
    try {
      const res = await fetch(endpoint(), { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (!Array.isArray(data.names)) throw new Error('bad payload')
      this._take(data.names)
      this._loaded = true
    } catch {
      this._take(this._names)
      if (!this._loaded && !this._names.length) this._count.textContent = 'The book will not open just now. Your own name still goes in here.'
    }
  }

  /** The book as the server has it, with this visitor's own names put in where the server's copy is a little behind. */
  _take(names) {
    const seen = new Set(names.map(([n, at]) => n.toLowerCase() + '|' + at))
    const mine = readMine().filter(([n, at]) => !seen.has(n.toLowerCase() + '|' + at) && !names.some(([m, t]) => m.toLowerCase() === n.toLowerCase() && Math.abs(t - at) < 36e5))
    this._names = [...names, ...mine].sort((a, b) => a[1] - b[1])
    this._draw()
  }

  _draw() {
    const all = this._names, total = all.length, pages = Math.max(1, Math.ceil(total / PER_PAGE))
    this._page = Math.min(pages - 1, Math.max(0, this._page))
    const mine = new Set(readMine().map(([n, at]) => n.toLowerCase() + '|' + at))
    const from = total - 1 - this._page * PER_PAGE, rows = []
    for (let i = from; i > from - PER_PAGE; i--) {
      if (i < 0) { rows.push('<li class="logbook-line is-empty" aria-hidden="true"><span class="logbook-no"></span><span class="logbook-hand">&nbsp;</span><span class="logbook-when"></span></li>'); continue }
      const [name, at] = all[i], h = hash(name + at), own = mine.has(name.toLowerCase() + '|' + at)
      rows.push(`<li class="logbook-line${own ? ' is-mine' : ''}"><span class="logbook-no">${i + 1}</span><span class="logbook-hand" style="--tilt:${(h * 5 - 2.5).toFixed(2)}deg;--ink:${INKS[Math.floor(h * 97) % INKS.length]};--big:${(0.94 + (h * 13 % 1) * 0.16).toFixed(2)}">${esc(name)}</span><span class="logbook-when">${day(at)}</span></li>`)
    }
    this._list.innerHTML = rows.join('')
    this._pageno.textContent = `Page ${this._page + 1} of ${pages}`
    this._turns[0].disabled = this._page <= 0; this._turns[1].disabled = this._page >= pages - 1
    if (this._loaded || total) this._count.textContent = total === 0 ? 'Nobody has signed yet. Be the first.' : total === 1 ? 'One name in the book so far.' : `${total.toLocaleString('en-GB')} names in the book.`
  }

  async _sign() {
    if (this._busy) return
    const name = cleanName(this._name.value)
    if (name.length < 2 || !/\p{L}/u.test(name)) { this._say('Write your name first.', true); this._name.focus(); return }
    this._busy = true; this._button.disabled = true; this._say('Signing…')
    try { localStorage.setItem(NAME_KEY, name) } catch { /* private window */ }
    let entry = null, names = null, why = ''
    try {
      for (let tries = 0; tries < 2 && !entry; tries++) {
        if (!this._ticket) { const d = await fetch(endpoint(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"start":true}' }).then(r => r.json()).catch(() => null); this._ticket = d?.ticket || null; this._ticketAt = Date.now() }
        const young = TICKET_AGE - (Date.now() - this._ticketAt)                 // the book takes a ticket only once it is a few seconds old
        if (young > 0) await new Promise(r => setTimeout(r, young))
        const res = await fetch(endpoint(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ticket: this._ticket }) })
        const data = await res.json().catch(() => ({}))
        if (res.status === 403 && data.error === 'too soon') { await new Promise(r => setTimeout(r, 2600)); continue }      // the ticket is seconds old: wait and sign again
        if (res.status === 403) { this._ticket = null; why = 'ticket'; continue }
        if (res.status === 201 || (res.ok && data.already)) { entry = data.entry; names = data.names; this._ticket = null; why = data.already ? 'already' : '' }
        else { why = res.status === 400 ? 'name' : res.status === 429 ? 'full' : 'failed'; break }
      }
    } catch { why = 'offline' }
    this._busy = false; this._button.disabled = false
    if (!entry && (why === 'offline' || why === 'failed' || why === 'ticket')) {
      // the book cannot be reached: his name still goes in his own copy of it
      entry = [name, Date.now()]; why = 'offline'
    }
    if (!entry) { this._say(why === 'name' ? 'That name will not do. Try your real one.' : 'The book is full for today. Come back tomorrow.', true); return }
    if (why !== 'already') { try { localStorage.setItem(MINE_KEY, JSON.stringify([...readMine(), entry].slice(-20))) } catch { /* it is in the book all the same */ } }
    this._page = 0
    this._take(Array.isArray(names) ? names : this._names)
    this._say(why === 'already' ? `You are in the book already, ${entry[0]}.` : why === 'offline' ? `Signed here, ${entry[0]}. The book could not be reached, so only you can see it for now.` : `Signed. Welcome to the top, ${entry[0]}.`)
    this._name.value = ''
    if (why !== 'already') this.onSigned?.(entry[0])
  }
}
