// One go at the Typing Desk: 30 seconds of common words, measured the way Monkeytype measures.
//
// Letters go into the word he is on; a space moves to the next; backspace goes back, into the word
// before too if it was left wrong. Letters past a word's end are kept (and count against him). The
// clock starts on the first key.
//
// The page and the board both use this file. The page plays the run; what it sends to the board is not
// a speed, nor even counts, but the run itself: the seed its words came from and every key with its
// time (`sheet()`). The board deals the same words from the seed, plays the keys again (`replay`) and
// works the speed out from what that gives, so a speed cannot simply be claimed. `cleanScore` then
// refuses what a person does not type: too fast, too even, keys all at once.
import { TYPING, typingStats, cleanName, cleanBoard, rudeName } from './clean.mjs'

// the commonest words of English, the short plain ones
const WORDS = ('the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all will there say who make when can more if no man out other so what time up go about than into could state only new year some take come these know see use get like then first any work now may such give over think most even find day also after way many must look before great back through long where much should well people down own just because good each those feel seem how high too place little world very still nation hand old life tell write become here show house both between need mean call develop under last right move thing general school never same another begin while number part turn real leave might want point form off child few small since against ask late home interest large person end open public follow during present without again hold govern around possible head consider word program problem however lead system set order eye plan run keep face fact group play stand increase early course change help line').split(' ')
const EXTRA = 8                    // letters past a word's end that are kept
const BACK = '\b', BACK_WORD = '\x7f'   // how a backspace is written in a run's keys
const MAX_KEYS = 2400              // no 30 seconds holds more presses and backspaces than this

/** The same numbers every time from one seed (mulberry32). */
function dealer(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Run {
  /** `seed`: which words (a whole number); left out, one is picked. */
  constructor({ secs = TYPING.secs, seed = Math.floor(Math.random() * 4294967296) } = {}) {
    this.secs = secs
    this.seed = seed >>> 0
    this.rng = dealer(this.seed)
    this.words = []                // what to type
    this.typed = ['']              // what he typed, word by word; the last is the one he is on
    this.state = 'ready'           // ready | running | done
    this.t0 = 0; this.ms = 0
    this.keys = 0; this.wrong = 0
    this.perSecond = new Array(secs).fill(0)
    this.log = ''                  // every key that was taken, in order (BACK, BACK_WORD for the backspaces)
    this.at_ = []                  // when each press was, in whole milliseconds from the first (backspaces have no time)
    this.more(60)
  }

  more(n) {
    for (let i = 0; i < n; i++) {
      let w
      do w = WORDS[Math.floor(this.rng() * WORDS.length)]; while (w === this.words[this.words.length - 1])
      this.words.push(w)
    }
  }

  get at() { return this.typed.length - 1 }
  /** Seconds left, for the clock. */
  left(now) { return this.state === 'ready' ? this.secs : Math.max(0, this.secs - (this.state === 'done' ? this.ms : now - this.t0) / 1000) }

  _press(now, right, ch) {
    if (this.state === 'ready') { this.state = 'running'; this.t0 = now }
    const s = Math.min(this.secs - 1, Math.floor((now - this.t0) / 1000))
    this.perSecond[s]++; this.keys++
    if (!right) this.wrong++
    this.log += ch; this.at_.push(now - this.t0)
  }

  /** One letter or a space. @returns {boolean} whether it was the right one (false too when nothing was taken) */
  type(ch, now) {
    if (this.state === 'done' || ch.length !== 1 || ch === BACK || ch === BACK_WORD) return false
    now = Math.round(now)                                       // whole milliseconds, so the board's replay lands on the same ones
    this.tick(now)
    if (this.state === 'done') return false
    const i = this.at, word = this.words[i], got = this.typed[i]
    if (ch === ' ') {
      if (!got) return false                                    // a space before any letter: nothing
      const right = got === word
      this._press(now, right, ch)
      this.typed.push('')
      if (this.words.length - this.typed.length < 30) this.more(30)
      return right
    }
    if (got.length >= word.length + EXTRA) return false
    const right = ch === word[got.length]
    this._press(now, right, ch)
    this.typed[i] = got + ch
    return right
  }

  /** `word`: the whole word back (Ctrl and Backspace). */
  backspace(word = false) {
    if (this.state !== 'running') return
    if (this.log.length < MAX_KEYS) this.log += word ? BACK_WORD : BACK
    const i = this.at
    if (this.typed[i]) { this.typed[i] = word ? '' : this.typed[i].slice(0, -1); return }
    if (i > 0 && this.typed[i - 1] !== this.words[i - 1]) { this.typed.pop(); if (word) this.typed[i - 1] = '' }
  }

  /** A phone's keyboard hands over the whole word as it stands, not key by key. */
  setWord(text, now) {
    const got = this.typed[this.at]
    let same = 0
    while (same < got.length && same < text.length && got[same] === text[same]) same++
    for (let k = got.length; k > same; k--) this.backspace()
    for (const ch of text.slice(same)) this.type(ch, now)
  }

  /** Call every frame: ends the run when the clock runs out. @returns {boolean} true the moment it ends */
  tick(now) {
    if (this.state !== 'running' || now - this.t0 < this.secs * 1000) return false
    this.state = 'done'; this.ms = Math.round(now - this.t0)
    return true
  }

  counts() {
    let chars = 0, all = 0
    this.typed.forEach((got, i) => {
      const word = this.words[i], last = i === this.at
      if (last) { all += got.length; if (got && word.startsWith(got)) chars += got.length; return }     // the word the clock caught him in counts as far as it is right
      all += got.length + 1
      if (got === word) chars += word.length + 1
    })
    return { chars, all, keys: this.keys, wrong: this.wrong, ms: this.ms, perSecond: [...this.perSecond] }
  }
  stats() { return typingStats(this.counts(), this.secs) }
  /** Speed so far, while the clock runs. */
  live(now) {
    const t = Math.max(1, now - this.t0) / 1000
    return this.state === 'ready' ? 0 : Math.round(this.counts().chars / 5 * 60 / Math.min(t, this.secs))
  }
  /** What is sent to the board: the run itself. */
  sheet() { return { seed: this.seed, keys: this.log, at: [...this.at_] } }
}

/** A sent run, played again on the words its seed deals. @returns {Run|null} null when it is not a run */
export function replay({ seed, keys, at }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) return null
  if (typeof keys !== 'string' || !keys || keys.length > MAX_KEYS || !Array.isArray(at) || at.length > MAX_KEYS) return null
  const run = new Run({ seed })
  const end = run.secs * 1000
  let k = 0, last = 0
  for (const ch of keys) {
    if (ch === BACK || ch === BACK_WORD) { run.backspace(ch === BACK_WORD); continue }
    const t = at[k++]
    if (!Number.isInteger(t) || t < last || t >= end) return null   // in order, inside the 30 seconds
    last = t
    const before = run.keys
    run.type(ch, t)
    if (run.keys === before) return null                           // a key the run would not have taken was never in a real one
  }
  if (k !== at.length || !k || at[0] !== 0) return null
  run.tick(end)
  return run
}

