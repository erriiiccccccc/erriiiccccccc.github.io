// The note from the bottle, unrolled: a small sheet of paper with a few lines in Eric's hand.
// Nothing on it but the words and his name. A click anywhere off the paper, the ✕, Esc, or the key
// that opened it puts it away.
import { Modal } from './Modal.js'

export class BottleNote extends Modal {
  constructor() {
    super('note', `
      <div class="note-paper">
        <button class="overlay-x note-x" id="note-close" type="button" aria-label="Put the note away">✕</button>
        <h2 class="note-label" id="note-title">A note from a bottle</h2>
        <p class="note-text"></p>
        <p class="note-sign">Eric</p>
      </div>
    `)
    this._text = this._el.querySelector('.note-text')
    this.onClose = null
  }

  /** @param {string} text */
  show(text) {
    this._text.textContent = text
    this.open()
  }

  close() {
    const was = this.isOpen()
    super.close()
    if (was) this.onClose?.()
  }
}
