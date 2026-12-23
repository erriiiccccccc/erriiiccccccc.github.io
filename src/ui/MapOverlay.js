// The Island Map: the planet unwrapped into a flat map of the world, the way an atlas shows Earth.
// The picture is drawn from the Blender file (scripts/world/map.py -> public/world-map.webp), so
// every island is its real shape in its real place; worldMap.json says where each one landed and
// how to turn a direction on the planet into a spot on the picture (for "you are here").
// Beside it, the six islands in walking order, each with a line about what is there and a Warp.
import { ISLANDS, WALK_ORDER } from '../data/content.js'
import MAP from '../data/worldMap.json'
import { Modal } from './Modal.js'
import { esc } from './util.js'

// one line each, in the world's voice
const ABOUT = {
  meadow_island:   'Meet Eric. Spin the Jukebox, draw on the wall.',
  lava_island:     'Nine layers of rock, one for every job.',
  desert_island:   'Say hi, under London\'s real sky.',
  arctic_island:   'Ask Hui Sin anything. Lucky\'s waiting too.',
  mountain_island: 'Every project, playing on the big screen.',
  pirate_ship:     'Everywhere Eric\'s been, on one globe.',
}
const placeOf = key => key.split('_')[0]                    // 'pirate_ship' -> 'pirate', as the map file names it
const two = n => String(n).padStart(2, '0')
const pct = v => (v * 100).toFixed(2) + '%'

/** Mercator: how far down the picture a latitude is (0 top, 1 bottom). */
const latY = lat => 0.5 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / (2 * MAP.m)

/** A direction on the planet (the world model's own axes) -> a spot on the picture, both 0..1. */
export function mapSpot(dir) {
  const dot = v => dir[0] * v[0] + dir[1] * v[1] + dir[2] * v[2]
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1
  const lon = Math.atan2(dot(MAP.east90), dot(MAP.east0))
  const lat = Math.asin(Math.max(-1, Math.min(1, dot(MAP.north) / len)))
  return { x: lon / (2 * Math.PI) + 0.5, y: Math.max(0.02, Math.min(0.98, latY(lat))) }
}

// the faint grid every atlas has: meridians every 30 degrees, parallels at the equator and 30 / 60
function graticule() {
  let d = ''
  for (let i = 1; i < 12; i++) d += `<line x1="${i / 12 * 100}" y1="0" x2="${i / 12 * 100}" y2="100"/>`
  for (const deg of [-60, -30, 30, 60]) { const y = latY(deg * Math.PI / 180) * 100; d += `<line x1="0" y1="${y}" x2="100" y2="${y}"/>` }
  return `<svg class="map-grid-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${d}<line class="map-equator" x1="0" y1="50" x2="100" y2="50"/></svg>`
}

