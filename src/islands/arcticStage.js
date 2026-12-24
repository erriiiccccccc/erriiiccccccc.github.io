// Arctic Island, on stage: Ask Hui Sin, on the snow.
//
// Dive in and the camera swings quietly round to stand in front of her. She
// stays where she lives: on the snow outside her igloo, the trees behind her,
// the northern lights hanging over them, snow coming down all round her
// (scene/Snowfall.js). Under her is one piece of liquid glass to type on: a
// real lens drawn over the 3D picture (scene/LiquidGlass.js), which bends the
// snow and the trees behind it round its rim. The page only lays the words
// and the send button on top. Her answer is a speech bubble beside her
// head: it types out a letter at a time with her voice, her hand moving with
// it, a nod at the end of each sentence. The photo of Eric and his friends on
// the glacier is in the picture too: framed, on an easel in the snow at her
// shoulder (scene/PhotoPost.js), part of the island, not a button.
//
//   waiting for her answer   head tilted, three dots in the bubble
//   answering                one hand up (both for a long answer), a nod per sentence
//   she liked your message   one happy hop
//   she can't answer that    a small shake of the head
//
// Leaving is the same as everywhere else, and is not written on the screen:
// Esc, a click or tap anywhere that is not her or the glass, E when the box
// does not have the keys, and the left and right arrows fly on to the next
// island (from the box too, while it is empty).
//
// There are no suggestion buttons. The glass's own grey words change every few
// seconds between "Ask Hui Sin about Eric" and a question she can answer, and
// sending the box empty asks the one on show.
//
// The chat itself (what is sent, the questions, the conversation so far) is
// the same one the panel uses, from arctic.js: the panel is what opens if her
// model has not arrived yet. All the guardrails are on the server.
//
// Reduced motion: no glide, no snow, no typing. The camera is simply there and
// her answer appears whole.
import './../styles/huisin-stage.css'
import * as THREE from 'three'
import gsap from 'gsap'
import { sfx } from '../audio/sfx.js'
import { Aurora } from '../scene/Aurora.js'
import { Snowfall } from '../scene/Snowfall.js'
import { calm } from '../ui/util.js'
import { ENDPOINT, KEEP, MAX_IN, GREETING, FOGGY, BUSY, history, suggestions, nextSuggestions, effectFor } from './arctic.js'

const TYPE_MS = 30           // per letter
const LONG = 150             // an answer longer than this gets both hands
const TOUCH = window.matchMedia?.('(hover: none)').matches
const ASK = 'Ask Hui Sin about Eric'

// The shot, in her own space (y up from the snow under her, z straight out from the igloo). The camera
// stands round to one side of her (`side`, radians), so the trees are behind her and the igloo is at
// her shoulder, and she turns to face it.
const SHOT = { fov: 36, wide: 4.7, tall: 7.8, eye: 1.0, look: 1.06, tallLook: 1.3, side: 1.05, pan: 0.44 }
/** How far round her the camera stands (radians): the photo post in the snow is placed to be seen from here. */
export const STAGE_SIDE = SHOT.side
const GLIDE_IN = 2.6, GLIDE_OUT = 1.6          // seconds
const LIGHTS = 2.4                             // how bright the curtain behind her is (the sky's own is 1)
const THINKING = 1.85                          // and how many times brighter while she thinks about an answer

const HTML = `
  <button type="button" class="hss-x">Leave Hui Sin</button>
  <div class="hss-bubble" data-side="right" hidden>
    <p class="hss-text" aria-hidden="true"></p>
    <span class="hss-dots" aria-hidden="true"><i></i><i></i><i></i></span>
  </div>
  <i class="hss-tail" aria-hidden="true" hidden></i>
  <p class="sr-only hss-said" role="log" aria-live="polite"></p>
  <div class="hss-dock">
    <p class="hss-asked" aria-label="You asked" hidden></p>
    <form class="hss-pill" autocomplete="off">
      <label class="sr-only" for="hss-input">Ask Hui Sin a question</label>
      <input id="hss-input" class="hss-input" name="q" maxlength="${MAX_IN}" enterkeyhint="send">
      <span class="hss-ph" aria-hidden="true">${ASK}</span>
      <button type="submit" class="hss-send" aria-label="Send">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
      </button>
    </form>
    <p class="hss-note">AI guide · answers can be wrong, so check with Eric</p>
  </div>
`

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3()
const _mid = new THREE.Vector3(), _top = new THREE.Vector3(), _feet = new THREE.Vector3(), _v = new THREE.Vector3()
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) }
const settle = (t) => t * t * t * (t * (t * 6 - 15) + 10)        // slow away, slow home: nothing in a glide starts or stops with a jolt
const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d))        // the short way round

