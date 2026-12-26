// Island registry. Panel modules are eager so pressing E never pays for a
// cold dynamic-import + parse hitch. meadow_island → AboutOverlay in main.js.
import { ARCTIC_HTML, initArctic } from '../islands/arctic.js'
import { PROJECTS_HTML, initProjects } from '../islands/projects.js'
import { EXPERIENCE_HTML, initExperience } from '../islands/experience.js'
import { CONTACT_HTML, initContact } from '../islands/contact.js'
import { TRAVEL_HTML, initTravelStats } from '../travel/TravelStats.js'

/** The islands in the order you meet them walking round the planet from the Meadow. */
export const WALK_ORDER = ['meadow_island', 'lava_island', 'desert_island', 'arctic_island', 'mountain_island', 'pirate_ship']

export const ISLANDS = {
  meadow_island: {
    iconKey: 'leaf',
    name: 'Meadow Island',
    section: 'About Me',
    color: '#4CAF50',
  },

  arctic_island: {
    iconKey: 'snowflake',
    name: 'Arctic Island',
    section: 'Ask Hui Sin',
    shell: 'frost',
    color: '#64B5F6',
    variant: 'huisin',
    html: ARCTIC_HTML,
    init: initArctic,
  },

  mountain_island: {
    iconKey: 'mountain',
    name: 'Mountain Island',
    section: 'Projects',
    shell: 'cinema',
    color: '#FF8A65',
    glow: 0.12,          // its ground is the peak's own rock (scene/Terrain.js), not a plate lit in the island's colour
    variant: 'projects',
    html: PROJECTS_HTML,
    init: initProjects,
  },

  lava_island: {
    iconKey: 'flame',
    name: 'Lava Island',
    section: 'Experience',
    shell: 'eruption',
    color: '#E53935',
    glow: 0.12,          // its ground is dark rock (scene/Terrain.js): the red comes from the lava, not from the floor
    variant: 'exp',
    html: EXPERIENCE_HTML,
    init: initExperience,
  },

  desert_island: {
    iconKey: 'sun',
    name: 'Desert Island',
    section: 'Contact',
    shell: 'mirage',
    color: '#FB923C',
    variant: 'contact',
    html: CONTACT_HTML,
    init: initContact,
  },

  pirate_ship: {
    iconKey: 'compass',
    name: 'Pirate Ship',
    section: 'Travel Log',
    shell: 'night',
    color: '#0097A7',
    lightColor: '#FFFFFF',
    noGlow: true,
    variant: 'travel',
    html: TRAVEL_HTML,
    init: initTravelStats,
  },
}

/** Detached panel body templates — cloned on each open (no innerHTML parse). */
const _panelCache = new Map()

function htmlToBody(island) {
  const wrap = document.createElement('div')
  wrap.className = 'wp-body'
  wrap.innerHTML = island.html || ''
  return wrap
}

export function hasPanelCached(key) {
  return !!key && _panelCache.has(key)
}

/** Make sure a template exists for this island. */
function ensurePanelCached(key, island) {
  if (!key || !island || key === 'meadow_island') return
  if (!_panelCache.has(key)) _panelCache.set(key, htmlToBody(island))
}

/** Clone a cached body (builds + caches on miss). */
export function takePanelBody(key, island) {
  ensurePanelCached(key, island)
  const tmpl = _panelCache.get(key)
  return tmpl ? tmpl.cloneNode(true) : htmlToBody(island)
}

/** Idle after reveal: pre-parse every world panel once. */
export function prebuildIslandPanels() {
  for (const [key, island] of Object.entries(ISLANDS)) ensurePanelCached(key, island)
  warmPanelImages()
  // (the Pirate globe is prepared by main.js, at a quiet moment after this)
}

/**
 * Fetch and decode every photo and logo the panels show, one at a time in
 * idle time, so the first opening of an island doesn't pay for the network,
 * the decode and the GPU upload in the middle of its entrance.
 */
function warmPanelImages() {
  const urls = new Set()
  for (const tmpl of _panelCache.values()) {
    tmpl.querySelectorAll('img[src], img[data-src]').forEach(img => {
      urls.add(img.getAttribute('src') || img.getAttribute('data-src'))
    })
    tmpl.querySelectorAll('[style*="url("]').forEach(el => {
      const m = el.getAttribute('style').match(/url\(['"]?([^'")]+)['"]?\)/)
      if (m) urls.add(m[1])
    })
  }
  const queue = [...urls].filter(Boolean)
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 120))
  const next = () => {
    const src = queue.shift()
    if (!src) return
    const img = new Image()
    img.decoding = 'async'
    img.src = src
    img.decode().catch(() => {}).finally(() => idle(next, { timeout: 2000 }))
  }
  idle(next, { timeout: 2000 })
}
