// Options (the file keeps its old name): graphics quality, reduced motion, control hints, sound, volume.
// Saved to localStorage and restored on construction. main.js wires the on* callbacks, then calls
// applyRestored() once so the world starts in the saved state.
import { svgIcon } from './icons.js'
import { Modal } from './Modal.js'

const LS_KEY = 'phf-settings-v1'
const clamp01 = (v) => Math.max(0, Math.min(1, v))

function readSaved() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_KEY))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}          // nothing saved, or storage is off
  }
}

const toggleHtml = (id, on) => `<button class="stoggle${on ? ' active' : ''}" id="${id}" type="button" aria-pressed="${on}">${on ? 'ON' : 'OFF'}</button>`

export class SettingsOverlay extends Modal {
  constructor() {
    const saved = readSaved()
    const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback)
    const quality       = ['low', 'auto', 'high'].includes(saved.quality) ? saved.quality : 'auto'
    const reducedMotion = bool(saved.reducedMotion, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
    const hintsVisible  = bool(saved.hintsVisible, true)
    const soundOn       = bool(saved.soundOn, true)
    const volume        = typeof saved.volume === 'number' ? clamp01(saved.volume) : 0.7

    const qBtn = (val, label) => `<button class="sopt${quality === val ? ' active' : ''}" type="button" data-q="${val}" aria-pressed="${quality === val}">${label}</button>`
    super('settings', `
      <div class="overlay-inner">
        <div class="overlay-header">
          <span class="overlay-title overlay-title--icon" id="settings-title">${svgIcon('settings', 18)} Options</span>
          <button class="overlay-x" id="settings-close" type="button" aria-label="Close options">✕</button>
        </div>
        <div class="settings-row">
          <span class="settings-label" id="settings-q-label">Graphics</span>
          <div class="settings-opts" role="group" aria-labelledby="settings-q-label">
            ${qBtn('low', 'Low')}
            ${qBtn('auto', 'Auto')}
            ${qBtn('high', 'High')}
          </div>
        </div>
        <div class="settings-row">
          <span class="settings-label">Reduced Motion</span>
          ${toggleHtml('motion-toggle', reducedMotion)}
        </div>
        <div class="settings-row">
          <span class="settings-label">Control Hints</span>
          ${toggleHtml('hints-toggle', hintsVisible)}
        </div>
        <div class="settings-row">
          <span class="settings-label">Sound</span>
          ${toggleHtml('sound-toggle', soundOn)}
        </div>
        <div class="settings-row">
          <label class="settings-label" for="volume-range">Volume</label>
          <input class="svol" id="volume-range" type="range" min="0" max="100" step="1">
          <span class="svol-val" id="volume-val"></span>
        </div>
      </div>
    `)
    this._quality = quality
    this._reducedMotion = reducedMotion
    this._hintsVisible = hintsVisible
    this._soundOn = soundOn
    this._volume = volume

    // The rest of the page reads reduced motion off the body (see util.js `calm`)
    document.body.classList.toggle('reduced-motion', reducedMotion)

    // Set from main.js after construction; applyRestored() then fires each once.
    this.onQualityChange       = null
    this.onReducedMotionChange = null
    this.onHintsChange         = null
    this.onSoundChange         = null
    this.onVolumeChange        = null

    const el = this._el
    const qBtns = [...el.querySelectorAll('[data-q]')]
    for (const btn of qBtns) {
      btn.addEventListener('click', () => {
        for (const b of qBtns) { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)) }
        this._quality = btn.dataset.q
        this._persist()
        this.onQualityChange?.(this._quality)
      })
    }

    /** An ON / OFF switch: flips this[field], repaints the button, saves, then tells main.js. */
    const wireToggle = (id, field, changed) => {
      const btn = el.querySelector(id)
      btn.addEventListener('click', () => {
        const on = this[field] = !this[field]
        btn.textContent = on ? 'ON' : 'OFF'
        btn.classList.toggle('active', on)
        btn.setAttribute('aria-pressed', String(on))
        this._persist()
        changed(on)
      })
    }
    wireToggle('#motion-toggle', '_reducedMotion', (on) => { document.body.classList.toggle('reduced-motion', on); this.onReducedMotionChange?.(on) })
    wireToggle('#hints-toggle', '_hintsVisible', (on) => this.onHintsChange?.(on))
    wireToggle('#sound-toggle', '_soundOn', (on) => this.onSoundChange?.(on))

    const vol = el.querySelector('#volume-range'), volVal = el.querySelector('#volume-val')
    // the slider shows whatever this._volume is (it can also be set from the Jukebox)
    this._paintVolume = () => {
      const pct = Math.round(this._volume * 100)
      vol.value = pct
      volVal.textContent = `${pct}%`
      vol.setAttribute('aria-valuetext', `${pct}%`)
      vol.style.setProperty('--fill', `${pct}%`)
    }
    this._paintVolume()
    vol.addEventListener('input', () => {
      this._volume = Number(vol.value) / 100
      this._paintVolume()
      this.onVolumeChange?.(this._volume)
    })
    vol.addEventListener('change', () => this._persist())
  }

  /** Call from main.js after wiring callbacks to push initial values. */
  applyRestored() {
    this.onQualityChange?.(this._quality)
    this.onReducedMotionChange?.(this._reducedMotion)
    this.onHintsChange?.(this._hintsVisible)
    this.onSoundChange?.(this._soundOn)
    this.onVolumeChange?.(this._volume)
  }

  _persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        quality: this._quality, reducedMotion: this._reducedMotion, hintsVisible: this._hintsVisible,
        soundOn: this._soundOn, volume: this._volume,
      }))
    } catch { /* quota / private mode */ }
  }

  get reducedMotion() { return this._reducedMotion }
  get soundOn()       { return this._soundOn }

  /** Set the volume from outside Options (the Jukebox has its own knob). 0 to 1. `save` false while a
   *  slider is still being dragged, true once it's let go. */
  setVolume(v, save = true) {
    this._volume = clamp01(v)
    this._paintVolume()
    if (save) this._persist()
    this.onVolumeChange?.(this._volume)
  }
}
