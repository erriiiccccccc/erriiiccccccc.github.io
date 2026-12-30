// The Typing Desk's screen: the words to type, the clock, the result and the two boards.
//
// On a laptop it is laid exactly over the 3D monitor (`place(corners)` bends it onto the screen's four
// corners), and the keys he presses go down on the 3D keyboard. On a phone it is a plain panel at the
// top, above the phone's own keyboard, and its runs go on the phones' board.
//
// The test is one for everybody: 10 seconds of common words (typing/run.js). Tab and then Enter starts a
// new one, as on Monkeytype: Tab goes to the restart button, Enter presses it.
import { Run } from '../typing/run.js'
import { TYPING } from '../../api/_shelf/clean.mjs'
import { fetchBoards, postScore, wouldPlace, lastName, sitDown, SHOW } from '../typing/typingApi.js'
import { loadKeys, keyDown } from '../typing/keySound.js'
import { codeFor } from '../scene/Desk.js'

const W = 800, H = 450                 // the screen's size as it is laid out, before it is bent onto the monitor
const BOARDS = { keys: 'Keyboards', phone: 'Phones' }
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const one = (n) => (Math.round(n * 10) / 10).toFixed(1)
const AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.2"/><path d="M20 4v7h-7"/></svg>'
const TIPS = '<span><kbd>tab</kbd><i>+</i><kbd>enter</kbd>new words</span><span><kbd>esc</kbd>leave</span>'

// ── a flat rectangle onto any four corners (CSS matrix3d) ──
const adj = (m) => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]]
const mul = (a, b) => { const c = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]; return c }
const mulv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
function basis(p) {
  const m = [p[0][0], p[1][0], p[2][0], p[0][1], p[1][1], p[2][1], 1, 1, 1], v = mulv(adj(m), [p[3][0], p[3][1], 1])
  return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]])
}
/** The CSS transform that takes a w by h box at the page's corner onto `to`: top left, top right, bottom right, bottom left. */
function onto(w, h, to) {
  const t = mul(basis([to[0], to[1], to[3], to[2]]), adj(basis([[0, 0], [w, 0], [0, h], [w, h]])))
  for (let i = 0; i < 9; i++) t[i] /= t[8]
  return `matrix3d(${[t[0], t[3], 0, t[6], t[1], t[4], 0, t[7], 0, 0, 1, 0, t[2], t[5], 0, t[8]].map(n => +n.toFixed(6)).join(',')})`
}

