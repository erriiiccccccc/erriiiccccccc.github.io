// The message leaves: what happens when a message is really sent from Desert's Contact form.
//
// The words fold into a letter, the panel closes, the letter flies into the half-buried phone box, and a
// carrier pigeon takes it away (scene/MessageFlight.js). Then "Message sent", set like the islands'
// title cards, and the visitor has the world back. About eight seconds; any key or tap hands the world
// back at once and the pigeon finishes on its own. With reduced motion nothing flies: the lamp in the
// box comes on and the card shows.
//
// Nothing here sends anything. contact.js calls it only once the message has gone; if it cannot play (he
// is not on Desert, or the phone box never loaded) the form thanks the visitor itself.
import { sfx } from '../audio/sfx.js'
import { clamp, lerp, sstep } from '../scene/lowpoly.js'

const LW = 96, LH = 64                       // the letter, folded
const FOLD = 0.66, REST = 0.8, POST = 0.82   // seconds: folding, folded, flying to the box
const CARD = 3.4                             // how long the card stays

/** Letters that come in one by one, the way the title cards do it. */
const letters = (text) => [...text].map((ch, i) => `<span class="tc-ch" style="--i:${i}">${ch}</span>`).join('')

/**
 * @param {object} o
 * @param {import('../scene/MessageFlight.js').MessageFlight} o.flight
 * @param {() => void} o.closePanel       put the Contact panel away
 * @param {(on: boolean) => void} o.watch the camera to the phone box, or back to him
 * @param {(p: import('three').Vector3) => [number, number]} o.toScreen  a point of the phone box's site, in window pixels
 * @param {() => boolean} o.calm
 */
