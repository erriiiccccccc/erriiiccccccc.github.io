// One go at the Typing Desk: 30 seconds of common words, measured the way Monkeytype measures.
//
// Letters go into the word he is on; a space moves to the next; backspace goes back, into the word
// before too if it was left wrong. Letters past a word's end are kept (and count against him). The
// clock starts on the first key. What comes out is counts, not a speed: the board works the speed out
// itself (api/_shelf/clean.mjs, `typingStats`), with the same sums used here to show it.
import { typingStats, TYPING } from '../../api/_shelf/clean.mjs'

// the commonest words of English, the short plain ones
const WORDS = ('the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all will there say who make when can more if no man out other so what time up go about than into could state only new year some take come these know see use get like then first any work now may such give over think most even find day also after way many must look before great back through long where much should well people down own just because good each those feel seem how high too place little world very still nation hand old life tell write become here show house both between need mean call develop under last right move thing general school never same another begin while number part turn real leave might want point form off child few small since against ask late home interest large person end open public follow during present without again hold govern around possible head consider word program problem however lead system set order eye plan run keep face fact group play stand increase early course change help line').split(' ')
const EXTRA = 8                    // letters past a word's end that are kept

export class Run {
  /** `rng`: 0 to 1, for the tests. */
  constructor({ secs = TYPING.secs, rng = Math.random } = {}) {
    this.secs = secs; this.rng = rng
    this.words = []                // what to type
    this.typed = ['']              // what he typed, word by word; the last is the one he is on
    this.state = 'ready'           // ready | running | done
    this.t0 = 0; this.ms = 0
    this.keys = 0; this.wrong = 0
    this.perSecond = new Array(secs).fill(0)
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

  _press(now, right) {
    if (this.state === 'ready') { this.state = 'running'; this.t0 = now }
    const s = Math.min(this.secs - 1, Math.floor((now - this.t0) / 1000))
    this.perSecond[s]++; this.keys++
    if (!right) this.wrong++
  }

  /** One letter or a space. @returns {boolean} whether it was the right one (false too when nothing was taken) */
  type(ch, now) {
    if (this.state === 'done' || ch.length !== 1) return false
    this.tick(now)
    if (this.state === 'done') return false
    const i = this.at, word = this.words[i], got = this.typed[i]
    if (ch === ' ') {
      if (!got) return false                                    // a space before any letter: nothing
      const right = got === word
      this._press(now, right)
      this.typed.push('')
      if (this.words.length - this.typed.length < 30) this.more(30)
      return right
    }
    if (got.length >= word.length + EXTRA) return false
    const right = ch === word[got.length]
    this._press(now, right)
    this.typed[i] = got + ch
    return right
  }

  /** `word`: the whole word back (Ctrl and Backspace). */
  backspace(word = false) {
    if (this.state === 'done') return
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

  /** What is sent to the board. */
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
}
