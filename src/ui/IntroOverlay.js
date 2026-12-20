// The intro: a welcome and the controls, shown once the world has been revealed. It never holds the
// world back: any key, or a click beside it, closes it.
import { svgIcon } from './icons.js'
import { Modal } from './Modal.js'
import { controlsHtml, wireTabs } from './controlsRef.js'

const SEEN_KEY = 'phf-intro-seen'

export class IntroOverlay extends Modal {
  constructor() {
    super('intro', `
      <div class="overlay-inner">
        <div class="overlay-header">
          <span class="overlay-title" id="intro-title">How to Play</span>
          <button class="overlay-x" id="intro-close" type="button" aria-label="Close intro">✕</button>
        </div>

        <div class="intro-welcome">
          <div class="intro-welcome-icon" id="intro-welcome-icon"></div>
          <h2 class="intro-welcome-title" id="intro-welcome-title"></h2>
          <p class="intro-welcome-sub" id="intro-welcome-sub"></p>
        </div>
        ${controlsHtml('intro', false)}

        <div class="intro-press-hint" aria-hidden="true">press anything to start</div>
      </div>
    `)
    wireTabs(this._el, 'intro')
    this._onKey = (e) => {
      // Tab and the arrows still move around inside it
      if (e.target.closest?.('#intro-overlay') && (e.key === 'Tab' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return
      this.close()
    }
  }

  /** Someone who has closed the intro before gets a "welcome back" instead. (Storage can be blocked: then everyone is new.) */
  static seenBefore() {
    try { return !!localStorage.getItem(SEEN_KEY) } catch { return false }
  }

  /** @param {boolean} returning  swap the greeting for "Welcome back!" and a refresher line */
  open(returning = false) {
    const $ = (id) => this._el.querySelector(id)
    $('#intro-welcome-icon').innerHTML = svgIcon(returning ? 'compass' : 'world', 38, 1.5)
    $('#intro-welcome-title').textContent = returning ? 'Welcome back!' : "Welcome to Eric's World!"
    $('#intro-welcome-sub').textContent = returning
      ? "Here's a quick refresher in case you forgot the ropes."
      : 'Six islands. Explore them all.'
    super.open()
    document.addEventListener('keydown', this._onKey)
  }

  close() {
    document.removeEventListener('keydown', this._onKey)
    try { localStorage.setItem(SEEN_KEY, '1') } catch { /* storage is off: the intro just shows again next visit */ }
    super.close()
  }
}