/**
 * A posted run, checked: a name, a run that plays, a speed and a rhythm a person types.
 * @returns {{ ok: true, score: { board, name, wpm, raw, acc, con } } | { ok: false, status: number, error: string }}
 */
export function cleanScore(raw) {
  const no = (error, status = 400) => ({ ok: false, status, error })
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('expected a run')
  const name = cleanName(raw.name)
  if (!name) return no('a score needs a name')
  if (rudeName(name)) return no('not that name', 409)
  const board = cleanBoard(raw.board)
  const run = replay(raw)
  if (!run) return no('not a run')
  const { perSecond } = run
  if (perSecond.some(n => n > TYPING.burst)) return no('too fast to be typed', 422)
  const s = run.stats()
  if (s.wpm < 1) return no('nothing typed')
  if (s.wpm > TYPING.cap[board] || s.raw > TYPING.cap[board] * 1.25) return no('too fast to be typed', 422)
  if (s.acc < TYPING.minAcc) return no('too many slips', 422)
  // nobody fast presses exactly as many keys every second
  if (s.wpm > 110 && new Set(perSecond).size < 3) return no('too even to be typed', 422)
  // The rhythm between keys. A hand is uneven: the gaps between a person's keys spread widely round
  // their average (by about half of it, and never under a quarter), while a script's are near enough all
  // the same. And a real keyboard gives its keys one at a time, not a handful in the same instant.
  // (A phone's keyboard does hand over several letters at once, so its board is spared these two.)
  const gaps = run.at_.slice(1).map((t, i) => t - run.at_[i])
  if (board === 'keys' && gaps.length >= 40) {
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
    const spread = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / (mean || 1)
    if (spread < TYPING.minSpread) return no('too even to be typed', 422)
    if (gaps.filter(g => g <= 2).length > gaps.length * 0.12) return no('too fast to be typed', 422)
    if (new Set(gaps).size < Math.min(12, gaps.length / 4)) return no('too even to be typed', 422)
  }
  return { ok: true, score: { board, name, ...s } }
}
