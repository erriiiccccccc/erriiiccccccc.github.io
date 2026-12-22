// Arctic Island, on stage: Ask Hui Sin, in the sky.
//
// Dive in and she hops, then rises off the snow on her column of light while
// the camera swings round in front of her. Up there it is only her, a glass
// box floating in front of her to type in, and a speech bubble beside her
// head: her answer types out a letter at a time with her voice, her hand
// moving with it, a nod at the end of each sentence. Eric stays on the snow.
//
//   waiting for her answer   head tilted, three dots in the bubble
//   answering                one hand up (both for a long answer), a nod per sentence
//   she liked your message   one happy hop
//   she can't answer that    a small shake of the head
//
// The chat itself (what is sent, the suggestions, the conversation so far) is
// the same one the panel uses, from arctic.js: the panel is what opens if her
// model has not arrived yet. All the guardrails are on the server.
//
// Reduced motion: no flight, no typing. She is simply up there and her answer
// appears whole.
import './../styles/huisin-stage.css'
import * as THREE from 'three'
import gsap from 'gsap'
import { sfx } from '../audio/sfx.js'
import { calm, esc } from '../ui/util.js'
import { ENDPOINT, KEEP, MAX_IN, GREETING, FOGGY, BUSY, history, suggestions, nextSuggestions, effectFor } from './arctic.js'

const LIFT = 7               // how high above her spot the stage is
const TYPE_MS = 30           // per letter
const LONG = 150             // an answer longer than this gets both hands
const TOUCH = window.matchMedia?.('(hover: none)').matches

const HTML = `
  <div class="hss-bubble" data-side="right" hidden>
    <p class="hss-text" aria-hidden="true"></p>
    <span class="hss-dots" aria-hidden="true"><i></i><i></i><i></i></span>
  </div>
  <i class="hss-tail" aria-hidden="true" hidden></i>
  <p class="sr-only hss-said" role="log" aria-live="polite"></p>
  <button type="button" class="hss-x">
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="m5 12 7 7 7-7"/></svg>
    Back to the snow
  </button>
  <div class="hss-box">
    <p class="hss-asked" hidden></p>
    <div class="hss-chips" role="group" aria-label="Suggested questions"></div>
    <form class="hss-form" autocomplete="off">
      <label class="sr-only" for="hss-input">Ask Hui Sin a question</label>
      <input id="hss-input" class="hss-input" name="q" maxlength="${MAX_IN}" placeholder="Ask Hui Sin about Eric…" enterkeyhint="send">
      <button type="submit" class="hss-send" aria-label="Send">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
      </button>
    </form>
    <p class="hss-note">AI guide · answers can be wrong, so check with Eric</p>
  </div>
`

const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3()
const _mid = new THREE.Vector3(), _top = new THREE.Vector3()

/**
 * @param {object} o
 * @param {import('../scene/HuiSin.js').HuiSin} o.huiSin
 * @param {import('../scene/Camera.js').Camera} o.cam
 * @param {() => void} o.onClosed   she is back on the snow and the camera is home
 */
