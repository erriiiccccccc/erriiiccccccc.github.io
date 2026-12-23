// The controls reference: a Desktop tab and a Mobile tab. How to Play shows all of it; the intro shows
// it without the marked-spot rows (nobody has met one yet).
import { IS_TOUCH } from './util.js'

const row = ([badge, what]) => `
              <div class="help-mob-row">
                <div class="help-mob-badge">${badge}</div>
                <span>${what}</span>
              </div>`

/**
 * @param {string}  p      id prefix: 'help' or 'intro'
 * @param {boolean} spots  include the rows about marked spots (the Jukebox, the Doodle Wall)
 */
export function controlsHtml(p, spots) {
  const desktop = [['E', 'Open island'], spots && ['F', 'Open a marked spot'], ['Esc', 'Close panel'],
    ['RMB drag', 'Rotate camera'], ['Scroll', 'Zoom in / out'], ['M', 'Island Map']].filter(Boolean)
  const mobile = [['Drag right', 'Rotate camera'], ['↑ button', 'Jump'], ['E button', 'Open island'], ['Tap popup', 'Open island'],
    spots && ['Tap gold prompt', 'Open a marked spot'], ['Map button', 'Island Map']].filter(Boolean)
  return `
        <div class="help-tabs" role="tablist" aria-label="Control reference">
          <button class="help-tab ${IS_TOUCH ? '' : 'active'}" type="button" role="tab"
                  aria-selected="${!IS_TOUCH}" aria-controls="${p}-desktop" id="${p}-tab-desktop"
                  data-tab="desktop">Desktop</button>
          <button class="help-tab ${IS_TOUCH ? 'active' : ''}" type="button" role="tab"
                  aria-selected="${IS_TOUCH}" aria-controls="${p}-mobile" id="${p}-tab-mobile"
                  data-tab="mobile">Mobile</button>
        </div>

        <div id="${p}-desktop" class="help-section ${IS_TOUCH ? 'help-hidden' : ''}" role="tabpanel" aria-labelledby="${p}-tab-desktop">
          <div class="help-desktop-layout">
            <div class="help-kb-cluster">
              <p class="help-cluster-label">Movement</p>
              <div class="help-kb-wasd">
                <div class="help-kb-row help-kb-row--top">
                  <div class="hkey hkey--sq">W</div>
                </div>
                <div class="help-kb-row">
                  <div class="hkey hkey--sq">A</div>
                  <div class="hkey hkey--sq">S</div>
                  <div class="hkey hkey--sq">D</div>
                </div>
              </div>
              <div class="help-kb-mods">
                <div class="help-kb-mod-col">
                  <div class="hkey hkey--wide">Shift</div>
                  <span class="help-kb-mod-label">Sprint</span>
                </div>
                <div class="help-kb-mod-col help-kb-mod-col--grow">
                  <div class="hkey hkey--space">Space</div>
                  <span class="help-kb-mod-label">Jump</span>
                </div>
              </div>
            </div>
            <div class="help-divider"></div>
            <div class="help-kb-controls">${desktop.map(row).join('')}
            </div>
          </div>
          <p class="help-tip">Step onto a glowing island and press <kbd>E</kbd> to dive in.</p>
        </div>

        <div id="${p}-mobile" class="help-section ${IS_TOUCH ? '' : 'help-hidden'}" role="tabpanel" aria-labelledby="${p}-tab-mobile">
          <div class="help-mobile-layout">
            <div class="help-joy-diagram">
              <div class="help-joy-ring">
                <div class="help-joy-thumb"></div>
                <div class="help-joy-arr help-joy-arr--u"></div>
                <div class="help-joy-arr help-joy-arr--d"></div>
                <div class="help-joy-arr help-joy-arr--l"></div>
                <div class="help-joy-arr help-joy-arr--r"></div>
              </div>
              <p class="help-joy-label">Touch left side<br>to move</p>
            </div>
            <div class="help-divider"></div>
            <div class="help-mobile-controls">${mobile.map(row).join('')}
            </div>
          </div>
          <p class="help-tip">Step onto a glowing island and tap the prompt to dive in.</p>
        </div>`
}

/** Make the two tabs work: click, and ← → between them. */
export function wireTabs(el, p) {
  const tabs = [...el.querySelectorAll('.help-tab')]
  const select = (tab) => {
    for (const t of tabs) {
      const active = t === tab
      t.classList.toggle('active', active)
      t.setAttribute('aria-selected', String(active))
      t.tabIndex = active ? 0 : -1
      el.querySelector(`#${p}-${t.dataset.tab}`).classList.toggle('help-hidden', !active)
    }
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const next = tabs[(tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
      next.focus()
      select(next)
    })
  }
}