/**
 * @param {object} o
 * @param {import('../scene/HuiSin.js').HuiSin} o.huiSin
 * @param {import('../scene/Camera.js').Camera} o.cam
 * @param {import('../scene/LiquidGlass.js').LiquidGlass} o.glass   the lens the ask box is made of
 * @param {() => number} o.pxHeight             the height of the 3D picture in real pixels
 * @param {(shown: boolean) => void} o.onEric   Eric steps out of the picture (false) and back into it (true)
 * @param {(dir: number) => void} o.onHop       the arrow keys: on to the next island (1) or the one before (-1)
 * @param {() => void} o.onClosed               the camera is home
 */
export function createHuiSinStage({ huiSin, cam, glass, pxHeight, onEric, onHop, onClosed }) {
  const el = document.createElement('div')
  el.id = 'hs-stage'
  el.hidden = true
  el.innerHTML = HTML
  document.body.appendChild(el)
  const $ = (s) => el.querySelector(s)
  const bubble = $('.hss-bubble'), tail = $('.hss-tail'), textEl = $('.hss-text'), said = $('.hss-said'), asked = $('.hss-asked')
  const form = $('.hss-pill'), input = $('.hss-input'), send = $('.hss-send'), dock = $('.hss-dock'), ph = $('.hss-ph')
  const g = huiSin.group

  // the northern lights, hung behind her: a wide curtain round the far side of her igloo
  const lights = new Aurora({ radius: 62, height: 46, arc: Math.PI * 0.95, lift: 20, gain: 0 })
  lights.group.rotation.y = Math.PI + SHOT.side
  lights.group.visible = false
  lights.group.traverse(o => { o.raycast = () => {}; o.frustumCulled = false; o.renderOrder = -1 })
  g.add(lights.group)

  // the snow: all round her and the camera, fewer flakes on a phone
  const snow = new Snowfall({ count: window.innerWidth < 700 ? 420 : 760 })
  g.add(snow.points)

  let state = 'closed'        // closed | opening | open | closing
  let busy = false
  let greeted = false
  let run = 0                 // each answer's turn: a later one, or a close, stops an earlier one typing
  let timers = []
  let view = null             // the camera, from the last frame
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t }
  const wait = (ms) => new Promise(r => later(r, ms))
  const portrait = () => window.innerWidth / window.innerHeight < 0.85

  // ── The camera ────────────────────────────────────────────────────────────
  // Everything is worked out in her own space, so the shot stays pinned to her as the planet sits.
  // A pose is where the camera is round her (angle, how far out, how high), what it looks at, and its lens.
  const pose = () => ({ a: 0, r: 0, h: 0, pan: 0, look: new THREE.Vector3(), fov: 0, up: new THREE.Vector3() })
  const _home = pose(), _far = pose(), _now = pose()
  let glide = null            // { from, to: 'home' | 'orbit', t0, dur }: null once the camera has settled in front of her

  function readPose(out, posW, lookW, fov, upW) {
    g.worldToLocal(_v.copy(posW))
    out.a = Math.atan2(_v.x, _v.z); out.r = Math.hypot(_v.x, _v.z); out.h = _v.y
    g.worldToLocal(out.look.copy(lookW))
    out.fov = fov
    out.up.copy(upW)
    return out
  }
  /** Standing in front of her, a little below her eyes so the sky fills the frame behind her. It breathes a little. */
  function home(t) {
    const live = calm() ? 0 : 1
    g.matrixWorld.extractBasis(_x, _u, _z)
    _home.a = SHOT.side + Math.sin(t * 0.21) * 0.03 * live
    const tall = portrait()
    _home.r = tall ? SHOT.tall : SHOT.wide
    _home.h = SHOT.eye + Math.sin(t * 0.16 + 1) * 0.025 * live
    // a phone held upright sees little to either side of her: the frame slides a touch toward the photo post
    _home.pan = tall ? SHOT.pan : 0
    _home.look.set(Math.cos(SHOT.side) * _home.pan, tall ? SHOT.tallLook : SHOT.look, -Math.sin(SHOT.side) * _home.pan)
    _home.fov = SHOT.fov
    _home.up.copy(_u).normalize()
    return _home
  }
  function shot() {
    const t = performance.now() / 1000
    g.updateWorldMatrix(true, false)
    let P = home(t)
    if (glide) {
      const coming = glide.to === 'home'
      const e = settle(Math.min(1, (t - glide.t0) / glide.dur))
      const A = glide.from
      const B = coming ? P : readPose(_far, cam.orbit.pos, cam.orbit.look, cam.orbit.fov, WORLD_UP)
      // it swings round to her first and comes down to her last, so it clears the igloo and the trees
      // on the way in; on the way out it lifts first
      const kh = coming ? smooth((e - 0.3) / 0.7) : smooth(e / 0.7)
      _now.a = A.a + turn(B.a - A.a) * e
      _now.r = A.r + (B.r - A.r) * e
      _now.h = A.h + (B.h - A.h) * kh
      _now.pan = A.pan + (B.pan - A.pan) * e
      _now.look.lerpVectors(A.look, B.look, e)
      _now.fov = A.fov + (B.fov - A.fov) * e
      _now.up.lerpVectors(A.up, B.up, e).normalize()
      P = _now
      if (e >= 1 && coming) glide = null
    }
    // `pan` slides the camera sideways (to its own right) without turning it
    g.localToWorld(_p.set(Math.sin(P.a) * P.r + Math.cos(P.a) * P.pan, P.h, Math.cos(P.a) * P.r - Math.sin(P.a) * P.pan))
    g.localToWorld(_l.copy(P.look))
    return { pos: _p, look: _l, fov: P.fov, up: P.up, exact: true }
  }
  function startGlide(to, dur) {
    g.updateWorldMatrix(true, false)
    const c = cam.camera
    glide = { from: readPose(pose(), c.position, cam.lookNow, c.fov, c.up), to, t0: performance.now() / 1000, dur: Math.max(0.01, dur) }
  }

  // ── The pill's grey words ─────────────────────────────────────────────────
  let example = ''            // the question on show ('' while it reads "Ask Hui Sin about Eric")
  let phTimer = 0, phTurn = 0
  const hasText = () => form.classList.toggle('has-text', !!input.value.trim())
  function setPh(text, q) {
    if (calm()) { ph.textContent = text; example = q; return }
    ph.classList.add('is-out')
    later(() => { ph.textContent = text; example = q; ph.classList.remove('is-out') }, 280)
  }
  function nextPh() {
    if (busy || input.value) return
    const qs = suggestions()
    phTurn++
    if (phTurn % (qs.length + 1) === 0) setPh(ASK, '')
    else { const q = qs[(phTurn - 1) % qs.length]; setPh(q, q) }
  }
  function startPh(fresh) {
    clearInterval(phTimer)
    if (fresh) { phTurn = 0; ph.textContent = ASK; example = ''; ph.classList.remove('is-out') }
    phTimer = setInterval(nextPh, 4600)
  }
  const setBusy = (on) => { busy = on; send.disabled = on; form.classList.toggle('is-busy', on) }

  // The sky is her loading spinner: while she thinks about an answer the lights behind her swell and
  // breathe, and they settle again as her first words arrive. (Reduced motion: one step up, no breathing.)
  function skyThinks(on) {
    gsap.killTweensOf(lights)
    if (state !== 'open') return
    if (!on) { gsap.to(lights, { gain: LIGHTS, duration: 1.8, ease: 'sine.inOut' }); return }
    if (calm()) { gsap.to(lights, { gain: LIGHTS * 1.5, duration: 0.6, ease: 'sine.out' }); return }
    gsap.to(lights, {
      gain: LIGHTS * THINKING, duration: 0.9, ease: 'sine.out',
      onComplete: () => gsap.to(lights, { gain: LIGHTS * THINKING * 0.72, duration: 1.15, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    })
  }

  // ── The bubble ────────────────────────────────────────────────────────────
  let anchor = null           // her head on screen: { x, y, top, half, feet }
  function place() {
    if (bubble.hidden || !anchor) return
    const vw = window.innerWidth, vh = window.innerHeight, pad = 14
    const dockTop = dock.getBoundingClientRect().top
    const roomRight = vw - (anchor.x + anchor.half) - pad - 22
    if (roomRight >= 250 && !portrait()) {
      // beside her head, growing upward from about her chin
      const w = Math.min(400, roomRight)
      bubble.dataset.side = 'right'
      bubble.style.maxWidth = `${w}px`
      bubble.style.left = `${anchor.x + anchor.half + 22}px`
      const bottom = Math.min(dockTop - 16, anchor.y + anchor.half * 0.9)
      bubble.style.bottom = `${vh - bottom}px`
      bubble.style.maxHeight = `${Math.max(120, bottom - 24)}px`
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
      const bottom = Math.max(120, anchor.top - 14)
      bubble.style.bottom = `${vh - bottom}px`
      bubble.style.maxHeight = `${Math.max(96, bottom - 18)}px`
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
    asked.hidden = true; void asked.offsetWidth       // each question lands afresh
    asked.textContent = q
    asked.hidden = false
    setBusy(true)
    setPh(ASK, '')
    sfx.msgOut()
    send.classList.remove('is-sent'); void send.offsetWidth; send.classList.add('is-sent')
    huiSin.listen(false)
    huiSin.talk(false)
    huiSin.think(true)
    skyThinks(true)
    textEl.textContent = ''
    showBubble(true)

    let text = '', over = false, started = false, typing = null
    const begin = (ok) => {
      if (started || me !== run) return
      started = true
      skyThinks(false)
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
    if (me !== run) return
    setBusy(false)
    phTurn = 0                                        // the next grey words follow on from what was just asked
    if (state === 'open') startPh(false)
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    if (busy) return
    const q = input.value.trim() || example           // sent empty: the question on show
    if (!q) return
    input.value = ''
    hasText()
    ask(q)
  })
  input.addEventListener('input', hasText)
  input.addEventListener('keydown', (e) => {
    // Esc leaves from inside the box too; the arrows fly on only while there is nothing in it to move through
    if (e.key === 'Escape') { e.stopPropagation(); api.close() }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !input.value) { e.preventDefault(); onHop?.(e.key === 'ArrowLeft' ? -1 : 1) }
  })
  input.addEventListener('focus', () => huiSin.listen(true))
  input.addEventListener('blur', () => huiSin.listen(false))
  $('.hss-x').addEventListener('click', () => api.close())

  // ── Leaving by a click or a tap on anything that is not her or the glass ───
  function onHer(x, y) {
    if (!anchor) return false
    const half = Math.max(anchor.half, (anchor.feet - anchor.top) * 0.24)
    return x > anchor.x - half && x < anchor.x + half && y > anchor.top - 8 && y < anchor.feet + 8
  }
  let wasTyping = false
  el.addEventListener('pointerdown', () => { wasTyping = document.activeElement === input })
  el.addEventListener('click', (e) => {
    if (state !== 'open' && state !== 'opening') return
    if (e.target.closest('.hss-dock, .hss-bubble, .hss-x')) return
    if (state === 'open' && onHer(e.clientX, e.clientY)) {
      if (!busy) huiSin.wave()
      if (!TOUCH) input.focus({ preventScroll: true })
      return
    }
    if (TOUCH && wasTyping) return                    // that tap put the keyboard away
    api.close()
  })

  // a phone's keyboard covers the foot of the screen: the pill rides up above it
  const vv = window.visualViewport
  const lift = () => el.style.setProperty('--kb', `${Math.max(0, window.innerHeight - (vv.height + vv.offsetTop))}px`)
  vv?.addEventListener('resize', lift)
  vv?.addEventListener('scroll', lift)
  window.addEventListener('resize', () => { if (state === 'open') place() })

  const api = {
    isOpen: () => state !== 'closed',
    /** The camera comes round to her. */
    open() {
      if (state !== 'closed') return
      state = 'opening'
      const quick = calm()
      document.body.classList.add('hs-staged')         // the world's own buttons step aside
      sfx.open?.('card', 'arctic_island')
      huiSin.stage(true, SHOT.side)
      lights.group.visible = true
      gsap.killTweensOf(lights)
      gsap.to(lights, { gain: LIGHTS, duration: quick ? 0.01 : 2.6, ease: 'sine.inOut' })
      gsap.killTweensOf(huiSin, 'light')
      gsap.to(huiSin, { light: 1, duration: quick ? 0.01 : 1.8, delay: quick ? 0 : 0.5, ease: 'sine.inOut' })
      startGlide('home', quick ? 0.01 : GLIDE_IN)
      cam.setShot(shot, 0.01)
      el.hidden = false
      el.classList.remove('is-closing', 'is-ready', 'is-warming')
      gsap.killTweensOf(snow)
      if (!quick) gsap.to(snow, { opacity: 1, duration: 2.2, delay: 0.3, ease: 'sine.inOut' })
      requestAnimationFrame(() => el.classList.add('is-up'))
      // Eric steps out of the picture as the camera comes down past him
      later(() => onEric?.(false), quick ? 0 : GLIDE_IN * 300)
      later(() => {
        if (state !== 'opening') return
        state = 'open'
        el.classList.add('is-ready')
        if (glass) {
          const rc = form.getBoundingClientRect()
          glass.setRect(rc.left, rc.top, rc.width, rc.height, rc.height / 2)
          gsap.killTweensOf(glass); gsap.to(glass, { opacity: 1, duration: quick ? 0.01 : 0.7, ease: 'sine.out' })
        }
        startPh(true)
        hasText()
        if (!TOUCH) input.focus({ preventScroll: true })
      }, quick ? 30 : 1800)
      later(() => {
        if (state !== 'open') return
        if (!greeted) { greeted = true; huiSin.wave(); say(GREETING) }
        else if (textEl.textContent) showBubble(false)
      }, quick ? 60 : GLIDE_IN * 1000 - 250)
    },
    /** The camera goes home. */
    close() {
      if (state !== 'open' && state !== 'opening') return
      state = 'closing'
      run++
      timers.forEach(clearTimeout); timers = []
      clearInterval(phTimer)
      setBusy(false)
      const quick = calm()
      el.classList.add('is-closing')
      el.classList.remove('is-ready', 'is-up')
      if (glass) { gsap.killTweensOf(glass); gsap.to(glass, { opacity: 0, duration: quick ? 0.01 : 0.28, ease: 'sine.in' }) }
      input.blur()
      huiSin.talk(false); huiSin.think(false); huiSin.listen(false)
      huiSin.stage(false)
      gsap.killTweensOf(lights)
      gsap.killTweensOf(lights)
      gsap.to(lights, { gain: 0, duration: quick ? 0.01 : GLIDE_OUT * 0.9, ease: 'sine.inOut', onComplete: () => { lights.group.visible = false } })
      gsap.killTweensOf(huiSin, 'light')
      gsap.to(huiSin, { light: 0, duration: quick ? 0.01 : GLIDE_OUT * 0.8, ease: 'sine.inOut' })
      gsap.killTweensOf(snow)
      gsap.to(snow, { opacity: 0, duration: quick ? 0.01 : GLIDE_OUT * 0.8, ease: 'sine.inOut' })
      startGlide('orbit', quick ? 0.01 : GLIDE_OUT)
      // Eric is back once the camera has lifted clear of where he stands
      setTimeout(() => onEric?.(true), quick ? 0 : GLIDE_OUT * 450)
      setTimeout(() => {
        glide = null
        cam.clearShot(0.01)
        el.hidden = true
        bubble.hidden = true
        tail.hidden = true
        snow.opacity = 0
        if (glass) { gsap.killTweensOf(glass); glass.opacity = 0 }
        document.body.classList.remove('hs-staged')
        state = 'closed'
        onClosed?.()
      }, quick ? 40 : GLIDE_OUT * 1000 + 30)
    },
    /** Every frame while it is up: the lights move, and the bubble stays by her head. */
    tick(camera) {
      if (state === 'closed') return
      view = camera
      lights.update(0, performance.now() / 1000, calm())
      if (snow.points.visible) snow.update(performance.now() / 1000, camera, pxHeight?.() ?? window.innerHeight)
      // the lens follows the box the words sit in (it slides up as it arrives, and rides above a phone's keyboard)
      if (glass && glass.opacity > 0) { const rc = form.getBoundingClientRect(); glass.setRect(rc.left, rc.top, rc.width, rc.height, rc.height / 2) }
      if (state !== 'open') return
      huiSin.headAt(_mid, _top)
      g.getWorldPosition(_feet)
      const vw = window.innerWidth, vh = window.innerHeight
      _mid.project(camera); _top.project(camera); _feet.project(camera)
      const x = (_mid.x * 0.5 + 0.5) * vw, y = (-_mid.y * 0.5 + 0.5) * vh, top = (-_top.y * 0.5 + 0.5) * vh
      const half = Math.max(30, (y - top) * 1.9)
      // the camera breathes: only move the bubble when her head has really gone somewhere
      if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > 10 || Math.abs(half - anchor.half) > 8) {
        anchor = { x, y, top: top - half * 0.5, half, feet: (-_feet.y * 0.5 + 0.5) * vh }
        place()
      }
    },
    /** What the stage draws in 3D, for making its shaders ready before it is first opened. */
    warmRoots: [lights.group, snow.points],
    /** Shows them (the lights at no brightness, the snow at none) for one hidden first draw; returns the way back. */
    showForWarm() {
      const was = [lights.group.visible, snow.points.visible]
      lights.group.visible = true; snow.points.visible = true
      // the page's own layer is laid out and painted once too, all but invisible, for a few frames
      el.hidden = false
      el.classList.add('is-warming', 'is-ready')
      setTimeout(() => {
        el.classList.remove('is-warming')
        if (state === 'closed') { el.classList.remove('is-ready'); el.hidden = true }
      }, 250)
      return () => { lights.group.visible = was[0]; snow.points.visible = was[1] }
    },
    /** For tests: where the camera is in its glide. */
    get settled() { return state === 'open' && !glide },
    get view() { return view },
  }
  return api
}