export class TypingDesk {
  constructor() {
    /** A key of the real keyboard went down or came up: (code, down). */
    this.onKey = null
    /** A phone's keyboard gave a letter: (code). */
    this.onTap = null
    this.onExit = null
    /** The words gave way to the result or the board, or came back: (view). */
    this.onView = null
    this.run = null
    this.view = 'test'
    this.boards = { keys: [], phone: [], offline: false }
    this.mine = null                    // the id of the run just put up
    this._open = false
    this._rendered = 0
    this._row = 0
    this._clock = -1; this._liveAt = 0

    const el = this.el = document.createElement('div')
    el.id = 'typing'
    el.hidden = true
    el.innerHTML = `
      <button class="cu-back" type="button" data-exit>← Back</button>
      <div class="td-screen" data-view="test">
        <i class="td-bar" aria-hidden="true"><i></i></i>
        <header class="td-head">
          <span class="td-brand"><i aria-hidden="true"></i>Typing Desk</span>
          <nav class="td-nav" aria-label="Typing Desk">
            <button type="button" class="td-link" data-act="test">Test</button>
            <button type="button" class="td-link" data-act="board">Leaderboard</button>
          </nav>
        </header>
        <div class="td-test">
          <div class="td-meter">
            <span class="td-clock" aria-label="Seconds left">${TYPING.secs}</span>
            <span class="td-live"><b>0</b> wpm</span>
            <span class="td-hint"></span>
          </div>
          <div class="td-words">
            <div class="td-lines" aria-hidden="true"></div>
            <input class="td-input" type="text" aria-label="Type the words here" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done">
          </div>
          <footer class="td-foot">
            <button type="button" class="td-restart" data-act="restart" aria-label="New words">${AGAIN}</button>
            <p class="td-tips" aria-hidden="true">${TIPS}</p>
          </footer>
        </div>
        <div class="td-done">
          <section class="td-result" aria-live="polite">
            <p class="td-wpm"><b>0</b><span>wpm</span></p>
            <dl class="td-stats">
              <div><dt>Accuracy</dt><dd data-s="acc">0%</dd></div>
              <div><dt>Raw</dt><dd data-s="raw">0</dd></div>
              <div><dt>Consistency</dt><dd data-s="con">0%</dd></div>
            </dl>
            <div class="td-spark" aria-hidden="true"></div>
            <form class="td-form" novalidate>
              <label for="td-name">Your real name, for the board</label>
              <div class="td-row">
                <input id="td-name" class="td-name" type="text" maxlength="24" autocomplete="nickname" spellcheck="false" placeholder="Your real name">
                <button type="submit" class="td-btn td-btn--go"><span>Put it up</span></button>
              </div>
            </form>
            <p class="td-say" role="status"></p>
            <div class="td-again">
              <button type="button" class="td-btn" data-act="restart">${AGAIN}<span>Go again</span></button>
              <p class="td-tips" aria-hidden="true"><span><kbd>tab</kbd><i>+</i><kbd>enter</kbd></span></p>
            </div>
          </section>
          <section class="td-board">
            ${Object.entries(BOARDS).map(([b, title]) => `
            <div class="td-table" data-board="${b}">
              <h3>${title}</h3>
              <div class="td-cols" aria-hidden="true"><span>#</span><span>Name</span><span>Acc</span><span>WPM</span></div>
              <ol class="td-list" aria-label="${title}"></ol>
            </div>`).join('')}
            <p class="td-off" role="status" hidden>The board cannot be reached right now.</p>
          </section>
        </div>
      </div>`
    document.body.appendChild(el)
    const $ = (s) => el.querySelector(s)
    this.$ = { screen: $('.td-screen'), bar: $('.td-bar i'), spark: $('.td-spark'), lines: $('.td-lines'), words: $('.td-words'), input: $('.td-input'), clock: $('.td-clock'), live: $('.td-live b'), hint: $('.td-hint'),
      wpm: $('.td-wpm b'), form: $('.td-form'), name: $('.td-name'), say: $('.td-say') }
    this.$.caret = document.createElement('i')
    this.$.caret.className = 'td-caret'

    // a phone has no keys of its own: its runs go on the phones' board, typed through a hidden box
    this.phone = !matchMedia('(any-pointer: fine)').matches
    el.classList.toggle('td--phone', this.phone)

    el.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) { if (this.view === 'test' && this.phone) this.$.input.focus(); return }
      if (b.hasAttribute('data-exit')) return this.onExit?.()
      if (b.dataset.act === 'restart' || b.dataset.act === 'test') this.restart()
      else if (b.dataset.act === 'board') this._setView('board')
    })
    this.$.form.addEventListener('submit', (e) => { e.preventDefault(); this._send() })
    this.$.input.addEventListener('input', () => this._fromBox())
    this._keydown = (e) => this._key(e)
    this._keyup = (e) => { if (this._open) this.onKey?.(e.code, false) }
  }

  isOpen() { return this._open }

  open() {
    if (this._open) return
    this._open = true
    this.el.hidden = false
    requestAnimationFrame(() => this.el.classList.add('is-open'))
    window.addEventListener('keydown', this._keydown, true)
    window.addEventListener('keyup', this._keyup, true)
    loadKeys('oilking')
    this.restart()
    fetchBoards().then(b => { this.boards = b; this._drawBoard() })
  }

  close() {
    if (!this._open) return
    this._open = false
    this.el.classList.remove('is-open')
    this.el.hidden = true
    window.removeEventListener('keydown', this._keydown, true)
    window.removeEventListener('keyup', this._keyup, true)
    this.$.input.blur(); this.$.name.blur()
    this.run = null
  }

  /** New words, the clock back at 30. */
  restart() {
    this.run = new Run()
    sitDown()
    if (this.el.contains(document.activeElement) && document.activeElement !== this.$.input) document.activeElement.blur()
    this.$.bar.style.transform = ''
    this.mine = null
    this._rendered = 0; this._row = 0; this._clock = -1
    this.$.lines.textContent = ''
    this.$.lines.style.transform = ''
    this.$.lines.appendChild(this.$.caret)
    this.$.input.value = ''
    this.$.live.textContent = '0'
    this._setView('test')
    this._draw()
    this.$.hint.textContent = this.phone ? 'tap the words to start' : 'start typing'
    if (this.phone) this.$.input.focus()
  }

  _setView(view) {
    const was = this.view
    this.view = view
    this.$.screen.dataset.view = view
    for (const b of this.el.querySelectorAll('.td-link')) b.classList.toggle('is-on', (b.dataset.act === 'board') === (view === 'board'))
    if ((was === 'test') !== (view === 'test')) this.onView?.(view)
    this._drawBoard()
  }

  /** Bend the screen onto the monitor: `corners` in page pixels, or null when it cannot be seen. */
  place(corners) {
    if (this.phone) return
    const s = this.$.screen
    if (!corners) { s.style.visibility = 'hidden'; return }
    s.style.visibility = ''
    s.style.transform = onto(W, H, corners)
  }

  /** Every frame: the clock, and the end of the run. */
  tick(now) {
    const run = this.run
    if (!this._open || !run || this.view !== 'test') return
    if (run.tick(now)) return this._finish()
    const left = Math.ceil(run.left(now))
    if (left !== this._clock) { this._clock = left; this.$.clock.textContent = left }
    if (run.state === 'running') this.$.bar.style.transform = `scaleX(${Math.max(0, run.left(now) / run.secs).toFixed(4)})`
    if (run.state === 'running' && now - this._liveAt > 300) { this._liveAt = now; this.$.live.textContent = run.live(now) }
  }

  /** The button that starts a new run, in the view that is up. */
  _again() { return this.el.querySelector(this.view === 'test' ? '.td-restart' : this.view === 'done' ? '.td-again button' : '.td-link[data-act="test"]') }

  // ── keys ──
  _key(e) {
    if (!e.isTrusted) return                                            // a key a script made up is not a key
    const typingName = e.target === this.$.name
    if (e.key === 'Escape') {                                           // the game closes whatever is on top, but not from inside a box
      if (typingName || e.target === this.$.input) { e.stopPropagation(); this.onExit?.() }
      return
    }
    if (this.view !== 'test' && performance.now() < (this._hush || 0)) {      // still typing: wait until he has stopped
      this._hush = Math.max(this._hush, performance.now() + 600)
      e.preventDefault(); e.stopPropagation(); return
    }
    // Tab goes to the button that starts a new run, and Enter presses it
    if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); this._again().focus({ preventScroll: true }); return }
    if (typingName || e.target === this.$.input) { e.stopPropagation(); return }
    e.stopPropagation()                                                 // nothing in the world hears these
    const onButton = e.target.closest?.('button')
    if (onButton && e.key === 'Enter') return                             // the button's own press
    if (onButton) onButton.blur()                                       // any other key is typing again
    if (!e.repeat) { this.onKey?.(e.code, true); keyDown(e.code) }
    if (this.view !== 'test' || e.ctrlKey && e.key !== 'Backspace' || e.metaKey || e.altKey) return
    const now = performance.now()
    if (e.key === 'Backspace') { e.preventDefault(); this.run.backspace(e.ctrlKey); this._draw(); return }
    if (e.key.length !== 1 || e.repeat) return
    e.preventDefault()
    this.run.type(e.key, now)
    if (this.run.state === 'running') this.$.hint.textContent = ''
    this._draw()
  }

  /** A phone's keyboard: the box holds the word he is on, and a space sends it. */
  _fromBox() {
    if (this.view !== 'test' || !this.run) return
    const now = performance.now(), parts = this.$.input.value.toLowerCase().split(' ')
    const before = this.run.keys
    parts.forEach((part, i) => {
      this.run.setWord(part, now)
      if (i < parts.length - 1) this.run.type(' ', now)
    })
    if (parts.length > 1) this.$.input.value = parts[parts.length - 1]
    if (this.run.keys > before) {
      const last = parts.length > 1 && !parts[parts.length - 1] ? ' ' : this.$.input.value.slice(-1)
      keyDown(''); this.onTap?.(codeFor(last))
    }
    if (this.run.state === 'running') this.$.hint.textContent = ''
    this._draw()
  }

  // ── the words ──
  _draw() {
    const run = this.run, lines = this.$.lines
    for (; this._rendered < run.words.length; this._rendered++) {
      const w = document.createElement('span')
      w.className = 'w'
      w.innerHTML = [...run.words[this._rendered]].map(ch => `<i>${esc(ch)}</i>`).join('')
      lines.appendChild(w)
    }
    const words = lines.querySelectorAll('.w'), at = run.at
    // the word he is on, the one before (a space may have just left it), the one after (a backspace may have just left it)
    for (let i = Math.max(0, at - 1); i <= Math.min(words.length - 1, at + 1); i++) {
      const word = run.words[i], got = i <= at ? run.typed[i] : '', el = words[i]
      let html = ''
      for (let k = 0; k < Math.max(word.length, got.length); k++) {
        const ch = k < word.length ? word[k] : got[k]
        html += `<i class="${k >= word.length ? 'x' : k >= got.length ? '' : got[k] === word[k] ? 'ok' : 'no'}">${esc(ch)}</i>`
      }
      el.innerHTML = html
      el.classList.toggle('slip', i < at && got !== word)
      el.classList.toggle('now', i === at)
    }
    // the caret, before the next letter (or after the last one typed). A letter's own place is already
    // measured from the lines (they are its offset parent), so the word's is not added to it.
    const cur = words[at], n = run.typed[at].length, letters = cur.children
    const before = letters[Math.min(n, letters.length - 1)]
    const left = n < letters.length ? before.offsetLeft : before.offsetLeft + before.offsetWidth
    // keep the word he is on on the second line
    const line = parseFloat(getComputedStyle(this.$.words).lineHeight) || 54, keep = this.$.words.clientHeight / line >= 2.5 ? 1 : 0
    const row = Math.round(cur.offsetTop / line)
    if (row - this._row > keep) { this._row = row - keep; lines.style.transform = `translateY(${-this._row * line}px)` }
    else if (row < this._row) { this._row = row; lines.style.transform = `translateY(${-this._row * line}px)` }
    const tall = before.offsetHeight
    this.$.caret.style.height = `${Math.round(tall * 0.82)}px`
    this.$.caret.style.transform = `translate(${left}px, ${before.offsetTop + Math.round(tall * 0.09)}px)`
    this.$.caret.classList.toggle('is-waiting', run.state === 'ready')
  }

  // ── the end of a run ──
  _finish() {
    const s = this.run.stats(), board = this.phone ? 'phone' : 'keys'
    this._setView('done')
    this.$.input.blur()
    this.$.wpm.textContent = Math.round(s.wpm)
    const set = (k, v) => { this.el.querySelector(`[data-s="${k}"]`).textContent = v }
    set('acc', `${Math.round(s.acc)}%`); set('raw', Math.round(s.raw)); set('con', `${Math.round(s.con)}%`)
    const most = Math.max(1, ...this.run.perSecond)
    this.$.spark.innerHTML = this.run.perSecond.map(k => `<i style="height:${Math.round(k / most * 100)}%"></i>`).join('')
    this._drawBoard()
    const lastPlace = this.boards[board][SHOW - 1]
    const fits = s.wpm >= 1 && s.acc >= 75 && wouldPlace(board, s.wpm)
    this.$.form.hidden = !fits
    this.$.name.value = lastName()
    this._say(fits ? '' : s.acc < 75 && s.wpm >= 1 ? 'Under 75% accuracy does not count for the board.' : lastPlace ? `Place ${SHOW} is ${one(lastPlace.wpm)} wpm. Not this time.` : '')
    // a fast typist is still typing when the clock runs out: those letters must not land in the name
    const run = this.run
    this._hush = performance.now() + 900
    const toName = () => {
      if (!this._open || this.run !== run || this.view !== 'done') return
      const wait = this._hush - performance.now()
      if (wait > 0) setTimeout(toName, wait + 20); else this.$.name.focus({ preventScroll: true })
    }
    if (fits && !this.phone) toName()
  }

  _say(text, kind = '') {
    this.$.say.textContent = text
    this.$.say.dataset.kind = kind
  }

  async _send() {
    const name = this.$.name.value.trim(), board = this.phone ? 'phone' : 'keys'
    if (!name) { this._say('A score needs a name.', 'warn'); this.$.name.focus(); return }
    if (this._sending || !this.run) return
    this._sending = true
    this.$.form.classList.add('is-busy')
    const r = await postScore(name, board, this.run.sheet())
    this._sending = false
    this.$.form.classList.remove('is-busy')
    if (!r.ok) {
      this._say(r.error === 'name' ? 'Letters and numbers only for a name.' : r.error === 'rude' ? 'Pick another name for the board.' : r.error === 'refused' ? 'That run could not be counted.' : r.error === 'wait' ? 'The board was not ready for that one. Try again in a moment.' : 'The board cannot be reached. Try again in a moment.', 'warn')
      return
    }
    this.boards = { keys: r.keys || this.boards.keys, phone: r.phone || this.boards.phone, offline: false }
    this.mine = r.stored ? r.score.id : r.best?.id ?? null
    this.$.form.hidden = true
    this._say(r.stored ? (r.place ? `You are number ${r.place} on the board.` : 'Saved. Just outside the top twenty.')
      : r.best ? `Your best stays: ${one(r.best.wpm)} wpm.` : 'Not in the top twenty this time.', r.stored && r.place ? 'good' : '')
    this._drawBoard()
  }

  // ── the boards: keyboards on the left, phones on the right, every place drawn (a dash where nobody is yet) ──
  _drawBoard() {
    const own = this.phone ? 'phone' : 'keys'
    for (const table of this.el.querySelectorAll('.td-table')) {
      const b = table.dataset.board, rows = this.boards[b] || [], list = table.querySelector('.td-list')
      table.classList.toggle('is-own', b === own)
      let html = ''
      for (let i = 0; i < SHOW; i++) {
        const r = rows[i]
        html += r
          ? `<li class="${r.id === this.mine ? 'is-mine' : ''}"><span class="n">${i + 1}</span><span class="who">${esc(r.name)}</span><span class="acc">${Math.round(r.acc)}%</span><span class="spd">${one(r.wpm)}</span></li>`
          : `<li class="is-empty"><span class="n">${i + 1}</span><span class="who">\u2013</span><span class="acc">\u2013</span><span class="spd">\u2013</span></li>`
      }
      list.innerHTML = html
      // beside the result the list scrolls: to his own row when he has one
      const mine = list.querySelector('.is-mine')
      list.scrollTop = mine ? Math.max(0, mine.offsetTop - list.clientHeight / 2 + mine.offsetHeight / 2) : 0
    }
    this.el.querySelector('.td-off').hidden = !this.boards.offline
  }
}