export function createMessageLeaves({ flight, closePanel, watch, toScreen, calm }) {
  const letter = document.createElement('div')
  letter.className = 'ml-letter'
  letter.setAttribute('aria-hidden', 'true')
  letter.innerHTML = '<div class="ml-clip"><div class="ml-text"></div></div><div class="ml-flap"></div><div class="ml-seal"></div>'
  const card = document.createElement('div')
  card.className = 'ml-card'
  card.setAttribute('role', 'status')
  document.body.append(letter, card)
  const text = letter.querySelector('.ml-text'), flap = letter.querySelector('.ml-flap'), seal = letter.querySelector('.ml-seal')

  let phase = null, t = 0, held = false, cardT = 0, line = ''
  let from = null, ticked = false, closed = false

  const go = (next) => { phase = next; t = 0 }

  /** The world is the visitor's again. */
  function handBack() {
    if (!held) return
    held = false
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('pointerdown', onTap, true)
    watch(false)
  }
  function showCard() {
    if (cardT > 0) return
    cardT = CARD
    card.innerHTML = `<span class="tc-wash"></span><span class="tc-in"><span class="tc-eb">Desert &middot; Contact</span><span class="tc-ti"><i class="tc-rule l"></i><span class="tc-word" aria-label="Message sent">${letters('Message sent')}</span><i class="tc-rule r"></i></span><span class="ml-line"></span></span>`
    card.querySelector('.ml-line').textContent = line
    card.style.setProperty('--n', 12)
    card.classList.add('is-up', 'tc-spawn')
  }
  /** Any key or tap: enough of the show. The message has gone, so only the show ends early. */
  function skip() {
    if (!held) return
    if (phase === 'fold' || phase === 'post') { letter.style.visibility = 'hidden'; closeUp(); flight.start() }
    go(null)
    handBack()
    showCard()
  }
  const onKey = (e) => { if (e.repeat || ['Control', 'Meta', 'Shift', 'Alt'].includes(e.key) || t + (phase === 'fold' ? 0 : 1) < 0.35) return; e.preventDefault(); e.stopImmediatePropagation(); skip() }
  const onTap = (e) => { if (phase === 'fold' && t < 0.35) return; e.preventDefault(); e.stopImmediatePropagation(); skip() }

  function closeUp() { if (!closed) { closed = true; closePanel() } }

  function step(dt) {
    t += dt
    if (phase === 'fold') {
      const k = clamp(t / FOLD, 0, 1), e = 1 - Math.pow(1 - clamp(k / 0.55, 0, 1), 3)
      const sx = lerp(from.w / LW, 1, e), sy = lerp(from.h / LH, 1, e)
      letter.style.opacity = sstep(0, 0.12, k)
      letter.style.transform = `translate(${from.x}px, ${from.y - 22 * sstep(0.2, 1, k)}px) scale(${sx}, ${sy})`
      text.style.opacity = 1 - sstep(0.08, 0.42, k)
      text.style.transform = `scale(${1 / sx}, ${1 / sy})`
      letter.style.setProperty('--lines', sstep(0.45, 0.7, k))
      flap.style.opacity = k > 0.42 ? 1 : 0
      flap.style.transform = `perspective(260px) rotateX(${lerp(-178, 0, sstep(0.45, 0.85, k))}deg)`
      const sk = clamp((k - 0.82) / 0.18, 0, 1)
      seal.style.transform = `scale(${sk ? 1 + 0.3 * Math.sin(sk * Math.PI) : 0})`
      if (!ticked && k > 0.84) { ticked = true; sfx.seal() }
      if (k > 0.5) closeUp()
      if (t > REST) { go('post'); sfx.whoosh() }
      return
    }
    if (phase === 'post') {
      const k = clamp(t / POST, 0, 1), e = k * k * (3 - 2 * k), a = 1 - e
      const [x2, y2] = toScreen(flight.box.doorway()), x0 = from.x, y0 = from.y - 22, cx = (x0 + x2) / 2, cy = Math.min(y0, y2) - window.innerHeight * 0.2
      const x = a * a * x0 + 2 * a * e * cx + e * e * x2, y = a * a * y0 + 2 * a * e * cy + e * e * y2
      letter.style.transform = `translate(${x}px, ${y}px) rotate(${-360 * e}deg) scale(${lerp(1, 0.24, Math.pow(e, 1.4))})`
      if (k > 0.55) flight.box.door.to = Math.min(flight.box.door.to, -0.75)       // the door lets it in
      if (k >= 1) {
        letter.style.visibility = 'hidden'
        sfx.thunk()
        flight.swallow()
        flight.start()
        go('bird')
      }
    }
  }

  return {
    /** Something is playing and the visitor's keys are not walking him about. */
    isOpen: () => held,
    skip,
    /**
     * @param {HTMLTextAreaElement} box   the message box, still on screen
     * @param {string} thanks             the honest line about when he will reply
     */
    play(box, thanks) {
      line = thanks
      closed = false; ticked = false
      cardT = 0; card.classList.remove('is-up', 'tc-spawn')
      if (calm()) {                                                                  // asked for less motion: the lamp comes on, and that is all
        closeUp(); flight.box.lampTo = 1
        setTimeout(() => { if (!flight.run) flight.box.lampTo = 0 }, 2600)
        showCard()
        return
      }
      const r = box.getBoundingClientRect(), cs = getComputedStyle(box)
      from = { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
      text.textContent = box.value.trim() || box.placeholder
      Object.assign(text.style, { width: `${r.width}px`, height: `${r.height}px`, font: cs.font, padding: cs.padding })
      box.style.opacity = '0'
      letter.style.visibility = 'visible'
      held = true
      window.addEventListener('keydown', onKey, true)
      window.addEventListener('pointerdown', onTap, true)
      flight.onGone = () => { if (phase !== 'bird') return; go('card'); showCard() }
      watch(true)
      sfx.crinkle()
      go('fold')
    },
    update(dt) {
      flight.update(dt)
      if (held) flight.look(dt)
      if (phase) step(dt)
      if (phase === 'card' && t > 1.1) { go(null); handBack() }
      if (cardT > 0 && (cardT -= dt) <= 0) card.classList.remove('is-up', 'tc-spawn')
    },
    /** The card is up: the prompts wait until it has gone. */
    get cardUp() { return cardT > 0 },
  }
}