export function createHuiSinStage({ huiSin, cam, onClosed }) {
  const el = document.createElement('div')
  el.id = 'hs-stage'
  el.hidden = true
  el.innerHTML = HTML
  document.body.appendChild(el)
  const $ = (s) => el.querySelector(s)
  const bubble = $('.hss-bubble'), tail = $('.hss-tail'), textEl = $('.hss-text'), said = $('.hss-said'), asked = $('.hss-asked')
  const chips = $('.hss-chips'), form = $('.hss-form'), input = $('.hss-input'), send = $('.hss-send'), box = $('.hss-box')

  let state = 'closed'        // closed | opening | open | closing
  let busy = false
  let greeted = false
  let run = 0                 // each answer's turn: a later one, or a close, stops an earlier one typing
  let timers = []
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t }
  const wait = (ms) => new Promise(r => later(r, ms))
  const portrait = () => window.innerWidth / window.innerHeight < 0.85

  // ── The shot: square on to her, from her own space, so it stays pinned as the planet sits ──
  function shot() {
    const g = huiSin.group
    g.updateWorldMatrix(true, false)
    g.matrixWorld.extractBasis(_x, _u, _z)
    const tall = portrait()
    // wide screens: she stands left of the middle, leaving the right for her bubble
    const side = tall ? 0 : 1.05
    const y = huiSin.lift + (tall ? 1.15 : 1.0)   // a phone held upright: lower on the screen, her bubble goes above her
    g.localToWorld(_p.set(side, y + 0.15, tall ? 8.6 : 6.2))
    g.localToWorld(_l.set(side, y, 0))
    return { pos: _p, look: _l, fov: 36, up: _u.normalize() }
  }

  // ── Chips ─────────────────────────────────────────────────────────────────
  const drawChips = () => {
    chips.innerHTML = suggestions().map(q => `<button type="button" class="hss-chip" data-ask="${esc(q)}">${esc(q)}</button>`).join('')
    chips.scrollLeft = 0
    setBusy(busy)
  }
  const setBusy = (on) => {
    busy = on
    send.disabled = on
    chips.querySelectorAll('.hss-chip').forEach(c => { c.disabled = on })
  }

  // ── The bubble ────────────────────────────────────────────────────────────
  let anchor = null           // her head on screen: { x, y, top, half }
  function place() {
    if (bubble.hidden || !anchor) return
    const vw = window.innerWidth, vh = window.innerHeight, pad = 14
    const boxTop = box.getBoundingClientRect().top
    const roomRight = vw - (anchor.x + anchor.half) - pad - 22
    if (roomRight >= 250 && !portrait()) {
      // beside her head, growing upward from about her chin
      const w = Math.min(400, roomRight)
      bubble.dataset.side = 'right'
      bubble.style.maxWidth = `${w}px`
      bubble.style.left = `${anchor.x + anchor.half + 22}px`
      const bottom = Math.min(boxTop - 16, anchor.y + anchor.half * 0.9)
      bubble.style.bottom = `${vh - bottom}px`
      bubble.style.maxHeight = `${Math.max(120, bottom - 70)}px`
      bubble.style.removeProperty('--tx')
      tail.style.left = `${anchor.x + anchor.half + 16}px`
      tail.style.top = `${bottom - 30}px`
    } else {
      // above her head, the tail dropping to her
      const w = Math.min(420, vw - pad * 2)
      bubble.dataset.side = 'above'
      bubble.style.maxWidth = `${w}px`
      const bw = Math.min(w, bubble.offsetWidth)
      const left = Math.max(pad, Math.min(vw - pad - bw, anchor.x - bw / 2))
      bubble.style.left = `${left}px`
      const bottom = Math.max(140, anchor.top - 14)
      bubble.style.bottom = `${vh - bottom}px`
      bubble.style.maxHeight = `${Math.max(100, bottom - 64)}px`
      bubble.style.setProperty('--tx', `${anchor.x - left}px`)
      tail.style.left = `${Math.max(left + 14, Math.min(left + bw - 29, anchor.x - 7.5))}px`
      tail.style.top = `${bottom - 9}px`
    }
    tail.hidden = false
  }
  function showBubble(waiting) {
    const was = bubble.hidden
    bubble.hidden = false
    bubble.classList.toggle('is-waiting', waiting)
    if (was && !calm()) { bubble.classList.remove('is-pop'); void bubble.offsetWidth; bubble.classList.add('is-pop') }
    place()
  }

  /**
   * Type `text()` out in the bubble: it may still be growing (her answer arrives in pieces), so this
   * runs until it has caught up and `done()` says there is no more.
   */
  async function type(me, text, done) {
    let n = 0, letters = 0, both = false
    huiSin.think(false)
    huiSin.talk(true)
    showBubble(false)
    if (calm()) {
      while (!done()) { await wait(60); if (me !== run) return }
      textEl.textContent = text()
      place()
    } else {
      for (;;) {
        if (me !== run) return
        const full = text()
        if (n >= full.length) { if (done()) break; await wait(50); continue }
        const ch = full[n++]
        textEl.textContent = full.slice(0, n)
        bubble.scrollTop = bubble.scrollHeight
        if (!both && full.length > LONG) { both = true; huiSin.talk(true, true) }
        if (/[a-z0-9]/i.test(ch)) { sfx.talkHer(ch, letters++); huiSin.beat() }
        let pause = TYPE_MS
        if (/[.!?]/.test(ch) && (n >= full.length || /\s/.test(full[n]))) { huiSin.nod(); pause = TYPE_MS * 9 }
        else if (ch === ',') pause = TYPE_MS * 5
        if (n % 24 === 0) place()
        await wait(pause)
      }
    }
    if (me !== run) return
    huiSin.talk(false)
    said.textContent = text()
    place()
  }

  async function say(line) {
    const me = ++run
    textEl.textContent = ''
    await type(me, () => line, () => true)
  }

  // ── Asking ────────────────────────────────────────────────────────────────
  async function ask(q) {
    q = q.trim().slice(0, MAX_IN)
    if (!q || busy || state !== 'open') return
    const me = ++run
    const effect = effectFor(q)
    history.push({ role: 'user', content: q })
    asked.hidden = false
    asked.textContent = q
    setBusy(true)
    sfx.msgOut()
    send.classList.remove('is-sent'); void send.offsetWidth; send.classList.add('is-sent')
    huiSin.listen(false)
    huiSin.talk(false)
    huiSin.think(true)
    textEl.textContent = ''
    showBubble(true)

    let text = '', over = false, started = false, typing = null
    const begin = (ok) => {
      if (started || me !== run) return
      started = true
      if (ok && effect) huiSin.hop()                  // she liked that one
      if (!ok) huiSin.shake()                         // she can't answer that
      sfx.msgIn()
      typing = type(me, () => text, () => over)
    }
    let ok = false
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-KEEP).map(({ role, content }) => ({ role, content })) }),
      })
      if (res.status === 429) {
        const own = res.headers.get('x-hs') === 'busy'
        const line = own ? (await res.text().catch(() => '')).trim() : ''
        throw Object.assign(new Error('busy'), { said: line || BUSY })
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
      ok = res.headers.get('x-hs') === 'ok'
      const reader = res.body.getReader(), dec = new TextDecoder()
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const chunk = dec.decode(value, { stream: true })
        if (!chunk) continue
        text += chunk
        if (text.trim()) begin(ok)
      }
      text = text.trim() || FOGGY
    } catch (e) {
      text = text.trim() || e?.said || FOGGY
    }
    over = true
    history.push({ role: 'assistant', content: text })
    if (history.length > 40) history.splice(0, history.length - 40)
    nextSuggestions(q)
    begin(ok)
    await typing
    busy = false
    if (state === 'open') drawChips()
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const q = input.value
    if (!q.trim() || busy) return
    input.value = ''
    ask(q)
  })
  chips.addEventListener('click', (e) => { const c = e.target.closest('[data-ask]'); if (c && !busy) ask(c.dataset.ask) })
  // Esc closes the stage from inside the box too
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); api.close() } })
  input.addEventListener('focus', () => huiSin.listen(true))
  input.addEventListener('blur', () => huiSin.listen(false))
  $('.hss-x').addEventListener('click', () => api.close())
  window.addEventListener('resize', () => { if (state === 'open') place() })

  const api = {
    isOpen: () => state !== 'closed',
    /** Up she goes. */
    open() {
      if (state !== 'closed') return
      state = 'opening'
      document.body.classList.add('hs-staged')         // the world's own buttons step aside
      const quick = calm()
      sfx.open?.('card', 'arctic_island')
      huiSin.stage(true)
      if (!quick) huiSin.hop()
      gsap.killTweensOf(huiSin)
      gsap.to(huiSin, { lift: LIFT, duration: quick ? 0.01 : 1.5, delay: quick ? 0 : 0.22, ease: 'power2.inOut' })
      gsap.to(huiSin, { glow: 1, duration: quick ? 0.01 : 0.5 })
      gsap.to(huiSin, { glow: 0.28, duration: 1.2, delay: quick ? 0.05 : 1.7 })
      cam.setShot(shot, quick ? 0.01 : 1.6)
      later(() => {
        if (state !== 'opening') return
        state = 'open'
        el.hidden = false
        el.classList.remove('is-closing')
        drawChips()
        if (!greeted) { greeted = true; huiSin.wave(); say(GREETING) }
        else if (textEl.textContent) showBubble(false)
        if (!TOUCH) input.focus({ preventScroll: true })
      }, quick ? 30 : 1450)
    },
    /** Back down to the snow. */
    close() {
      if (state !== 'open' && state !== 'opening') return
      state = 'closing'
      run++
      timers.forEach(clearTimeout); timers = []
      busy = false
      const quick = calm()
      el.classList.add('is-closing')
      document.body.classList.remove('hs-staged')
      input.blur()
      huiSin.talk(false); huiSin.think(false); huiSin.listen(false)
      gsap.killTweensOf(huiSin)
      gsap.to(huiSin, { lift: 0, duration: quick ? 0.01 : 1.2, ease: 'power2.inOut' })
      gsap.to(huiSin, { glow: 0, duration: quick ? 0.01 : 1.3 })
      cam.clearShot(quick ? 0.01 : 1.0)
      setTimeout(() => {
        el.hidden = true
        bubble.hidden = true
        tail.hidden = true
        huiSin.stage(false)
        state = 'closed'
        onClosed?.()
      }, quick ? 40 : 1150)
    },
    /** Every frame while it is up: keep the bubble by her head. */
    tick(camera) {
      if (state !== 'open') return
      huiSin.headAt(_mid, _top)
      const vw = window.innerWidth, vh = window.innerHeight
      _mid.project(camera); _top.project(camera)
      const x = (_mid.x * 0.5 + 0.5) * vw, y = (-_mid.y * 0.5 + 0.5) * vh, top = (-_top.y * 0.5 + 0.5) * vh
      const half = Math.max(30, (y - top) * 1.9)
      // her head bobs as she floats: only move the bubble when it has really gone somewhere
      if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > 10 || Math.abs(half - anchor.half) > 8) {
        anchor = { x, y, top: top - half * 0.5, half }
        place()
      }
    },
  }
  return api
}
