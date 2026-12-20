# Eric's World!

Eric Ng Min Chern's portfolio, built as a tiny walkable planet.

**Live:** [www.ericng.my](https://www.ericng.my) (mirror: [erriiiccccccc.github.io](https://erriiiccccccc.github.io))

## How it works

Walk Eric round a tiny planet (WASD, or the joystick on a phone). The planet turns beneath him. Six islands
sit around it: stand on one and press **E** (or tap the prompt) to dive into that part of the portfolio.

| # | Island | Section |
|---|--------|---------|
| 01 | Meadow | About Me, plus the Jukebox (make and share loops) and the Doodle Wall (draw on a shared whiteboard) |
| 02 | Lava | Experience |
| 03 | Desert | Contact |
| 04 | Arctic | Ask Hui Sin, an AI guide who answers questions about Eric |
| 05 | Mountain | Projects |
| 06 | Pirate Ship | Travel Log |

On Meadow, stand by the Jukebox or the whiteboard and press **F** to open them.

## Stack

| Tool | Role |
|------|------|
| [Three.js](https://threejs.org) | the world, Eric, the sky |
| [Vite](https://vitejs.dev) | dev server and bundler |
| [GSAP](https://gsap.com) | UI transitions |
| Vercel | hosting, the functions in `api/`, Blob storage |
| GitHub Actions | a daily rebuild to GitHub Pages, which refreshes the travel stats |

## Dev

```bash
npm install
npm run dev      # Vite dev server (fetches travel stats first)
npm run build    # production build into ./dist
npm run preview  # serve the dist build locally
npm test         # build, load smoke test, Hui Sin offline checks, the scripted walk
```

On localhost the dev server stands in for the functions in `api/`: the Doodle Wall and the Jukebox keep
their posts in gitignored `.gallery-dev/` and `.jukebox-dev/` folders, checked by the same rules as the live
functions (`api/_shelf/clean.mjs`). Hui Sin runs her real function, with the key from `.env.local`.

## The Doodle Wall and the Jukebox

Both are stored in [Vercel Blob](https://vercel.com/docs/vercel-blob) with no database: everything a card
needs is encoded in its own blob pathname, so listing a shelf is one `list()` call. Reports are separate
blobs; two flags and an item stops being listed. See `api/_shelf/serve.mjs`.

To turn them on, create a **Blob** store in the Vercel dashboard (Storage) and connect it to the project.
That adds `BLOB_READ_WRITE_TOKEN`. Without it the endpoints answer `501` and each visitor gets a shelf kept
in their own browser.

The GitHub Pages mirror has no functions of its own, so it calls the Vercel origin cross-site; the
functions send the CORS headers for that.

## Project structure

```
src/
  main.js              entry: render loop, game state, world loading
  scene/               sky and props (starfield, sun, camera, lighting, the Jukebox, the whiteboard, Pip)
  character/           Eric's animation controller, keyboard and touch controls
  islands/             each island's panel
  ui/                  the panels, About, the Meadow close-ups, map, help, intro, options
  travel/              the Travel Log and its globe
  jukebox/             loop patterns, the one AudioContext, the shelf client
  gallery/             the Doodle Wall's shelf client
  audio/sfx.js         every sound effect, synthesised
  loading/             the loader's pacing, shader warm-up, quality presets
  styles/overlay.css   every style for the HTML UI
public/
  world.glb            the planet (built from assets/source/world.glb by npm run optimize:world)
  locomotionNEW/       Eric's character and his animation clips
  projects/            the project clips
api/
  gallery.mjs          the Doodle Wall: list, post, report
  jukebox.mjs          the Jukebox: list, post, report, read one track
  huisin.mjs           Hui Sin (her facts and prompts are in _huisin/)
  refresh-travel-stats.mjs
scripts/               the tests (smoke-load, walk, huisin-offline, huisin-evals), clip recording,
                       the world optimiser, travel stats
legacy/                the old flat portfolio, archived
```
