// Project clips made from Eric's own phone footage and photos, for the projects that are objects,
// not websites (so there is nothing for record-demos.mjs to open in a browser).
//
//   node scripts/photo-clips.mjs              # all of them
//   node scripts/photo-clips.mjs makerspace   # one
//
// Sources live in assets/source/projects/<id>/ (not in git, like the world's source file).
// Each clip comes out as the same four files the Game Hub plays for every project, 16:10:
//   public/projects/<id>.webm  1920 x 1200     <id>-sm.webm  1280 x 800
//   <id>.jpg  the first frame                  <id>-thumb.jpg  480 wide
// (1920 and not 2560: phone photos and a 720-line video have nothing more to give.)
//
// What a clip can be made of:
//   film    a phone video kept whole in the middle, its own colours, blurred to a soft wash, filling the sides.
//           A video wider than the clip is cut to fit instead: `x` says which part to keep (0 the left,
//           1 the right). `from` is where to start. A screen recording, where the things worth seeing are
//           small windows on a big desktop, takes `panes`: each one a piece cut out of the recording
//           ([x, y, w, h]) and where it goes in the clip ([x, y, w, h]), over a plain `bg` colour.
//   strips  three tall strips side by side. A strip is a list of photos, each fading to the next a beat
//           after the strip before it, or one upright phone video. On a phone held upright the stage
//           shows the middle strip, whole. Photo strips end on the picture they start on.
//   both    the film first, then the strips.
//   tall    an upright phone video kept upright: no wash, no strips. The Game Hub stands it on the right of
//           the stage (the project's `side` flag in projectsData.js). `cut` is how many of its pixels to
//           take off the left. One size only (list the id in ONE_SIZE), and the tile is a 16:10 piece of the
//           frame at thumbAt, `thumbY` of the way down (0 the top, 1 the bottom).
// thumbAt (seconds into the clip) picks the frame for the hub tile; the poster is always the first frame.
// crf ([large, small]) trades sharpness for size on a long clip of shaky footage; the default is 31 and 33.
// --reuse publishes again from the masters already made (assets/source/projects/<id>/_*.mp4).
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'assets', 'source', 'projects')
const OUT = join(ROOT, 'public', 'projects')
const W = 1920, H = 1200, FPS = 30
const FADE = 0.9, BEAT = 0.6                     // seconds: the fade, and the delay from strip to strip
const GAP = 6                                   // the dark line between strips

// A photo is a file name, or [file name, where its middle sits across the photo (0 to 1)].
// A wide photo drifts sideways through its strip instead of being cut to a sliver.
const CLIPS = {
  // The screen recording from the team's deck first, the whole desktop (Eric's pick): the terminals
  // scrolling on the left, the robot's two cameras and the map it draws as it drives on the right. It is
  // 16:9, so it sits in the 16:10 clip with a thin band of the panel's own dark above and below. Then, left to right: the photos, the scoop, the lap of the arena. The scoop sits in
  // the middle for phones.
  scoopbot: { film: { video: 'slide12.mp4', from: 2, bg: '0x0c0a12', panes: [
    { cut: [0, 0, 1920, 1080], at: [0, 60, 1920, 1080] },
  ] }, total: 27, thumbAt: 24, crf: [36, 38], strips: [
    ['back.jpg', 'map.jpg', 'front.jpg'],
    { video: 'v2.mp4', from: 3.9 },
    { video: 'v1.mp4', from: 0 },
  ] },
  // Eric's time-lapse of the build, off his phone. 100 of its 720 pixels come off the left, where his laptop
  // screen is. The tile is the finished board, near the end.
  keyboard: { tall: { video: 'build.mp4', cut: 100, thumbY: 0.62 }, thumbAt: 36.8, crf: [39] },
  makerspace: { film: 'dustbin.mp4', total: 14.4, strips: [
    ['printer-repair.jpg', ['pi-case-side.jpg', 0.56], 'monkey.jpg', 'laser.jpg'],
    ['gorilla.jpg', 'soldering.jpg', ['pi-case-open.jpg', 0.56], 'bag-tag.jpg'],
    [['pi-case-front.jpg', 0.52], 'turbine.jpg', 'bat-stand.jpg', 'dustbin-wiring.jpg'],
  ] },
}