export class MapOverlay extends Modal {
  /**
   * @param {(islandKey: string) => void} onWarp
   * @param {object} [o]
   * @param {() => number[] | null} [o.where]  where he stands: a direction in the world model's axes
   * @param {() => string | null} [o.here]     the island he is standing on, if any
   */
  constructor(onWarp, { where, here } = {}) {
    const order = WALK_ORDER.filter(k => ISLANDS[k] && MAP.islands[placeOf(k)])
    super('map', `
      <div class="overlay-inner map-inner" style="--map-aspect:${MAP.aspect}">
        <header class="map-head">
          <div class="map-titles">
            <p class="map-eb"><b id="map-count">0</b> / ${order.length} islands found</p>
            <h2 class="overlay-title" id="map-title">Island Map</h2>
          </div>
          <p class="map-sub">Walk there yourself, or jump straight to any island.</p>
          <kbd class="wp-esc map-esc" aria-hidden="true">Esc</kbd>
          <button class="overlay-x" id="map-close" type="button" aria-label="Close map">✕</button>
        </header>
        <div class="map-body">
          <div class="map-chart">
            <img class="map-img" src="${import.meta.env.BASE_URL}world-map.webp" alt="A flat map of the planet with its six islands" draggable="false" decoding="async">
            ${graticule()}
            <span class="map-north" aria-hidden="true">N</span>
            ${order.map((key, i) => {
              const isl = ISLANDS[key], at = MAP.islands[placeOf(key)]
              const side = at.x < 0.14 ? ' map-pin--right' : at.x > 0.86 ? ' map-pin--left' : ''
              return `<button class="map-pin${side}" type="button" data-pin="${esc(key)}" style="left:${pct(at.x)};top:${pct(at.y)};--ic:${esc(isl.color)}" aria-label="${esc(isl.name)}: ${esc(isl.section)}">
              <span class="map-pin-dot">${two(i + 1)}</span><span class="map-pin-name">${esc(isl.name)}</span></button>`
            }).join('')}
            <div class="map-you" aria-hidden="true" hidden><i></i><span>You</span></div>
          </div>
          <ol class="map-list">${order.map((key, i) => {
            const isl = ISLANDS[key]
            return `<li class="map-row" data-island="${esc(key)}" style="--ic:${esc(isl.color)}">
              <span class="map-tick" aria-hidden="true"></span>
              <div class="map-row-txt">
                <span class="map-row-eb">${two(i + 1)} · ${esc(isl.name)}<em class="map-row-found"> · found</em></span>
                <span class="map-row-name">${esc(isl.section)}</span>
              </div>
              <span class="map-row-here" aria-hidden="true">You're here</span>
              <button class="map-warp" type="button" data-warp="${esc(key)}" aria-label="Warp to ${esc(isl.name)}">Warp</button>
              <span class="map-row-about">${esc(ABOUT[key] || '')}</span>
            </li>`
          }).join('')}</ol>
        </div>
      </div>
    `)
    this._where = where
    this._here = here
    this._found = 0
    this._you = this._el.querySelector('.map-you')
    this._count = this._el.querySelector('#map-count')

    this._el.addEventListener('click', e => {
      const warp = e.target.closest('[data-warp]')
      if (warp) { this.close(); onWarp(warp.dataset.warp); return }
      // a pin (or a row) picks that island: both light up, and its Warp takes the keyboard
      const pick = e.target.closest('[data-pin]')?.dataset.pin || e.target.closest('.map-row')?.dataset.island
      if (pick) { this._select(pick); if (e.target.closest('[data-pin]')) this._row(pick)?.querySelector('.map-warp')?.focus({ preventScroll: false }) }
    })
    // pointing at one shows which is which on the other
    const hot = (key, on) => { this._row(key)?.classList.toggle('is-hot', on); this._pin(key)?.classList.toggle('is-hot', on) }
    for (const type of ['pointerover', 'focusin']) this._el.addEventListener(type, e => { const k = this._keyOf(e.target); if (k) hot(k, true) })
    for (const type of ['pointerout', 'focusout']) this._el.addEventListener(type, e => { const k = this._keyOf(e.target); if (k) hot(k, false) })
  }

  _row(key) { return this._el.querySelector(`.map-row[data-island="${key}"]`) }
  _pin(key) { return this._el.querySelector(`.map-pin[data-pin="${key}"]`) }
  _keyOf(t) { return t.closest?.('[data-pin]')?.dataset.pin || t.closest?.('.map-row')?.dataset.island || null }
  _select(key) {
    for (const el of this._el.querySelectorAll('.is-sel')) el.classList.remove('is-sel')
    this._row(key)?.classList.add('is-sel')
    this._pin(key)?.classList.add('is-sel')
  }

  open() {
    // where he is now: the mark on the map, and which row says "You're here"
    const dir = this._where?.()
    if (dir) {
      const { x, y } = mapSpot(dir)
      this._you.style.left = pct(x); this._you.style.top = pct(y)
      this._you.hidden = false
    } else this._you.hidden = true
    const here = this._here?.() || null
    for (const row of this._el.querySelectorAll('.map-row')) row.classList.toggle('is-here', row.dataset.island === here)
    // the island he is on: its name goes above its pin if he stands below it, so his mark never covers it
    for (const pin of this._el.querySelectorAll('.map-pin')) {
      const below = dir && pin.dataset.pin === here && parseFloat(this._you.style.top) >= parseFloat(pin.style.top)
      pin.classList.toggle('map-pin--up', !!below)
    }
    for (const el of this._el.querySelectorAll('.is-sel')) el.classList.remove('is-sel')
    super.open()
  }

  /** Mark an island as found: its pin fills in, its row gets its tick. */
  markVisited(name) {
    const row = this._row(name)
    if (!row || row.classList.contains('visited')) return
    row.classList.add('visited')
    this._pin(name)?.classList.add('visited')
    this._count.textContent = String(++this._found)
  }
}
