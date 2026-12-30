// Key sounds: recordings of real switches (public/keys/CREDITS.txt says whose).
//   oilking   the Typing Desk's keyboard: Eric's Oil King V2s
//   lavender  the game's buttons: Akko Lavenders (a press when one is clicked, the same very quietly on hover)
// Each set is ten presses that take turns, never the same one twice running. A set is fetched the first
// time it is asked for and played on the game's one audio context, under its Volume.
import { audio } from '../jukebox/AudioEngine.js'
import { sfx } from '../audio/sfx.js'

const N = 10
const BIG = new Set(['Space', 'Enter', 'Backspace', 'ShiftLeft', 'ShiftRight', 'Tab', 'CapsLock'])
const sets = {}        // name → { clips, loading, last }

/** Where a clip's sound begins: an mp3 has a little silence before it. */
function start(buffer) {
  const d = buffer.getChannelData(0)
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.012) return Math.max(0, i - 24) / buffer.sampleRate
  return 0
}

export function loadKeys(name) {
  const set = (sets[name] ??= { clips: null, loading: null, last: -1 })
  if (set.clips || set.loading) return set.loading
  const ctx = audio.ensure()
  if (!ctx) return null
  const base = import.meta.env.BASE_URL
  set.loading = Promise.all(Array.from({ length: N }, (_, i) =>
    fetch(`${base}keys/${name}/${i + 1}.mp3`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then(b => ctx.decodeAudioData(b)).then(buffer => ({ buffer, from: start(buffer) }))
  )).then(list => { set.clips = list }).catch(() => { set.loading = null })       // no sound this time: the next ask tries again
  return set.loading
}

/** One press from a set. @returns {boolean} whether it played (false: not loaded yet, or sound is off) */
function play(name, level, rate) {
  const set = sets[name]
  if (!set?.clips || !sfx.live) return false
  let i
  do i = Math.floor(Math.random() * N); while (i === set.last)
  set.last = i
  const ctx = sfx.ctx, { buffer, from } = set.clips[i]
  const src = ctx.createBufferSource(), g = ctx.createGain()
  src.buffer = buffer
  src.playbackRate.value = rate * (0.985 + Math.random() * 0.03)
  g.gain.value = level * (0.94 + Math.random() * 0.12)
  src.connect(g); g.connect(sfx.out)
  src.start(0, from)
  return true
}

/** A key of the desk's keyboard goes down. `code`: the key's place on the board (`KeyA`, `Space`), '' for a phone's. */
export function keyDown(code = '') {
  const big = BIG.has(code)
  return play('oilking', big ? 0.58 : 0.52, big ? 0.9 : 1)
}

/** A button of the game: pressed, or (much quieter, a touch higher) the pointer coming to rest on it. */
let _pressAt = 0, _hoverAt = 0
export function uiPress() {
  const now = performance.now()
  if (now - _pressAt < 60) return !!sets.lavender?.clips
  _pressAt = now
  return play('lavender', 0.4, 1)
}
export function uiHover() {
  const now = performance.now()
  if (now - _hoverAt < 55) return false
  _hoverAt = now
  return play('lavender', 0.085, 1.06)
}