function ff(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + (r.stderr || r.error?.message || '').trim().split('\n').slice(-4).join(' | '))
}
const vp9 = (crf) => ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crf), '-g', String(FPS * 10), '-row-mt', '1', '-tile-columns', '2', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-an']
// Phone footage is full-range colour. Left that way, the clip plays in software but throws a decode error
// on a GPU decoder (Chromium, D3D11), so every clip is brought to the usual TV range first.
const TV = 'scale=in_range=auto:out_range=tv:flags=lanczos,format=yuv420p'
const kb = (f) => Math.round(statSync(f).size / 1024)

/** From one finished master to the four files. */
function publish(id, master, { thumbAt, crf = [31, 33] }) {
  const out = (s) => join(OUT, id + s)
  ff(['-i', master, '-vf', TV, ...vp9(crf[0]), out('.webm')])
  ff(['-i', master, '-vf', 'scale=1280:-2:flags=lanczos,' + TV, ...vp9(crf[1]), out('-sm.webm')])
  ff(['-i', out('.webm'), '-frames:v', '1', '-q:v', '3', out('.jpg')])
  ff([...(thumbAt ? ['-ss', String(thumbAt), '-i', out('.webm')] : ['-i', out('.jpg')]), '-frames:v', '1', '-vf', 'scale=480:-2:flags=lanczos', '-q:v', '4', out('-thumb.jpg')])
  console.log(`  ✓ ${id}.webm ${kb(out('.webm'))} KB · -sm.webm ${kb(out('-sm.webm'))} KB · .jpg ${kb(out('.jpg'))} KB · -thumb.jpg ${kb(out('-thumb.jpg'))} KB`)
}
const MASTER = ['-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an']

const probe = (file, what) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', what, '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim()
const seconds = (file) => +probe(file, 'format=duration')

function film(id, spec) {
  const { video, from = 0, x = 0.5, panes, bg } = typeof spec === 'string' ? { video: spec } : spec
  const master = join(SRC, id, '_film.mp4')
  const src = join(SRC, id, video)
  if (panes) {
    const chains = [`[0:v]fps=${FPS},split=${panes.length}${panes.map((_, i) => `[i${i}]`).join('')}`, `color=c=${bg}:s=${W}x${H}:r=${FPS}[o0]`]
    panes.forEach(({ cut, at }, i) => {
      chains.push(`[i${i}]crop=${cut[2]}:${cut[3]}:${cut[0]}:${cut[1]},scale=${at[2]}:${at[3]}:flags=lanczos,setsar=1[p${i}]`)
      chains.push(`[o${i}][p${i}]overlay=${at[0]}:${at[1]}:shortest=1[o${i + 1}]`)
    })
    ff(['-ss', String(from), '-i', src, '-filter_complex', chains.join(';') + `;[o${panes.length}]format=yuv420p[v]`, '-map', '[v]', ...MASTER, master])
    return master
  }
  const [w, h] = probe(src, 'stream=width,height').split(',').map(Number)
  if (w / h >= W / H) {     // wider than the clip: cut it to fit, no wash needed
    ff(['-ss', String(from), '-i', src, '-vf', `fps=${FPS},scale=-2:${H}:flags=lanczos,crop=${W}:${H}:(iw-${W})*${x}:0,setsar=1,format=yuv420p`, ...MASTER, master])
    return master
  }
  const feather = 110       // how far the video's side edges melt into the wash
  ff(['-ss', String(from), '-i', src, '-filter_complex', [
    `[0:v]fps=${FPS},split[a][b]`,
    `[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},scale=2:30,scale=${W}:${H}:flags=bicubic,gblur=sigma=30,eq=brightness=-0.05:saturation=0.9[bg]`,
    `[b]scale=-2:${H}:flags=lanczos,format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='255*min(1,min(X,W-1-X)/${feather})'[fg]`,
    `[bg][fg]overlay=(W-w)/2:0,format=yuv420p[v]`,
  ].join(';'), '-map', '[v]', ...MASTER, master])
  return master
}

