// The few small helpers every panel was writing for itself.

/** Where the site is served from ('/' on ericng.my). */
export const BASE = import.meta.env.BASE_URL || '/'

/** A touch device: prompts say "Tap", not a key. */
export const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0

/** Text made safe to drop into HTML. */
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/** 7 -> "07" */
export const pad2 = (n) => String(n).padStart(2, '0')

/** Motion is turned down, in Options or in the visitor's system settings. */
export const calm = () => document.body.classList.contains('reduced-motion') || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

/** A one-off line icon in the same style as icons.js, from its path markup. */
export const lineIcon = (d, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
