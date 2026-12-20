// The shared frame of the small pop-ups (How to Play, Options, the Island Map, the intro): a dimmed
// backdrop with a card in the middle. Opening moves focus to the ✕; closing hands focus back to
// whatever had it. A click on the backdrop closes.
export class Modal {
  /**
   * @param {string} name  'help' gives #help-overlay, labelled by #help-title, closed by #help-close
   * @param {string} html  the card's markup (it must contain those two ids)
   */
  constructor(name, html) {
    const el = document.createElement('div')
    el.id = `${name}-overlay`
    el.className = 'overlay-modal'
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-labelledby', `${name}-title`)
    el.innerHTML = html
    this._el = el
    this._x = el.querySelector(`#${name}-close`)
    this._lastFocus = null
    this._x.addEventListener('click', () => this.close())
    el.addEventListener('click', e => { if (e.target === el) this.close() })
    document.body.appendChild(el)
  }

  open() {
    this._lastFocus = document.activeElement
    this._el.classList.add('is-open')
    queueMicrotask(() => this._x.focus())
  }
  close() {
    this._el.classList.remove('is-open')
    this._lastFocus?.focus?.()
  }
  isOpen() { return this._el.classList.contains('is-open') }
  toggle() { this.isOpen() ? this.close() : this.open() }
}
