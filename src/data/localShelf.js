// What the Doodle Wall and the Jukebox shelf share: where their function lives, how a signature is
// cleaned, and the browser-local fallback (your own posts, and the ones you've flagged).
//
// Two hosts serve this site (ericng.my on Vercel, erriiiccccccc.github.io on Pages) and only the
// Vercel one has functions, so Pages talks to the Vercel origin cross-site.

const VERCEL_ORIGIN = 'https://ericng.my'
const NAME_MAX      = 24
const HIDDEN_MAX    = 200

/** Signature names: letters, digits, spaces and a little light punctuation. Mirrored by the server. */
export function cleanName(raw) {
  return String(raw || '')
    .replace(/[^\p{L}\p{N} '._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
}

function readList(key) {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(arr) ? arr : []
  } catch { return [] }
}

/**
 * @param {{ api: string, localKey: string, hiddenKey: string, localMax: number }} o
 *   api: the function's name under /api; localMax: how many of your own posts this browser keeps
 */
export function localShelf({ api, localKey, hiddenKey, localMax }) {
  return {
    /** The function's URL from this host. */
    endpoint: () => /\.github\.io$/i.test(location.hostname) ? `${VERCEL_ORIGIN}/api/${api}` : `/api/${api}`,
    /** Your own posts, newest first. */
    readLocal: () => readList(localKey),
    writeLocal(items) {
      try { localStorage.setItem(localKey, JSON.stringify(items.slice(0, localMax))) }
      catch { /* quota: the newest ones simply don't stick */ }
    },
    /** Ids this browser has flagged. The server hides one after 2 flags; yours goes after 1. */
    readHidden: () => readList(hiddenKey),
    addHidden(id) {
      try { localStorage.setItem(hiddenKey, JSON.stringify([id, ...readList(hiddenKey).filter(x => x !== id)].slice(0, HIDDEN_MAX))) }
      catch { /* quota: worst case it reappears next visit */ }
    },
  }
}
