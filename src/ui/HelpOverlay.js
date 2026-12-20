// How to Play: the controls, on a Desktop tab and a Mobile tab.
import { Modal } from './Modal.js'
import { controlsHtml, wireTabs } from './controlsRef.js'

export class HelpOverlay extends Modal {
  constructor() {
    super('help', `
      <div class="overlay-inner">
        <div class="overlay-header">
          <span class="overlay-title" id="help-title">How to Play</span>
          <button class="overlay-x" id="help-close" type="button" aria-label="Close help">✕</button>
        </div>
        ${controlsHtml('help', true)}
      </div>
    `)
    wireTabs(this._el, 'help')
  }
}