function strips(id, cols, total) {
  const master = join(SRC, id, '_strips.mp4')
  const cw = W / cols.length
  const inputs = [], chains = []
  let k = 0
  cols.forEach((col, j) => {
    if (!Array.isArray(col)) {                      // one upright video (no fade: the first frame is the poster and the tile)
      inputs.push('-i', join(SRC, id, col.video))
      chains.push(`[${k}:v]trim=start=${col.from || 0}:duration=${total},setpts=PTS-STARTPTS,fps=${FPS},scale=${cw}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${cw}:${H},setsar=1,format=yuv420p[c${j}]`)
      k++
      return
    }
    const hold = total / col.length
    const seq = [...col, col[0]]                    // back to the first photo, so the loop closes
    const labels = []
    seq.forEach((item) => {
      const [file, cx = 0.5] = Array.isArray(item) ? item : [item]
      const len = total + FADE * 2 + 1              // long enough for wherever it lands in the chain
      inputs.push('-loop', '1', '-framerate', String(FPS), '-t', len.toFixed(2), '-i', join(SRC, id, file))
      // Fill the strip's height; then either cut the strip out round the photo's middle, or, when the
      // photo is much wider than the strip, drift across it.
      const x = `if(gt(iw,${cw}*1.7), (iw-${cw})*(0.12+0.76*t/${(hold + FADE * 2).toFixed(2)}), max(0,min(iw-${cw},iw*${cx}-${cw / 2})))`
      chains.push(`[${k}:v]scale=-2:${H}:flags=lanczos,scale='max(iw,${cw})':-2:flags=lanczos,crop=${cw}:${H}:x='${x}':y='(ih-${H})/2',setsar=1,format=yuv420p[s${k}]`)
      labels.push(`s${k}`); k++
    })
    let prev = labels[0]
    for (let i = 1; i < labels.length; i++) {
      const off = i * hold - (cols.length - 1 - j) * BEAT    // strip 0 turns first, the last one lands exactly on the loop point
      chains.push(`[${prev}][${labels[i]}]xfade=transition=fade:duration=${FADE}:offset=${off.toFixed(2)}[x${j}_${i}]`)
      prev = `x${j}_${i}`
    }
    chains.push(`[${prev}]trim=start=${FADE}:duration=${total},setpts=PTS-STARTPTS[c${j}]`)
  })
  const lines = cols.slice(1).map((_, i) => `drawbox=x=${cw * (i + 1) - GAP / 2}:y=0:w=${GAP}:h=${H}:color=0x0b0a12:t=fill`).join(',')
  chains.push(`${cols.map((_, j) => `[c${j}]`).join('')}hstack=inputs=${cols.length},${lines}[v]`)
  ff([...inputs, '-filter_complex', chains.join(';'), '-map', '[v]', '-t', String(total), ...MASTER, master])
  return master
}

/** The film, then the strips, with a fade between. */
function both(id, a, b) {
  const master = join(SRC, id, '_both.mp4')
  ff(['-i', a, '-i', b, '-filter_complex', `[0:v][1:v]xfade=transition=fade:duration=${FADE}:offset=${(seconds(a) - FADE - 0.05).toFixed(2)},format=yuv420p[v]`, '-map', '[v]', ...MASTER, master])
  return master
}

/** An upright video, published as it is: one clip, its first frame, and a 16:10 tile cut from one frame. */
function tall(id, { video, cut = 0, thumbY = 0.5 }, { thumbAt = 0, crf = [33] }) {
  const src = join(SRC, id, video), out = (s) => join(OUT, id + s)
  const crop = `crop=iw-${cut}:ih:${cut}:0`
  ff(['-i', src, '-vf', `fps=${FPS},${crop},${TV}`, ...vp9(crf[0]), out('.webm')])
  ff(['-i', out('.webm'), '-frames:v', '1', '-q:v', '3', out('.jpg')])
  ff(['-ss', String(thumbAt), '-i', src, '-frames:v', '1', '-vf', `${crop},crop=iw:iw*10/16:0:(ih-iw*10/16)*${thumbY},scale=480:-2:flags=lanczos`, '-q:v', '4', out('-thumb.jpg')])
  console.log(`  ✓ ${id}.webm ${kb(out('.webm'))} KB · .jpg ${kb(out('.jpg'))} KB · -thumb.jpg ${kb(out('-thumb.jpg'))} KB`)
}

const reuse = process.argv.includes('--reuse')      // publish again from the masters already made
const want = process.argv.slice(2).filter(a => !a.startsWith('--'))
for (const [id, c] of Object.entries(CLIPS)) {
  if (want.length && !want.includes(id)) continue
  console.log(`▶ ${id}`)
  if (c.tall) { tall(id, c.tall, c); continue }
  if (reuse) { publish(id, join(SRC, id, c.film && c.strips ? '_both.mp4' : c.film ? '_film.mp4' : '_strips.mp4'), c); continue }
  const f = c.film && film(id, c.film), s = c.strips && strips(id, c.strips, c.total)
  publish(id, f && s ? both(id, f, s) : f || s, c)
}
