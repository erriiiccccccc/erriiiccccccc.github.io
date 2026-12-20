// The Island Map: all six islands as cards, a tick on the ones found, and a button to warp to each.
import { ISLANDS } from '../data/content.js'
import { svgIcon } from './icons.js'
import { Modal } from './Modal.js'
import { esc } from './util.js'

export class MapOverlay extends Modal {
  /** @param {(islandKey: string) => void} onWarp */
  constructor(onWarp) {
    super('map', `
      <div class="overlay-inner map-overlay-inner">
        <div class="overlay-header">
          <span class="overlay-title overlay-title--icon" id="map-title">${svgIcon('map', 18)} Island Map</span>
          <button class="overlay-x" id="map-close" type="button" aria-label="Close map">✕</button>
        </div>
        <p class="overlay-sub">Walk there yourself, or jump straight to any island.</p>
        <div class="map-grid">${Object.entries(ISLANDS).map(([key, isl]) => `
      <div class="map-card" data-island="${esc(key)}" style="--ic:${esc(isl.color)}">
        <div class="map-visited-badge" aria-hidden="true">✓ found</div>
        <div class="map-card-icon" aria-hidden="true">${svgIcon(isl.iconKey, 30)}</div>
        <div class="map-card-name">${esc(isl.name)}</div>
        <div class="map-card-section">${esc(isl.section)}</div>
        <button class="map-card-btn" type="button" data-warp="${esc(key)}"
                aria-label="Warp to ${esc(isl.name)}">Warp there</button>
      </div>`).join('')}</div>
      </div>
    `)
    this._el.addEventListener('click', e => {
      const btn = e.target.closest('[data-warp]')
      if (!btn) return
      this.close()
      onWarp(btn.dataset.warp)
    })
  }

  /** Tick an island's card once it has been found. */
  markVisited(name) {
    this._el.querySelector(`[data-island="${name}"]`)?.classList.add('visited')
  }
}
