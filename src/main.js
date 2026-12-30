import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'
import { Starfield } from './scene/Starfield.js'
import { LoaderApproach, LOADER_EYE, STAND_IN_FOV } from './scene/LoaderApproach.js'
import { precompile, precompileSliced, precompileFaded, drawablesOf, texturesOf, uploadTextures } from './loading/gpuPrep.js'
import { buildBoundsTreeOffThread } from './loading/bvhOffThread.js'
import { Lighting } from './scene/Lighting.js'
import { Character } from './character/Character.js'
import { Controls } from './character/Controls.js'
import { Footing, FLOOR_LAYER } from './character/Footing.js'
import { SIZE } from './character/size.js'
import { GAIT } from './character/gait.js'
import { TouchControls } from './character/TouchControls.js'
import { AnimationController } from './character/AnimationController.js'
import { Camera } from './scene/Camera.js'
import { ShootingStars } from './scene/ShootingStars.js'
import { Glow } from './scene/Glow.js'
import { SkyDecor } from './scene/SkyDecor.js'
import { Weather, WEATHER } from './scene/Weather.js'
import { ISLANDS, WALK_ORDER, prebuildIslandPanels } from './data/content.js'
import { warmTravel, adoptGlobeRenderer } from './travel/TravelStats.js'
import { UI } from './ui/UI.js'
import { svgIcon } from './ui/icons.js'
import { MapOverlay } from './ui/MapOverlay.js'
import { HelpOverlay } from './ui/HelpOverlay.js'
import { Logbook } from './ui/Logbook.js'
import { IntroOverlay } from './ui/IntroOverlay.js'
import { IS_TOUCH } from './ui/util.js'
import { SettingsOverlay } from './ui/SettingsOverlay.js'
import { AboutOverlay } from './ui/AboutOverlay.js'
import { CloseUp } from './ui/CloseUp.js'
import { audio } from './jukebox/AudioEngine.js'
import { sfx } from './audio/sfx.js'
import { QuestMarker } from './scene/QuestMarker.js'
import { Gramophone } from './scene/Gramophone.js'
import { WorldJukebox } from './jukebox/worldPlayer.js'
import { HOUSE_LOOPS } from './jukebox/houseLoops.js'
import { fetchPattern } from './jukebox/jukeboxApi.js'
import { DoodleBoard } from './scene/DoodleBoard.js'
import { Lucky } from './scene/Lucky.js'
import { HuiSin } from './scene/HuiSin.js'
import { GroundRing } from './scene/GroundRing.js'
import { createHuiSinStage, STAGE_SIDE } from './islands/arcticStage.js'
import { LiquidGlass } from './scene/LiquidGlass.js'
import { PHOTO } from './islands/arctic.js'
import { PhotoPost } from './scene/PhotoPost.js'
import { Ripples } from './scene/Ripples.js'
import { Snowprints, BOOT_L, BOOT_R, PAW } from './scene/Snowprints.js'
import { Hearth } from './scene/Hearth.js'
import { Critters } from './scene/Critters.js'
import { Snowball, Puffs } from './scene/LuckyTricks.js'
import { Afloat } from './scene/Afloat.js'
import { Bottle } from './scene/Bottle.js'
import { BottleNote } from './ui/BottleNote.js'
import { PirateShip } from './scene/PirateShip.js'
import { Cannon } from './scene/Cannon.js'
import { Broadside } from './scene/Broadside.js'
import { Fireworks, SHOWS, TIERS, Luck } from './scene/Fireworks.js'
import { Dolphins } from './scene/Dolphins.js'
import { PhoneBox, SITE_SCALE } from './scene/PhoneBox.js'
import { DesertLife } from './scene/DesertLife.js'
import { MeadowLife } from './scene/MeadowLife.js'
import { GardenPath } from './scene/GardenPath.js'
import { Waypost } from './scene/Waypost.js'
import { Desk } from './scene/Desk.js'
import { TypingDesk } from './ui/TypingDesk.js'
import { loadKeys, uiPress, uiHover } from './typing/keySound.js'
import { standing } from './scene/lowpoly.js'
import { settle } from './scene/propKit.js'
import { Cairns, Summit } from './scene/MountainTrail.js'
import { buildTerrain, mountainShape, volcanoShape, fieldShape, alpShape, ALP_ROCK } from './scene/Terrain.js'
import { PROJECTS } from './islands/projectsData.js'
import { openProjectsAt } from './islands/projects.js'
import { LavaWorks } from './scene/LavaWorks.js'
import { Forge } from './scene/Forge.js'
import { BaseCamp } from './scene/BaseCamp.js'
import { PrayerFlags } from './scene/PrayerFlags.js'
import { Goat } from './scene/Goat.js'
import { SummitBook } from './scene/SummitBook.js'
import { Paraglider } from './scene/Paraglider.js'
import { Lagoon } from './scene/Lagoon.js'
import { Obsidian } from './scene/Obsidian.js'
import { CoolStone } from './scene/CoolStone.js'
import { WorldLine } from './ui/WorldLine.js'
import { FORGE_LINES, STONE_LINES } from './data/lavaLines.js'
import { StarGuide } from './scene/StarGuide.js'
import { ROLES, openStrataAt } from './islands/experience.js'
import { FishingSpot } from './scene/FishingSpot.js'
import { Fishing } from './islands/fishing.js'
import { Swinging } from './islands/swing.js'
import { Gliding } from './islands/glide.js'
import { SwingTree } from './scene/SwingTree.js'
import { Hoop } from './scene/Hoop.js'
import { Rally } from './scene/Rally.js'
import { PhoneCalls } from './islands/phoneCalls.js'
import { MessageFlight } from './scene/MessageFlight.js'
import { createMessageLeaves } from './islands/messageLeaves.js'
import { BOTTLE_NOTES } from './data/bottleNotes.js'
import { BOARD_DRAWINGS } from './data/doodleBoard.js'
import { LoadDirector } from './loading/LoadDirector.js'
import { perfMark, perfMeasure, perfNavBaseline, perfSummary, isPerfEnabled } from './loading/perfLog.js'
import {
  resolveQuality,
  applyGlassCss,
  ADAPTIVE_DPR_BUDGET_MS,
  ADAPTIVE_DPR_MIN,
  ADAPTIVE_DPR_SAMPLES,
} from './loading/quality.js'
import gsap from 'gsap'

perfNavBaseline()

// Accelerated mesh raycasts (three-mesh-bvh)
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.Mesh.prototype.raycast = acceleratedRaycast

// Titles are Instrument Serif. The stylesheet asks for it with display=optional (never block on a
// webfont), so start fetching it now: by the time a panel opens it's ready, even on a first visit.
document.fonts?.load("400 1em 'Instrument Serif'").catch(() => {})

const ISLAND_NAMES = Object.keys(ISLANDS)

// Everything in the world file is named "<place>:<item>" (scripts/world, assets/README.md): the place is
// one of the six you can visit, "sea" for what floats between them, or "planet". three.js drops the colon
// from .name, and keeps the name as written in userData.
const PLACE_ISLAND = {
  meadow: 'meadow_island', lava: 'lava_island', desert: 'desert_island',
  arctic: 'arctic_island', mountain: 'mountain_island', pirate: 'pirate_ship',
}
const worldName = (o) => o.userData?.name || o.name || ''
const placeOf = (o) => { const w = worldName(o), i = w.indexOf(':'); return i > 0 ? w.slice(0, i) : null }
function findInWorld(root, name) {
  let hit = null
  root.traverse(o => { if (!hit && worldName(o) === name) hit = o })
  return hit
}
// The planet's size and place in the game are fixed numbers (they used to be fitted to whatever the file
// held), so a tall new prop or a boat moved in Blender can never shift the whole world. WORLD_OFFSET is
// where the planet's centre, 0,0,0 in the file, sits in the model's own group.
const WORLD_SCALE  = 11.087833655728792
const WORLD_OFFSET = [-0.5932225, 0.3695043, 1.3683129]
const ISLAND_COLOR_HEX = {}
for (const name of ISLAND_NAMES) {
  const c = ISLANDS[name].lightColor || ISLANDS[name].color
  ISLAND_COLOR_HEX[name] = parseInt(c.slice(1), 16)
}

// --- Renderer ---
const canvas = document.getElementById('canvas')
/** @type {import('./loading/LoadDirector.js').LoadDirector | null} */
let loadDirector = null
let qualitySettings = resolveQuality('auto')
/** @type {THREE.WebGLRenderer} */
let renderer
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: qualitySettings.antialias,
    powerPreference: 'high-performance',
    stencil: false,
  })
} catch (err) {
  console.error('WebGL init failed:', err)
  showBootFatal('WebGL is unavailable in this browser. Try Chrome or Firefox, or enable hardware acceleration.')
  throw err
}
renderer.setPixelRatio(qualitySettings.dpr)
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = qualitySettings.shadows
renderer.shadowMap.type = qualitySettings.shadowType === 'soft'
  ? THREE.PCFSoftShadowMap
  : THREE.BasicShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.0
// Reading every shader's error logs on its first use is a development aid (three.js recommends it off
// in production): those driver calls added to the first frame that showed each new material.
renderer.debug.checkShaderErrors = !!import.meta.env.DEV
applyGlassCss(qualitySettings)
// Soft light around the bright parts of the finished frame (the sun, lava, the planet's rim).
const glow = new Glow(renderer)
glow.enabled = qualitySettings.glow
glow.warm()   // its four small shaders compile now, before anything is on screen
// the clear lens Hui Sin's ask box is made of (scene/LiquidGlass.js): drawn over the finished frame
const liquidGlass = new LiquidGlass(renderer)
liquidGlass.warm()

function showBootFatal(msg) {
  const label = document.getElementById('ldr-label')
  if (label) label.textContent = String(msg).slice(0, 160)
  const prog = document.getElementById('ldr-progress')
  if (prog && !document.getElementById('ldr-retry')) {
    const btn = document.createElement('button')
    btn.id = 'ldr-retry'
    btn.type = 'button'
    btn.textContent = 'Reload'
    btn.className = 'ldr-retry-btn'
    btn.onclick = () => location.reload()
    prog.appendChild(btn)
  }
}

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  loadDirector?.markContextLost()
}, false)
canvas.addEventListener('webglcontextrestored', () => {
  loadDirector?.markContextRestored()
  renderer.setSize(window.innerWidth, window.innerHeight)
}, false)

// --- Scene ---
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0d0820)

// --- Camera ---
const camSystem = new Camera(window.innerWidth / window.innerHeight)
scene.add(camSystem.camera)
camSystem.setLoadingView()   // planet centred during loading; update() lerps away from here

// --- Planet Group ---
const planetGroup = new THREE.Group()
scene.add(planetGroup)

// --- The sea: the rings he leaves on the water, and everything afloat, moving (scene/Ripples.js, scene/Afloat.js) ---
const ripples = new Ripples()
planetGroup.add(ripples.mesh)
const snowprints = new Snowprints()          // what his boots and Lucky's paws leave on Arctic
planetGroup.add(snowprints.mesh)
const sandprints = new Snowprints({ shade: [0.74, 0.60, 0.47] })   // and on Desert's sand
planetGroup.add(sandprints.mesh)
const hearth = new Hearth()                  // the igloo's doorway, lit from inside
planetGroup.add(hearth.light)                // (in the scene from the first frame, so no material is rebuilt when it lights)
const afloat = new Afloat(ripples)

// --- The Pirate Ship: she rocks, her sails fill, and on her deck a cannon that fires fireworks (scene/PirateShip.js) ---
const pirateShip = new PirateShip()
const shipSky = new THREE.Group()            // level with her deck and still: the fireworks' own space (up is her up)
planetGroup.add(shipSky)
const fireworks = new Fireworks()
shipSky.add(fireworks.group)
// one light for the bursts, so that the sails, the deck and the sea take each one's colour. Always
// there (dark), so that no shader is rebuilt when the first shell goes up.
const burstLight = new THREE.PointLight(0xffffff, 0, 60, 1.6)
shipSky.add(burstLight)
const dolphins = new Dolphins(ripples)
planetGroup.add(dolphins.group)
let cannon = null
let broadside = null                         // the guns in her hull, which the big shows fire (scene/Broadside.js)

// --- Lighting ---
const lighting = new Lighting()
scene.add(lighting.sceneGroup)

// --- UI ---
const ui = new UI()

// ─── Teleport system ─────────────────────────────────────────────────────────
const islandDirs    = {}   // name → THREE.Vector3 in planetGroup-local space (set on GLB load)
const visitedIslands = new Set()

let   isTeleporting    = false
let   teleportProgress = 0
const TELEPORT_DURATION = 1.1   // seconds for full planet slerp
const _teleStartQ  = new THREE.Quaternion()
const _teleTargetQ = new THREE.Quaternion()

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function startTeleport(name) {
  if (!islandDirs[name] || isTeleporting || !planetModel) return
  if (islandUIState === 'detail') {
    islandUIState = 'near'
    ui.closePanel()
  }
  _teleStartQ.copy(planetGroup.quaternion)
  _teleTargetQ.setFromUnitVectors(islandDirs[name], WORLD_UP)
  isTeleporting    = true
  _teleDest        = name
  sfx.warp()
  teleportProgress = 0
  // Brief purple flash — skip if user prefers reduced motion
  const flash = document.getElementById('teleport-flash')
  if (flash && !reducedMotion) {
    flash.classList.add('active')
    setTimeout(() => flash.classList.remove('active'), 220)
  }
}

// ─── Overlay modals ───────────────────────────────────────────────────────────
const mapOverlay      = new MapOverlay(startTeleport, {
  // where he stands, as a direction from the middle of the world model (the map is drawn in its axes)
  where: () => {
    if (!planetModel) return null
    const p = new THREE.Vector3(0, PLANET_RADIUS, 0).applyQuaternion(planetGroup.quaternion.clone().invert())
    return [(p.x - WORLD_OFFSET[0]), (p.y - WORLD_OFFSET[1]), (p.z - WORLD_OFFSET[2])]
  },
  here: () => activeIslandName,
})
const helpOverlay     = new HelpOverlay()
const logbook         = new Logbook()         // the summit logbook, open (see setupMountainThings)
const bottleNote      = new BottleNote()      // the note from the bottle (see castBottle)
const introOverlay    = new IntroOverlay()
const settingsOverlay = new SettingsOverlay()
const aboutOverlay    = new AboutOverlay()

// The Meadow close-ups (the Jukebox, its studio, the Doodle Wall). Built up
// front (cheap DOM, no network); the world parts are wired in once the props
// exist. See openCloseUp() for the camera glide and Eric's walk.
const closeUp = new CloseUp({ canvas: renderer.domElement, camera: camSystem.camera })
let closeUpActive = false      // from F until the camera has glided back out
let messageLeaves = null       // a sent message folding, flying and gone (islands/messageLeaves.js), once the phone box stands
let hsStage = null             // Hui Sin's stage on the snow (islands/arcticStage.js), made the first time it is opened
let closeUpWhich  = null       // 'jukebox' | 'studio' | 'board'

aboutOverlay.onStartClose = () => {
  sfx.close('card', 'meadow_island')
  if (audio.isPlaying(ABOUT_OWNER)) { audio.stop(ABOUT_OWNER); audio.setLevel(audio.fullLevel) }
  // 1. Lights snap off first (quick) — character goes dark while still zoomed in.
  aboutLightsOn = false
  // 2. Once they're gone: pan out, then turn him away and drop him. The turn
  //    runs while he's STILL frozen (presentationMode true) so GSAP owns the
  //    rotation; he's only released to fall when the turn finishes. Releasing
  //    mid-turn lets the per-frame logic snap his rotation = the "teleport".
  setTimeout(() => {
    camSystem._distTarget = _savedCamDist
    if (fbxInScene && modelLoaded) {
      gsap.killTweensOf(modelGroup.rotation)
      gsap.to(modelGroup.rotation, {
        y: shortTurn(modelGroup.rotation.y, Math.PI - heading), duration: 0.4, ease: 'power2.inOut',
        onComplete: releaseFromPresentation,
      })
    } else {
      releaseFromPresentation()
    }
  }, 200)
}
aboutOverlay.onClose = () => {
  // HUD cleanup only — the character's turn + fall is sequenced by the exit
  // tween above, not by the overlay's fixed close timer.
  if (islandUIState === 'detail') {
    islandUIState = 'near'
    if (activeIslandName) ui.showPopup(ISLANDS[activeIslandName], activeIslandName)
  }
}
// Clicking Eric (drawn in the canvas behind the overlay) shouldn't dismiss — only
// truly empty space does. Raycast the click against the character to tell apart.
const _aboutPointer = new THREE.Vector2()
const _aboutRay     = new THREE.Raycaster()
aboutOverlay.shouldCloseFromBackdrop = (e) => {
  if (!modelGroup || !modelGroup.visible) return true
  _aboutPointer.x =  (e.clientX / window.innerWidth)  * 2 - 1
  _aboutPointer.y = -(e.clientY / window.innerHeight) * 2 + 1
  _aboutRay.setFromCamera(_aboutPointer, camSystem.camera)
  return _aboutRay.intersectObject(modelGroup, true).length === 0
}

// Release the presentation freeze: character falls from mid-air back to the
// planet (gravity acts on jumpOffset, still held at presentationJumpOffset).
function releaseFromPresentation() {
  if (!presentationMode) return
  presentationMode = false
  isGrounded   = false
  jumpVelocity = 0
}

// Wire settings callbacks
let reducedMotion = settingsOverlay.reducedMotion
let _adaptiveDprEnabled = qualitySettings.adaptiveDpr
let _adaptiveFrameSamples = 0
let _adaptiveFrameTotal = 0
let _currentDpr = qualitySettings.dpr

function applyQualityPreset(preset) {
  qualitySettings = resolveQuality(preset)
  _currentDpr = qualitySettings.dpr
  _adaptiveDprEnabled = qualitySettings.adaptiveDpr
  _adaptiveFrameSamples = 0
  _adaptiveFrameTotal = 0
  renderer.setPixelRatio(_currentDpr)
  renderer.shadowMap.enabled = qualitySettings.shadows
  renderer.shadowMap.type = qualitySettings.shadowType === 'soft'
    ? THREE.PCFSoftShadowMap
    : THREE.BasicShadowMap
  // Shadow map size on lights
  const mapSize = qualitySettings.shadowMapSize
  if (lighting.sunLight?.shadow?.mapSize) {
    lighting.sunLight.shadow.mapSize.set(mapSize, mapSize)
    lighting.sunLight.shadow.map?.dispose()
    lighting.sunLight.shadow.map = null
  }
  skyDecor.setSkyTier(qualitySettings.skyTier)
  applyGlassCss(qualitySettings)
  glow.enabled = qualitySettings.glow
  if (meadowLife) meadowLife.much = 0.4 + 0.6 * qualitySettings.particleScale
}

settingsOverlay.onQualityChange = (q) => applyQualityPreset(q)
settingsOverlay.onReducedMotionChange = (rm) => {
  reducedMotion = rm
  document.body.classList.toggle('reduced-motion', rm)
  loadDirector?.setReducedMotion(rm)
}
// Controls-hint visibility is contextual (driven each frame in the render loop):
// shown when the player is idle, hidden while moving or while a panel is open.
const controlsHintEl = document.getElementById('controls-hint')
const HINT_IDLE_SHOW = 5   // seconds idle before the hint fades back in
let   hintsEnabled   = true
let   hintShown      = true
// Sound: the jukebox is the only thing in the world that makes any, so the
// toggle simply arms or silences its engine.
settingsOverlay.onSoundChange = (on) => {
  audio.setSoundOn(on)
  // Switched back on after the player has interacted: wake the context now
  // (browsers allow that once the page has had any gesture at all)
  if (on && (navigator.userActivation?.hasBeenActive ?? true)) sfx.unlock()
}
settingsOverlay.onVolumeChange = (v) => { sfx.setVolume(v); closeUp.showVolume(v) }
// The Jukebox's own knob moves the same volume. When it's let go with nothing playing, a click lets the new level be heard.
closeUp.onVolume = (v, save) => { settingsOverlay.setVolume(v, save); if (save && v > 0 && !closeUp.playingId) sfx.click() }

// Sound can only start inside a user gesture. Every key press or tap gives the
// shared context a chance to start (first time) or wake (after a tab switch).
const unlockAudio = () => sfx.unlock()
window.addEventListener('keydown', unlockAudio, true)
window.addEventListener('pointerdown', unlockAudio, true)

// A soft click on every button in the world's UI. The Jukebox and the studio
// make their own notes, so they're left alone. Bubble phase, so a toggle has
// already flipped its aria-pressed by the time we read it.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('button, [role="button"]')
  if (!b || b.disabled || b.closest('#cu-grid')) return   // the studio's pads make their own notes
  if (b.classList.contains('stoggle')) sfx.toggle(b.getAttribute('aria-pressed') === 'true')
  else sfx.click()
})
settingsOverlay.onHintsChange = (visible) => {
  hintsEnabled = visible
  if (!controlsHintEl) return
  controlsHintEl.setAttribute('aria-hidden', String(!visible))
  if (!visible) { controlsHintEl.classList.add('faded'); hintShown = false }
}
// applyRestored() runs after skyDecor exists (see below)

// ─── HUD corner buttons ───────────────────────────────────────────────────────
const hudBtnsEl = document.createElement('div')
hudBtnsEl.id = 'hud-buttons'
hudBtnsEl.classList.add('hud-hidden') // hidden during the loader; startScene fades it in
hudBtnsEl.innerHTML = `
  <button class="hud-btn" type="button" id="btn-map"      aria-label="Island map (M)" title="Island Map (M)">${svgIcon('map', 18)}</button>
  <button class="hud-btn" type="button" id="btn-help"     aria-label="How to play"    title="How to Play">${svgIcon('help', 18)}</button>
  <button class="hud-btn" type="button" id="btn-settings" aria-label="Options"        title="Options">${svgIcon('settings', 18)}</button>
`
document.body.appendChild(hudBtnsEl)
hudBtnsEl.querySelector('#btn-map').addEventListener('click', () => mapOverlay.toggle())
hudBtnsEl.querySelector('#btn-help').addEventListener('click', () => helpOverlay.toggle())
hudBtnsEl.querySelector('#btn-settings').addEventListener('click', () => settingsOverlay.toggle())

// ─── Modal-open detection: pause game inputs while any overlay is up ─────────
function isAnyOverlayOpen() {
  return mapOverlay.isOpen() || helpOverlay.isOpen() || bottleNote.isOpen() || logbook.isOpen()
      || settingsOverlay.isOpen() || aboutOverlay.isOpen()
      || closeUpActive || deskActive || !!hsStage?.isOpen() || !!messageLeaves?.isOpen() || !!starGuide?.isOpen()
}
function closeAnyOpenOverlay() {
  // Innermost first: pad sits on the wall, studio sits on the shelf, and both
  // of those sit on the world
  if (starGuide?.isOpen())      { starGuide.close();       return true }
  if (bottleNote.isOpen())      { bottleNote.close();      return true }
  if (logbook.isOpen())         { logbook.close();         return true }
  if (closeUp.isOpen())         { closeUp.back();          return true }
  if (closeUpActive)            return true   // gliding in or out: let it land
  if (typingDesk.isOpen())      { exitDesk();              return true }
  if (deskActive)               return true
  if (hsStage?.isOpen())        { hsStage.close();         return true }
  if (messageLeaves?.isOpen())  { messageLeaves.skip();    return true }
  if (aboutOverlay.isOpen())    { aboutOverlay.close();    return true }
  if (settingsOverlay.isOpen()) { settingsOverlay.close(); return true }
  if (helpOverlay.isOpen())     { helpOverlay.close();     return true }
  if (mapOverlay.isOpen())      { mapOverlay.close();      return true }
  return false
}

// ─── HUD top-left: island progress + social links ─────────────────────────────
const hudLeftEl = document.createElement('div')
hudLeftEl.id = 'hud-left'
hudLeftEl.classList.add('hud-hidden') // hidden during the loader; startScene fades it in
const HUD_SOCIALS = [
  ['github',    'GitHub',    'https://github.com/erriiiccccccc'],
  ['linkedin',  'LinkedIn',  'https://www.linkedin.com/in/erriiiccccccc/'],
  ['instagram', 'Instagram', 'https://www.instagram.com/ericccc____/'],
  ['mail',      'Email',     'mailto:ericng8766@gmail.com'],
]
hudLeftEl.innerHTML = `
  <div class="hud-progress" aria-live="polite" aria-label="Islands discovered">
    <div class="hp-top">
      <span class="hp-ic">${svgIcon('globe', 14)}</span>
      <span class="hp-count"><b id="ic-count">0</b> <span class="hp-total">/ 6</span></span>
      <span class="hp-label">Islands</span>
    </div>
    <div class="hp-pips" id="hp-pips" aria-hidden="true">${Array.from({ length: 6 }, () => '<span class="hp-pip"></span>').join('')}</div>
  </div>
  <div class="hud-socials">
    ${HUD_SOCIALS.map(([icon, name, href]) =>
      `<a class="hud-social" href="${href}"${href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''} aria-label="${name}" title="${name}">${svgIcon(icon, 16)}</a>`
    ).join('')}
  </div>
`
document.body.appendChild(hudLeftEl)
const icCountEl = document.getElementById('ic-count')
/** An island found: the counter takes a breath and its new pip jumps (styles: the HUD's "Glass keys"). */
function hudBreath(pip) {
  for (const [el, cls] of [[hudLeftEl.querySelector('.hud-progress'), 'is-pulse'], [pip, 'is-new']]) {
    if (!el) continue
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls)
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true })
  }
}
const hpPips = [...hudLeftEl.querySelectorAll('.hp-pip')]

// ─── Discovery toast ─────────────────────────────────────────────────────────
const discoverToastEl = document.createElement('div')
discoverToastEl.id = 'discover-toast'
discoverToastEl.setAttribute('role', 'status')
discoverToastEl.setAttribute('aria-live', 'polite')
document.body.appendChild(discoverToastEl)

let _allDiscoveredShown = false
function showDiscoverToast(html, durationMs = 4500) {
  discoverToastEl.innerHTML = html
  discoverToastEl.classList.add('show')
  setTimeout(() => discoverToastEl.classList.remove('show'), durationMs)
}

// ─── Teleport flash overlay ───────────────────────────────────────────────────
const teleportFlashEl = document.createElement('div')
teleportFlashEl.id = 'teleport-flash'
document.body.appendChild(teleportFlashEl)

// ─── Mobile touch controls ────────────────────────────────────────────────────
const touchCtrl = IS_TOUCH ? new TouchControls() : null
if (touchCtrl) {
  const tcEl = document.getElementById('touch-controls')
  if (tcEl) tcEl.classList.add('active', 'hud-hidden') // hidden during the loader too
}

const PLANET_RADIUS = 25

// ─── Island spotlight ─────────────────────────────────────────────────────────
const islandSpot = new THREE.SpotLight(0xffffff, 0, PLANET_RADIUS * 3, Math.PI / 6, 0.5, 2)
islandSpot.position.set(0, PLANET_RADIUS * 1.8, 0)
islandSpot.target.position.set(0, PLANET_RADIUS, 0)
scene.add(islandSpot)
scene.add(islandSpot.target)
const _islandSpotColor = new THREE.Color()

// ─── Tracking sun — one position per island, each a different dramatic sun angle ──
// Sun lerps to the active island's position so every visit feels like a unique time of day.
const _SUN_DIRS = [
  new THREE.Vector3( 55,  30, -25),
  new THREE.Vector3( 20,  45,  55),
  new THREE.Vector3(-55,  35,  20),
  new THREE.Vector3(-25,  28, -55),
  new THREE.Vector3( 35,  50,  35),
  new THREE.Vector3(-35,  38, -40),
]
const _sunTargetPos  = new THREE.Vector3()
const _warmGoldColor = new THREE.Color(0xFFD080)
// Character materials with a self-glow (emissive), brightened in the explore view
const _charMats = []
// Scratch vectors for the About presentation sun
const _presFront  = new THREE.Vector3()
const _presSunPos = new THREE.Vector3()
const _ZERO_VEC   = new THREE.Vector3(0, 0, 0)
const _camDir     = new THREE.Vector3()
const _camRight   = new THREE.Vector3()
const _sun2Off    = new THREE.Vector3()

// Asset base — Vite-provided so paths work whether the site is served at the
// root (github.io) or under a sub-path (e.g. project pages, local preview).
const ASSET_BASE = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/')

// Loader DOM + director must exist before world.glb XHR callbacks fire
const loaderEl   = document.getElementById('loader')
const ldrPct     = document.getElementById('ldr-pct')
const ldrBarFill = document.getElementById('ldr-bar-fill')
const ldrLabel   = document.getElementById('ldr-label')
let _lastStageLabel = ''
let _loaderElapsed = 0
let _loaderTriggered = false
/** After compile, next loading-loop render marks first meaningful frame. */
let _pendingMeaningfulFrame = false
let _arrivalDone = false
let _revealScheduled = false
let sceneStarted = false
let scenePlayTime = 0

// ── Loading sound: pops along the bar, a welcome as the world opens ──────────
// Sound is tried the moment the page loads. Browsers that allow autoplay for
// this site (Chrome once you've used it a lot, Safari or Firefox if allowed per
// site) start straight away: pops climb the scale along the bar and the
// welcome plays as the world opens. Everyone else gets sound on their first
// press or click (usually closing How to Play): it fades in from there, the
// pops catch up if the bar is still going, and the welcome plays then.
const ldrTrack    = document.getElementById('ldr-bar-track')
const POP_STEP    = 5          // a pop every 5% of the bar
let _popped       = 0          // pops already played
let _loaderShown  = 0          // last % on the bar
let _popClock     = 0          // performance.now() before which no new pop may start
let _welcomed     = false
/**
 * Play the pops the bar has passed, at least `gapMs` apart even when the bar
 * jumps several steps at once (so two pops never land on top of each other).
 * Returns how many were queued.
 */
function popTo(pct, gapMs) {
  const target = Math.floor(pct / POP_STEP)
  const now = performance.now()
  let n = 0
  while (_popped < target) {
    _popped++
    const at = Math.max(now, _popClock)
    sfx.loadPop((_popped * POP_STEP) / 100, (at - now) / 1000)
    _popClock = at + gapMs
    n++
  }
  return n
}
// The moment sound actually starts (at load, or on the first press).
sfx.onStart = () => {
  if (!sceneStarted) {
    const n = popTo(_loaderShown, 30)        // quick run up to where the bar is
    if (n > 3 && ldrTrack) {
      ldrTrack.style.setProperty('--sweep', `${n * 30}ms`)
      ldrTrack.classList.add('is-sweeping')
    }
  } else if (!_welcomed) {
    _welcomed = true
    sfx.welcome()
  }
}
// (sound is started at the end of this file, alongside the first frame's shader compile)

function setLoaderProgress(p, label) {
  const shown = Math.min(100, Math.max(0, Math.floor(p)))
  // (called every frame, also after the loader has gone: the page is only touched when the number moves)
  if (shown !== _loaderShown) {
    _loaderShown = shown
    if (sfx.live && !sceneStarted) popTo(shown, 45)
    if (ldrPct)     ldrPct.textContent     = shown + '%'
    if (ldrBarFill) ldrBarFill.style.width = shown + '%'
  }
  if (label && ldrLabel && label !== _lastStageLabel && !loadDirector?.isFatal) {
    _lastStageLabel = label
    ldrLabel.style.opacity = '0'
    setTimeout(() => {
      if (ldrLabel) { ldrLabel.textContent = label; ldrLabel.style.opacity = '1' }
    }, 160)
  }
}

loadDirector = new LoadDirector({
  reducedMotion,
  onProgress: (p, label) => setLoaderProgress(p, label),
  onFatal: (msg) => {
    showBootFatal(msg)
    setLoaderProgress(0, msg)
  },
  onReady: () => tryBeginReveal(),
})
loadDirector.markCriticalCode()
window.__PHF_LOAD_OWNED__ = true

// --- Planet (GLB) ---
/*
  ═══════════════════════════════════════════════════════════════════════════
  UPDATING THE GLOBE — redo optimisation (full guide: assets/README.md)
  ═══════════════════════════════════════════════════════════════════════════
  1. Export full-quality .glb from Blender (keep island names + "(terrain)").
  2. Overwrite:  assets/source/world.glb
  3. npm install   (once)
  4. npm run optimize:world              ← fidelity (recommended)
     npm run optimize:world -- balanced  ← smaller
     npm run optimize:world -- small     ← tiniest / softest (old aggressive)
  5. That writes public/world.glb (what the site loads below).
  6. npm run dev  → check islands / cliffs / textures
  7. npm run build  (+ optional: npm run smoke)

  Runtime must-haves for the optimised file (do not rip out):
  • MeshoptDecoder + KTX2Loader + public/basis/ transcoder
  • LoadDirector readiness (progress ≠ download alone)
  • Selective terrain shadows + FrontSide on opaque mats (perf)

  First aggressive pass used preset "small" (~81% size cut, visible quality loss).
  Prefer "fidelity" or "balanced" after the next globe export.
  ═══════════════════════════════════════════════════════════════════════════
*/
const gltfLoader = new GLTFLoader()
gltfLoader.setMeshoptDecoder(MeshoptDecoder)
// The world's geometry is unpacked off the main thread. The decoder builds its worker from its own
// source text, which minification renames (in the bundled copy the worker can't find its functions and
// the world never decodes), so an untouched copy is loaded from public/libs while the world downloads.
// If that fails for any reason, the bundled decoder above does the same work on the main thread.
const _meshoptOffThread = import(/* @vite-ignore */ new URL(ASSET_BASE + 'libs/meshopt_decoder.module.js', window.location.href).href)
  .then(async (m) => {
    await m.MeshoptDecoder.ready
    m.MeshoptDecoder.useWorkers(2)
    gltfLoader.setMeshoptDecoder(m.MeshoptDecoder)
  })
  .catch(() => {})
const ktx2Loader = new KTX2Loader()
ktx2Loader.setTranscoderPath(ASSET_BASE + 'basis/')
ktx2Loader.detectSupport(renderer)
gltfLoader.setKTX2Loader(ktx2Loader)

/** Let the loader UI + flybys paint between heavy sync chunks. */
function yieldToMain() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0))
  })
}

/** Meshes that still need BVH after first reveal (non-terrain). */
const _deferredBvhMeshes = []

let _bvhScheduled = false
function scheduleDeferredBvh() {
  if (_bvhScheduled || !_deferredBvhMeshes.length) return
  _bvhScheduled = true
  // Collision trees for the rest of the world, built in a worker (loading/bvhOffThread): about 230
  // meshes, which on the main thread was up to 70 ms each. Off the main thread they can start as soon
  // as the world is unpacked, nearest the spawn point first (the list is used from the end): until a
  // mesh has its tree, the ray under the character tests it triangle by triangle, about 2 ms a frame.
  // Two in flight, so one is being copied while the other builds. If workers fail, the old way.
  const spawn = new THREE.Vector3(0, PLANET_RADIUS, 0), p = new THREE.Vector3()
  const dist = new Map(_deferredBvhMeshes.map(m => [m, m.getWorldPosition(p).distanceToSquared(spawn)]))
  _deferredBvhMeshes.sort((a, b) => dist.get(b) - dist.get(a))
  const next = () => {
    const mesh = _deferredBvhMeshes.pop()
    if (!mesh) return
    if (!mesh.geometry || mesh.geometry.boundsTree) { next(); return }
    buildBoundsTreeOffThread(mesh.geometry)
      .catch(() => new Promise(r => (window.requestIdleCallback || setTimeout)(() => {
        try { if (!mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree() } catch { /* ignore */ }
        r()
      })))
      .then(next)
  }
  next(); next()
}

perfMark('world_download_start')

// Custom fetch → paint "Unpacking" → parse. Three's XHR path parses in the same
// turn as the last progress event, which freezes the loader mid-bar (~65%).
;(async () => {
  const url = ASSET_BASE + 'world.glb'
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length')) || 0
    const reader = res.body?.getReader()
    let buffer

    if (reader) {
      // With a known length the file is written straight into one buffer as it arrives. (Collecting the
      // pieces and joining them at the end was a second 15 MB allocation and copy, in the same moment
      // the unpacking starts.) If the length is missing or wrong, the pieces are kept and joined as before.
      let whole = total > 0 ? new Uint8Array(total) : null
      const chunks = []
      let loaded = 0
      let sinceYield = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (whole && loaded + value.byteLength <= whole.byteLength) whole.set(value, loaded)
        else {
          if (whole) { chunks.push(whole.subarray(0, loaded)); whole = null }
          chunks.push(value)
        }
        loaded += value.byteLength
        sinceYield += value.byteLength
        if (total > 0) loadDirector?.setDownloadProgress(loaded, total)
        // Keep flybys alive during large downloads
        if (sinceYield > 512 * 1024) {
          sinceYield = 0
          await yieldToMain()
        }
      }
      if (total > 0) loadDirector?.setDownloadProgress(total, total)
      else loadDirector?.setDownloadProgress(loaded, loaded)
      loadDirector?.flush?.()
      await yieldToMain()
      if (whole && loaded === whole.byteLength) buffer = whole.buffer
      else {
        if (whole) chunks.push(whole.subarray(0, loaded))
        const merged = new Uint8Array(loaded)
        let offset = 0
        for (const c of chunks) { merged.set(c, offset); offset += c.byteLength }
        buffer = merged.buffer
      }
    } else {
      buffer = await res.arrayBuffer()
      loadDirector?.setDownloadProgress(1, 1)
      loadDirector?.flush?.()
      await yieldToMain()
    }

    await _meshoptOffThread
    await yieldToMain()
    const gltf = await new Promise((resolve, reject) => {
      gltfLoader.parse(buffer, ASSET_BASE, resolve, reject)
    })

    const model = gltf.scene
    loadDirector?.markWorldLoaded()
    loadDirector?.flush?.()
    await yieldToMain()

    const tidy = model.children.some(c => placeOf(c))
    if (tidy) {
      model.scale.setScalar(WORLD_SCALE)
      model.position.fromArray(WORLD_OFFSET)
    } else {
      // an older world file with loose names: fit its bounding sphere to PLANET_RADIUS
      const box = new THREE.Box3().setFromObject(model)
      const sphere = new THREE.Sphere()
      box.getBoundingSphere(sphere)
      const scale = PLANET_RADIUS / sphere.radius
      model.scale.setScalar(scale)
      const box2 = new THREE.Box3().setFromObject(model)
      const center = box2.getCenter(new THREE.Vector3())
      model.position.sub(center)
    }
    await yieldToMain()

    const foundNames = import.meta.env.DEV ? [] : null
    let _terrainLayerCount = 0
    model.traverse(obj => {
      if (obj.isMesh) {
        const nameLower = (obj.name || '').toLowerCase()
        const isTerrain = nameLower.includes('(terrain)')
        obj.castShadow = isTerrain
        obj.receiveShadow = true
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const mat of mats) {
            if (mat && mat.opacity >= 0.99 && !mat.transparent) mat.side = THREE.FrontSide
          }
        }
        // BVH only for walkable terrain at boot — rest deferred (was a big freeze)
        if (obj.geometry && !obj.geometry.boundsTree) {
          if (isTerrain) {
            try { obj.geometry.computeBoundsTree() } catch { /* ignore */ }
          } else {
            _deferredBvhMeshes.push(obj)
          }
        }
        if (isTerrain) {
          obj.layers.enable(1)
          _terrainLayerCount++
        } else {
          obj.layers.enable(2)
        }
      }
      if (foundNames && obj.name) foundNames.push(obj.name)
      // an island's ground: "<place>:island" (the ship is its own ground), or the old loose name
      const wn = worldName(obj)
      const ground = wn.endsWith(':island') || wn === 'pirate:ship'
      const nm = ground ? PLACE_ISLAND[placeOf(obj)] : obj.name
      if (nm && ISLANDS[nm] && !islandObjects[nm]) {
        obj.name = nm
        islandObjects[nm] = obj
        islandMeshes[nm] = []
        obj.traverse(c => {
          if (c.isMesh) {
            c.material = c.material.clone()
            c.material.emissive = new THREE.Color(0x000000)
            c.material._origColor = c.material.color.clone()
            c.material.color.multiplyScalar(0.35)
            c.material._isFloor = true
            islandMeshes[nm].push(c)
          }
        })
      }
    })
    if (import.meta.env.DEV) {
      console.log('[GLB] all named objects:', foundNames)
      console.log('[GLB] islands matched:', Object.keys(islandObjects))
    }
    if (_terrainLayerCount > 0) {
      surfaceRay.layers.set(1)
      terrainLayerActive = true
    }
    // The tidied world says what everything is by name: ground, solid, or walked through (character/Footing.js)
    if (tidy && footing.read(model, worldName)) {
      surfaceRay.layers.set(FLOOR_LAYER)
      terrainLayerActive = true
    }
    await yieldToMain()

    // CRITICAL: keep invisible until triggerArrival parks it off-screen.
    // Yields below let animate() render — a visible centered planet would flash
    // under the transparent loader (regression from chunked/async setup).
    model.visible = false
    planetGroup.add(model)
    planetModel = model

    planetGroup.updateMatrixWorld(true)
    // what floats: found by name, and the ship set at the head of her way before she is ever seen
    if (tidy) { try { afloat.read(model, planetGroup, worldName) } catch (err) { console.warn('[sea] nothing will move:', err) } }
    const _islandBox = new THREE.Box3()
    const _islandCtr = new THREE.Vector3()
    for (const nm of ISLAND_NAMES) {
      if (islandMeshes[nm] && islandMeshes[nm].length) {
        _islandBox.makeEmpty()
        for (const mesh of islandMeshes[nm]) _islandBox.expandByObject(mesh)
        _islandBox.getCenter(_islandCtr)
        planetGroup.worldToLocal(_islandCtr)
        if (_islandCtr.lengthSq() > 0.0001) {
          islandDirs[nm] = _islandCtr.clone().normalize()
        }
      }
    }
    computeHopOrder()
    await yieldToMain()

    if (tidy) {
      // each prop says which island it is on; what is at sea belongs to none and keeps its own light
      const claim = (obj, nm) => {
        if (!obj.isMesh || meshToIsland.has(obj) || islandMeshes[nm].includes(obj)) return
        obj.material = obj.material.clone()
        obj.material.emissive = new THREE.Color(0x000000)
        obj.material._origColor = obj.material.color.clone()
        obj.material.color.multiplyScalar(0.35)
        obj.material._isFloor = false
        islandMeshes[nm].push(obj)
      }
      for (const top of model.children) {
        const nm = PLACE_ISLAND[placeOf(top)]
        if (nm && islandMeshes[nm] && top !== islandObjects[nm]) top.traverse(o => claim(o, nm))
      }
      // the Pirate Ship last: her cloth takes its own material, which the claiming above would have copied away
      try { await setupPirateShip(model) } catch (err) { console.warn('[ship] she stays as she was drawn:', err) }
      try { setupArctic(model) } catch (err) { console.warn('[arctic] the island stays as it was drawn:', err) }
    } else {
      const _bnds = {}
      const _sc   = new THREE.Vector3()
      for (const nm of ISLAND_NAMES) {
        if (!islandMeshes[nm]?.length) continue
        const b = new THREE.Box3()
        for (const m of islandMeshes[nm]) b.expandByObject(m)
        b.expandByScalar(3.0)
        _bnds[nm] = b
      }
      const _claimed = new Set()
      for (const nm of ISLAND_NAMES) (islandMeshes[nm] || []).forEach(m => _claimed.add(m))
      planetModel.traverse(obj => {
        if (!obj.isMesh || _claimed.has(obj)) return
        new THREE.Box3().setFromObject(obj).getCenter(_sc)
        for (const nm of ISLAND_NAMES) {
          if (!_bnds[nm]?.containsPoint(_sc)) continue
          obj.material = obj.material.clone()
          obj.material.emissive = new THREE.Color(0x000000)
          obj.material._origColor = obj.material.color.clone()
          obj.material.color.multiplyScalar(0.35)
          obj.material._isFloor = false
          islandMeshes[nm].push(obj)
          _claimed.add(obj)
          break
        }
      })
    }

    for (const nm of ISLAND_NAMES) {
      for (const m of (islandMeshes[nm] || [])) meshToIsland.set(m, nm)
    }
    await yieldToMain()

    // ── Meadow points of interest ───────────────────────────────────────────
    // The props below are built a frame apart, and until they're moved into the (hidden) world at the
    // end of this block they're loose in planetGroup, where the loading frames would draw them: floating
    // in space, and compiling their shaders on the spot. So planetGroup sits out those frames.
    planetGroup.visible = false
    // The doodle wall hangs off a node the GLB carries literally called
    // "telescope". If a future world export renames it we skip that marker
    // rather than break the island.
    {
      const scope = findInWorld(model, 'meadow:telescope') || model.getObjectByName(TELESCOPE_NODE)
      if (scope) {
        // The whiteboard stands a couple of steps from where you spawn, and turns to face the camera
        // once you're on Meadow. It is placed from a fixed point of the meadow (where the telescope
        // used to stand, right at the spawn), not from the telescope itself, so moving the telescope
        // in Blender moves nothing else.
        model.updateWorldMatrix(true, false)
        const at = model.localToWorld(new THREE.Vector3().fromArray(MEADOW_ANCHOR))
        _scopeRoot = scope
        scope.traverse(o => {
          if (!o.isMesh) return
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone()
          for (const m of [].concat(o.material)) _scopeMats.push(m)
        })
        const skip = new Set(); scope.traverse(o => skip.add(o))
        const toCam = new THREE.Vector3(0, 0, 1)
          .applyQuaternion(planetGroup.getWorldQuaternion(new THREE.Quaternion()).invert())
        const wallAt = groundAt(MEADOW_ISLAND, ...MEADOW_AT.wall)
        const spot = wallAt ? surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(wallAt.clone()), skip) : surfaceAt(MEADOW_ISLAND, at, skip)
        if (spot) {
          doodleBoard = new DoodleBoard(BOARD_ZONE / SIZE)
          doodleBoard.setDrawings(BOARD_DRAWINGS)
          doodleBoard.group.scale.setScalar(SIZE)
          doodleBoard.group.position.copy(spot.position)
          doodleBoard.group.quaternion.copy(faceTowards(spot, groundAt(MEADOW_ISLAND, ...MEADOW_AT.wallFaces) ?? spot.position.clone().addScaledVector(toCam, 10)))
          planetGroup.add(doodleBoard.group)
          closeUp.board = doodleBoard
        }
        addPoi({
          key:      'wall',
          target:   doodleBoard ? doodleBoard.group : scope,
          // no arrow overhead: the circle on the ground shows where to stand
          arrow:    false,
          ...(doodleBoard && {
            range:   BOARD_ZONE,
            measure: () => doodleBoard.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position),
          }),
          island:   MEADOW_ISLAND,
          color:    0xFBBF24,
          iconKey:  'pencil',
          title:    'The Doodle Wall',
          sub:      'someone left drawings here',
          foundSub: 'look again',
          open:     () => openCloseUp('board'),
        })
      } else if (import.meta.env.DEV) {
        console.warn(`[world] no "${TELESCOPE_NODE}" node — doodle wall marker skipped`)
      }
      // each prop in its own frame: built together, the Doodle Wall's canvases, the Jukebox and Lucky's
      // ground-finding made one 0.1 s task while the loading camera was still moving
      await yieldToMain()

      // The jukebox is not in the GLB at all, it is assembled from primitives
      // and dropped onto the meadow's surface, opposite the telescope so the
      // two prompts never overlap and the island has something at either end.
      // Somewhere near the old telescope where its whole music circle lands
      // on the meadow, clear of the whiteboard.
      const scopeAt = model.localToWorld(new THREE.Vector3().fromArray(MEADOW_ANCHOR))
      const jukeAt = groundAt(MEADOW_ISLAND, ...MEADOW_AT.jukebox)
      const spot = (jukeAt && surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(jukeAt.clone())))
        || (scopeAt && ringSpot(MEADOW_ISLAND, scopeAt, JUKEBOX_ZONE, doodleBoard?.group, BOARD_ZONE))
        || dropOntoIsland(MEADOW_ISLAND, scopeAt, [0.36, 0.28, 0.2, 0])
      if (spot) {
        jukeboxProp = new Gramophone(JUKEBOX_ZONE / SIZE, JUKEBOX_SIZE)
        jukeboxProp.group.scale.setScalar(SIZE)
        jukeboxProp.group.position.copy(spot.position)
        jukeboxProp.group.quaternion.setFromUnitVectors(WORLD_UP, spot.normal)
        planetGroup.add(jukeboxProp.group)
        addPoi({
          key:      'jukebox',
          target:   jukeboxProp.group,
          island:   MEADOW_ISLAND,
          color:    0x7C3AED,          // purple, so it reads apart from the scope's gold
          iconKey:  'music',
          title:    'The Jukebox',
          sub:      'someone left loops here',
          foundSub: 'have another listen',
          open:     () => openCloseUp('jukebox'),
          // F works anywhere inside the music circle; no arrow overhead
          arrow:    false,
          range:    JUKEBOX_ZONE,
          measure:  () => jukeboxProp.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position),
        })
      } else if (import.meta.env.DEV) {
        console.warn(`[world] could not find a spot on "${MEADOW_ISLAND}" — jukebox skipped`)
      }
      await yieldToMain()

      // the signpost where he lands; then the grass, the flowers and what lives in them
      try { setupWaypost() } catch (err) { console.warn('[meadow] no signpost:', err) }
      try { setupTelescope() } catch (err) { console.warn('[meadow] no telescope to look through:', err) }
      try { setupDesk() } catch (err) { console.warn('[meadow] no typing desk:', err) }
      try { setupSwing() } catch (err) { console.warn('[meadow] no tree, no swing:', err) }
      try { setupCourts() } catch (err) { console.warn('[meadow] no games:', err) }
      await yieldToMain()
      try { setupMeadowLife(model) } catch (err) { console.warn('[meadow] the grass stays bare:', err) }
      await yieldToMain()
      try { setupMountainTrail() } catch (err) { console.warn('[mountain] no trail:', err) }
      try { setupMountainThings() } catch (err) { console.warn('[mountain] no camp:', err) }
      await yieldToMain()
      try { setupLava(model) } catch (err) { console.warn('[lava] the island stays cold:', err) }
      try { setupLavaThings() } catch (err) { console.warn('[lava] no forge, no spring:', err) }
      await yieldToMain()

      // Lucky, Eric's dog, waiting on Arctic (a surprise: no arrow, no marker)
      setupLucky()
      await yieldToMain()

      // Hui Sin, standing outside her igloo on Arctic
      setupHuiSin()
      await yieldToMain()

      // the phone box in the dunes on Desert
      try { setupPhoneBox(model) } catch (err) { console.warn('[desert] no phone box:', err) }
      await yieldToMain()

      // The props and markers were placed in planetGroup space, but the globe
      // itself (model) stays hidden and then slides in during the loader
      // arrival. Left as planetGroup siblings they float in empty space before
      // the planet lands. Moving them inside the model makes them appear and
      // arrive with it. attach() keeps their world transform, and the model is
      // still at its resting pose here. The surface and obstacle rays walk the
      // model's whole tree, so the props opt out of raycasting: they were never
      // walkable before the move, and the marker's halo Sprite throws without
      // a raycaster camera.
      const noRaycast = (root) => root.traverse(o => { o.raycast = () => {} })
      const adopt = (obj) => { model.attach(obj); noRaycast(obj) }
      // and they wake and sleep with their island, like everything the world file put there
      if (jukeboxProp) lightWithIsland(jukeboxProp.group, MEADOW_ISLAND)
      if (doodleBoard) lightWithIsland(doodleBoard.group, MEADOW_ISLAND)
      if (huiSin) lightWithIsland(huiSin.group, ARCTIC_ISLAND)
      if (photoPost) lightWithIsland(photoPost.group, ARCTIC_ISLAND)
      if (phoneBox) lightWithIsland(phoneBox.group, DESERT_ISLAND)
      if (desertLife) for (const g of [desertLife.camp.group, desertLife.lizard.group]) lightWithIsland(g, DESERT_ISLAND)      // (the tumbleweeds are the world's own)
      if (lucky && !luckyFriend) lightWithIsland(lucky.group, ARCTIC_ISLAND)
      if (jukeboxProp) adopt(jukeboxProp.group)
      if (lucky && !luckyFriend) adopt(lucky.group)
      if (luckyRing) adopt(luckyRing.group)
      if (huiSin) adopt(huiSin.group)
      if (photoPost) adopt(photoPost.group)
      if (phoneBox) adopt(phoneBox.group)
      if (desertLife) desertLife.groups.forEach(adopt)
      if (meadowLife) { lightWithIsland(meadowLife.group, MEADOW_ISLAND); adopt(meadowLife.group) }
      if (waypost) { lightWithIsland(waypost.group, MEADOW_ISLAND); adopt(waypost.group) }
      if (fishingSpot) { lightWithIsland(fishingSpot.group, ARCTIC_ISLAND); adopt(fishingSpot.group) }
      // (these light themselves with their island where they are built. Anything left loose in planetGroup is drawn
      //  over the loading screen's picture of the planet, which already shows it: `npm run test:handover` catches that)
      for (const list of Object.values(builtGround)) for (const g of list) model.attach(g)     // (ground: rays must still find it)
      if (gardenPath) adopt(gardenPath.group)
      if (desk) adopt(desk.group)
      if (swingTree) adopt(swingTree.group)
      if (hoop) adopt(hoop.group)
      if (rally) adopt(rally.group)
      if (cairns) adopt(cairns.group)
      if (summit) adopt(summit.group)
      if (lavaWorks) adopt(lavaWorks.group)
      for (const o of [forge?.group, lagoon?.group, obsidian?.group, coolStone?.holder]) if (o) adopt(o)
      for (const o of [baseCamp?.group, prayerFlags?.group, goat?.group, summitBook?.group, paraglider?.group]) if (o) adopt(o)
      if (doodleBoard) adopt(doodleBoard.group)
      for (const poi of POIS) {
        adopt(poi.marker.group)
        adopt(poi.marker.anchor)
      }
    }
    planetGroup.visible = true
    await yieldToMain()

    if (_loaderTriggered) return
    _loaderTriggered = true

    loadDirector?.markSceneBuilt()
    loadDirector?.flush?.()
    await yieldToMain()

    // The world's shaders, compiled for the screen in the background, a few meshes per frame, while
    // the flight carries on; then its textures, uploaded a few per frame. Nothing of the real world is
    // drawn before both are done, so its first frame on screen costs nothing extra (gpuPrep.js).
    try {
      await precompileSliced(renderer, drawablesOf(model), camSystem.camera, scene)
      loadDirector?.markShadersCompiled()
      loadDirector?.flush?.()
      scheduleDeferredBvh()
      await uploadTextures(renderer, texturesOf(model))
      await firstDrawsInSlices(drawablesOf(model))
    } catch (compileErr) {
      console.error('Shader compile failed:', compileErr)
      loadDirector?.fail('Could not prepare graphics. Try reloading.')
      return
    }

    matchPropsToIslands()
    _pendingMeaningfulFrame = true
    triggerArrival(model)
  } catch (err) {
    console.error('GLB load error:', err)
    loadDirector?.fail('Could not load the world. Check your connection, then retry.')
  }
})()

// ─── Surface raycaster ───────────────────────────────────────────────────────
let planetModel = null
const footing = new Footing()        // what is ground, what is a wall, what he walks through
// The props built in code take no rays, so each gets a shape on the ground he cannot walk into
// (sizes measured off the models, in the world's units; x is the prop's width, z its depth).
footing.block(() => jukeboxProp?.group, { r: 1.0, x: 0.1, z: -0.1 })           // the cabinet; the horn is over his head
footing.block(() => doodleBoard?.group, { w: 2.3, d: 1.5, z: -0.45 })          // the board and the easel legs behind it
footing.block(() => huiSin?.group,      { r: 0.42 })
footing.block(() => photoPost?.group,   { w: 0.94, d: 0.76, z: -0.1 })
footing.block(() => lucky?.group,       { r: 0.34, z: -0.12, when: () => !luckyFriend })   // only while he waits; once a friend he walks with Eric
const surfaceRay  = new THREE.Raycaster()
const obstacleRay = new THREE.Raycaster()
obstacleRay.layers.set(2)   // only intersects obstacle-layer meshes
// Both rays start above the planet and point at its centre. Nothing you can stand on is below the
// centre, so they stop there: without a limit they went on through the planet and tested every mesh on
// the far side as well (triangle by triangle, for any mesh still waiting for its collision tree).
surfaceRay.far = obstacleRay.far = PLANET_RADIUS * 2
const _rayOrigin = new THREE.Vector3(0, PLANET_RADIUS * 2, 0)
const _rayDir    = new THREE.Vector3(0, -1, 0)
let terrainLayerActive = false  // true once ≥1 "(terrain)" mesh is found in the GLB

// Walk up from a hit mesh to find its island ancestor
function getIslandAncestor(obj) {
  let cur = obj
  while (cur) {
    if (ISLANDS[cur.name]) return cur.name
    cur = cur.parent
  }
  return null
}

// The ground under the character; sets activeIslandName from what he stands on. `fromY` is where to
// look down from: just above his feet while he walks (so a sail or an arch overhead is not ground),
// the sky when where he stands is not known yet (the first frame, a warp).
function sampleSurfaceHeight(fromY = Infinity) {
  if (!planetModel) return PLANET_RADIUS
  if (footing.ready) {
    const f = footing.standAt(0, 0, fromY, fromY - FLOOR_REACH) || (Number.isFinite(fromY) ? footing.floorAt(0, 0, Infinity) : null)
    activeIslandName = f ? (meshToIsland.get(f.object) ?? getIslandAncestor(f.object)) : null
    onWater = !!f && footing.water.has(f.object)
    if (f) _floorN.set(f.nx, f.ny, f.nz)
    return f ? f.y : PLANET_RADIUS
  }
  surfaceRay.set(_rayOrigin, _rayDir)
  const hits = surfaceRay.intersectObject(planetModel, true)
  if (hits.length > 0) {
    activeIslandName = meshToIsland.get(hits[0].object) ?? getIslandAncestor(hits[0].object)
    return hits[0].point.y
  }
  activeIslandName = null
  return PLANET_RADIUS
}

// ─── Island state ────────────────────────────────────────────────────────────
const islandObjects = {}  // name → its Object3D in the world (the first node with that name)
const islandMeshes  = {}  // name → [Mesh, ...]
// Props built in code (the Jukebox, the Doodle Wall, Hui Sin, her photo, Lucky while he waits) are not in
// islandMeshes, so they used to stay fully lit on a sleeping island. Each is listed here under its island
// and dimmed with it: its colours, and the colour of any light of its own, so a prop that drives its own
// glow (emissiveIntensity) still can.
const islandLit = {}       // name → [{ root, mats: Set }]
function lightWithIsland(root, islandName) {
  (islandLit[islandName] ||= []).push({ root, mats: new Set() })
}
function unlightFromIsland(root) {
  for (const list of Object.values(islandLit)) {
    const i = list.findIndex(e => e.root === root)
    if (i < 0) continue
    for (const m of list[i].mats) { m.color.copy(m._litColor); m.emissive?.copy(m._litGlow); if (m.envMap) m.envMapIntensity = m._litShine }
    list.splice(i, 1)
  }
}
/** How brightly an island's own ground is lit right now (1 awake, 0.5 asleep, lower still while the world loads). */
function islandLevel(islandName) {
  const m = islandMeshes[islandName]?.find(o => o.material._origColor?.r > 0.01)?.material
  return m ? m.color.r / m._origColor.r : 0.5
}
/** Give every prop that has only just appeared the light its island has, before it is ever drawn. */
function matchPropsToIslands() { for (const name of ISLAND_NAMES) dimIslandProps(name, islandLevel(name), 0) }
/** Move one island's code-built props a step `k` toward `bright` (1 awake, 0.5 asleep). A material seen
 *  for the first time (a model that has only just loaded) starts at `bright` straight away. */
function dimIslandProps(islandName, bright, k) {
  const list = islandLit[islandName]
  if (!list) return
  for (const e of list) {
    e.root.traverse(o => {
      if (!o.isMesh) return
      for (const m of [].concat(o.material)) {
        if (!m || m._isFloor || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue
        if (!e.mats.has(m)) {
          e.mats.add(m)
          if (!m._litColor) { m._litColor = m.color.clone(); m._litGlow = m.emissive.clone(); m._litShine = m.envMapIntensity ?? 1 }
          m.color.copy(m._litColor).multiplyScalar(bright)
          m.emissive.copy(m._litGlow).multiplyScalar(bright)
          if (m.envMap) m.envMapIntensity = m._litShine * bright      // brass and vinyl carry their own reflections
          continue
        }
        m.color.r += (m._litColor.r * bright - m.color.r) * k
        m.color.g += (m._litColor.g * bright - m.color.g) * k
        m.color.b += (m._litColor.b * bright - m.color.b) * k
        m.emissive.r += (m._litGlow.r * bright - m.emissive.r) * k
        m.emissive.g += (m._litGlow.g * bright - m.emissive.g) * k
        m.emissive.b += (m._litGlow.b * bright - m.emissive.b) * k
        if (m.envMap) m.envMapIntensity += (m._litShine * bright - m.envMapIntensity) * k
      }
    })
  }
}
const meshToIsland  = new Map()  // Mesh → islandName (built after GLB spatial pass)

let islandUIState    = 'exploring'  // 'exploring' | 'near' | 'detail'
let activeIslandName = null         // set by sampleSurfaceHeight (see animate raycast cache)
let onWater = false                 // he is standing on the sea (set there too)
const _floorN = new THREE.Vector3(0, 1, 0)   // which way the ground under him faces

// ─── Points of interest: the props you can walk up to and open ──────────────
// A second, nested prompt that only appears once you're already standing on
// the island the prop belongs to. Every prop with an overlay of its own lives
// in POIS, so the F key and the sub-popup stay a single pair however many get
// added: the render loop picks the nearest one and that is the one F opens.
const TELESCOPE_NODE = 'telescope'
// The point of the meadow the Doodle Wall and the Jukebox are placed from, in the world file's own space:
// beside where Eric lands. (It is where the telescope stood until 24 Dec 2026.)
const MEADOW_ANCHOR = [0.07028, 1.10284, -0.15985]
// Where Meadow's things stand, in paces east and north of its middle (groundAt). They were all within three
// paces of where he lands until 30 Dec 2026: Eric found it hard to walk between them, so they are spread over
// the whole island and their circles are a little smaller. (The telescope is the world file's: it stays.)
const MEADOW_AT = {
  land: [0.3, -0.75],
  signpost: [1.55, -1.35],
  wall: [2.5, 4.1], wallFaces: [0.6, 1.2],
  jukebox: [-3.7, 0.3],
  desk: [4.05, -2.0],
  swing: [0.32, 2.75], swingFaces: [0.5, -2],          // the seat; the tree's trunk stands a stride and a half to its west
  hoop: [-4.1, 3.4], hoopFaces: [-2.24, 5.77],            // the ground under the rim, and a place out on its court
  court: [0.5, -3.9], courtAlong: [3, -3.9],           // the badminton net's middle, and a place further along the court
}
const MEADOW_ISLAND  = 'meadow_island'
/** @type {Array<{key,island,marker,range,near,found,iconKey,title,sub,foundSub,color,open}>} */
const POIS = []
const WORLD_UP = new THREE.Vector3(0, 1, 0)
let activePoi     = null   // the one you're closest to right now, or null
let _subPromptPoi = null   // whose prompt is currently on screen
/** @type {import('./scene/Gramophone.js').Gramophone | null} */
let jukeboxProp   = null
// The props the game builds are made at Eric's old size and then set to SIZE as a whole (group.scale),
// so each is built with its numbers as they were and its circle comes out at the radius here.
const JUKEBOX_ZONE = 1.85 * SIZE  // radius of the gramophone's music circle
const JUKEBOX_SIZE = 1.3          // the gramophone itself, a size up from the other props
const BOARD_ZONE   = 1.35 * SIZE  // radius of the whiteboard's circle (smaller than the jukebox's)
const worldJukebox = new WorldJukebox()
let doodleBoard   = null   // the Doodle Wall's whiteboard on Meadow
let _prevActiveIslandForLerp = null
let _litScan = 0
let _islandLerpSettling = 0
let _forceIslandLerp = true

/**
 * Hang a quest marker over `target` and make F open something when you stand
 * next to it. Call once the prop is inside planetGroup and its world matrix
 * is up to date.
 * @param {object}         o
 * @param {string}         o.key       stable id, for the dev probe
 * @param {THREE.Object3D} o.target    the prop the marker floats above
 * @param {string}         o.island    only triggers while you're on this island
 * @param {number}         o.color     marker accent, hex
 * @param {string}         o.iconKey   icons.js key for the prompt
 * @param {string}         o.title     prompt title
 * @param {string}         o.sub       prompt line before the first open
 * @param {string}         o.foundSub  prompt line after it
 * @param {Function}       o.open      what F actually does
 * @param {number}         [o.range]   trigger radius, overriding the size-based one
 * @param {Function}       [o.measure] () => distance from you, instead of from the marker
 * @param {boolean}        [o.arrow]   false hides the floating arrow
 * @param {boolean}        [o.anywhere] not on an island: it counts wherever he stands, the sea included (the bottle)
 */
function addPoi({ key, target, island, color, iconKey, title, sub, foundSub, open, range, measure, arrow = true, anywhere = false }) {
  const marker = new QuestMarker({ color })
  const r = marker.attachTo(target, planetGroup)
  if (!arrow) marker.group.visible = false   // the anchor still drives distance checks
  const poi = {
    key, island, marker, iconKey, title, sub, foundSub, open, anywhere,
    color: `#${color.toString(16).padStart(6, '0').toUpperCase()}`,
    // Trigger radius scales off the prop so it survives a world re-export
    range: range ?? Math.max(2.6, r * 2.2),
    measure,
    near:  false,
    found: false,        // has it been opened at least once
  }
  POIS.push(poi)
  return poi
}

const _dropRay = new THREE.Raycaster()

// ── The dotted circles ───────────────────────────────────────────────────────
// Everything he can use by walking up to it has the circle the Jukebox and the Doodle Wall have (Eric, 25 Dec
// 2026): white dashes on the ground where F works, gold with a light running round while he stands in it. One
// each; the cairns share one and the columns share one, which goes to whichever he is coming up to. A circle is
// laid the first time its island wakes (so nothing of it is in the loading screen's picture), and is out of
// sight while its thing is not on offer: the flag is up, he is sat fishing, the phone box has not loaded.
const poiRings = []
const RING_SEEN_FROM = 4.2                    // a shared circle shows once he is this near a cairn or a column
const _dotP = new THREE.Vector3(), _dotW = new THREE.Vector3(), _dotDir = new THREE.Vector3(), _dotFrom = new THREE.Vector3(), _dotCore = new THREE.Vector3()
/**
 * @param {object} poi            what addPoi gave back
 * @param {object} o
 * @param {(i: number, out: THREE.Vector3) => THREE.Vector3|null} o.at  its middle: a point in planet space, or in `parent`'s if there is one
 * @param {number} [o.radius]     how wide; the reach of F unless said
 * @param {() => number} [o.which]  for a shared circle: which thing it is at now (-1: none)
 * @param {() => boolean} [o.offer] whether to show it; "F would work from somewhere" unless said
 * @param {THREE.Object3D} [o.parent]  something that moves (the ship): the circle rides in it, flat on its floor
 */
function ringFor(poi, { at, radius = poi?.range, which = null, offer = null, parent = null, step = 0.35, bpm = 84 } = {}) {
  if (!poi) return null
  const ring = new GroundRing(radius)
  ring.hide()
  ring.group.traverse(o => { o.raycast = () => {} })           // the ground rays walk the whole planet: never these
  ;(parent || planetGroup).add(ring.group)
  const r = { poi, ring, at, which, offer, parent, step, bpm, laid: -2 }
  poiRings.push(r)
  return r
}
/** One island's ground under a circle, as its dashes ask for it (GroundRing.conform). */
function groundOn(islandName, g) {
  const meshes = [...(islandMeshes[islandName] || []), ...(builtGround[islandName] || [])]
  planetGroup.updateMatrixWorld(true)
  _dotCore.setFromMatrixPosition(planetGroup.matrixWorld)
  _dropRay.layers.enableAll()
  return (x, z) => {
    g.localToWorld(_dotW.set(x, 0, z))
    _dotDir.copy(_dotW).sub(_dotCore).normalize()
    _dropRay.set(_dotFrom.copy(_dotCore).addScaledVector(_dotDir, _dotCore.distanceTo(_dotW) + 6), _dotDir.negate())
    const hit = _dropRay.intersectObjects(meshes, true)[0]
    return hit ? g.worldToLocal(hit.point).y : null
  }
}
function layRing(r, p) {
  const g = r.ring.group
  g.position.copy(p)
  if (r.parent) {
    g.quaternion.identity()
    g.scale.setScalar(1 / (r.parent.getWorldScale(_dotW).x || 1))       // its size is in his paces, whatever she is scaled by
  } else g.quaternion.setFromUnitVectors(WORLD_UP, _dotW.copy(p).normalize())
  r.ring.conform(groundOn(r.poi.island, g), { step: r.step })
}
function tickRings(dt) {
  for (const r of poiRings) {
    const { poi, ring } = r
    if (poi.island !== activeIslandName) { if (ring.group.visible) ring.update(dt, { show: false, reducedMotion }); continue }
    const id = r.which ? r.which() : 0
    const on = id >= 0 && (r.offer ? r.offer() : Number.isFinite(poi.dist))
    if (on && id !== r.laid) {
      // not laid yet, or laid at another one: once it is out of sight, put it here
      if (ring.shown < 0.05) {
        const p = r.at(id, _dotP)
        if (p) { layRing(r, p); r.laid = id }
      }
      ring.update(dt, { show: false, reducedMotion })
      continue
    }
    const lit = on && poi.near && activePoi === poi          // where two overlap, only the one F would use lights
    ring.update(dt, { lit, near: lit, show: on, reducedMotion, bpm: r.bpm })
  }
}

// ── The Pirate Ship: her cloth, her cannon, the dolphins alongside ──────────
// The cannon stands on the main deck at her rail, muzzle out over the sea. F by it: the barrel swings
// up, the fuse burns, and a shell goes up to burst over the water. The big shows go on from there, and
// everything more they send up leaves a gun: the cannon again, or the guns in her hull on its side
// (Eric, 30 Dec 2026: "alot of these fireworks seem to require more than one cannons").
const PIRATE_ISLAND = 'pirate_ship'
const CANNON_SIZE = 0.8                       // the cannon is built life-size for a taller man; this sets it beside Eric
const CANNON_AT = { z: 0.6, side: 1 }         // where along her (toward the bow from her middle) and at which rail (1: starboard)
const SHELL = { speed: 12, fuse: 0.95, reach: 8.3, spread: 4.6 }   // how it flies; how far from the muzzle it bursts and how wide a show opens
const HIS_ROOM = 2.2                          // how much of the picture's edge is kept clear round Eric while the camera watches the sky
const SHOT_AFTER = 3.3                        // the camera stays on the sky this long after the burst
// Which show goes up (scene/fireworkShows.js: four tiers, and firing again and again brings the rare ones nearer).
// What he has found is forgotten an hour after his last shot, like everything else he does here.
const luck = new Luck()
let _cnShot = null                            // what the lit fuse will send up: { show, tier, chain, fresh, seen, of }
let _cnSpread = SHELL.spread                  // how wide the show the camera is watching opens
let _cnBusyUntil = 0                          // the cannon waits while a Legendary plays (seconds on the page's clock)
let _burstGlow = 0
const _burstColor = new THREE.Color()
const _cnP = new THREE.Vector3(), _cnD = new THREE.Vector3(), _cnQ = new THREE.Quaternion(), _cnG = new THREE.Vector3()

// While a shell is up, the camera draws back until both he and the burst are in the picture, at any
// shape of screen, and comes home after. Where the burst will be is kept in the planet's own space,
// so if he walks on meanwhile the picture still holds.
const _cnBurst = new THREE.Vector3(), _cnSide = new THREE.Vector3()
const _cnA = new THREE.Vector3(), _cnB = new THREE.Vector3(), _cnAxis = new THREE.Vector3()
const _cnView = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 65 }
let _cnShotT = -1
function cannonView() {
  const here = modelGroup.position
  planetGroup.localToWorld(_cnB.copy(_cnBurst))
  _cnAxis.subVectors(_cnB, here)
  // the picture holds him at one end (and a little room about him) and the whole show at the other
  const L = _cnAxis.length(), R = (L + _cnSpread + HIS_ROOM) / 2
  _cnAxis.normalize()
  _cnView.look.copy(here).addScaledVector(_cnAxis, R - HIS_ROOM)
  // from the side the camera was already on, square to the line from him to the burst
  _cnA.copy(_cnSide).addScaledVector(_cnAxis, -_cnSide.dot(_cnAxis))
  if (_cnA.lengthSq() < 1e-4) _cnA.set(0, 0, 1)
  _cnA.normalize()
  const cam = camSystem.camera, halfV = (_cnView.fov / 2) * Math.PI / 180
  const half = Math.min(halfV, Math.atan(Math.tan(halfV) * cam.aspect))
  _cnView.pos.copy(_cnView.look).addScaledVector(_cnA, R / Math.tan(half))
  return _cnView
}
function lookAtTheSky(show) {
  if (!cannon || ui.isPanelOpen() || isAnyOverlayOpen()) return
  // (a big show while a small one is still up: the picture keeps the wider of the two)
  _cnSpread = _cnShotT < 0 ? (show?.spread ?? SHELL.spread) : Math.max(_cnSpread, show?.spread ?? SHELL.spread)
  cannon.aim(_cnA, _cnB)
  _cnA.addScaledVector(_cnB, SHELL.reach)
  planetGroup.worldToLocal(_cnBurst.copy(_cnA))
  if (_cnShotT < 0) {
    _cnSide.subVectors(camSystem.camera.position, modelGroup.position)
    _cnSide.y *= 0.25                              // from beside her more than from above: the sky behind the burst, the ship below it
    if (_cnSide.lengthSq() < 0.5) _cnSide.set(0, 0, 1)
    camSystem.setShot(cannonView, reducedMotion ? 0.01 : 1.1)
  }
  _cnShotT = Math.max(_cnShotT, 0.6 + SHELL.fuse + Math.max(SHOT_AFTER, show?.secs ?? 0))
  document.body.classList.add('sky-watch')        // the prompts step aside (overlay.css)
}
function tickCannonView(dt) {
  if (_cnShotT < 0) return
  _cnShotT -= dt
  // something else has the camera now (he dived in, or opened the map): leave it be
  const ours = camSystem._shot?.getShot === cannonView
  if (_cnShotT < 0 || !ours) { _cnShotT = -1; document.body.classList.remove('sky-watch'); if (ours) camSystem.clearShot(reducedMotion ? 0.01 : 1.2) }
}

/** What the shell that just burst was: its tier, its name, how many he has found and how long his chain is. */
function nameTheShow(shot) {
  const { show, tier, chain, fresh, seen, of } = shot
  sayMoment(tier.name + (fresh ? ' · new' : ''), show.name, `${seen} of ${of} found` + (chain >= 2 ? ` · ${chain} in a row` : ''), tier.colour, 2.6 + (show.tier ?? 0) * 0.9)
  if (show.tier) sfx.rareShow(show.tier)
}
/** Dev: send one named show up as if the cannon had rolled it. */
function fireShow(key) {
  const show = SHOWS.find(s => s.key === key)
  if (!show || !cannon) return false
  _cnForce = show
  return cannon.fire()
}
let _cnForce = null, _cnNamed = null
const T_SHELL = 0.6 + SHELL.fuse              // from the fuse being lit to the burst, about
const TIER_OF = (show) => TIERS[show.tier ?? 0]

async function setupPirateShip(model) {
  await pirateShip.pictures
  if (!pirateShip.read(model, planetGroup, worldName, (dir) => afloat.seaRadius(dir))) return
  // her cloth sleeps and wakes with her island, as the rest of her does
  for (const mesh of [...pirateShip.sails.map(s => s.mesh), pirateShip.flagMesh]) {
    if (!mesh) continue
    mesh.material._origColor = new THREE.Color(1, 1, 1)
    mesh.material.color.setScalar(0.35)
    mesh.material._isFloor = false
    if (!islandMeshes[PIRATE_ISLAND]?.includes(mesh)) islandMeshes[PIRATE_ISLAND]?.push(mesh)
  }
  shipSky.position.copy(pirateShip.centre)
  shipSky.quaternion.copy(pirateShip.rig.quaternion)
  shipSky.updateMatrixWorld(true)

  // the cannon: at the rail, as far out as the deck goes, looking out to sea
  const spot = pirateShip.cannonSpot(CANNON_AT.z, CANNON_AT.side, 0.52 * CANNON_SIZE)   // its muzzle just clears the rail
  if (spot) {
    cannon = new Cannon()
    cannon.group.scale.setScalar(CANNON_SIZE)
    cannon.group.position.set(spot.x, spot.y, spot.z)
    cannon.group.rotation.y = CANNON_AT.side > 0 ? Math.PI / 2 : -Math.PI / 2        // its muzzle (+Z) out over her side
    pirateShip.rig.add(cannon.group)
    lightWithIsland(cannon.group, PIRATE_ISLAND)
    // her guns: the cannon, then the ones in her hull on its side, the nearest first. Whatever a show sends up
    // after its first shell leaves one of these mouths, with a flash and smoke there
    const ports = pirateShip.gunPorts(CANNON_AT.side).sort((a, b) => Math.abs(a.z - CANNON_AT.z) - Math.abs(b.z - CANNON_AT.z))
    broadside = new Broadside(ports, CANNON_AT.side)
    pirateShip.rig.add(broadside.group)
    fireworks.battery = {
      n: 1 + broadside.count,
      at: (i) => {
        if (i === 0) cannon.mouth(_cnG); else broadside.mouth(i - 1, _cnG)
        shipSky.updateWorldMatrix(true, false)
        shipSky.worldToLocal(_cnG)
        return [_cnG.x, _cnG.y, _cnG.z]
      },
    }
    fireworks.onGun = (i) => {
      if (i === 0) cannon.again(reducedMotion); else broadside.fire(i - 1, reducedMotion)
      sfx.showCue('gun')
    }
    cannon.onFuse = () => {
      // the roll is made as the fuse is lit, so the camera knows how far to draw back
      const now = performance.now() / 1000
      _cnShot = luck.next(now)
      if (_cnForce) { const tier = TIER_OF(_cnForce); _cnShot = { ..._cnShot, show: _cnForce, tier }; _cnForce = null }
      if (_cnShot.show.tier === 3) _cnBusyUntil = now + T_SHELL + (_cnShot.show.secs ?? SHOT_AFTER)
      sfx.fuse(); lookAtTheSky(_cnShot.show)
    }
    cannon.onFire = (at, dir) => {
      shipSky.updateWorldMatrix(true, false)
      _cnP.copy(at); shipSky.worldToLocal(_cnP)
      _cnD.copy(dir).applyQuaternion(shipSky.getWorldQuaternion(_cnQ).invert()).normalize()
      const show = _cnShot?.show ?? SHOWS[0]
      cannon.stayUp(SHELL.fuse + (show.secs ?? 0))     // (a show that goes on may fire it again: it stays up for it)
      fireworks.launch(show.key, _cnP, _cnD, SHELL.speed, SHELL.fuse)
      _cnNamed = _cnShot
      sfx.cannon()
    }
    fireworks.onBurst = (show, x, y, z, part) => {
      sfx.burst(show.tail || '', part ? 0.55 : 1, !!show.big)
      burstLight.position.set(x, y, z)
      _burstColor.setRGB(...(show.flash || [1, 0.82, 0.6]))
      _burstGlow = part ? Math.max(_burstGlow, 0.7) : 1
      if (!part && _cnNamed) { nameTheShow(_cnNamed); _cnNamed = null }
    }
    fireworks.onCue = (name) => sfx.showCue(name)
    try { await renderer.compileAsync(cannon.group, camSystem.camera, scene) } catch { /* it compiles when first seen */ }
    const cannonPoi = addPoi({
      key: 'cannon', target: cannon.group, island: PIRATE_ISLAND, arrow: false,
      color: 0xF59E0B, iconKey: 'flame', title: 'The Cannon', sub: 'light the fuse', foundSub: 'once more',
      range: 1.9,
      measure: () => cannon.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position),
      open: () => { if (performance.now() / 1000 >= _cnBusyUntil) cannon.fire() },      // (it waits while a Legendary plays)
    })
    ringFor(cannonPoi, { parent: pirateShip.rig, at: (i, out) => out.copy(cannon.group.position) })       // it rocks with her
  }
  dolphins.onSplash = (at, big) => {
    // heard only from near enough to see it
    if (at.distanceTo(modelGroup.position) < 9) sfx.splash(big)
  }
  dolphins.read(pirateShip, (dir) => afloat.seaRadius(dir), openSea)
}
footing.block(() => cannon?.group, { w: 1.8, d: 1.5, x: 0.1, z: 0.02 })      // the carriage, the shot beside it and the coil of rope

const _hereDir = new THREE.Vector3()
const _shipRider = new THREE.Vector3(), _washDir = new THREE.Vector3(), _shipFoot = new THREE.Vector3(), _shipQ = new THREE.Quaternion()
// the water along her hull answers her rocking: a ring where she says, laid on the sea there
pirateShip.onWash = (at, size, life, strength) => {
  const r = afloat.seaRadius(_washDir.copy(at).normalize())
  if (r) ripples.spawn(_washDir.multiplyScalar(r), afloat.normal, size, life, strength)
}
function tickPirateShip(dt) {
  // with him on her deck she rocks like a boat with someone aboard
  const aboard = pirateShip.ready && activeIslandName === PIRATE_ISLAND && isGrounded && !onWater && !isTeleporting
  // the plank he stands on, in her own frame, before she moves
  if (aboard) { pirateShip.rig.updateWorldMatrix(true, false); pirateShip.rig.worldToLocal(_shipFoot.copy(modelGroup.position)) }
  pirateShip.update(dt, reducedMotion, aboard ? planetGroup.worldToLocal(_shipRider.copy(modelGroup.position)) : null)
  if (aboard && !reducedMotion) {
    // He rides her: that plank stays under his feet as she rocks, so the deck never slides beneath him.
    // (He stands still at the top of the world, so it is the planet that turns to bring the plank back.)
    pirateShip.rig.updateWorldMatrix(true, false)
    pirateShip.rig.localToWorld(_shipFoot)
    _washDir.setFromMatrixPosition(planetGroup.matrixWorld)
    _shipFoot.sub(_washDir).normalize()
    _shipRider.copy(modelGroup.position).sub(_washDir).normalize()
    planetGroup.quaternion.premultiply(_shipQ.setFromUnitVectors(_shipFoot, _shipRider))
    planetGroup.updateMatrixWorld(true)
  }
  cannon?.update(dt, reducedMotion)
  broadside?.update(dt)
  tickCannonView(dt)
  fireworks.update(dt, camSystem.camera, renderer.domElement.height)
  if (_burstGlow > 0.001) {
    _burstGlow *= Math.exp(-dt * 2.6)
    burstLight.color.copy(_burstColor)
    burstLight.intensity = 260 * _burstGlow
  } else if (burstLight.intensity) burstLight.intensity = 0
  // where he is, as a direction from the planet's middle: the dolphins only come when he is near enough to see them
  _hereDir.copy(modelGroup.position); planetGroup.worldToLocal(_hereDir).normalize()
  // and not while the cruise ship is passing her bow
  const liner = afloat.ship, passing = !!liner && liner.at.dot(_cnA.copy(pirateShip.centre).normalize()) > 0.7
  dolphins.update(dt, reducedMotion || passing, _hereDir)
}

// ── The bottle: one note adrift, now and then ───────────────────────────────
// Not every visit, and never in the same place twice. A little after the world opens the dice are
// thrown: one time in three a bottle bobs up somewhere on the open sea, out of his sight. If not, or
// once the note has been read, they are thrown again every few minutes. Walk up to it and F unrolls
// the note inside (data/bottleNotes.js): the next one this browser has not shown yet.
const BOTTLE_ODDS = 1 / 3
const BOTTLE_AGAIN = [240, 420]      // seconds from one throw of the dice to the next
const BOTTLE_ROOM = 1.7              // open water this far all round it
const BOTTLE_KEY = 'ew-bottle-v1'
let bottle = null, _bottleWait = 7, _bottleRing = 0
const _seaRay = new THREE.Raycaster()
_seaRay.firstHitOnly = true
_seaRay.layers.enableAll()
const _bDir = new THREE.Vector3(), _bP = new THREE.Vector3(), _bO = new THREE.Vector3(), _bC = new THREE.Vector3()
const _bT1 = new THREE.Vector3(), _bT2 = new THREE.Vector3(), _bHere = new THREE.Vector3(), _bQ = new THREE.Quaternion()

/** Is the sea the first thing under the sky along `dir` (the planet's own space), not counting the objects in `skip`? */
function seaFirst(dir, skip) {
  _bC.setFromMatrixPosition(planetGroup.matrixWorld)
  _bP.copy(dir).transformDirection(planetGroup.matrixWorld)
  _bO.copy(_bC).addScaledVector(_bP, 40)
  _seaRay.set(_bO, _bP.negate())
  _seaRay.far = 40
  let best = null
  for (const m of footing.walls) {
    let inside = false
    for (let o = m; o && skip && !inside; o = o.parent) inside = skip.includes(o)
    if (inside) continue
    const hit = _seaRay.intersectObject(m, false)[0]
    if (hit && (!best || hit.distance < best.distance)) best = hit
  }
  return !!best && footing.water.has(best.object)
}

/** Is the sea the first thing under the sky here, and all round here? `dir`: from the planet's centre, in its own space. */
function openSea(dir, room) {
  _bC.setFromMatrixPosition(planetGroup.matrixWorld)
  _bT1.crossVectors(dir, Math.abs(dir.y) > 0.9 ? _bT2.set(1, 0, 0) : _bT2.set(0, 1, 0)).normalize()
  _bT2.crossVectors(dir, _bT1)
  for (let k = -1; k < 8; k++) {
    _bP.copy(dir)
    if (k >= 0) {
      const a = k / 8 * Math.PI * 2
      _bP.addScaledVector(_bT1, Math.cos(a) * room / 11.5).addScaledVector(_bT2, Math.sin(a) * room / 11.5).normalize()
    }
    _bP.transformDirection(planetGroup.matrixWorld)
    _bO.copy(_bC).addScaledVector(_bP, 40)
    _seaRay.set(_bO, _bP.negate())
    _seaRay.far = 40
    let best = null
    for (const m of footing.walls) {
      const hit = _seaRay.intersectObject(m, false)[0]
      if (hit && (!best || hit.distance < best.distance)) best = hit
    }
    if (!best || !footing.water.has(best.object)) return false
  }
  return true
}

/** Built once, and its shaders made ready off to one side, so setting it adrift later costs nothing. */
function makeBottle() {
  if (bottle) return
  bottle = new Bottle()
  bottle.group.visible = true
  const add = () => {
    bottle.group.visible = false
    planetGroup.add(bottle.group)
    addPoi({
      key: 'bottle', target: bottle.group, island: null, anywhere: true, arrow: false,
      color: 0x8FD6BD, iconKey: 'pencil', title: 'Message in a bottle', sub: '', foundSub: '',
      range: 1.5,
      measure: () => bottle.out ? bottle.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity,
      open: readBottle,
    })
  }
  renderer.compileAsync(bottle.group, camSystem.camera, scene).then(add, add)
}

/**
 * Throw the dice, and perhaps set the bottle adrift.
 * @param {boolean} sure  no dice: there will be one (dev)
 * @param {boolean} near  a few steps from him, not out of sight (dev)
 */
function castBottle(sure = false, near = false) {
  if (!bottle?.group.parent || bottle.group.visible || !afloat.ready || !footing.ready) return false
  if (!sure && Math.random() >= BOTTLE_ODDS) return false
  planetGroup.updateMatrixWorld(true)
  _bHere.set(0, 1, 0).applyQuaternion(_bQ.copy(planetGroup.quaternion).invert())     // where he stands, in the planet's own space
  for (let i = 0; i < 80; i++) {
    _bDir.randomDirection()
    if (near) _bDir.multiplyScalar(0.3).add(_bHere).normalize()
    else if (_bDir.dot(_bHere) > 0.5) continue          // it is found, not handed over: never on his side of the planet
    if (!afloat.clearOfWays(_bDir, 2.8) || !openSea(_bDir, BOTTLE_ROOM)) continue
    const r = afloat.seaRadius(_bDir)
    if (r === null) continue
    bottle.place(_bP.copy(_bDir).multiplyScalar(r), afloat.normal)
    _bottleRing = 1
    return true
  }
  return false
}

function readBottle() {
  let seen = []
  try { seen = JSON.parse(localStorage.getItem(BOTTLE_KEY) || '{}').seen || [] } catch { /* no storage: any note will do */ }
  const all = BOTTLE_NOTES.map((_, i) => i)
  let left = all.filter(i => !seen.includes(i))
  if (!left.length) { seen = []; left = all }           // all read: round again
  const pick = left[Math.floor(Math.random() * left.length)]
  try { localStorage.setItem(BOTTLE_KEY, JSON.stringify({ seen: [...seen, pick] })) } catch { /* fine */ }
  sfx.uncork()
  bottleNote.show(BOTTLE_NOTES[pick])
}
// read, and gone: it slips under, and the dice wait their few minutes again
bottleNote.onClose = () => { bottle?.takeAway(); _bottleWait = BOTTLE_AGAIN[0] + Math.random() * (BOTTLE_AGAIN[1] - BOTTLE_AGAIN[0]) }

function tickBottle(dt) {
  if (bottle?.group.visible) {
    bottle.update(dt, reducedMotion)
    // the water round it stirs a little, which is how a bottle that small shows from a few steps off
    if (bottle.out && (_bottleRing -= dt) <= 0) {
      _bottleRing = 3.1
      ripples.spawn(bottle.group.position, _bP.set(0, 1, 0).applyQuaternion(bottle.group.quaternion), 1.15, 2.4, 0.5)
    }
    return
  }
  if ((_bottleWait -= dt) > 0 || isInputLocked() || isTeleporting || !_arrivalDone) return
  if (!bottle) { makeBottle(); _bottleWait = 3; return }
  _bottleWait = BOTTLE_AGAIN[0] + Math.random() * (BOTTLE_AGAIN[1] - BOTTLE_AGAIN[0])
  castBottle()
}

// ── Lucky: Eric's dog, waiting on Arctic ─────────────────────────────────────
// He sits in the snow, tail going. Walk up and he's on his feet; say hello (F
// when you're next to him) and he comes with you, for a while: after LUCKY_STAYS
// he runs home to his place, to be found again. (Kept for good, as it was at
// first, he could only ever be found once on one computer.) A reload inside
// that time has him beside you from the start.
const ARCTIC_ISLAND = 'arctic_island'
const LUCKY_KEY = 'ew-lucky-v1'
let lucky = null, luckyPoi = null, luckySpots = [], luckySpot = 0
let luckyRing = null, _luckyRingSet = false, _luckyInRing = false   // his dotted circle on the snow, like the Jukebox's
const LUCKY_RING = 1.5 * SIZE
// where he waits, from her, as the camera that talks to her sees it: sat at her side, between her and the snowman
const WAIT_RIGHT = -0.83 * SIZE, WAIT_BACK = -0.13 * SIZE
const LUCKY_STAYS = 10 * 60                   // seconds he keeps Eric company before he goes home
let luckyFriend = false, _luckyUntil = 0, _luckyHome = -1      // _luckyHome: seconds into his run home (-1: not going)
try {
  const kept = JSON.parse(localStorage.getItem(LUCKY_KEY) || '{}')      // (an older visit's { friend: true } has no time: long ago)
  _luckyUntil = kept.friend && kept.at ? kept.at + LUCKY_STAYS * 1000 : 0
  luckyFriend = Date.now() < _luckyUntil
} catch { /* no storage: he just waits again */ }
const saveLucky = () => {
  try { if (luckyFriend) localStorage.setItem(LUCKY_KEY, JSON.stringify({ friend: true, at: Date.now() })); else localStorage.removeItem(LUCKY_KEY) } catch { /* fine */ }
}
const _luckyV = new THREE.Vector3()

/**
 * Open ground on an island: spots a small prop can sit, spread around it.
 * Rays come down from above in a ring; a hit only counts if the surface faces
 * up, and anything standing well above the lowest hits (a roof, a treetop) is
 * dropped. planetGroup-local { position, normal }.
 */
function groundSpots(islandName, want = 6) {
  const meshes = islandMeshes[islandName]
  if (!meshes?.length) return []
  planetGroup.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const m of meshes) box.expandByObject(m)
  if (box.isEmpty()) return []
  const centre = box.getCenter(new THREE.Vector3())
  const size   = box.getSize(new THREE.Vector3())
  const reach  = Math.max(size.x, size.y, size.z) * 0.5
  const core   = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  const normal = centre.clone().sub(core).normalize()
  const t1 = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
  const t2 = new THREE.Vector3().crossVectors(normal, t1)
  const above = core.distanceTo(centre) + reach + 30
  const hits = []
  const RING = 24
  for (let k = 0; k < RING; k++) {
    const a = (k / RING) * Math.PI * 2, frac = [0.3, 0.46, 0.38][k % 3]
    const dir = centre.clone().addScaledVector(t1, Math.cos(a) * reach * frac).addScaledVector(t2, Math.sin(a) * reach * frac).sub(core).normalize()
    _dropRay.set(core.clone().addScaledVector(dir, above), dir.clone().negate())
    _dropRay.layers.enableAll()
    const hit = _dropRay.intersectObjects(meshes, true)[0]
    if (!hit || !hit.face) continue
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
    if (n.dot(dir) < 0.8) continue                                   // the side of something, not ground
    hits.push({ world: hit.point.clone(), r: hit.point.distanceTo(core) })
  }
  if (hits.length < 2) return []
  const low = hits.map(h => h.r).sort((x, y) => x - y)[Math.floor(hits.length * 0.25)]
  const ground = hits.filter(h => h.r < low + 0.5)
  const out = [], step = Math.max(1, Math.floor(ground.length / want))
  for (let i = 0; i < ground.length && out.length < want; i += step) {
    const local = planetGroup.worldToLocal(ground[i].world.clone())
    out.push({ position: local, normal: local.clone().normalize() })
  }
  return out
}

// ── Hui Sin: Arctic's guide, outside the igloo ───────────────────────────────
// She stands a step out from the igloo, on the side that faces the middle of
// the island, and turns to Eric when he's about.
let huiSin = null

/** E on Arctic: the camera comes round to her and the chat opens under her. False if her model hasn't loaded yet (the panel opens instead). */
let _stageHop = 0              // the arrow keys were pressed on her stage: fly on this way once the camera is home
/**
 * A first draw, ahead of time. Even with its shader built, the first time something is drawn the
 * graphics driver does a little more work (on Windows, one more version of the shader for the shape
 * of its data), and that showed as a dropped frame or two on the first E at Hui Sin. So: `setup`
 * makes the thing drawable as it will be, one pixel of the scene is drawn at the start of a normal
 * frame (which then paints over it), and whatever `setup` returns puts things back.
 */
const _drawAhead = []
function firstDrawAhead(setup) {
  return new Promise(resolve => _drawAhead.push(() => {
    let undo = null
    renderer.getViewport(_vp); renderer.getScissor(_sc)
    const scissorWas = renderer.getScissorTest()
    try {
      undo = setup()
      if (undo) {
        renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.setViewport(0, 0, 1, 1)
        renderer.render(scene, camSystem.camera)
      }
    } catch { /* it is drawn for the first time when it is first shown instead */ } finally {
      renderer.setViewport(_vp); renderer.setScissor(_sc); renderer.setScissorTest(scissorWas)
      try { undo?.() } catch { /* nothing to put back */ }
      resolve()
    }
  }))
}
/** Materials that fade (Eric, Lucky): their see-through shaders built, then drawn once, before the first fade. */
async function readyToFade(root, mats, shown) {
  await precompileFaded(renderer, root, camSystem.camera, scene, mats)
  await firstDrawAhead(() => {
    if (!shown() || mats.some(m => m.transparent)) return null          // mid-fade already: it has been drawn
    const culled = []
    root.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o) } })
    for (const m of mats) { m.transparent = true; m.needsUpdate = true }
    return () => {
      for (const m of mats) { m.transparent = false; m.needsUpdate = true }
      for (const o of culled) o.frustumCulled = true
    }
  })
}
function openHuiSinStage() {
  if (!huiSin?.ready) return false
  huiSinStage().open()
  syncOverlayInputGate()
  return true
}
function huiSinStage() {
  return hsStage ??= createHuiSinStage({
    huiSin, cam: camSystem,
    pxHeight: () => renderer.domElement.height,
    glass: liquidGlass,
    // it is her picture: Eric (and Lucky, if he's following) step out of it, and back once the camera has left
    onEric: (shown) => { charFadeTo = shown ? 1 : 0 },
    onHop: hopFromStage,
    onClosed: () => {
      syncOverlayInputGate()
      if (islandUIState === 'detail') islandUIState = 'near'
      const dir = _stageHop
      _stageHop = 0
      if (dir) { hopFrom(ARCTIC_ISLAND, dir); return }
      if (activeIslandName && islandUIState === 'near') ui.showPopup(ISLANDS[activeIslandName], activeIslandName)
    },
  })
}
/** Left and right on her stage: the camera goes home, then on to the island before or after. */
function hopFromStage(dir) {
  if (_stageHop || !hsStage?.isOpen()) return
  _stageHop = dir
  hsStage.close()
}
const _hsV = new THREE.Vector3()

/**
 * Where she stands: `turnDeg` round the igloo from the side facing the island's middle, `out` igloo-widths
 * from its centre. `faceDeg` is which way she faces, round from straight away from the igloo; the camera
 * that talks to her stands STAGE_SIDE (60 degrees) further round than that, so it is also what is behind her.
 */
function huiSinSpot(turnDeg = HUISIN_TURN, out = HUISIN_OUT, faceDeg = HUISIN_FACE) {
  const igloo = findInWorld(planetModel, 'arctic:igloo') || planetModel.getObjectByName('igloo')
  const meshes = islandMeshes[ARCTIC_ISLAND]
  if (!igloo || !meshes?.length) return null
  // all of it measured on the planet itself, so the answer is the same however the planet is turned
  planetGroup.updateMatrixWorld(true)
  const iBox = boxOnPlanet([igloo])
  const centre = iBox.getCenter(new THREE.Vector3())
  const up = centre.clone().normalize()
  // flat on the ground: from the igloo toward the middle of the island, then round by turnDeg
  const dir = boxOnPlanet(meshes).getCenter(new THREE.Vector3()).sub(centre)
  dir.addScaledVector(up, -dir.dot(up)).normalize().applyAxisAngle(up, turnDeg * Math.PI / 180)
  const size = iBox.getSize(new THREE.Vector3())
  const width = (size.x + size.y + size.z - Math.min(size.x, size.y, size.z)) / 2   // its two long sides, near enough
  const skip = new Set(); igloo.traverse(o => skip.add(o)); planetModel.getObjectByName('igloo001')?.traverse(o => skip.add(o))
  const spot = surfaceAt(ARCTIC_ISLAND, planetGroup.localToWorld(centre.clone().addScaledVector(dir, width * out)), skip)
  if (!spot) return null
  // +Y the ground's normal, +Z the way she faces
  const z = dir.clone().applyAxisAngle(up, faceDeg * Math.PI / 180)
  z.addScaledVector(spot.normal, -z.dot(spot.normal)).normalize()
  const x = new THREE.Vector3().crossVectors(spot.normal, z)
  spot.quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, spot.normal, z))
  spot.skip = skip
  return spot
}
// She stands in the yard in front of the igloo's door, chosen for what the camera that talks to her then
// has behind her: trees and the snowman to her left, the photo at her right shoulder, then the fishing
// chair and the igloo with its doorway. (Worked out on a map of the island round the igloo: the doorway
// is at about 43 on this scale, the chair at 76, the snowman out past the door, every tree toward the
// island's middle. `__ew.huisinPlace(turn, out, face)` tries another spot with the photo and Lucky.)
const HUISIN_TURN = 57, HUISIN_OUT = 0.993, HUISIN_FACE = -1

/** The box round some objects, measured on the planet (in planetGroup's own space), point by point. */
function boxOnPlanet(objects) {
  const box = new THREE.Box3(), m = new THREE.Matrix4(), v = new THREE.Vector3()
  const inv = new THREE.Matrix4().copy(planetGroup.matrixWorld).invert()
  for (const o of objects) o.traverse(c => {
    const pos = c.isMesh && c.geometry.attributes.position
    if (!pos) return
    c.updateWorldMatrix(true, false)
    m.multiplyMatrices(inv, c.matrixWorld)
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m))
  })
  return box
}
/** Stand something on the planet at a spot, whatever it is parented to at the moment. */
function standOnPlanet(obj, position, quaternion) {
  const parent = obj.parent
  planetGroup.attach(obj)
  obj.position.copy(position); obj.quaternion.copy(quaternion); obj.scale.setScalar(SIZE)
  if (parent && parent !== planetGroup) parent.attach(obj)
}
/** A place beside her as the camera that talks to her sees it: `right` of her on screen, `back` away from that camera. */
function besideHuiSin(hs, right, back) {
  const a = STAGE_SIDE
  return new THREE.Vector3(Math.cos(a) * right - Math.sin(a) * back, 0, -Math.sin(a) * right - Math.cos(a) * back).applyQuaternion(hs.quaternion).add(hs.position)
}

function setupHuiSin() {
  const spot = huiSinSpot()
  if (!spot) {
    if (import.meta.env.DEV) console.warn('[world] no igloo found on Arctic: Hui Sin skipped')
    return
  }
  huiSin = new HuiSin()
  huiSin.group.scale.setScalar(SIZE)
  huiSin.group.position.copy(spot.position)
  huiSin.group.quaternion.copy(spot.quaternion)
  planetGroup.add(huiSin.group)
  huiSin.load(gltfLoader, ASSET_BASE + 'huisin/huisin.glb').then(() => {
    // her stage is built and its shaders made ready ahead, so pressing E only has to move the camera
    whenQuiet(async () => {
      const st = huiSinStage()
      await precompileSliced(renderer, st.warmRoots, camSystem.camera, scene)
      await firstDrawAhead(() => st.isOpen() ? null : st.showForWarm())
    }).catch(() => {})
  }).catch((e) => {
    if (import.meta.env.DEV) console.warn('[world] Hui Sin did not load', e)
  })
  setupPhotoPost(spot)
}

// The photo of Eric and his friends on the glacier: framed, on an easel in the snow at her shoulder.
// It stands where the camera that talks to her sees it beside her (that camera is STAGE_SIDE round
// from straight out), a step nearer that camera than she is so its legs clear the igloo, and faces it.
let photoPost = null
const POST_RIGHT = 1.08 * SIZE, POST_BACK = -0.3 * SIZE          // from her, as that camera sees it
function setupPhotoPost(hs) {
  photoPost = new PhotoPost(PHOTO.print)
  planetGroup.add(photoPost.group)
  placePhotoPost(hs)
}
function placePhotoPost(hs) {
  const at = besideHuiSin(hs, POST_RIGHT, POST_BACK)
  const ground = surfaceAt(ARCTIC_ISLAND, planetGroup.localToWorld(at.clone()), hs.skip)
  standOnPlanet(photoPost.group, ground?.position ?? at,
    hs.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), STAGE_SIDE - 0.16)))
}

function setupLucky() {
  const dog = new Lucky()
  // he waits beside Hui Sin; failing that, on any open snow. (Found even when he is with Eric already: it is where he goes home to.)
  const hs = huiSinSpot()
  const beside = hs && surfaceAt(ARCTIC_ISLAND, planetGroup.localToWorld(besideHuiSin(hs, WAIT_RIGHT, WAIT_BACK)))
  luckySpots = beside ? [beside] : groundSpots(ARCTIC_ISLAND, 6)
  if (!luckySpots.length && !luckyFriend) {
    if (import.meta.env.DEV) console.warn('[world] no open snow found on Arctic: Lucky skipped')
    return
  }
  lucky = dog
  lucky.onPaws = luckyPaws
  // once he follows: stand still, he sits, and F gives him a pat (it never takes the key from anything else in reach)
  luckyPatPoi = addPoi({
    key: 'pat', target: lucky.group, island: '__anywhere__', anywhere: true, arrow: false,
    color: 0xE0A565, iconKey: 'paw', title: 'Lucky', sub: 'give him a pat', foundSub: 'give him a pat',
    range: 100, measure: () => (canPat() ? 99 : Infinity), open: patLucky,
  })
  lightWithIsland(snowball.mesh, ARCTIC_ISLAND)
  if (luckyFriend) { lucky.setFriend(); scene.add(lucky.group) }
  else { planetGroup.add(lucky.group); placeLucky(0) }
  if (luckySpots.length) {
    // his circle: step in and he barks, F takes him with you (out of sight, and asking nothing, while he is with Eric)
    luckyRing = new GroundRing(LUCKY_RING)
    luckyRing.group.position.copy(luckySpots[0].position)
    luckyRing.group.quaternion.setFromUnitVectors(WORLD_UP, luckySpots[0].normal)
    luckyRing.group.visible = !luckyFriend
    planetGroup.add(luckyRing.group)
    luckyPoi = addPoi({
      key:      'lucky',
      target:   luckyRing.group,
      island:   luckyFriend ? '__nowhere__' : ARCTIC_ISLAND,
      color:    0xE0A565,
      iconKey:  'paw',
      title:    'Lucky',
      sub:      'take him with you',
      foundSub: 'take him with you',
      open:     helloLucky,
      arrow:    false,                 // a surprise: nothing points at him
      range:    LUCKY_RING,
      measure:  () => !lucky.ready || lucky.busy ? Infinity : lucky.group.getWorldPosition(_luckyV).distanceTo(modelGroup.position),
    })
  }
  // his model comes in on its own time: the world never waits for it
  lucky.load(gltfLoader, ASSET_BASE + 'lucky/lucky.glb').then(() => {
    whenQuiet(() => readyToFade(lucky.group, lucky.fadeMaterials, () => lucky.group.visible && !!lucky.group.parent)).catch(() => {})
  }).catch((e) => {
    if (import.meta.env.DEV) console.warn('[world] Lucky did not load', e)
  })
}

/** Put Lucky on waiting spot `i` (planetGroup space), whatever he's parented to by now. */
function placeLucky(i) {
  luckySpot = i
  const spot = luckySpots[i], parent = lucky.group.parent
  planetGroup.attach(lucky.group)
  lucky.group.position.copy(spot.position)
  lucky.group.quaternion.setFromUnitVectors(WORLD_UP, spot.normal)
  lucky.group.scale.setScalar(SIZE)
  if (parent && parent !== planetGroup) parent.attach(lucky.group)
  if (luckyRing) { luckyRing.group.position.copy(spot.position); luckyRing.group.quaternion.setFromUnitVectors(WORLD_UP, spot.normal) }
}

function helloLucky() {
  if (!lucky || !lucky.ready || luckyFriend || lucky.busy) return
  lucky.hello()
  sfx.bark()
  showDiscoverToast(`<span class="dt-row">${svgIcon('paw', 16)}<span><strong>You found Lucky!</strong> He's coming with you now.</span></span>`, 5200)
  if (luckyPoi) luckyPoi.island = '__nowhere__'        // no more prompt: he's not waiting any more
  setTimeout(befriendLucky, 1000)
}

function befriendLucky() {
  luckyFriend = true
  _luckyUntil = Date.now() + LUCKY_STAYS * 1000
  unlightFromIsland(lucky.group)       // he is Eric's now, not Arctic's
  saveLucky()
  // out of the planet, into the scene, without moving: he trots over to Eric's side from where he was
  lucky.group.getWorldPosition(_luckyV)
  scene.add(lucky.group)
  lucky.group.scale.setScalar(SIZE)
  lucky.group.quaternion.identity()
  lucky.group.position.copy(_luckyV)
  lucky.setFriend()
}

/*
 * Lucky the friend: beside Eric and a step behind, trotting when he walks, sitting when he's stood
 * a while. He never just blinks out:
 *   - Eric's jump: Lucky stays on his own ground and does a hop of his own, a beat later
 *   - About (Meadow, E): Eric floats up; Lucky stays on the grass, sits, turns to him and looks up
 *     (the camera's push-in takes him out of the bottom of the shot), then bounces when Eric's back
 *   - a warp: Eric stands still while the planet turns under him, so Lucky stays beside him, crouched
 *   - the Meadow close-ups: he fades out and back with Eric
 *   - the ground: he stands on the real ground under himself, and if his spot is in a rock or up a
 *     ledge he goes to Eric's other side (or tucks in behind him)
 */
let _luckySide = 1                 // 1 his right, -1 his left, 0 tucked in behind him
let _luckyWatching = false         // he's up for About
let _luckyWasGrounded = true, _luckyWasWarping = false
let _luckyY = null, _luckyCheckIn = 0
let _luckyPlaced = false          // his first frame in the world: straight to Eric's side, no run from where he was
const _luckyRay = new THREE.Raycaster()
_luckyRay.far = PLANET_RADIUS * 2
const _luckyFrom = new THREE.Vector3()
const LUCKY_RIGHT = 1.15 * SIZE, LUCKY_BACK = 0.6 * SIZE, LUCKY_TUCK = 0.95 * SIZE

/** The ground under (x, z) beside him, and whether Lucky can stand there (no rock on it, no ledge). */
function luckyGround(x, z) {
  _luckyFrom.set(x, PLANET_RADIUS * 2, z)
  _luckyRay.set(_luckyFrom, _rayDir)
  _luckyRay.layers.mask = surfaceRay.layers.mask
  const g = _luckyRay.intersectObject(planetModel, true)[0]
  if (!g) return { y: null, ok: false, snow: false }
  let ok = Math.abs(g.point.y - smoothSurfY) < 0.9                     // not up a wall or down a drop
  const snow = (meshToIsland.get(g.object) ?? getIslandAncestor(g.object)) === ARCTIC_ISLAND
  if (ok && terrainLayerActive) {
    _luckyRay.layers.mask = obstacleRay.layers.mask
    const o = _luckyRay.intersectObject(planetModel, true)[0]
    if (o && o.point.y > g.point.y + 0.25) ok = false                    // a rock, a tree, a prop
  }
  return { y: g.point.y, ok, snow }
}
/** Where side `s` puts it, from his position and facing. */
function luckySideSpot(s, ry, out) {
  const back = s === 0 ? LUCKY_TUCK : LUCKY_BACK
  return out.set(Math.cos(ry) * LUCKY_RIGHT * s - Math.sin(ry) * back, 0, -Math.sin(ry) * LUCKY_RIGHT * s - Math.cos(ry) * back).add(modelGroup.position)
}

/** Called from openIslandPanel when he launches into About. */
function luckyWatchHim() {
  if (!lucky || !luckyFriend) return
  _luckyWatching = true
  lucky.watch(true)
}

/*
 * Home time. He barks, turns for his place on Arctic and runs for it. If it is close he runs all the way and sits
 * down in his circle; if not (another island, the far side of this one) he is lost to sight a few strides off,
 * and is sat waiting there the next time Eric comes by. Only while Eric is on his feet with nothing open.
 */
const LUCKY_RUNS = 3.6 * SIZE
function luckyHomeTime() {
  return _luckyHome < 0 && Date.now() > _luckyUntil && luckySpots.length > 0 && !!lucky?.ready && lucky.group.visible
    && isGrounded && !isTeleporting && !presentationMode && !_luckyWatching && !_fetch && _fetchIn < 0 && !lucky.patting && !isInputLocked()
}
function tickLuckyHome(dt) {
  if (_luckyHome === 0) {
    sfx.bark()
    showDiscoverToast(`<span class="dt-row">${svgIcon('paw', 16)}<span><strong>Lucky has gone home.</strong> Find him on Arctic Island.</span></span>`, 4600)
  }
  _luckyHome += dt
  const at = lucky.group.position, home = planetGroup.localToWorld(_luckyV.copy(luckySpots[0].position))
  const left = home.distanceTo(at)
  let dx = home.x - at.x, dz = home.z - at.z
  const flat = Math.hypot(dx, dz)
  if (flat < 0.2) { dx = -Math.sin(modelGroup.rotation.y); dz = -Math.cos(modelGroup.rotation.y) } else { dx /= flat; dz /= flat }
  // a beat to turn and bark, then off
  const run = _luckyHome > 0.4 && !reducedMotion
  let d = Math.atan2(dx, dz) - lucky.group.rotation.y
  d = Math.atan2(Math.sin(d), Math.cos(d))
  lucky.group.rotation.y += d * (1 - Math.exp(-dt * 12))
  if (run) { const go = Math.min(LUCKY_RUNS * dt, flat); at.x += dx * go; at.z += dz * go }
  const g = luckyGround(at.x, at.z)
  if (g.y != null && Math.abs(g.y - (_luckyY ?? g.y)) < 1.5) _luckyY = _luckyY == null ? g.y : _luckyY + (g.y - _luckyY) * (1 - Math.exp(-dt * 14))
  if (_luckyY != null) at.y = _luckyY
  const near = left < 4                                   // near enough to run the whole way in sight
  const fade = near ? 1 : 1 - THREE.MathUtils.clamp((_luckyHome - 1) / 0.9, 0, 1)
  lucky.setFade(charFade * fade)
  lucky.group.visible = modelGroup.visible && charFade * fade > 0.02
  lucky.update(dt, { moving: run, fast: true, calm: reducedMotion })
  if (left < 0.35 || fade <= 0 || reducedMotion || _luckyHome > 3.2) luckyIsHome()
}
function luckyIsHome() {
  _luckyHome = -1
  luckyFriend = false
  saveLucky()
  const spot = luckySpots[0]
  planetGroup.attach(lucky.group)
  lucky.group.position.copy(spot.position)
  lucky.group.quaternion.setFromUnitVectors(WORLD_UP, spot.normal)
  lucky.group.scale.setScalar(SIZE)
  ;(luckyRing?.group.parent || planetGroup).attach(lucky.group)        // with the rest of the world, as he was before he was found
  lucky.group.traverse(o => { o.raycast = () => {} })
  luckySpot = 0
  lucky.setWaiting(); lucky.setFade(1); lucky.group.visible = true
  lightWithIsland(lucky.group, ARCTIC_ISLAND)
  if (luckyPoi) luckyPoi.island = ARCTIC_ISLAND
  _luckyPlaced = false; _luckyY = null; _luckyWasWarping = false
}

function tickLuckyFriend(dt, moving) {
  if (luckyHomeTime()) _luckyHome = 0
  if (_luckyHome >= 0) { tickLuckyHome(dt); return }
  const me = modelGroup.position
  // About is over once he's back on the ground: it looks ahead again and bounces
  if (_luckyWatching && !presentationMode && !presentationTurning && isGrounded && !aboutOverlay.isOpen()) {
    _luckyWatching = false
    lucky.watch(false)
    lucky.cheer()
  }
  if (_luckyWasGrounded && !isGrounded && !_luckyWatching && !presentationMode) lucky.leap()
  _luckyWasGrounded = isGrounded
  if (isTeleporting !== _luckyWasWarping) {
    _luckyWasWarping = isTeleporting
    lucky.brace(isTeleporting)
    if (!isTeleporting) lucky.land()
  }

  let groundY = smoothSurfY
  if (_luckyWatching) {
    // stays where it is, turned to him
    const g = luckyGround(lucky.group.position.x, lucky.group.position.z)
    if (g.y != null) groundY = g.y
    lucky.group.rotation.y = Math.atan2(me.x - lucky.group.position.x, me.z - lucky.group.position.z)
  } else if (tickLuckyTricks(dt, moving)) {
    // off finding a snowball, or sat in front of Eric with it: his own ground under him
    const g = luckyGround(lucky.group.position.x, lucky.group.position.z)
    if (g.y != null && Math.abs(g.y - smoothSurfY) < 1.5) groundY = g.y
  } else {
    const ry = modelGroup.rotation.y
    // a few times a second, check its spot is somewhere it can stand; if not, his other side, then behind
    if (!isTeleporting && (_luckyCheckIn -= dt) <= 0) {
      _luckyCheckIn = 0.2
      const here = luckySideSpot(_luckySide, ry, _luckyV)
      if (!luckyGround(here.x, here.z).ok) {
        for (const s of [-_luckySide || 1, 0, _luckySide || -1]) {
          const at = luckySideSpot(s, ry, _luckyV)
          if (luckyGround(at.x, at.z).ok) { _luckySide = s; break }
        }
      } else if (_luckySide === 0) {
        // tucked in behind: back out to a side once there's room
        for (const s of [1, -1]) { const at = luckySideSpot(s, ry, _luckyV); if (luckyGround(at.x, at.z).ok) { _luckySide = s; break } }
      }
    }
    luckySideSpot(_luckySide, ry, _luckyV)
    const k = _luckyPlaced ? 1 - Math.exp(-dt * (moving ? 5 : 8)) : 1
    _luckyPlaced = true
    lucky.group.position.x += (_luckyV.x - lucky.group.position.x) * k
    lucky.group.position.z += (_luckyV.z - lucky.group.position.z) * k
    lucky.group.rotation.y = ry
    // in a warp the ground races past underneath, so it rides at his level; otherwise its own ground
    if (!isTeleporting) {
      const g = luckyGround(lucky.group.position.x, lucky.group.position.z)
      if (g.y != null && Math.abs(g.y - smoothSurfY) < 1.5) groundY = g.y
    }
  }
  _luckyY = _luckyY == null || isTeleporting ? groundY : _luckyY + (groundY - _luckyY) * (1 - Math.exp(-dt * 14))
  lucky.group.position.y = _luckyY
  lucky.group.scale.setScalar(modelGroup.scale.x * SIZE)
  lucky.setFade(charFade)
  lucky.group.visible = modelGroup.visible && charFade > 0.02
  lucky.update(dt, { moving: _trickRun || (moving && isGrounded && !_luckyWatching), fast: _trickRun || controls.keys.has('shift'), calm: reducedMotion })
}

/*
 * Lucky's tricks. Stand still and he sits; then F gives him a pat: he sits up on his haunches, paws
 * paddling, and hearts come off him. Now and then, where there is snow to dig in, a pat sends him off
 * to find a snowball: he runs a few steps, digs, trots back with it in his mouth and puts it down at
 * Eric's feet, where it lies until it melts. He only plays while Eric waits for him: a step away and
 * the game is off. (Reduced motion: the pat and one heart, no running about.)
 */
const PAT_REST = 4.5                          // seconds before he can be patted again
const FETCH = { reach: [2.6, 2.0], speed: 3.3, dig: 1.3, front: 0.62, chance: 0.34 }
const snowball = new Snowball(0.085 * SIZE)
const puffs = new Puffs()
scene.add(puffs.group)
let luckyPatPoi = null
let _patWait = 0, _fetchIn = -1, _fetch = null, _luckyStay = false, _trickRun = false, _snowballSeen = false
const _trickV = new THREE.Vector3(), _trickW = new THREE.Vector3(), _trickN = new THREE.Vector3(), _trickQ = new THREE.Quaternion()
const turnToward = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k)

function canPat() {
  return luckyFriend && !!lucky?.ready && lucky.sitting && !lucky.patting && !_fetch && _fetchIn < 0 && _patWait <= 0
    && isGrounded && !isTeleporting && !presentationMode && !_luckyWatching && lucky.group.visible
}
function patLucky() {
  if (!canPat()) return
  _patWait = PAT_REST
  lucky.pat()
  sfx.yip()
  puffs.hearts(lucky.nose(_trickV).add(_trickW.set(0, 0.2 * lucky.group.scale.x, 0)), reducedMotion)
  // the first pat on snow always sends him for a snowball, so it is found; after that, about one in three
  if (!reducedMotion && activeIslandName === ARCTIC_ISLAND && !onWater && (!_snowballSeen || Math.random() < FETCH.chance)) _fetchIn = 1.4
}
/** Somewhere a few steps off with snow to dig in and a clear run to it, or null. */
function digSpot() {
  const me = modelGroup.position, ry = modelGroup.rotation.y
  const turns = [0.9, -0.9, 1.7, -1.7, 0.2, 2.6, -2.6].sort(() => Math.random() - 0.5)
  for (const far of FETCH.reach) for (const turn of turns) {
    const a = ry + turn, x = me.x + Math.sin(a) * far, z = me.z + Math.cos(a) * far
    const there = luckyGround(x, z), half = luckyGround((x + lucky.group.position.x) / 2, (z + lucky.group.position.z) / 2)
    if (there.ok && there.snow && half.ok && half.snow) return new THREE.Vector3(x, 0, z)
  }
  return null
}
function endFetch() {
  if (!_fetch) return
  lucky.dig(false); lucky.bow(false)
  if (snowball.carried) letGoOfSnowball()
  _fetch = null
}
/** The snowball leaves his mouth for the snow under it, and rolls a little toward Eric. */
function letGoOfSnowball() {
  const nose = lucky.nose(_trickV), g = luckyGround(nose.x, nose.z)
  _trickW.set(nose.x, g.y ?? lucky.group.position.y, nose.z)
  planetGroup.worldToLocal(_trickW)
  _trickQ.copy(planetGroup.quaternion).invert()
  _trickN.copy(WORLD_UP).applyQuaternion(_trickQ)
  const toHim = new THREE.Vector3(modelGroup.position.x - nose.x, 0, modelGroup.position.z - nose.z)
  if (toHim.lengthSq() < 1e-6) toHim.set(0, 0, 1)
  snowball.drop(planetGroup, _trickW, _trickN, toHim.normalize().applyQuaternion(_trickQ))
  sfx.plop()
}
/** True while he is off on a trick, or sat where it ended: tickLuckyFriend then leaves his place alone. */
function tickLuckyTricks(dt, moving) {
  _trickRun = false
  _patWait -= dt
  const g = lucky.group, me = modelGroup.position
  const still = !moving && isGrounded && !isTeleporting && !presentationMode
  if (_fetchIn >= 0 && (_fetchIn -= dt) < 0) {
    const to = still && activeIslandName === ARCTIC_ISLAND && digSpot()
    if (to) { _fetch = { phase: 'out', t: 0, to, spray: 0 }; snowball.clear(); _luckyStay = false }
  }
  if (!_fetch) {
    if (!_luckyStay) return false
    // sat in front of him with the snowball between them, until he walks on
    if (!still) { _luckyStay = false; return false }
    g.rotation.y = turnToward(g.rotation.y, Math.atan2(me.x - g.position.x, me.z - g.position.z), dt * 10)
    return true
  }
  if (!still) { endFetch(); return false }
  const f = _fetch
  f.t += dt
  // one step toward a place; true once he is there
  const go = (x, z, speed) => {
    const dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz)
    if (d < 0.07) return true
    const step = Math.min(d, speed * dt)
    g.position.x += dx / d * step; g.position.z += dz / d * step
    g.rotation.y = turnToward(g.rotation.y, Math.atan2(dx, dz), dt * 14)
    _trickRun = true
    return false
  }
  if (f.phase === 'out') {
    if (go(f.to.x, f.to.z, FETCH.speed)) { f.phase = 'dig'; f.t = 0; lucky.dig(true); sfx.dig() }
  } else if (f.phase === 'dig') {
    if ((f.spray -= dt) <= 0) {
      f.spray = 0.15
      puffs.snow(lucky.nose(_trickV), 3, _trickW.set(-Math.sin(g.rotation.y), 0, -Math.cos(g.rotation.y)))
    }
    if (f.t > FETCH.dig) { lucky.dig(false); snowball.hold(lucky.mouth); f.phase = 'back'; f.t = 0 }
  } else if (f.phase === 'back') {
    const ry = modelGroup.rotation.y
    if (f.t > 0.3 && go(me.x + Math.sin(ry) * FETCH.front, me.z + Math.cos(ry) * FETCH.front, FETCH.speed * 0.8)) { f.phase = 'drop'; f.t = 0; lucky.bow(true) }
  } else {
    g.rotation.y = turnToward(g.rotation.y, Math.atan2(me.x - g.position.x, me.z - g.position.z), dt * 12)
    if (f.t > 0.4 && snowball.carried) letGoOfSnowball()
    if (f.t > 0.75) { lucky.bow(false); lucky.cheer(); sfx.bark(); _fetch = null; _luckyStay = true; _snowballSeen = true }
  }
  return true
}

// ── Meadow, alive: the grass, the flowers, butterflies and fireflies (scene/MeadowLife.js) ────
let meadowLife = null, waypost = null
const _mlHim = new THREE.Vector3(), _mlDog = new THREE.Vector3()
// The signpost (scene/Waypost.js) stands a few steps from where he lands, to his right (MEADOW_AT).
function setupWaypost() {
  const at = groundAt(MEADOW_ISLAND, ...MEADOW_AT.signpost)?.clone()
  if (!at) return
  const ways = WALK_ORDER.filter(n => n !== MEADOW_ISLAND && islandDirs[n]).map(n => ({ name: n, title: ISLANDS[n].section, line: ISLANDS[n].name, colour: ISLANDS[n].color, dir: islandDirs[n] }))
  const here = ISLANDS[MEADOW_ISLAND]
  waypost = new Waypost(at, ways, { title: here.section, line: 'you are here', colour: here.color }, at.clone().add(new THREE.Vector3(-1.2, 0, 5)))
  planetGroup.add(waypost.group)
  const wayPoi = addPoi({
    key: 'waypost', target: waypost.frame, island: MEADOW_ISLAND, arrow: false,
    color: 0xE8C27A, iconKey: 'compass', title: 'The Signpost', sub: 'open the map', foundSub: 'open the map',
    range: 1.05,
    measure: () => waypost.frame.getWorldPosition(_jbPos).distanceTo(modelGroup.position),
    open: () => { if (!mapOverlay.isOpen()) mapOverlay.toggle() },
  })
  ringFor(wayPoi, { at: (i, out) => planetGroup.worldToLocal(waypost.frame.getWorldPosition(out)) })
}
footing.block(() => waypost?.frame, { r: 0.2 })

// ── The telescope ───────────────────────────────────────────────────────────
// F at it and the picture goes to the eyepiece: a whole sky to look round, with fourteen constellations in
// it (scene/StarGuide.js). The sky is built the first time he looks. E on an island's constellation
// steps back and warps there.
let starGuide = null
const _scView = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), fov: 34 }
const _scAt = new THREE.Vector3(), _scUp = new THREE.Vector3()      // its middle, on the planet
const _scEye = new THREE.Vector3(), _scLens = new THREE.Vector3(), _scA = new THREE.Vector3(), _scB = new THREE.Vector3()
let _scTube = false                                                 // its eyepiece and its big lens were found
function scopeView() {
  planetGroup.localToWorld(_scView.pos.copy(_scAt))
  _scUp.copy(_scView.pos).sub(planetGroup.getWorldPosition(_scView.look)).normalize()
  const cam = camSystem.camera
  if (_scTube) {
    // round behind the eyepiece, looking up the tube; then into it, until the eyepiece is all there is (StarGuide's `push`)
    const push = starGuide?.push ?? 0, eye = planetGroup.localToWorld(_scA.copy(_scEye)), along = planetGroup.localToWorld(_scB.copy(_scLens)).sub(eye).normalize()
    _scView.pos.copy(eye).addScaledVector(along, -THREE.MathUtils.lerp(1.3, 0.07, push)).addScaledVector(_scUp, 0.12 * (1 - push))
    _scView.look.copy(eye).addScaledVector(along, 0.5)
    _scView.up.copy(_scUp); _scView.fov = THREE.MathUtils.lerp(34, 22, push)
    return _scView
  }
  _scView.fov = 34
  _scView.up.copy(cam.up)
  // from the eyepiece, up the tube: the way the camera was already looking, tipped to the sky
  _scView.look.copy(_scView.pos).addScaledVector(_scUp, 6).addScaledVector(cam.getWorldDirection(_jbPos), 4)
  _scView.pos.addScaledVector(_scUp, 0.35)
  return _scView
}
/** The sky is made, and then its shaders built, in two quiet moments after he has landed: the first look then opens at once. */
function makeStarGuide() {
  if (!_scopeRoot) return
  starGuide ??= new StarGuide({
    islands: ISLANDS, here: MEADOW_ISLAND, sfx, calm: () => reducedMotion,
    eyeAt: () => {
      if (!_scTube) return null
      planetGroup.localToWorld(_scA.copy(_scEye)).project(camSystem.camera)
      return _scA.z < 1 ? [0.5 + _scA.x / 2, 0.5 - _scA.y / 2] : null
    },
    onLeft: (warpTo) => {
      camSystem.clearShot(reducedMotion || warpTo ? 0.01 : 1.1)
      if (warpTo && warpTo !== activeIslandName) startTeleport(warpTo)
    },
  })
}
function warmStarGuide() { makeStarGuide(); starGuide?.warm(renderer) }
function openStarGuide() {
  if (!_scopeRoot || starGuide?.isOpen()) return
  warmStarGuide()
  camSystem.setShot(scopeView, reducedMotion ? 0.01 : 0.62)
  starGuide.open()
}
function setupTelescope() {
  if (!_scopeRoot) return
  planetGroup.worldToLocal(new THREE.Box3().setFromObject(_scopeRoot).getCenter(_scAt))
  // its tube is the long thing at the top: the way it runs is the way its points are spread widest, the big lens is its
  // higher end and the eyepiece its lower one
  try {
    const up = _scAt.clone().normalize(), all = [], v = new THREE.Vector3()
    _scopeRoot.updateWorldMatrix(true, true)
    _scopeRoot.traverse(o => {
      if (!o.isMesh) return
      const p = o.geometry.attributes.position
      for (let i = 0; i < p.count; i++) all.push(planetGroup.worldToLocal(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)).clone())
    })
    const top = Math.max(...all.map(q => q.dot(up))), tube = all.filter(q => q.dot(up) > top - 0.32), mid = new THREE.Vector3()
    for (const q of tube) mid.add(q)
    mid.multiplyScalar(1 / tube.length)
    let along = new THREE.Vector3(0.61, 0.12, 0.6).normalize()
    for (let k = 0; k < 30; k++) { const n = new THREE.Vector3(); for (const q of tube) { v.copy(q).sub(mid); n.addScaledVector(v, v.dot(along)) } along = n.normalize() }
    if (along.dot(up) < 0) along.negate()
    const t = tube.map(q => v.copy(q).sub(mid).dot(along)), lo = Math.min(...t), hi = Math.max(...t)
    const end = (pick) => { const e = new THREE.Vector3(); let n = 0; tube.forEach((q, i) => { if (pick(t[i])) { e.add(q); n++ } }); return e.multiplyScalar(1 / n) }
    _scEye.copy(end(x => x < lo + 0.05)); _scLens.copy(end(x => x > hi - 0.05))
    _scTube = hi - lo > 0.5 && hi - lo < 3
  } catch (err) { console.warn('[meadow] the telescope has no tube to look down:', err) }
  const scopePoi = addPoi({
    key: 'scope', target: _scopeRoot, island: MEADOW_ISLAND, arrow: false,
    color: 0xB9C8FF, iconKey: 'telescope', title: 'The Telescope', sub: 'look at the sky', foundSub: 'look again',
    range: 1.3,
    measure: () => planetGroup.localToWorld(_jbPos.copy(_scAt)).distanceTo(modelGroup.position),
    open: openStarGuide,
  })
  ringFor(scopePoi, { at: (i, out) => out.copy(_scAt) })
}
// ── The Typing Desk ──────────────────────────────────────────────────────────
// A desk on the meadow with a monitor, a mouse and Eric's own keyboard (scene/Desk.js). F at it and the camera
// comes in over the keys: the words to type are on the monitor (ui/TypingDesk.js lays them over its screen),
// every key he presses goes down on the board, and after 10 seconds his speed can go on the board.
const DESK_ZONE = 1.25                        // how near F works
const DESK_SIZE = 1.1                         // built life-size; a touch larger beside him, as the world's other things are
let desk = null, deskActive = false           // deskActive: from F until the camera has glided back out
const typingDesk = new TypingDesk()
const _dkShot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), fov: 30 }
const _dkPx = [[0, 0], [0, 0], [0, 0], [0, 0]], _dkS = new THREE.Vector3(), _dkAt = new THREE.Vector3()
function setupDesk() {
  const at = groundAt(MEADOW_ISLAND, ...MEADOW_AT.desk)?.clone(), toward = groundAt(MEADOW_ISLAND, ...MEADOW_AT.land)?.clone()
  if (!at || !toward) return
  desk = new Desk()
  standing(at, toward).decompose(desk.group.position, desk.group.quaternion, _dkS)
  desk.group.scale.setScalar(DESK_SIZE)
  _dkAt.copy(at)
  planetGroup.add(desk.group)
  // every foot on the grass: the meadow is never quite level
  desk.group.remove(desk.body)                 // (so the rays that find the ground do not find the desk)
  settle(desk.body, [...desk.feet, [desk.chairAt.x, desk.chairAt.z]], groundUnder(desk.group))
  desk.group.add(desk.body)
  lightWithIsland(desk.group, MEADOW_ISLAND)
  const deskPoi = addPoi({
    key: 'desk', target: desk.frame, island: MEADOW_ISLAND, arrow: false,
    color: 0x8FBDEA, iconKey: 'keyboard', title: 'The Typing Desk', sub: 'how fast do you type', foundSub: 'go again',
    range: DESK_ZONE,
    measure: () => desk.frame.getWorldPosition(_jbPos).distanceTo(modelGroup.position),
    open: openDesk,
  })
  ringFor(deskPoi, { at: (i, out) => out.copy(_dkAt) })
}
// ── The tree and its swing (scene/SwingTree.js, islands/swing.js) ──────────────────────────────
let swingTree = null, swinging = null
const _swHole = new THREE.Vector4()
const _swHim = new THREE.Vector3(), _swCam = new THREE.Vector3(), _swMid = new THREE.Vector3(), _swAt = new THREE.Vector3()
function setupSwing() {
  const at = groundAt(MEADOW_ISLAND, ...MEADOW_AT.swing)?.clone(), faces = groundAt(MEADOW_ISLAND, ...MEADOW_AT.swingFaces)?.clone()
  if (!at || !faces) return
  const ground = (p) => surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(p.clone()))?.position ?? null
  swingTree = new SwingTree({ planet: planetGroup, ground, at, faces })
  planetGroup.add(swingTree.group)
  lightWithIsland(swingTree.group, MEADOW_ISLAND)
  _swAt.copy(at)
  swinging = new Swinging({ tree: swingTree, anim: animCtrl, cam: camSystem, calm: () => reducedMotion, ...WALKED })
  const swingPoi = addPoi({
    key: 'swing', target: swingTree.frame, island: MEADOW_ISLAND, arrow: false,
    color: 0xA8D672, iconKey: 'leaf', title: 'The Swing', sub: 'sit a while', foundSub: 'sit a while',
    range: 1.1,
    measure: () => animCtrl.canSit && isGrounded ? swingTree.frame.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity,
    open: () => swinging.sit(),
  })
  ringFor(swingPoi, { offer: () => !swinging?.on, at: (i, out) => out.copy(_swAt) })
}
footing.block(() => swingTree?.trunk, { r: 0.4 })

// ── Meadow's two games, which play by themselves (scene/Hoop.js, scene/Rally.js). He walks through both. ──
let hoop = null, rally = null
const _gmAt = new THREE.Vector3()
function setupCourts() {
  const ground = (p) => surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(p.clone()))?.position ?? null
  const place = (uv) => groundAt(MEADOW_ISLAND, ...uv)?.clone()
  const stand = (thing) => {
    planetGroup.add(thing.group)
    lightWithIsland(thing.group, MEADOW_ISLAND)
    meshToIsland.set(thing.court, MEADOW_ISLAND); footing.ground(thing.court)        // its court is ground: he walks on the paint, not through it
    return thing
  }
  const a = place(MEADOW_AT.hoop), b = place(MEADOW_AT.hoopFaces), c = place(MEADOW_AT.court), d = place(MEADOW_AT.courtAlong)
  if (a && b) try { hoop = stand(new Hoop({ planet: planetGroup, ground, at: a, faces: b })) } catch (err) { console.warn('[meadow] no hoop:', err) }
  if (c && d) try { rally = stand(new Rally({ planet: planetGroup, ground, at: c, along: d })) } catch (err) { console.warn('[meadow] no badminton:', err) }
}
/** How loud a game is from where he stands: full within a few paces, nothing far off. */
const _gameLevel = (thing) => THREE.MathUtils.clamp(1.25 - thing.frame.getWorldPosition(_gmAt).distanceTo(modelGroup.position) / 6.5, 0, 1)
function tickCourts(dt, here) {
  const on = here && sceneStarted && !isTeleporting                                 // nothing plays before the game begins, nor with nobody on the island
  if (hoop) {
    hoop.update(dt, { on, calm: reducedMotion })
    if (hoop.events.length) {
      const level = _gameLevel(hoop)
      for (const e of hoop.events) e === 'bounce' ? sfx.ball(level) : e === 'swish' ? sfx.swish(level) : e === 'rim' ? sfx.rim(level) : sfx.slam(level)
      hoop.events.length = 0
    }
  }
  if (rally) {
    rally.update(dt, { on, calm: reducedMotion })
    if (rally.events.length) {
      const level = _gameLevel(rally)
      for (const [, hard] of rally.events) sfx.shuttle(level, hard)
      rally.events.length = 0
    }
  }
}
function tickSwing(dt, here) {
  if (!swingTree) return
  swinging.update(dt, !here || isTeleporting || isAnyOverlayOpen() || ui.isPanelOpen() || presentationMode)
  // the crown thins when it comes between the camera and him
  let under = 0
  if (here && !swinging.on) {
    const f = swingTree.frame, c = swingTree.crown
    f.worldToLocal(_swHim.copy(modelGroup.position)); f.worldToLocal(_swCam.copy(camSystem.camera.position))
    _swHim.y += 0.9
    _swMid.copy(c.mid)
    // nearest point of the line from the camera to him to the crown's middle, the crown taken as a ball pressed flat
    const ax = _swCam.x - _swHim.x, ay = (_swCam.y - _swHim.y) * c.squash, az = _swCam.z - _swHim.z
    const mx = _swMid.x - _swHim.x, my = (_swMid.y - _swHim.y) * c.squash, mz = _swMid.z - _swHim.z
    const t = THREE.MathUtils.clamp((ax * mx + ay * my + az * mz) / (ax * ax + ay * ay + az * az || 1), 0, 1)
    under = 1 - THREE.MathUtils.smoothstep(Math.hypot(mx - ax * t, my - ay * t, mz - az * t), c.r * 0.8, c.r * 1.05)
  }
  if (under > 0 || swingTree.hole.look.y > 0) {                                     // where he is on the screen: the window in the leaves is over him
    const cam = camSystem.camera, at = _swHole.set(modelGroup.position.x, modelGroup.position.y + 0.8, modelGroup.position.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix)
    swingTree.hole.at.set(at.x / at.w, at.y / at.w, 1.7 * cam.projectionMatrix.elements[5] / at.w, at.w - 0.2)
    swingTree.hole.look.x = cam.aspect
  }
  swingTree.update(dt, { calm: reducedMotion, under })
}
footing.block(() => desk?.frame, { w: 1.44, d: 0.72 })
footing.block(() => desk?.frame, { r: 0.3, x: 0.16, z: 0.84 })                 // its chair
/**
 * The picture while he is at the desk. Typing: from the chair, the monitor above and the keyboard below. Reading
 * the result or the board: square on to the monitor, as near as fits. A phone types on its own keyboard and has
 * the words in a panel of the page, so it stands back and sees the whole desk.
 */
function deskShot() {
  const g = desk.body, aspect = camSystem.camera.aspect   // (the body: it leans a little with the ground, and the picture must sit square to it)
  const v = desk.view(typingDesk.phone ? 'whole' : typingDesk.view === 'test' ? 'keys' : 'read', aspect, _dkShot)
  g.updateWorldMatrix(true, false)
  g.localToWorld(v.pos); g.localToWorld(v.look)
  _dkShot.up.set(0, 1, 0).transformDirection(g.matrixWorld)
  return _dkShot
}
function openDesk() {
  if (!desk || deskActive) return
  deskActive = true
  syncOverlayInputGate()
  camSystem.setShot(deskShot, reducedMotion ? 0.01 : 0.9)
  charFadeTo = 0
  document.body.classList.add('closeup-open')
  setTimeout(() => {
    if (!deskActive) return
    desk.chair.visible = typingDesk.phone        // the camera sits where the chair's back is
    desk.setScreen(!typingDesk.phone)
    typingDesk.open()
  }, reducedMotion ? 0 : 620)
}
function exitDesk() {
  if (!deskActive) return
  typingDesk.close()
  desk.setScreen(false); desk.releaseAll()
  desk.chair.visible = true
  document.body.classList.remove('closeup-open')
  camSystem.clearShot(reducedMotion ? 0.01 : 0.7)
  charFadeTo = 1
  setTimeout(() => { deskActive = false; syncOverlayInputGate() }, reducedMotion ? 20 : 720)
}
typingDesk.onExit = exitDesk
typingDesk.onKey = (code, down) => desk?.press(code, down)
typingDesk.onTap = (code) => desk?.tap(code)
// the result is read close up, the words are typed from the chair: the camera glides between the two
typingDesk.onView = () => { if (deskActive && !typingDesk.phone) camSystem.setShot(deskShot, reducedMotion ? 0.01 : 0.55) }
function tickDesk(dt) {
  if (!desk) return
  desk.update(dt)
  if (!typingDesk.isOpen()) return
  typingDesk.tick(performance.now())
  // where the monitor's screen is in the picture this frame: the words are laid onto exactly that
  const cam = camSystem.camera, c = desk.screenCorners()
  let seen = true
  for (let i = 0; i < 4; i++) {
    _dkS.copy(c[i]).project(cam)
    if (_dkS.z > 1) seen = false
    _dkPx[i][0] = (_dkS.x + 1) / 2 * innerWidth; _dkPx[i][1] = (1 - _dkS.y) / 2 * innerHeight
  }
  typingDesk.place(seen ? _dkPx : null)
}
/** The desk's caps have a shader of their own: built in a quiet moment after he lands, not on the first key. */
function warmDesk() { if (desk) return renderer.compileAsync(desk.group, camSystem.camera, scene).catch(() => {}) }

// ── The buttons' sound: Akko Lavenders (typing/keySound.js) ───────────────────
// A press when anything is clicked or tapped, the same very quietly when the mouse comes to rest on it.
const PRESSABLE = 'button, a[href], [role="button"], [role="tab"], summary, select, input[type="checkbox"], input[type="radio"], input[type="range"]'
let _hovered = null
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return
  const b = e.target.closest?.(PRESSABLE)
  if (b === _hovered) return
  _hovered = b
  if (b && !b.disabled) uiHover()
}, { passive: true })
document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.(PRESSABLE); if (b && !b.disabled) { loadKeys('lavender'); uiPress() } }, { passive: true })
{ const tick = sfx.click.bind(sfx); sfx.click = () => { if (!uiPress()) tick() } }       // (the old tick stands in until the recordings have come)

function setupMeadowLife(model) {
  const ground = []
  islandObjects[MEADOW_ISLAND]?.traverse(o => { if (o.isMesh) ground.push(o) })
  if (!ground.length) return
  // what stands on the grass: short grass inside the two circles, none under the telescope's legs
  const clear = []
  if (doodleBoard) clear.push({ at: doodleBoard.group.position.clone(), r: BOARD_ZONE, low: 0.34 })
  if (jukeboxProp) clear.push({ at: jukeboxProp.group.position.clone(), r: JUKEBOX_ZONE, low: 0.34 })
  if (waypost) clear.push({ at: waypost.foot.clone(), r: 0.3 })
  if (desk) clear.push({ at: _dkAt.clone(), r: DESK_ZONE, low: 0.34 })
  if (swingTree) { clear.push({ at: planetGroup.worldToLocal(swingTree.trunk.getWorldPosition(new THREE.Vector3())), r: 0.55 }); clear.push({ at: _swAt.clone(), r: 1.1, low: 0.34 }) }
  for (const t of [hoop, rally]) if (t) for (const [x, z, r] of t.clearings) clear.push({ at: new THREE.Vector3(x, 0, z).applyMatrix4(t.inPlanet), r })
  if (_scopeRoot) {
    const at = planetGroup.worldToLocal(new THREE.Box3().setFromObject(_scopeRoot).getCenter(new THREE.Vector3()))
    clear.push({ at: surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(at.clone()), new Set(_scopeRoot.children.concat(_scopeRoot)))?.position ?? at, r: 0.5 })
  }
  // the garden path: stones from where he lands to each thing and down to the dock, beds along it, shrubs at its bends
  const G = ([u, v]) => groundAt(MEADOW_ISLAND, u, v)
  const ways = GARDEN_WAYS.map(w => w.map(G)).filter(w => w.every(Boolean)), hub = G(GARDEN_WAYS[0][0])
  if (hub && ways.length === GARDEN_WAYS.length) {
    const landAt = (dir) => surfaceAt(MEADOW_ISLAND, planetGroup.localToWorld(dir.clone().multiplyScalar(12)))?.position ?? null
    gardenPath = new GardenPath({ ways, hub, landAt, beds: GARDEN_BEDS, shrubs: GARDEN_SHRUBS.map(([u, v, size]) => ({ at: G([u, v]), size })).filter(s => s.at) })
    planetGroup.add(gardenPath.group)
    lightWithIsland(gardenPath.group, MEADOW_ISLAND)
    for (const s of gardenPath.stones) clear.push({ at: s.at, r: s.r })
    for (const s of gardenPath.shrubsAt) clear.push({ at: s.at, r: s.r })
  }
  meadowLife = new MeadowLife({ ground, planet: planetGroup, clear, beds: gardenPath?.plants, much: 0.4 + 0.6 * qualitySettings.particleScale })
  planetGroup.add(meadowLife.group)
}
// The garden path, in paces east and north of the island's middle (groundAt). The first ways start where he
// lands; the others branch off one of those.
const GARDEN_WAYS = [
  [[0.3, -0.75], [-0.8, -1.7], [-2.1, -2.5], [-3.3, -3.6], [-4.35, -4.45]],        // down to the dock
  [[0.3, -0.75], [-0.7, -0.45], [-1.5, -0.1], [-2.3, 0.15]],                       // to the Jukebox's circle
  [[0.3, -0.75], [0.2, 0.2], [-0.05, 1.0], [-0.1, 1.45]],                          // north, to the tree
  [[-0.1, 1.45], [0.75, 2.15], [1.4, 2.85], [1.95, 3.25]],                         // from the tree to the Doodle Wall
  [[-0.1, 1.45], [-1.2, 1.5], [-2.0, 2.0], [-2.4, 2.75], [-2.55, 3.25]],           // from the tree to the hoop
  [[0.3, -0.75], [1.1, -0.35], [1.7, 0.2], [2.15, 0.5]],                           // to the telescope
  [[0.3, -0.75], [1.3, -0.72], [2.2, -1.05], [2.95, -1.5]],                        // past the signpost to the Typing Desk
  [[0.3, -0.75], [0.5, -1.45], [0.58, -2.05], [0.5, -2.6]],                        // south, to the court
]
const GARDEN_BEDS = [                                                              // kind: 0 daisies, 1 tulips, 2 lavender
  { way: 0, from: 0.2, to: 0.45, kind: 1, tints: ['#f2514a', '#ffd23e'] },
  { way: 0, from: 0.58, to: 0.88, kind: 2, tints: ['#8f7af2', '#c080ee'] },
  { way: 2, from: 0.45, to: 0.85, kind: 1, tints: ['#ff8a3c', '#e964a4'] },
  { way: 3, from: 0.3, to: 0.8, kind: 0, tints: ['#ffffff', '#ffd6e8'] },
  { way: 6, from: 0.5, to: 0.9, kind: 2, tints: ['#8f7af2', '#c080ee'] },
  { way: 7, from: 0.4, to: 0.85, kind: 0, tints: ['#ffffff', '#fff1a6'] },
]
const GARDEN_SHRUBS = [[2.4, -0.3, 0.5], [-1.3, -1.2, 0.42], [-2.95, -2.55, 0.5], [-3.5, -4.4, 0.46], [-4.75, -3.85, 0.4], [0.95, 0.8, 0.42], [-0.5, 0.4, 0.36]]
let gardenPath = null
for (let i = 0; i < GARDEN_SHRUBS.length; i++) footing.block(() => gardenPath?.shrubPosts?.[i], { r: GARDEN_SHRUBS[i][2] * 0.4 })
function tickMeadow(dt) {
  const here = activeIslandName === MEADOW_ISLAND
  tickSwing(dt, here)
  tickCourts(dt, here)
  if (!meadowLife) return
  planetGroup.worldToLocal(_mlHim.copy(modelGroup.position))
  const dog = luckyFriend && lucky?.group.visible ? planetGroup.worldToLocal(_mlDog.copy(lucky.group.position)) : null
  meadowLife.update(dt, { here, him: _mlHim, dog, calm: reducedMotion, light: THREE.MathUtils.clamp(islandLevel(MEADOW_ISLAND), 0, 1), camera: camSystem.camera, height: renderer.domElement.height, begun: sceneStarted })
}

// ── A moment in the world, said once on screen (the summit, the eruption) ────────────────────
const momentEl = document.createElement('p')
momentEl.id = 'moment'
momentEl.setAttribute('role', 'status')
momentEl.innerHTML = '<i></i><b></b><span></span>'
document.body.appendChild(momentEl)
let _momentT = 0
function sayMoment(kicker, title, line, colour, seconds = 5.5) {
  momentEl.children[0].textContent = kicker; momentEl.children[1].textContent = title; momentEl.children[2].textContent = line
  momentEl.style.setProperty('--moment', colour)
  momentEl.classList.add('is-up'); _momentT = seconds
  document.body.classList.add('moment-up')            // the prompts step aside for it (overlay.css)
}
function tickMoment(dt) {
  if (_momentT <= 0) return
  _momentT -= dt
  if (_momentT <= 0 || ui.isPanelOpen() || isAnyOverlayOpen()) { _momentT = 0; momentEl.classList.remove('is-up'); document.body.classList.remove('moment-up') }
}

/**
 * A spot on an island's ground, given as paces from its middle: `u` to its east, `v` to its north (an
 * island at the bottom of the world takes -x for east and -z for north). Planet space, or null off its edge.
 */
function groundAt(name, u, v, onGround = true) {
  const d = islandDirs[name]
  if (!d) return null
  const ref = Math.abs(d.y) > 0.9 ? _isRef.set(0, 0, -1) : _isRef.set(0, 1, 0)
  const e = _isE.crossVectors(ref, d).normalize(), n = _isN.crossVectors(d, e)
  const a = Math.hypot(u, v) / 12, t = _isT.set(0, 0, 0).addScaledVector(e, u).addScaledVector(n, v)
  const dir = a < 1e-6 ? d.clone() : d.clone().multiplyScalar(Math.cos(a)).addScaledVector(t.normalize(), Math.sin(a))
  if (onGround === false) return dir.multiplyScalar(12)                    // just the place, at the sea's height: there may be no ground under it
  return surfaceAt(name, planetGroup.localToWorld(dir.multiplyScalar(12)))?.position ?? null
}
/** The other way round: a point of the planet (planet space) as paces east and north of an island's middle. */
function pacesAt(name, p) {
  const d = islandDirs[name]
  if (!d) return null
  const ref = Math.abs(d.y) > 0.9 ? _isRef.set(0, 0, -1) : _isRef.set(0, 1, 0)
  const e = _isE.crossVectors(ref, d).normalize(), n = _isN.crossVectors(d, e)
  const dir = _isT.copy(p).normalize(), a = Math.acos(THREE.MathUtils.clamp(dir.dot(d), -1, 1))
  if (a < 1e-6) return [0, 0]
  dir.addScaledVector(d, -dir.dot(d)).normalize()
  return [dir.dot(e) * a * 12, dir.dot(n) * a * 12]
}
/** The same spot as a direction from the planet's middle, whether or not the island reaches that far. */
function groundDir(name, u, v) {
  const d = islandDirs[name]
  if (!d) return null
  const ref = Math.abs(d.y) > 0.9 ? _isRef.set(0, 0, -1) : _isRef.set(0, 1, 0)
  const e = _isE.crossVectors(ref, d).normalize(), n = _isN.crossVectors(d, e)
  const a = Math.hypot(u, v) / 12, t = _isT.set(0, 0, 0).addScaledVector(e, u).addScaledVector(n, v)
  return a < 1e-6 ? d.clone() : d.clone().multiplyScalar(Math.cos(a)).addScaledVector(t.normalize(), Math.sin(a))
}
const _isRef = new THREE.Vector3(), _isE = new THREE.Vector3(), _isN = new THREE.Vector3(), _isT = new THREE.Vector3()

/**
 * Tall ground raised on an island in code (scene/Terrain.js): Mountain's peak, Lava's volcano. From then on it is
 * that island's ground: he walks on it (its steep faces are walls), groundAt finds it, and it wakes and sleeps
 * with the island.
 */
const builtGround = {}
function raiseGround(islandName, shape, name, { low = false } = {}) {
  const mesh = buildTerrain({
    shape, name, ...(low ? { sink: 0.06, sinkOver: 0.05 } : null),
    dirAt: (u, v) => groundDir(islandName, u, v),
    baseAt: (u, v) => groundAt(islandName, u, v)?.length() ?? null,
  })
  const own = islandMeshes[islandName]?.[0]?.material
  if (own) mesh.material.roughness = own.roughness
  planetGroup.add(mesh)
  lightWithIsland(mesh, islandName)
  ;(builtGround[islandName] ||= []).push(mesh)
  meshToIsland.set(mesh, islandName)
  footing.ground(mesh)
  if (!low) camSystem.blockers.push(mesh)       // the camera looks over it when it comes between
  return mesh
}
/** An island's own colour at a spot, as the world file paints it (before the game dims it for sleep). */
function groundColour(islandName, u, v, or) {
  const dir = groundDir(islandName, u, v)
  const m = dir && surfaceAt(islandName, planetGroup.localToWorld(dir.multiplyScalar(12)))?.object?.material
  return m && !m.map ? '#' + (m._origColor ?? m.color).getHexString() : or
}

// ── Mountain: a cairn for each project along the trail, and the flag at the top (scene/MountainTrail.js) ──
// The trail and the pole, in paces east and north of the island's middle (groundAt). The trail comes up from
// the shore that faces Arctic, the way he walks in, and winds to the pole on the highest ground. The first
// project's cairn is the last one before the top.
const MOUNTAIN_ISLAND = 'mountain_island'
const PEAK_AT = [1.3, 0.9]                      // the top of the mountain, where the pole stands
const TRAIL_FROM = [-7.5, 0.3]                  // the shore that faces Arctic, the way he walks in
const SUMMIT_KEY = 'ew-summit'
// Nothing he does to the world is kept for good (Eric, 25 Dec 2026: with the flag kept up for ever he could never
// raise it twice on one laptop). The flag flies this long and is then brought down, here and on the next visit.
const FLAG_FLIES = 3 * 60                     // seconds
const SUMMIT_WIDE = 1.4                        // the flat top's radius, in paces: room for the pole, the logbook and the wing (it was 1.0)
const POLE_RING = 1.0                         // its circle: the flat top is shared with the logbook and the wing
let _flagUntil = 0, _lowers = 0
let cairns = null, summit = null, cairnPoi = null, polePoi = null, peak = null
let _poleSays = ''
let _cairnWas = -1, _hauls = 0, _summitShotT = -1
const _mtHim = new THREE.Vector3(), _mtFlag = new THREE.Vector3()
function setupMountainTrail() {
  if (!islandDirs[MOUNTAIN_ISLAND]) return
  // the mountain itself: the island in the world file is a low plate, the peak is raised on it here
  const shape = mountainShape({ peak: PEAK_AT, from: TRAIL_FROM, ground: ALP_ROCK, top: SUMMIT_WIDE })
  // its ground first: the plate is one flat colour that has nothing to do with the rock standing on it (Eric,
  // 26 Dec 2026), so the peak's own rock is laid over its top, and its banks take that rock's colour
  const alp = alpShape({ reach: 9.6, inside: topOf(MOUNTAIN_ISLAND, 9.6), peak: PEAK_AT, radius: shape.radius, path: [...shape.lead, ...shape.trail.slice(0, 12)] })
  for (const m of islandMeshes[MOUNTAIN_ISLAND] || []) {
    const mat = m.material
    if (!mat._isFloor || !mat._origColor) continue
    const lit = mat._origColor.r > 0.01 ? mat.color.r / mat._origColor.r : 0.35
    mat._origColor.set(alp.bank); mat.color.copy(mat._origColor).multiplyScalar(lit)
  }
  raiseGround(MOUNTAIN_ISLAND, alp, 'mountain:field', { low: true })
  peak = { shape, mesh: raiseGround(MOUNTAIN_ISLAND, shape, 'mountain:peak'), line: [...shape.lead, ...shape.trail] }
  // the trail, as one line from the shore to the top; how far along it each point is
  const line = peak.line, far = [0]
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i].u - line[i - 1].u, line[i].v - line[i - 1].v))
  const along = (d) => { let i = 1; while (i < line.length - 1 && far[i] < d) i++; return i }
  // a cairn for each project, evenly up it: on the level they stand to alternate sides, on the ledge at its outer edge
  const spots = [], total = far[far.length - 1], N = PROJECTS.length
  PROJECTS.forEach((p, i) => {
    const d = total * (0.06 + 0.86 * (N > 1 ? 1 - i / (N - 1) : 1)), k = along(d), on = line[k], was = line[Math.max(0, k - 3)]
    let wx = on.u - was.u, wy = on.v - was.v; const l = Math.hypot(wx, wy) || 1; wx /= l; wy /= l
    let ox = -wy, oy = wx                                                    // to one side of the way he walks
    if (on.h > 0.05) { if (ox * (on.u - PEAK_AT[0]) + oy * (on.v - PEAK_AT[1]) < 0) { ox = -ox; oy = -oy } } else if (i % 2) { ox = -ox; oy = -oy }
    const at = groundAt(MOUNTAIN_ISLAND, on.u + ox * 0.52, on.v + oy * 0.52), face = groundAt(MOUNTAIN_ISLAND, on.u, on.v)
    if (at) spots.push({ at, face: face || undefined, colour: p.accent, project: i })
  })
  if (spots.length) {
    cairns = new Cairns(spots)
    cairns.projects = spots.map(s => s.project)
    planetGroup.add(cairns.group)
    lightWithIsland(cairns.group, MOUNTAIN_ISLAND)
    // (the cairns are knee-high stacks: walked through, like every small thing lying about)
    cairnPoi = addPoi({
      key: 'cairn', target: cairns.posts[0], island: MOUNTAIN_ISLAND, arrow: false,
      color: 0xFF8A65, iconKey: 'flag', title: PROJECTS[0].title, sub: 'open it in the Game Hub', foundSub: 'open it in the Game Hub',
      range: 1,
      measure: () => (cairns.near < 0 ? Infinity : cairns.at[cairns.near].distanceTo(_mtHim)),
      open: () => { if (cairns.near >= 0) { openProjectsAt(cairns.projects[cairns.near]); openIslandPanel() } },
    })
    // one circle for all thirteen: it is at whichever cairn he is coming up to
    ringFor(cairnPoi, { which: () => cairns.best ?? -1, offer: () => cairns.dist < RING_SEEN_FROM, at: (i, out) => out.copy(cairns.at[i]) })
  }
  const last = shape.trail[shape.trail.length - 1]
  const top = groundAt(MOUNTAIN_ISLAND, ...PEAK_AT), from = groundAt(MOUNTAIN_ISLAND, last.u, last.v)
  if (top) {
    let was = false
    try {
      const at = Number(localStorage.getItem(SUMMIT_KEY))               // when it went up (an older visit's plain "1": long ago)
      _flagUntil = at > 1 ? at + FLAG_FLIES * 1000 : 0
      was = Date.now() < _flagUntil
    } catch { /* private mode: it is raised again each visit */ }
    summit = new Summit(top, from || top.clone().add(new THREE.Vector3(1, 0, 0)), was)
    planetGroup.add(summit.group)
    lightWithIsland(summit.group, MOUNTAIN_ISLAND)
    footing.block(() => summit.frame, { r: 0.34 })
    // the flag goes up when he hauls it (F), not when he walks up; while it flies, F is a pull on the bell's rope
    polePoi = addPoi({
      key: 'flagpole', target: summit.frame, island: MOUNTAIN_ISLAND, arrow: false,
      color: 0xFFB59C, iconKey: 'flag', title: 'The Flagpole', sub: 'raise the flag', foundSub: 'raise the flag',
      range: POLE_RING,
      measure: () => (summit.state === 'rising' || summit.state === 'lowering' ? Infinity : summit.foot.distanceTo(_mtHim)),
      open: () => (summit.state === 'up' ? ringSummitBell() : raiseFlag()),
    })
    ringFor(polePoi, { radius: POLE_RING, at: (i, out) => out.copy(summit.foot) })
  }
}
function ringSummitBell() { if (summit && !summit.strikes.length) summit.ring(1) }
function raiseFlag() {
  if (!summit || summit.raised) return
  summit.raise(reducedMotion)
  _flagUntil = Date.now() + FLAG_FLIES * 1000
  try { localStorage.setItem(SUMMIT_KEY, String(Date.now())) } catch { /* it flies for this visit all the same */ }
  _hauls = 0
  if (reducedMotion) { sfx.fanfare(); sayMoment('Mountain Island', 'Summit reached', 'The Jalur Gemilang is up.', '#FFB59C') }
  else if (_cnShotT < 0) {
    summit.frame.updateMatrix(); summit.flagAt(_mtFlag)
    _cnSide.subVectors(camSystem.camera.position, modelGroup.position); _cnSide.y *= 0.25
    if (_cnSide.lengthSq() < 0.5) _cnSide.set(0, 0, 1)
    camSystem.setShot(summitView, 1.2)
    _summitShotT = 7.2
  }
}
/**
 * The paper is out of sight until the flag is up: left alone, its shader was built on that very frame and held
 * it a fifth of a second. Built here, after he has landed, because only then are all the world's lights in
 * (a shader built for fewer lights is built again).
 */
let warmHyperJump = () => {}
function warmSummit() {
  // (the wing in the air is hidden until he flies it: shown for this one build, off to the side of nothing)
  if (paraglider) { paraglider.rig.visible = true; renderer.compileAsync(paraglider.rig, camSystem.camera, scene).catch(() => {}).then(() => { if (!paraglider.flying) paraglider.rig.visible = false }) }
  if (summit) return renderer.compileAsync(summit.paper, camSystem.camera, scene).catch(() => {})
}
// While the flag goes up the camera draws back until he and the top of the pole are both in the picture.
function summitView() {
  const here = modelGroup.position
  planetGroup.localToWorld(_cnB.copy(_mtFlag))
  _cnAxis.subVectors(_cnB, here)
  const L = _cnAxis.length(), R = (L + 1.6 + HIS_ROOM) / 2
  _cnAxis.normalize()
  _cnView.look.copy(here).addScaledVector(_cnAxis, R - HIS_ROOM)
  _cnA.copy(_cnSide).addScaledVector(_cnAxis, -_cnSide.dot(_cnAxis))
  if (_cnA.lengthSq() < 1e-4) _cnA.set(0, 0, 1)
  _cnA.normalize()
  const cam = camSystem.camera, halfV = (_cnView.fov / 2) * Math.PI / 180
  const half = Math.min(halfV, Math.atan(Math.tan(halfV) * cam.aspect))
  _cnView.pos.copy(_cnView.look).addScaledVector(_cnA, R / Math.tan(half))
  return _cnView
}
function tickMountain(dt) {
  if (!cairns && !summit) return
  const here = activeIslandName === MOUNTAIN_ISLAND && !isTeleporting && sceneStarted
  planetGroup.worldToLocal(_mtHim.copy(modelGroup.position))
  const light = THREE.MathUtils.clamp(islandLevel(MOUNTAIN_ISLAND), 0, 1)
  tickMountainThings(dt, here, light)
  if (cairns) {
    cairns.update(dt, { him: here ? _mtHim : null, calm: reducedMotion, light, camera: camSystem.camera, height: renderer.domElement.height })
    if (cairns.near !== _cairnWas) {
      _cairnWas = cairns.near
      if (cairns.near >= 0) {
        const p = PROJECTS[cairns.projects[cairns.near]]
        cairnPoi.title = p.title; cairnPoi.color = p.accent
        if (_subPromptPoi === cairnPoi) _subPromptPoi = null
      }
    }
  }
  if (summit) {
    const free = here && !ui.isPanelOpen() && !isAnyOverlayOpen() && !presentationMode
    if (summit.state === 'rising' && free) { const n = Math.floor(summit.t / (3.4 / 7)); if (n >= _hauls) { _hauls = n + 1; sfx.haul(n) } }
    // its time is up: it comes down the pole (seen and heard only if he is up there), and F raises it again
    if (summit.state === 'up' && Date.now() > _flagUntil && _summitShotT < 0) {
      const seen = free && summit.foot.distanceTo(_mtHim) < 9
      summit.lower(reducedMotion || !seen); _lowers = 0
      try { localStorage.removeItem(SUMMIT_KEY) } catch { /* fine */ }
    }
    if (summit.state === 'lowering' && free) { const n = Math.floor(summit.t / (3 / 6)); if (n >= _lowers) { _lowers = n + 1; sfx.haul(2 - n % 3) } }
    // what F at the pole does, said on its prompt: haul the flag up, or ring the bell while it flies
    const says = summit.state === 'up' ? 'bell' : 'flag'
    if (says !== _poleSays && polePoi) {
      _poleSays = says
      polePoi.title = says === 'bell' ? 'The Summit Bell' : 'The Flagpole'; polePoi.sub = polePoi.foundSub = says === 'bell' ? 'ring it' : 'raise the flag'
      if (_subPromptPoi === polePoi) _subPromptPoi = null
    }
    if (summit.update(dt, reducedMotion) === 'top' && free) {      // warped away or dived in mid-haul: it is simply up when he is back
      sfx.fanfare(); sfx.confetti(); summit.pop(); summit.ring(3, 0.62)
      sayMoment('Mountain Island', 'Summit reached', 'The Jalur Gemilang is up.', '#FFB59C')
    }
    if (summit.rang.length) {
      const level = free ? THREE.MathUtils.clamp(1.3 - summit.foot.distanceTo(_mtHim) / 9, 0, 1) : 0
      for (const k of summit.rang) sfx.summitBell(level * k)
      summit.rang.length = 0
    }
    if (_summitShotT >= 0) {
      _summitShotT -= dt
      const ours = camSystem._shot?.getShot === summitView
      if (_summitShotT < 0 || !ours || !here) { _summitShotT = -1; if (ours) camSystem.clearShot(reducedMotion ? 0.01 : 1.4) }
    }
  }
}

// ── Mountain's other things (Eric, 30 Dec 2026): base camp where the trail leaves the shore ─────────────
// In paces east and north of the island's middle (groundAt). The camp is on the lobe south of the way in.
const MOUNTAIN_AT = {
  camp: [-7.2, -2.5], campFaces: [-7.2, 0.5],                // the tent's middle; its door looks at the trail
  // The summit's strings of flags: from the pole to a wand at the top's edge, and on over the trail (which goes
  // round under the top on that side) to a taller wand at the trail's outer edge, so he walks under them.
  // Each: which way from the pole (degrees, 0 is east), how far out the first wand is and how tall, then the second.
  strings: [[66, 1.4, 2.35, 3.75, 2.9], [26, 1.65, 2.45, 4.2, 2.9], [-14, 1.85, 2.35, 4.65, 2.9]],
  // the wing: how far from the pole and which way; how far he runs under it; where he comes down (paces), and how
  // far off the mountainside he flies (paces)
  wing: [2.05, 262], wingRing: 0.8, wingRuns: 1.4, lands: [-6.6, -0.4], glideOut: 2.2,
  book: [1.5, -45], bookRing: 0.78,                           // the logbook at the top: how far from the pole in his own size, and which way; its circle
  goat: [0.1, 0.27, 0.45, 0.62, 0.8], goatUp: 1.2,           // its crags: how far along the trail each is, and how far up the slope from the ledge (paces)             // the summit's strings of flags: which way from the pole (degrees, 0 is east), and how tall the wand at the rim
}
let baseCamp = null, prayerFlags = null, goat = null, summitBook = null, paraglider = null, gliding = null
let _feetY = 12                                    // how high the ground under him is, in the world (the frame loop keeps it)
// A pace is a step at the sea's height; up at the top the same turn of the planet is a longer way. So the summit's
// things are placed by how far they are from the pole in his own size, and which way (degrees, 0 is east, 90 north).
const SUMMIT_UP = 17.3 / 12
function atSummit(far, deg) { const r = far / SUMMIT_UP, a = deg * Math.PI / 180; return groundAt(MOUNTAIN_ISLAND, PEAK_AT[0] + r * Math.cos(a), PEAK_AT[1] + r * Math.sin(a))?.clone() ?? null }
function setupMountainThings() {
  if (!islandDirs[MOUNTAIN_ISLAND]) return
  const P = ([u, v]) => groundAt(MOUNTAIN_ISLAND, u, v)?.clone()
  const ground = (p) => surfaceAt(MOUNTAIN_ISLAND, planetGroup.localToWorld(p.clone()))?.position ?? null
  const cAt = P(MOUNTAIN_AT.camp), cFaces = P(MOUNTAIN_AT.campFaces)
  if (cAt && cFaces) {
    baseCamp = new BaseCamp({ planet: planetGroup, ground, at: cAt, faces: cFaces })
    planetGroup.add(baseCamp.group)
    for (const o of baseCamp.lit) lightWithIsland(o, MOUNTAIN_ISLAND)
    for (const [post, r] of baseCamp.posts) footing.block(() => post, { r })
  }
  // the flags: over the camp, and from the pole at the top out over the far side of the summit (the side he does
  // not come up on) to a bamboo wand at its edge and on over the trail below; the wind blows west to east
  const lines = [...(baseCamp ? baseCamp.flagLines() : [])], canes = []
  if (summit) {
    const tie = summit.tieAt()
    for (const [deg, near, tall, far, tall2] of MOUNTAIN_AT.strings) {
      const foot = atSummit(near, deg), post = atSummit(far, deg)
      if (!foot || !post) continue
      const top = foot.clone().addScaledVector(foot.clone().normalize(), tall), high = post.clone().addScaledVector(post.clone().normalize(), tall2)
      canes.push({ foot, top }, { foot: post, top: high })
      lines.push({ from: tie, to: top, sag: 0.16 }, { from: top, to: high, sag: 0.32 })
    }
  }
  // the goat: a crag above the ledge at each of a few places along the trail, and a last one just under the rim,
  // on the side he does not come up; between two crags it lands on the slope every pace and a half or so
  if (peak) {
    const T = peak.shape.trail, spot = (a, r) => P([PEAK_AT[0] + r * Math.cos(a), PEAK_AT[1] + r * Math.sin(a)])
    const stops = MOUNTAIN_AT.goat.map(f => T[Math.round(f * (T.length - 1))]).map(t => ({ a: t.a, r: Math.max(t.r - MOUNTAIN_AT.goatUp, SUMMIT_WIDE + 0.42) }))
    stops.push({ a: T[T.length - 1].a + 0.5, r: SUMMIT_WIDE + 0.42 })
    const perches = [], ways = []
    stops.forEach((st, i) => {
      const at = spot(st.a, st.r), outer = spot(st.a, st.r + 0.6)
      if (!at || !outer) return
      if (perches.length) {
        const was = stops[i - 1], hops = Math.max(1, Math.round(at.distanceTo(perches[perches.length - 1].at) / 1.9)), way = []
        for (let k = 1; k < hops; k++) { const g = spot(was.a + (st.a - was.a) * k / hops, was.r + (st.r - was.r) * k / hops); if (g) way.push(g) }
        ways.push(way)
      }
      perches.push({ at, out: outer.sub(at) })
    })
    if (perches.length > 1) {
      goat = new Goat({ perches, ways })
      planetGroup.add(goat.group)
      for (const o of goat.lit) lightWithIsland(o, MOUNTAIN_ISLAND)
    }
  }
  // the logbook: on the north of the flat top, its open pages toward the pole (F: sign it, read who has)
  const bAt = summit && atSummit(...MOUNTAIN_AT.book)
  if (bAt) {
    summitBook = new SummitBook(bAt, summit.foot)
    planetGroup.add(summitBook.group)
    for (const o of summitBook.lit) lightWithIsland(o, MOUNTAIN_ISLAND)
    for (const [post, r] of summitBook.posts) footing.block(() => post, { r })
    const bookPoi = addPoi({
      key: 'logbook', target: summitBook.frame, island: MOUNTAIN_ISLAND, arrow: false,
      color: 0xFFB59C, iconKey: 'flag', title: 'The Summit Logbook', sub: 'sign it', foundSub: 'sign it',
      range: MOUNTAIN_AT.bookRing,
      measure: () => summitBook.foot.distanceTo(_mtHim),
      open: () => { logbook.open(); syncOverlayInputGate() },
    })
    ringFor(bookPoi, { radius: MOUNTAIN_AT.bookRing, at: (i, out) => out.copy(summitBook.foot) })
    // a name in the book is a pull on the bell: one stroke, heard through the page
    logbook.onSigned = () => { summit?.ring(1); sfx.summitBell(0.6) }
    logbook.onClose = () => syncOverlayInputGate()
  }
  const mid = P([0, 0]), east = P([1.5, 0.5])
  // the paraglider: laid out on the south of the top, where the slope falls away clear of the trail. The way down
  // goes out from there and once round the peak the way the trail climbs (so the mountain is on his left), wide of
  // its foot, and comes in over the field to land by the way in, walking toward base camp.
  const [wFar, wDeg] = MOUNTAIN_AT.wing, wAt = summit && atSummit(wFar, wDeg), wOut = summit && atSummit(wFar + 2, wDeg), lands = P(MOUNTAIN_AT.lands)
  if (wAt && wOut && lands && mid && east) {
    paraglider = new Paraglider({ at: wAt, faces: wOut, wind: east.clone().sub(mid) })
    planetGroup.add(paraglider.group)
    scene.add(paraglider.rig)                              // the wing in the air is his, not the planet's: it goes where he goes
    for (const o of paraglider.lit) lightWithIsland(o, MOUNTAIN_ISLAND)
    const a0 = wDeg * Math.PI / 180, r0 = (wFar + MOUNTAIN_AT.wingRuns) / SUMMIT_UP
    const lx = MOUNTAIN_AT.lands[0] - PEAK_AT[0], ly = MOUNTAIN_AT.lands[1] - PEAK_AT[1], rL = Math.hypot(lx, ly)
    let a1 = Math.atan2(ly, lx); while (a1 < a0 + Math.PI) a1 += Math.PI * 2                  // on round, the way the trail goes
    const sm = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
    // How far out he is at each moment: as far as the mountainside is at the height he has come down to, and a
    // wing's width more, so the slope goes by close on his left all the way; straight out from the top first, and
    // out over the field at the end. (Much wider and he is over the sea for half of it.)
    const shape = peak.shape, sideAt = (h) => shape.radius - (shape.radius - shape.top) * Math.pow(THREE.MathUtils.clamp(h / shape.tall, 0, 1), 1 / 1.3)
    const at = (s) => {
      const h = (summit.foot.length() - 1.5 - lands.length()) * (1 - Math.pow(s, 1.6))           // about how high over the field he is (islands/glide.js)
      const beside = sideAt(h) + MOUNTAIN_AT.glideOut, out = 1 - Math.pow(1 - Math.min(1, s / 0.12), 2)
      const r = THREE.MathUtils.lerp(r0 + (beside - r0) * out, rL, sm(0.86, 1, s)), a = a0 + (a1 - a0) * s   // (out late: north-west of the peak is a bay, and over deep water he is on no island)
      return groundAt(MOUNTAIN_ISLAND, PEAK_AT[0] + r * Math.cos(a), PEAK_AT[1] + r * Math.sin(a), false)
    }
    gliding = new Gliding({
      glider: paraglider, anim: animCtrl, cam: camSystem, calm: () => reducedMotion, ...WALKED,
      feet: () => _feetY, heading: () => heading,
      route: { at, run: atSummit(wFar + MOUNTAIN_AT.wingRuns + 0.6, wDeg) ?? wOut, land: lands, landY: lands.length(), bank: -0.2 },
      say: (what) => {
        if (what === 'lift') sfx.canopy()
        else if (what === 'off') sfx.whoosh()
        else if (what === 'wind') sfx.glideWind()
        else if (what === 'land') sfx.land(MOUNTAIN_ISLAND)
        else if (what === 'done') sayMoment('Mountain Island', 'Flew down', 'The quick way to base camp.', '#FFB59C')
      },
    })
    const wingPoi = addPoi({
      key: 'paraglider', target: paraglider.frame, island: MOUNTAIN_ISLAND, arrow: false,
      color: 0xFFB59C, iconKey: 'flag', title: 'The Paraglider', sub: 'fly down', foundSub: 'fly down',
      range: MOUNTAIN_AT.wingRing,
      measure: () => (gliding.on ? Infinity : paraglider.foot.distanceTo(_mtHim)),
      open: () => { if (paraglider.foot.distanceTo(_mtHim) < MOUNTAIN_AT.wingRing * 2) gliding.launch() },   // (only from beside it)
    })
    ringFor(wingPoi, { radius: MOUNTAIN_AT.wingRing, offer: () => !gliding.on, at: (i, out) => out.copy(paraglider.foot) })
  }
  if (lines.length && mid && east) {
    prayerFlags = new PrayerFlags({ lines, wind: east.sub(mid), canes })
    planetGroup.add(prayerFlags.group)
    for (const o of prayerFlags.lit) lightWithIsland(o, MOUNTAIN_ISLAND)
  }
}
function tickMountainThings(dt, here, light) {
  const cam = camSystem.camera, height = renderer.domElement.height
  baseCamp?.update(dt, { on: here, calm: reducedMotion, light, camera: cam, height })
  prayerFlags?.update(dt, { on: here, calm: reducedMotion })
  summitBook?.update(dt, { on: here, calm: reducedMotion })
  paraglider?.update(dt, { on: here, calm: reducedMotion })
  // (in the air he may be over the sea for a moment, which is no island: the flight goes on)
  gliding?.update(dt, (!here && !gliding.on) || isTeleporting || isAnyOverlayOpen() || ui.isPanelOpen() || presentationMode || !sceneStarted)
  if (goat) {
    goat.update(dt, { on: here, calm: reducedMotion, him: here && !presentationMode ? _mtHim : null })
    if (goat.events.length) {
      const level = here ? THREE.MathUtils.clamp(1.3 - goat.pos.distanceTo(_mtHim) / 9, 0, 1) : 0
      for (const [what, k] of goat.events) { if (what === 'bleat') sfx.bleat(level * k); else if (what === 'clack') sfx.hoof(level * k) }
      goat.events.length = 0
    }
  }
}

// ── Lava, alive: the crater, its river, and a basalt column for each role (scene/LavaWorks.js) ──────────
// In paces east and north of the island's middle (groundAt). The crater stands on the high ground he comes to
// first from Meadow; the river leaves it southward, the way the ground falls, and goes over the island's edge;
// the columns go down the slope to the west, the newest role by the crater and the oldest by the shore.
const LAVA_ISLAND = 'lava_island'
const CRATER_AT = [2.6, 3.1]                    // the volcano's middle
const LAVA_RIVER = [[2.6, 0.4], [2.5, -0.3], [2.3, -1.0], [2.75, -2.0], [2.3, -3.4], [1.5, -4.6], [0.85, -5.7], [0.5, -6.75], [0.42, -7.14]]
const LAVA_MOUTH = [0.28, -8.25]                // the middle of the fan of rock it builds in the sea
const LAVA_CROSSINGS = [0.17, 0.46, 0.73]        // where slabs lie across it, as parts of its way over the ground
const BASALT_PATH = [[-1.6, 3.6], [-1.7, 2.3], [-2.4, 0.9], [-3.3, 1.6], [-4.4, 0.5], [-5.2, -0.7], [-5.9, -1.7]]
const ERUPTS_EVERY = [150, 240]                // seconds between eruptions while he is there
let lavaWorks = null, basaltPoi = null, volcano = null
let _basaltWas = -1, _eruptIn = 0, _rimSeen = false, _shake = 0, _shakeT = 0, _hissIn = 0
const _lvHim = new THREE.Vector3(), _lvP = new THREE.Vector3(), _lvQ = new THREE.Vector3(), _lvC = new THREE.Vector3(), _shakeOff = new THREE.Vector3()
/** Where an island's top is: 1 well inside it, 0 at its edge and on its steep banks. (Ground laid in code ends there.) */
function topOf(island, REACH, STEP = 0.3) {
  const n = Math.ceil(REACH * 2 / STEP)
  // how far out the ground is, on a net over the island: a knot is in if it and all round it are ground, with no bank between
  const r = new Float32Array((n + 1) * (n + 1)), ok = new Uint8Array((n + 1) * (n + 1)), K = (i, j) => j * (n + 1) + i
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) r[K(i, j)] = groundAt(island, -REACH + i * STEP, -REACH + j * STEP)?.length() ?? 0
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const here = r[K(i, j)]
    let good = here > 0
    for (let b = -1; b <= 1 && good; b++) for (let a = -1; a <= 1 && good; a++) { const q = r[K(i + a, j + b)]; if (!q || Math.abs(q - here) > 0.6) good = false }
    ok[K(i, j)] = good ? 1 : 0
  }
  return (u, v) => {
    const x = THREE.MathUtils.clamp((u + REACH) / STEP, 0, n - 1.001), y = THREE.MathUtils.clamp((v + REACH) / STEP, 0, n - 1.001), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
    return (ok[K(i, j)] * (1 - fx) + ok[K(i + 1, j)] * fx) * (1 - fy) + (ok[K(i, j + 1)] * (1 - fx) + ok[K(i + 1, j + 1)] * fx) * fy
  }
}
/** Lava's field of cooled rock: laid wherever the island's top is, ending short of its edge and its steep banks. */
function lavaField() {
  const REACH = 9.6
  const shape = fieldShape({ reach: REACH, inside: topOf(LAVA_ISLAND, REACH), hot: [CRATER_AT, ...LAVA_RIVER], ground: groundColour(LAVA_ISLAND, 0, 0, '#37474f') })
  raiseGround(LAVA_ISLAND, shape, 'lava:field', { low: true })
  return shape
}
function setupLava(model) {
  if (!islandDirs[LAVA_ISLAND]) return
  if (!groundAt(LAVA_ISLAND, ...CRATER_AT)) return
  // its ground: the island in the world file is a bare plate, so a field of cooled rock is laid over its top (not its banks)
  const field = lavaField()
  // the volcano itself, raised on that, its breach toward the river
  const crater = groundAt(LAVA_ISLAND, ...CRATER_AT)
  const cone = volcanoShape({ at: CRATER_AT, toward: LAVA_RIVER[0], ground: field.colour })
  volcano = { shape: cone, mesh: raiseGround(LAVA_ISLAND, cone, 'lava:volcano') }
  const river = LAVA_RIVER.map(([u, v]) => groundAt(LAVA_ISLAND, u, v)).filter(Boolean)
  if (river.length < 3) return
  // the way the rock runs from the pool, out through the breach and down the channel in the flank
  const fall = [], up = crater.clone().normalize()
  for (let d = cone.pool - 0.12; d < cone.radius - 0.05; d += 0.28) {
    const g = groundAt(LAVA_ISLAND, CRATER_AT[0] + Math.cos(cone.facing) * d, CRATER_AT[1] + Math.sin(cone.facing) * d)
    if (!g) continue
    const tall = g.length() - crater.length()
    fall.push(d < cone.mouth ? g.clone().multiplyScalar((crater.length() + cone.level) / g.length()) : g.addScaledVector(up, tall > 0.3 ? 0.13 : 0.06))
  }
  // the water's surface along a line from the planet's middle (the sea is not a ball: each point is looked up)
  const sea = findInWorld(model, 'planet:sea')
  planetGroup.updateMatrixWorld(true)
  const core = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  const seaAt = (dir) => {
    if (!sea) return null
    const w = dir.clone().transformDirection(planetGroup.matrixWorld)
    _dropRay.set(core.clone().addScaledVector(w, 60), w.clone().negate()); _dropRay.layers.enableAll()
    const hit = _dropRay.intersectObject(sea, true)[0]
    return hit ? planetGroup.worldToLocal(hit.point.clone()) : null
  }
  const off = groundDir(LAVA_ISLAND, ...LAVA_MOUTH)
  const mouth = (off && seaAt(off)) || river[river.length - 1].clone().multiplyScalar(0.97)
  const line = new THREE.CatmullRomCurve3(BASALT_PATH.map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal')
  const marks = []
  ROLES.forEach((r, i) => {
    const t = ROLES.length > 1 ? i / (ROLES.length - 1) : 0, on = line.getPointAt(t), way = line.getTangentAt(t), side = i % 2 ? 1 : -1
    const at = groundAt(LAVA_ISLAND, on.x - way.y * 0.7 * side, on.y + way.x * 0.7 * side), face = groundAt(LAVA_ISLAND, on.x, on.y)
    if (at && face) marks.push({ at, face, year: r.yr, tall: 0.78 + (ROLES.length - 1 - i) * 0.15, role: i })
  })
  const landAt = (dir) => surfaceAt(LAVA_ISLAND, planetGroup.localToWorld(dir.clone().multiplyScalar(12)))?.position ?? null
  lavaWorks = new LavaWorks({ crater, river, mouth, seaAt, landAt, crossings: LAVA_CROSSINGS, marks, volcano: { rise: cone.level, pool: cone.pool, fall } })
  lavaWorks.roles = marks.map(m => m.role)
  planetGroup.add(lavaWorks.group)
  for (const o of [lavaWorks.rim, lavaWorks.banks, lavaWorks.columns, lavaWorks.pillows]) if (o) lightWithIsland(o, LAVA_ISLAND)
  // what he cannot walk into: the columns, and the river but for its three crossings (the volcano is ground too steep to climb)
  for (const post of lavaWorks.posts) footing.block(() => post, { r: 0.42 })
  for (const dam of lavaWorks.dams) footing.block(() => dam, { r: 0.2 })
  footing.block(() => lavaWorks.fanPost, { r: lavaWorks.fanR * 0.9 })                 // the fan of new rock in the sea: too hot to stand on
  if (marks.length) {
    basaltPoi = addPoi({
      key: 'basalt', target: lavaWorks.posts[0], island: LAVA_ISLAND, arrow: false,
      color: 0xFF7043, iconKey: 'flame', title: ROLES[0].role, sub: 'open this layer', foundSub: 'open this layer',
      range: 1,
      measure: () => (lavaWorks.near < 0 ? Infinity : 0),
      open: () => { if (lavaWorks.near >= 0) { openStrataAt(lavaWorks.roles[lavaWorks.near]); openIslandPanel() } },
    })
    // one circle for all nine: it is at whichever column he is coming up to
    ringFor(basaltPoi, { which: () => lavaWorks.best ?? -1, offer: () => lavaWorks.dist < RING_SEEN_FROM, at: (i, out) => out.copy(lavaWorks.at[i]) })
  }
  _eruptIn = ERUPTS_EVERY[0] + Math.random() * (ERUPTS_EVERY[1] - ERUPTS_EVERY[0])
}
function eruptLava() {
  if (!lavaWorks || reducedMotion) return
  lavaWorks.erupt(); sfx.rumble()
  _shake = 1
  _stoneIn = 0.55                                    // and out of all that comes one stone (tickLavaThings)
}

// ── What else is on Lava (Eric, 30 Dec 2026): a forge that works with nobody at it, a hot spring, obsidian, and the one
//    stone each eruption throws. In paces east and north of the island's middle. ──
const LAVA_AT = {
  forge: [4.45, -1.9], forgeFaces: [3.0, -1.9],            // on the far bank, its front to the river: the bank is two and a half paces wide
  lagoon: [-3.2, -4.0], lagoonFaces: [-1.6, -2.0],         // in the open field south-west of where he lands; the planks come in from there
  // [east, north, size]
  obsidian: [[-0.9, 5.6, 1.3], [-0.5, -6.3, 1.05], [-6.4, -2.9, 1.25], [-1.0, 1.0, 1.0], [2.8, 6.6, 1.1]],
  // open ground a stone can come down on: the nearest to him that is not on top of him
  lands: [[-0.7, -1.0], [0.5, -2.6], [-0.8, -3.4], [-3.9, -1.4], [-0.9, -5.2], [-0.6, 1.4], [-1.0, 4.4], [-3.0, 3.4], [3.6, -3.2], [-5.8, -1.9], [0.6, 5.6]],
}
let forge = null, lagoon = null, obsidian = null, coolStone = null, lavaLine = null, stonePoi = null
let _stoneIn = -1, _wade = 0, _soaked = false
const _forgeBag = [], _stoneBag = [], _lvT = new THREE.Vector3()
/** The next of `lines`: each is said once before any is said again. */
function nextLine(bag, lines) {
  if (!bag.length) bag.push(...lines.filter(l => l !== bag.last))
  return (bag.last = bag.splice(Math.floor(Math.random() * bag.length), 1)[0])
}
function setupLavaThings() {
  if (!lavaWorks) return
  const P = ([u, v]) => groundAt(LAVA_ISLAND, u, v)?.clone()
  const ground = (p) => surfaceAt(LAVA_ISLAND, planetGroup.localToWorld(p.clone()))?.position ?? null
  lavaLine = new WorldLine({ cam: camSystem, calm: () => reducedMotion })
  const fAt = P(LAVA_AT.forge), fFaces = P(LAVA_AT.forgeFaces)
  if (fAt && fFaces) {
    forge = new Forge({ planet: planetGroup, ground, at: fAt, faces: fFaces })
    planetGroup.add(forge.group)
    for (const o of forge.lit) lightWithIsland(o, LAVA_ISLAND)
    for (const [post, r] of forge.posts) footing.block(() => post, { r })
    // he has come close: it has stopped and turned to him, and has this to say
    forge.onWatch = () => lavaLine.say(nextLine(_forgeBag, FORGE_LINES), (out) => forge.headAt(out), { eerie: true, voice: (n) => sfx.phoneVoice(n) })
  }
  const lAt = P(LAVA_AT.lagoon), lFaces = P(LAVA_AT.lagoonFaces)
  if (lAt && lFaces) {
    lagoon = new Lagoon({ planet: planetGroup, ground, at: lAt, faces: lFaces })
    planetGroup.add(lagoon.group)
    for (const o of lagoon.lit) lightWithIsland(o, LAVA_ISLAND)
    footing.block(() => lagoon.post, { r: 0.3 })
  }
  const spots = LAVA_AT.obsidian.map(([u, v, size], i) => ({ at: P([u, v]), size, seed: i + 1 })).filter(o => o.at)
  if (spots.length) {
    obsidian = new Obsidian({ ground, spots })
    planetGroup.add(obsidian.group)
    lightWithIsland(obsidian.mesh, LAVA_ISLAND)
    obsidian.posts.forEach((post, i) => footing.block(() => post, { r: 0.3 * spots[i].size }))
  }
  coolStone = new CoolStone({ ground })
  planetGroup.add(coolStone.holder)
  footing.block(() => coolStone.post, { r: 0.24, when: () => coolStone.state === 'hot' || coolStone.cool })
  stonePoi = addPoi({
    key: 'coolstone', target: coolStone.post, island: LAVA_ISLAND, arrow: false,
    color: 0xFF7043, iconKey: 'flame', title: 'A cool stone', sub: 'it was lava a minute ago', foundSub: 'it was lava a minute ago',
    range: 1,
    measure: () => (coolStone.cool ? coolStone.post.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity),
    open: () => lavaLine.say(nextLine(_stoneBag, STONE_LINES), (out) => { coolStone.post.getWorldPosition(out); planetGroup.getWorldPosition(_lvT); return out.addScaledVector(_lvT.subVectors(out, _lvT).normalize(), 0.35) }),
  })
  ringFor(stonePoi, { offer: () => coolStone.cool, at: (i, out) => (coolStone.to ? out.copy(coolStone.to) : null) })
}
/** The one stone: from the pool in the volcano's mouth to open ground near him. */
function throwStone() {
  if (!coolStone || !volcano) return
  const crater = groundAt(LAVA_ISLAND, ...CRATER_AT)
  if (!crater) return
  const from = crater.clone().setLength(crater.length() + 0.4)
  const [hu, hv] = pacesAt(LAVA_ISLAND, _lvHim) || [0, 0]
  let best = null, far = Infinity
  for (const [u, v] of LAVA_AT.lands) {
    const d = Math.hypot(u - hu, v - hv)
    if (d > 1.0 && d < far) { far = d; best = [u, v] }
  }
  const to = best && groundAt(LAVA_ISLAND, ...best)
  if (to) coolStone.throw(from, to.clone())
}
function tickLavaThings(dt, here) {
  const cam = camSystem.camera, height = renderer.domElement.height, light = THREE.MathUtils.clamp(islandLevel(LAVA_ISLAND), 0, 1)
  const near = (o) => THREE.MathUtils.clamp(1.25 - o.getWorldPosition(_gmAt).distanceTo(modelGroup.position) / 7, 0, 1)
  lavaLine?.update(dt)
  if (lavaLine?.isOpen && (!here || ui.isPanelOpen() || isAnyOverlayOpen())) lavaLine.end()
  if (forge) {
    forge.update(dt, { on: here, calm: reducedMotion, him: here && !presentationMode ? modelGroup.position : null, camera: cam, height, light })
    if (forge.events.length) {
      const level = near(forge.frame)
      for (const [what, k] of forge.events) {
        if (what === 'tink') sfx.forgeTink(level * k)
        else if (what === 'ting') sfx.anvil(level * k, 0)
        else if (what === 'ding') sfx.anvil(level, 1)
        else if (what === 'hiss') sfx.quench(level * k)
        else if (what === 'puff') sfx.bellows(level * k)
        else if (what === 'stare') sfx.stare(level)
      }
      forge.events.length = 0
    }
  }
  if (lagoon) {
    lagoon.update(dt, { on: here, calm: reducedMotion, him: _lvHim, stir: Math.min(1, Math.abs(walkVel) / 1.5), camera: cam, height, light })
    for (const [what] of lagoon.events) {
      if (what === 'spout') sfx.spout(near(lagoon.post))
      else {
        sfx.wade(0.9)
        if (what === 'in' && !_soaked) { _soaked = true; sayMoment('Lava Island', 'The Hot Spring', 'Milky blue, like the Blue Lagoon in Iceland: the first one Eric ever sat in.', '#8FD3E8', 6.5) }
      }
    }
    lagoon.events.length = 0
    // he wades: the water is cloudy, so he is simply lowered into it
    const deep = here && !isTeleporting ? lagoon.depthAt(_lvHim) : 0
    _wade += (deep - _wade) * Math.min(1, dt * 7)
    if (_wade < 0.001 && deep === 0) _wade = 0
  }
  if (!here) _soaked = false
  if (obsidian) {
    obsidian.update(dt, { on: here, calm: reducedMotion, him: here ? _lvHim : null, camera: cam, height })
    for (const [, i] of obsidian.events) sfx.glass(i, 0.9)
    obsidian.events.length = 0
  }
  if (coolStone) {
    if (_stoneIn >= 0 && (_stoneIn -= dt) < 0) { _stoneIn = -1; coolStone.crumble(); if (here) throwStone() }
    coolStone.update(dt, { camera: cam, height, light })
    for (const [what, k] of coolStone.events) {
      if (what === 'thud') { sfx.thud(near(coolStone.post)); _shake = Math.max(_shake, 0.45) }
      else { const level = 0.5 * k * near(coolStone.post); if (level > 0.03) sfx.hiss(level) }
    }
    coolStone.events.length = 0
  }
}
function tickLava(dt) {
  if (!lavaWorks) return
  const here = activeIslandName === LAVA_ISLAND && !isTeleporting && sceneStarted
  planetGroup.worldToLocal(_lvHim.copy(modelGroup.position))
  const lit = lavaWorks.update(dt, { here, him: _lvHim, calm: reducedMotion, light: THREE.MathUtils.clamp(islandLevel(LAVA_ISLAND), 0, 1), camera: camSystem.camera, height: renderer.domElement.height })
  if (lit >= 0) sfx.basalt(lit)
  tickLavaThings(dt, here)
  if (lavaWorks.near !== _basaltWas) {
    _basaltWas = lavaWorks.near
    if (lavaWorks.near >= 0) {
      const r = ROLES[lavaWorks.roles[lavaWorks.near]]
      basaltPoi.title = r.role; basaltPoi.sub = basaltPoi.foundSub = `${r.org}, ${r.yr.toLowerCase()}: open this layer`
      if (_subPromptPoi === basaltPoi) _subPromptPoi = null
    }
  }
  // it erupts the first time he comes up to the rim, and then every few minutes while he is on the island
  const free = here && !ui.isPanelOpen() && !isAnyOverlayOpen() && !presentationMode
  if (free) {
    const far = lavaWorks.foot.distanceTo(_lvHim)
    if (!_rimSeen && far < (volcano ? volcano.shape.radius + 1.4 : 3.1)) { _rimSeen = true; eruptLava() }
    else if ((_eruptIn -= dt) < 0) { _eruptIn = ERUPTS_EVERY[0] + Math.random() * (ERUPTS_EVERY[1] - ERUPTS_EVERY[0]); eruptLava() }
  }
  // where it goes into the sea it hisses, louder the nearer he stands
  if (here && (_hissIn -= dt) < 0) {
    _hissIn = 1.15 + Math.random() * 0.3
    const far = lavaWorks.fanAt.distanceTo(_lvHim)
    if (far < 6.5) sfx.hiss(Math.min(1, 1.2 - far / 6.5))
  }
  // its light, borrowed from the ship's fireworks: nobody sees both at once
  if (here || lavaWorks.lightOn) {
    lavaWorks.lightOn = here
    if (here) {
      shipSky.worldToLocal(lavaWorks.frame.localToWorld(burstLight.position.copy(lavaWorks.glowAt)))
      burstLight.color.set(0xff6a22); burstLight.distance = 9; burstLight.intensity = 9 * lavaWorks.glow
    } else { burstLight.distance = 60; burstLight.intensity = 0 }
  }
  // hot air over the pool, when it is in view and on this side of the world
  let haze = null
  if (here && !reducedMotion && qualitySettings.glow) {
    const cam = camSystem.camera
    lavaWorks.frame.localToWorld(_lvP.set(0, 1.25, 0)); lavaWorks.frame.localToWorld(_lvQ.set(0, 0.3, 0))
    const toCam = _lvC.copy(cam.position).sub(_lvQ), up = _lvP.clone().sub(_lvQ).normalize()
    const far = toCam.length()
    if (toCam.dot(up) / far > -0.2 && far < 30) {
      _lvP.project(cam)
      const half = 1.7 / (far * Math.tan(cam.fov * Math.PI / 360))
      if (_lvP.z < 1 && Math.abs(_lvP.x) < 1.3 && Math.abs(_lvP.y) < 1.3) haze = { x: _lvP.x, y: _lvP.y, w: half / cam.aspect, h: half * 1.25, amount: 0.0016 * (1 + lavaWorks.blast) }
    }
  }
  glow.haze = haze
}
/** The eruption shakes the picture a little: put on after the camera has settled, taken off before it moves again. */
function shakeCamera(dt) {
  if (_shake <= 0.001) return
  // behind a panel or an overlay it dies at once: the page he is reading holds still
  _shake *= Math.exp(-dt * (ui.isPanelOpen() || isAnyOverlayOpen() ? 9 : 1.5)); _shakeT += dt
  const a = 0.07 * _shake
  _shakeOff.set(Math.sin(_shakeT * 47) * a, Math.sin(_shakeT * 61 + 1.3) * a, Math.sin(_shakeT * 53 + 2.1) * a * 0.6)
  camSystem.camera.position.add(_shakeOff)
}

// ── Arctic, alive: the doorway's firelight, and the foxes and the bear ───────────────────────
const critters = new Critters()
let _arcticAwake = 0                          // the animals go on for a while after he leaves, then hold still until he is back
// The fishing spot beside the igloo (scene/FishingSpot.js has the things, islands/fishing.js the game).
// Where he sits and which way he looks, planet space: back to the igloo's tunnel, out over the snow to the sea.
const FISH_AT = [10.75, -1.82, -1.08], FISH_FACES = [0, -0.86, -0.51]
let fishingSpot = null, fishing = null
// Walking him to a seat: he stands still at the top of the world and the planet turns, so these bring a point of it nearer under him.
const WALKED = {
  where: (p) => { const w = planetGroup.localToWorld(_fsW.copy(p)); w.y = 0; return w },
  stepTo: (p, d) => {
    const w = planetGroup.localToWorld(_fsW.copy(p)), r = floorY || w.length(), left = Math.acos(THREE.MathUtils.clamp(w.y / w.length(), -1, 1)), a = Math.min(left, d / r)
    if (left < 1e-5) return 0
    planetGroup.quaternion.premultiply(_fsQ.setFromAxisAngle(_walkAxis.set(-w.z, 0, w.x).normalize(), a))
    planetGroup.updateMatrixWorld(true)
    return (left - a) * r
  },
  turnTo: (way, dt, quick = 9) => {
    const to = Math.atan2(way.x, -way.z), off = Math.atan2(Math.sin(to - heading), Math.cos(to - heading))
    heading += off * (1 - Math.exp(-quick * dt))
    return Math.abs(off)
  },
}
/** Whichever seat has him: the fishing chair, the swing or the paraglider (each has `on`, `walking`, `pace`, `press()`, `stand()`). */
const sat = () => (fishing?.on ? fishing : swinging?.on ? swinging : gliding?.on ? gliding : null)
const _fsP = new THREE.Vector3(), _fsW = new THREE.Vector3(), _fsQ = new THREE.Quaternion()
function setupFishing(model) {
  const thing = (n) => findInWorld(model, 'arctic:' + n)
  const ground = (p) => surfaceAt(ARCTIC_ISLAND, planetGroup.localToWorld(p.clone()), _notSnow)?.position ?? null
  const _notSnow = new Set((islandMeshes[ARCTIC_ISLAND] || []).filter(m => !/island/.test(worldName(m) || '')))
  fishingSpot = new FishingSpot({ planet: planetGroup, ground, at: _fsP.fromArray(FISH_AT).clone(), faces: new THREE.Vector3().fromArray(FISH_FACES), chair: thing('chair'), bucket: thing('fishing_bucket'), rod: thing('fishing_rod') })
  planetGroup.add(fishingSpot.group)
  fishing = new Fishing({
    spot: fishingSpot, anim: animCtrl, cam: camSystem, calm: () => reducedMotion,
    hand: () => _handL,
    ...WALKED,
  })
  const chairPoi = addPoi({
    key: 'fishing', target: fishingSpot.frame, island: ARCTIC_ISLAND, arrow: false,
    color: 0x7CC4F0, iconKey: 'compass', title: 'The Fishing Chair', sub: 'sit down', foundSub: 'sit down',
    range: 1.25,
    measure: () => animCtrl.canSit && isGrounded ? fishingSpot.frame.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity,
    open: () => fishing.sit(),
  })
  // (shown while he is in the air too: a jump should not blink it, only sitting down takes it away)
  ringFor(chairPoi, { offer: () => !fishing?.on, at: (i, out) => planetGroup.worldToLocal(fishingSpot.frame.getWorldPosition(out)) })
}
footing.block(() => fishingSpot?.frame, { r: 0.3, x: -0.62, z: 0.95 })               // the hole in the ice

function setupArctic(model) {
  try { setupFishing(model) } catch (err) { console.warn('[arctic] nobody is fishing:', err) }
  try { hearth.read(findInWorld(model, 'arctic:igloo'), planetGroup) } catch (err) { console.warn('[arctic] the doorway stays dark:', err) }
  critters.read(model, worldName)
}
function tickArctic(dt) {
  hearth.update(dt, reducedMotion)
  const here = activeIslandName === ARCTIC_ISLAND
  fishing?.update(dt, !here || isTeleporting || isAnyOverlayOpen() || ui.isPanelOpen() || presentationMode)
  _arcticAwake = here ? 14 : _arcticAwake - dt
  if (_arcticAwake <= 0) return
  critters.update(dt, {
    eric: modelGroup.position, here, calm: reducedMotion,
    fast: controls.keys.has('shift'), moving: _sinceMoving === 0,
    ground: luckyGround,                       // (good near him, which is the only place it is asked about)
  })
}

// ── Desert: the phone box in the dunes ──────────────────────────────────────────────────────
const DESERT_ISLAND = 'desert_island'
// Where it stands: on the west tongue, on the one level shelf of sand there, in planet space (the ray down
// finds the ground), and which way its stage looks. Picked by measuring: from there the camera that
// watches the pigeon leave has nothing in its way, on a laptop or a phone, and the open sky behind.
const PHONE_AT = [-5.75, -0.1, 12], PHONE_FACES = [-0.24, -0.97, 0]
let phoneBox = null
function setupPhoneBox(model) {
  const sand = findInWorld(model, 'desert:island'), meshes = []
  sand?.traverse(o => { if (o.isMesh) meshes.push(o) })
  if (!meshes.length) return
  const stones = findInWorld(model, 'desert:rock_group_2')          // nearly buried where the box now stands: only slivers of them showed
  if (stones) stones.visible = false
  planetGroup.updateMatrixWorld(true)
  const core = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld), stony = []
  for (const n of [4, 5, 6]) findInWorld(model, `desert:big_rock_${n}`)?.traverse(o => { if (o.isMesh) stony.push(o) })
  /** The sand (or a small rock on it) along a way out from the planet's middle (planet space), or null where there is only sea. */
  const ground = (dir, rocks = false) => {
    const d = _dropA.copy(dir).normalize().transformDirection(planetGroup.matrixWorld)
    _dropRay.set(_dropB.copy(core).addScaledVector(d, 40), d.clone().negate())
    _dropRay.layers.enableAll()
    const hits = _dropRay.intersectObjects(meshes, false)
    if (rocks) for (const m of stony) THREE.Mesh.prototype.raycast.call(m, _dropRay, hits)          // (he walks through the small ones, so they take no rays of their own)
    const hit = hits.sort((a, b) => a.distance - b.distance)[0]
    return hit ? planetGroup.worldToLocal(hit.point.clone()) : null
  }
  try { setupDesertLife(model, ground) } catch (err) { console.warn('[desert] nobody has lit the fire:', err) }
  const at = ground(new THREE.Vector3().fromArray(PHONE_AT))
  if (!at) return
  const spot = { position: at, normal: at.clone().normalize() }
  phoneBox = new PhoneBox()
  phoneBox.group.position.copy(at)
  phoneBox.group.quaternion.copy(faceTowards(spot, at.clone().addScaledVector(new THREE.Vector3().fromArray(PHONE_FACES), 5)))
  phoneBox.group.updateMatrix()
  const back = phoneBox.group.matrix.clone().invert(), p = new THREE.Vector3()
  phoneBox.settle((x, z) => {
    const g = ground(p.set(x, 0, z).applyMatrix4(phoneBox.group.matrix))
    return g ? g.applyMatrix4(back).y : null
  }, at.length(), meshes[0].material)
  planetGroup.add(phoneBox.group)
  const flight = new MessageFlight(phoneBox), at2 = new THREE.Vector3()
  warmHyperJump = () => renderer.compileAsync(flight.jump.group, camSystem.camera, scene).catch(() => {})       // its two shaders, built in a quiet moment and not the frame it jumps
  const watching = () => flight.view(camSystem.camera.aspect)
  messageLeaves = createMessageLeaves({
    flight,
    closePanel: closeIslandPanel,
    calm: () => reducedMotion,
    toScreen: (q) => {
      phoneBox.group.localToWorld(at2.copy(q)).project(camSystem.camera)
      return [(at2.x * 0.5 + 0.5) * window.innerWidth, (-at2.y * 0.5 + 0.5) * window.innerHeight]
    },
    watch: (on) => {
      if (on) {
        camSystem.setShot(watching, 1.15)
        // he stays where he is, unless that is between the camera and the box
        if (flight.inTheWay(phoneBox.group.worldToLocal(at2.copy(modelGroup.position)))) charFadeTo = 0
      } else {
        charFadeTo = 1
        if (camSystem._shot?.getShot === watching) camSystem.clearShot(1.1)
      }
    },
  })
  phoneCalls = new PhoneCalls({
    box: phoneBox, cam: camSystem,
    him: () => modelGroup.position,
    calm: () => reducedMotion,
    now: () => ({ dog: !!luckyFriend, found: visitedIslands.size, left: ISLAND_NAMES.length - visitedIslands.size }),
    fade: (hide) => { charFadeTo = hide ? 0 : 1 },
    onRing: (on) => { phonePoi.sub = phonePoi.foundSub = on ? 'answer it' : 'pick it up'; if (_subPromptPoi === phonePoi) _subPromptPoi = null },
  })
  const phonePoi = addPoi({
    key: 'phone', target: phoneBox.group, island: DESERT_ISLAND, arrow: false,
    color: 0xE4574A, iconKey: 'phone', title: 'The Phone Box', sub: 'pick it up', foundSub: 'pick it up',
    range: 1.9,
    measure: () => phoneBox.ready && !phoneCalls.isOpen && !messageLeaves.isOpen() ? phoneBox.group.localToWorld(phoneBox.doorway(_jbPos)).distanceTo(modelGroup.position) : Infinity,
    open: () => phoneCalls.answer(),
  })
  ringFor(phonePoi, { at: (i, out) => planetGroup.worldToLocal(phoneBox.group.localToWorld(phoneBox.doorway(out))) })
  const compile = async (o) => { await renderer.compileAsync(o, camSystem.camera, scene); matchPropsToIslands() }
  phoneBox.load(gltfLoader, ASSET_BASE + 'desert/phonebox.glb', compile).then(() => whenQuiet(async () => {
    // the pigeon and the dust are drawn once ahead, so that the first message costs nothing extra
    // (and so are the fire and the lizard, for the first step onto the island)
    const quiet = [flight.pigeon.group, phoneBox.dots.points, phoneBox.feathers.list[0].m]
    if (desertLife) quiet.push(desertLife.camp.flames, desertLife.camp.sparks.points, desertLife.lizard.group)
    await precompileSliced(renderer, quiet.flatMap(o => drawablesOf(o)), camSystem.camera, scene)
    await firstDrawAhead(() => {
      if (messageLeaves.isOpen()) return null
      for (const o of quiet) o.visible = true
      return () => { for (const o of quiet) o.visible = false }
    })
  })).catch((e) => { console.warn('[desert] the phone box did not load:', e) })
}
// The camp by the tent, the tumbleweeds and the lizard (scene/DesertLife.js), awake while he is on the island.
let desertLife = null, phoneCalls = null
function setupDesertLife(model, ground) {
  const weeds = [1, 2, 3, 4, 5].map(n => findInWorld(model, `desert:tumbleweed_${n}`)).filter(Boolean)
  desertLife = new DesertLife({ ground, weeds, planet: planetGroup })
  const { camp } = desertLife
  for (const g of desertLife.groups) if (!g.parent) planetGroup.add(g)
  let chord = Math.floor(Math.random() * 4)
  const guitarPoi = addPoi({
    key: 'guitar', target: camp.guitar, island: DESERT_ISLAND, arrow: false,
    color: 0xDDA862, iconKey: 'music', title: 'The Guitar', sub: 'play a chord', foundSub: 'and another',
    range: 1.15,
    measure: () => camp.group.localToWorld(_jbPos.copy(camp.guitarAt)).distanceTo(modelGroup.position),
    open: () => { camp.strum(); sfx.strum(chord++) },
  })
  ringFor(guitarPoi, { at: (i, out) => planetGroup.worldToLocal(camp.group.localToWorld(out.copy(camp.guitarAt))) })
}
footing.block(() => desertLife?.camp.group, { r: 0.5 })                              // the ring of stones
footing.block(() => desertLife?.camp.group, { r: 0.3, x: -0.98, z: 0.12 })           // the stump
let _fireSpits = 0, _hearthWas = null
const _dlP = new THREE.Vector3()
function tickDesertLife(dt) {
  if (!desertLife) return
  const here = activeIslandName === DESERT_ISLAND, { camp } = desertLife, cold = camp.lit === 0
  desertLife.update(dt, here, planetGroup.worldToLocal(_dlP.copy(modelGroup.position)), camSystem.camera, renderer.domElement.height, reducedMotion)
  if (cold && camp.lit > 0) sfx.fireCatch()
  // the fire's light is the igloo's, borrowed: nobody sees both at once, and one more would cost every material in the world
  if (camp.lit > 0) {
    const l = hearth.light
    _hearthWas ||= { at: l.position.clone(), distance: l.distance }
    l.position.copy(camp.glowAt).applyMatrix4(camp.group.matrixWorld); l.parent.worldToLocal(l.position)
    l.distance = 5.2; l.intensity = 7.5 * camp.light
    const far = _dlP.setFromMatrixPosition(camp.group.matrixWorld).distanceTo(modelGroup.position)
    if ((_fireSpits -= dt) < 0) { _fireSpits = 1.1 + Math.random() * 0.5; if (far < 9 && here) sfx.campfire(Math.min(1, 1.25 - far / 9)) }
  } else if (_hearthWas) { hearth.light.position.copy(_hearthWas.at); hearth.light.distance = _hearthWas.distance; _hearthWas = null }
  phoneCalls?.update(dt, here && phoneBox.ready && !isTeleporting, isAnyOverlayOpen() || ui.isPanelOpen() || messageLeaves.isOpen() || messageLeaves.cardUp || presentationMode, _sinceMoving === 0)
  document.body.classList.toggle('on-phone', !!phoneCalls?.isOpen)
}

/** Contact's form says a message has gone. */
document.addEventListener('message-sent', (e) => {
  if (!messageLeaves || !phoneBox.ready || activeIslandName !== DESERT_ISLAND || islandUIState !== 'detail' || isTeleporting) return
  e.preventDefault()
  messageLeaves.play(e.detail.box, e.detail.line)
})
const _dropA = new THREE.Vector3(), _dropB = new THREE.Vector3()
footing.block(() => phoneBox?.group, { r: 0.72 / SITE_SCALE })
footing.block(() => phoneBox?.group, { r: 0.62 / SITE_SCALE, x: 0.24, z: -0.44 })            // the high side of the dune behind it

function tickDesert(dt) {
  if (!phoneBox) return
  messageLeaves.update(dt)
  document.body.classList.toggle('msg-leaves', messageLeaves.isOpen() || messageLeaves.cardUp)
  document.body.classList.toggle('msg-watch', messageLeaves.isOpen())
  phoneBox.update(dt, camSystem.camera, renderer.domElement.height, reducedMotion)
  // Its lamp borrows the light the ship's fireworks use (a light of its own would be one more for every
  // material in the world to work out, for something that is dark nearly always).
  if (phoneBox.glow > 0) {
    shipSky.worldToLocal(phoneBox.model.localToWorld(burstLight.position.copy(phoneBox.lampAt)))
    burstLight.color.set(0xffcf8a); burstLight.distance = 7; burstLight.intensity = phoneBox.glow * 4.5
  } else if (burstLight.distance !== 60) { burstLight.distance = 60; burstLight.intensity = 0 }
}

/** Two of Lucky's paws have just come down (a trot lands them in pairs): their prints, on snow. */
const PAW_AHEAD = 0.24, PAW_BEHIND = -0.22, PAW_OUT = 0.105      // where his paws come down, measured against him from above
const _pawV = new THREE.Vector3()
function luckyPaws(frontLeft) {
  if (!lucky.group.visible) return                              // (printAt says whether the ground under each paw takes a print)
  const g = lucky.group, k = g.scale.x, ry = g.rotation.y, sin = Math.sin(ry), cos = Math.cos(ry)
  // front-left with hind-right, then the other two
  let first = true
  for (const [ahead, out] of frontLeft ? [[PAW_AHEAD, PAW_OUT], [PAW_BEHIND, -PAW_OUT]] : [[PAW_AHEAD, -PAW_OUT], [PAW_BEHIND, PAW_OUT]]) {
    _pawV.set(g.position.x + (sin * ahead + cos * out) * k, g.position.y, g.position.z + (cos * ahead - sin * out) * k)
    // (the front paw of each pair says whether he has moved since that pair last came down)
    printAt(_pawV, PAW, PAW_LENGTH, 0.7, ry, first ? (frontLeft ? 2 : 3) : -1)
    if (first) ringAt(_pawV, 0.55, 1.1, 0.75)                   // on the sea his paws send out small rings of their own
    first = false
  }
}

/**
 * Find a spot to stand a procedural prop on, somewhere on `islandName`.
 *
 * The planet's core is planetGroup's origin, so the outward normal at any
 * point is just that point's direction from the core. That gives a tangent
 * plane to slide along, and a ray to fire back down at the island.
 *
 * @param {string}          islandName
 * @param {THREE.Vector3}  [awayFrom] world point to sit opposite, so two props
 *                                    on one island end up at either end of it
 * @returns {{ position: THREE.Vector3, normal: THREE.Vector3 }|null} planetGroup-local
 */
function dropOntoIsland(islandName, awayFrom = null, fracs = [0.55, 0.42, 0.30, 0.18, 0]) {
  const meshes = islandMeshes[islandName]
  if (!meshes?.length) return null
  planetGroup.updateMatrixWorld(true)

  const box = new THREE.Box3()
  for (const m of meshes) box.expandByObject(m)
  if (box.isEmpty()) return null

  const centre = box.getCenter(new THREE.Vector3())
  const size   = box.getSize(new THREE.Vector3())
  const reach  = Math.max(size.x, size.y, size.z) * 0.5

  const core   = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  const normal = centre.clone().sub(core).normalize()

  // A tangent direction pointing away from `awayFrom`, or any tangent at all.
  let slide = new THREE.Vector3()
  if (awayFrom) {
    slide.copy(centre).sub(awayFrom)
    slide.addScaledVector(normal, -slide.dot(normal))   // flatten onto the plane
  }
  if (slide.lengthSq() < 1e-4) {
    const seed = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    slide.crossVectors(normal, seed)
  }
  slide.normalize()

  // Walk back in from the island's edge until the ray actually lands on it.
  const above = core.distanceTo(centre) + reach + 30
  for (const frac of fracs) {
    const target = centre.clone().addScaledVector(slide, reach * frac)
    const dir    = target.clone().sub(core).normalize()
    const from   = core.clone().addScaledVector(dir, above)
    _dropRay.set(from, dir.clone().negate())
    _dropRay.layers.enableAll()     // island floors may sit on the terrain layer
    const hit = _dropRay.intersectObjects(meshes, true)[0]
    if (!hit) continue
    const local = planetGroup.worldToLocal(hit.point.clone())
    return { position: local, normal: local.clone().normalize() }
  }
  return null
}

/**
 * The island's surface straight below a world point (towards the core),
 * ignoring `skip` (e.g. the prop being replaced). planetGroup-local result.
 */
function surfaceAt(islandName, worldPoint, skip = null) {
  const meshes = (islandMeshes[islandName] || []).filter(m => !skip?.has(m))
  if (!meshes.length) return null
  if (builtGround[islandName]) meshes.push(...builtGround[islandName])       // a peak the game raised on it is its ground too
  planetGroup.updateMatrixWorld(true)
  const core = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  const dir  = worldPoint.clone().sub(core).normalize()
  _dropRay.set(core.clone().addScaledVector(dir, core.distanceTo(worldPoint) + 40), dir.clone().negate())
  _dropRay.layers.enableAll()
  const hit = _dropRay.intersectObjects(meshes, true)[0]
  if (!hit) return null
  const local = planetGroup.worldToLocal(hit.point.clone())
  return { position: local, normal: local.clone().normalize(), object: hit.object }
}

const _bp = new THREE.Vector3(), _bn = new THREE.Vector3(), _bf = new THREE.Vector3(), _bw = new THREE.Vector3(), _bq = new THREE.Quaternion()
const _jbPos = new THREE.Vector3()

// ─── Meadow close-ups: the camera glides in to the prop ──────────────────────
// Shots are in the prop's own space (x = to its right, z = in front) and turned
// into world space every frame, so they stay pinned to the planet. Eric fades
// out while the camera is in close (on a planet that turns under him he can't
// be placed exactly beside a prop, and the prop reads better on its own) and
// fades back in as it glides out.
// Every shot also carries the prop's own up: a prop stands on the curve of the
// planet, so with the world's up it would sit at a slant on screen.
const _shotP = new THREE.Vector3(), _shotL = new THREE.Vector3(), _shotU = new THREE.Vector3()
const _bx = new THREE.Vector3(), _bz = new THREE.Vector3(), _bc = new THREE.Vector3()
const CU = {
  jukebox: { pos: [2.3, 2.9, 8.4], look: [2.3, 1.85, 0], fov: 38 },
  studio:  { pos: [2.6, 2.9, 7.9], look: [2.6, 1.85, 0], fov: 38 },
}
// The board, frame, tray and markers around the face's centre (face units).
const BOARD_BOX = { w: 2.34, h: 1.8, cy: -0.06 }
const BOARD_FOV = 36
// the wide Jukebox shot's angle (slightly above, straight on), reused for the fitted one
const JB_DIR = new THREE.Vector3(0, 1.05, 8.4).normalize()
const JB_RIGHT = new THREE.Vector3(1, 0, 0)
const JB_UP = new THREE.Vector3(0, JB_DIR.z, -JB_DIR.y)
const _bsz = new THREE.Vector3()

/** The gramophone fitted into the free part of the screen, from the wide shot's angle. */
function fitPropShot(prop, f, fov) {
  const box = prop.localBounds()
  box.getCenter(_bc); box.getSize(_bsz)
  const aspect = camSystem.camera.aspect, t = Math.tan(THREE.MathUtils.degToRad(fov / 2)), fill = 0.9
  const d = Math.max(_bsz.x / (2 * t * aspect * f.w * fill), _bsz.y / (2 * t * f.h * fill))
  const vh = 2 * d * t, vw = vh * aspect
  _shotL.copy(_bc).addScaledVector(JB_RIGHT, -(f.cx - 0.5) * vw).addScaledVector(JB_UP, (f.cy - 0.5) * vh)
  _shotP.copy(_shotL).addScaledVector(JB_DIR, d)
  prop.group.localToWorld(_shotL); prop.group.localToWorld(_shotP)
  _shotU.copy(JB_UP).transformDirection(prop.group.matrixWorld)
  return { pos: _shotP, look: _shotL, fov, up: _shotU }
}
const cuProp = (which) => (which === 'board' ? doodleBoard : jukeboxProp)
function closeUpShot(which) {
  if (which === 'board') return boardShot()
  const prop = cuProp(which === 'studio' ? 'jukebox' : which), c = CU[which]
  // phones: the panel runs along the bottom, so fit the gramophone above it
  const f = closeUp.frameFor(which)
  if (f.below) return fitPropShot(prop, f, c.fov)
  prop.group.localToWorld(_shotP.set(...c.pos))
  prop.group.localToWorld(_shotL.set(...c.look))
  prop.group.updateWorldMatrix(true, false)
  prop.group.matrixWorld.extractBasis(_bx, _shotU, _bz)
  return { pos: _shotP, look: _shotL, fov: c.fov, up: _shotU.normalize() }
}

/**
 * The whiteboard, square on and level: the camera looks straight down the
 * face's normal with the face's own up, from just far enough back that the
 * board fills the free part of the screen (beside the panel, or above it on a
 * phone), whatever the window's shape.
 */
function boardShot() {
  const face = doodleBoard.face
  face.updateWorldMatrix(true, false)
  face.matrixWorld.extractBasis(_bx, _shotU, _bz)
  _bx.normalize(); _shotU.normalize(); _bz.normalize()
  _bc.setFromMatrixPosition(face.matrixWorld).addScaledVector(_shotU, BOARD_BOX.cy * SIZE)
  const f = closeUp.frameFor('board'), aspect = camSystem.camera.aspect
  const t = Math.tan(THREE.MathUtils.degToRad(BOARD_FOV / 2)), fill = 0.94
  const d = Math.max(BOARD_BOX.w * SIZE / (2 * t * aspect * f.w * fill), BOARD_BOX.h * SIZE / (2 * t * f.h * fill))
  const vh = 2 * d * t, vw = vh * aspect
  _shotL.copy(_bc).addScaledVector(_bx, -(f.cx - 0.5) * vw).addScaledVector(_shotU, (f.cy - 0.5) * vh)
  _shotP.copy(_shotL).addScaledVector(_bz, d)
  return { pos: _shotP, look: _shotL, fov: BOARD_FOV, up: _shotU }
}

let charFade = 1, charFadeTo = 1   // Eric's opacity, eased towards charFadeTo
const _charFadeMats = []           // filled when his model loads
let _charRoot = null               // his model (hidden outright once faded, shadow and all)
// The telescope stands between the camera and the whiteboard on narrow
// screens, where the board shot is head-on, so it fades out for the board's
// close-up and back in after (it stays part of the meadow otherwise).
let scopeFade = 1, scopeFadeTo = 1
const _scopeMats = []
let _scopeRoot = null
function updateScopeFade(dt) {
  if (scopeFade === scopeFadeTo || !_scopeRoot) return
  scopeFade += (scopeFadeTo - scopeFade) * Math.min(1, dt * 7)
  if (Math.abs(scopeFade - scopeFadeTo) < 0.01) scopeFade = scopeFadeTo
  for (const m of _scopeMats) { m.transparent = scopeFade < 1; m.opacity = scopeFade; m.depthWrite = scopeFade > 0.6 }
  _scopeRoot.visible = scopeFade > 0.02
}
// The signpost stands behind the Jukebox's list of records: it steps out of that picture the same way.
// So does the Doodle Wall, on screens where it would stand under that list (a tablet, a small laptop): white
// lettering over a white board cannot be read.
class PropFade {
  constructor(root) { this.root = root; this.v = 1; this.mats = null }
  update(dt, to) {
    const root = this.root()
    if (!root || this.v === to) return
    if (!this.mats) {                                    // as each was made: some are see-through already
      this.mats = new Map()
      root.traverse(o => { for (const m of [].concat(o.material || [])) this.mats.set(m, { see: m.transparent, opacity: m.opacity, writes: m.depthWrite }) })
    }
    this.v += (to - this.v) * Math.min(1, dt * 7)
    if (Math.abs(this.v - to) < 0.01) this.v = to
    for (const [m, was] of this.mats) { m.transparent = was.see || this.v < 1; m.opacity = was.opacity * this.v; m.depthWrite = was.writes && this.v > 0.6 }
    root.visible = this.v > 0.02
  }
}
const wayFader = new PropFade(() => waypost?.group), boardFader = new PropFade(() => doodleBoard?.group)
// The tree stands behind the Jukebox's list too, and the hoop behind its horn; on the About Me screen the hoop's
// gloves would float by his shoulder. (The tree stays there: it is his backdrop.)
const treeFader = new PropFade(() => swingTree?.group), hoopFader = new PropFade(() => hoop?.group)
let wayFadeTo = 1, boardFadeTo = 1
function updateWayFade(dt) {
  // ...and the signpost steps out from behind his legs on the About Me screen
  wayFader.update(dt, presentationMode || aboutOverlay.isOpen() ? 0 : wayFadeTo)
  boardFader.update(dt, boardFadeTo)
  treeFader.update(dt, wayFadeTo)
  hoopFader.update(dt, presentationMode || aboutOverlay.isOpen() ? 0 : wayFadeTo)
}
// Would any of the Doodle Wall stand under the Jukebox's list, in the picture that close-up is about to take?
let _cuCam = null
const _cuBox = new THREE.Box3(), _cuV = new THREE.Vector3()
function boardUnderList() {
  if (!doodleBoard) return false
  const f = closeUp.frameFor('jukebox')
  if (f.below) return false                              // a phone: the list runs along the bottom, the board is above it
  const shot = closeUpShot('jukebox'), cam = (_cuCam ??= new THREE.PerspectiveCamera())
  cam.fov = shot.fov; cam.aspect = camSystem.camera.aspect; cam.near = 0.05; cam.far = 200
  cam.position.copy(shot.pos); cam.up.copy(shot.up || camSystem.camera.up); cam.lookAt(shot.look)
  cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  _cuBox.setFromObject(doodleBoard.group)
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < 8; i++) {
    _cuV.set(i & 1 ? _cuBox.max.x : _cuBox.min.x, i & 2 ? _cuBox.max.y : _cuBox.min.y, i & 4 ? _cuBox.max.z : _cuBox.min.z).project(cam)
    if (_cuV.z > 1) continue                             // behind the camera
    lo = Math.min(lo, _cuV.x * 0.5 + 0.5); hi = Math.max(hi, _cuV.x * 0.5 + 0.5)
  }
  if (hi < 0 || lo > 1) return false                     // not in the picture at all
  return hi > f.cx + f.w / 2 + 0.01 || lo < f.cx - f.w / 2 - 0.01
}

function updateCharFade(dt) {
  if (charFade === charFadeTo) return
  charFade += (charFadeTo - charFade) * Math.min(1, dt * 7)
  if (Math.abs(charFade - charFadeTo) < 0.01) charFade = charFadeTo
  for (const m of _charFadeMats) { m.transparent = charFade < 1; m.opacity = charFade; m.depthWrite = charFade > 0.6 }
  if (_charRoot) _charRoot.visible = charFade > 0.02
}

function openCloseUp(which) {
  const prop = cuProp(which)
  if (!prop || closeUpActive) return
  closeUpActive = true
  closeUpWhich = which
  syncOverlayInputGate()
  const quick = reducedMotion
  camSystem.setShot(() => closeUpShot(closeUpWhich), quick ? 0.01 : 0.9)
  charFadeTo = 0
  scopeFadeTo = 0                           // the telescope stands in both pictures: behind the board, and under the Jukebox's volume
  if (which === 'jukebox') { wayFadeTo = 0; if (boardUnderList()) boardFadeTo = 0 }
  setTimeout(() => { if (closeUpActive && closeUpWhich === which) closeUp.open(which) }, quick ? 0 : 560)
}

function exitCloseUp() {
  const playing = closeUp.playingId
  closeUp.close()
  camSystem.clearShot(reducedMotion ? 0.01 : 0.7)
  charFadeTo = 1
  scopeFadeTo = 1
  wayFadeTo = 1
  boardFadeTo = 1
  setTimeout(() => {
    closeUpActive = false
    closeUpWhich = null
    syncOverlayInputGate()
    // a record still playing becomes the world's: it fades as you walk away
    if (playing && audio.isPlaying(playing)) { audio.handOver('world'); worldJukebox.adopt() }
    closeUp.releaseRecord()
  }, reducedMotion ? 20 : 720)
}
closeUp.onExit = exitCloseUp
closeUp.onStudio = (open) => {
  closeUpWhich = open ? 'studio' : 'jukebox'
  camSystem.setShot(() => closeUpShot(closeUpWhich), reducedMotion ? 0.01 : 0.6)
}
/** Play a record: the old one lifts off the platter, the new one drops on, then it plays. */
closeUp.onPlace = (rec, done) => { if (jukeboxProp) jukeboxProp.swapTo(rec.cover, done); else done() }

let _jbHeard = false   // you've stepped into the gramophone's circle (and not walked well out)
/**
 * A heightAt(x, z) for a prop: the height of the planet's surface under a
 * point in the prop's own space (props themselves don't take rays).
 */
function groundUnder(g) {
  g.updateMatrixWorld(true)
  planetGroup.updateMatrixWorld(true)
  const core = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  _dropRay.camera = camSystem.camera
  _dropRay.layers.enableAll()
  return (x, z) => {
    const w = g.localToWorld(new THREE.Vector3(x, 0, z))
    const dir = w.clone().sub(core).normalize()
    _dropRay.set(core.clone().addScaledVector(dir, core.distanceTo(w) + 6), dir.clone().negate())
    const hit = _dropRay.intersectObject(planetGroup, true)[0]
    return hit ? g.worldToLocal(hit.point.clone()).y : null
  }
}
/** Spin a prop about its own up axis so its front (+Z) points at the camera. */
function faceToCamera(g) {
  g.updateMatrixWorld(true)
  g.getWorldPosition(_bp)
  _bn.setFromMatrixPosition(planetGroup.matrixWorld)
  _bn.subVectors(_bp, _bn).normalize()
  _bw.subVectors(camSystem.camera.position, _bp)
  _bw.addScaledVector(_bn, -_bw.dot(_bn)).normalize()
  _bf.set(0, 0, 1).applyQuaternion(g.getWorldQuaternion(_bq))
  _bf.addScaledVector(_bn, -_bf.dot(_bn)).normalize()
  const angle = Math.atan2(_bn.dot(new THREE.Vector3().crossVectors(_bf, _bw)), _bf.dot(_bw))
  g.rotateY(angle)
}

/**
 * Try spots in rings around `aroundWorld` and return the one (planetGroup-
 * local, like dropOntoIsland) where a circle of `radius` lands on the island
 * most completely, keeping clear of `avoid` and of `aroundWorld` itself
 * (where you spawn), so the music starts when you walk in.
 */
function ringSpot(islandName, aroundWorld, radius, avoid = null, avoidRadius = 0) {
  const meshes = islandMeshes[islandName] || []
  if (!meshes.length) return null
  planetGroup.updateMatrixWorld(true)
  const core = new THREE.Vector3().setFromMatrixPosition(planetGroup.matrixWorld)
  const avoidAt = avoid ? avoid.getWorldPosition(new THREE.Vector3()) : null
  const onIsland = (w) => {
    const dir = w.clone().sub(core).normalize()
    _dropRay.set(core.clone().addScaledVector(dir, core.distanceTo(w) + 20), dir.clone().negate())
    _dropRay.layers.enableAll()
    const hit = _dropRay.intersectObjects(meshes, true)[0]
    return hit ? hit.point : null
  }
  const basis = (n) => {
    const t1 = new THREE.Vector3().crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
    return [t1, new THREE.Vector3().crossVectors(n, t1)]
  }
  const n0 = aroundWorld.clone().sub(core).normalize()
  const [a1, a2] = basis(n0)
  let best = null
  for (const rr of [3.1, 3.6, 4.2]) {
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2
      const guess = aroundWorld.clone().addScaledVector(a1, Math.cos(ang) * rr).addScaledVector(a2, Math.sin(ang) * rr)
      const at = onIsland(guess)
      if (!at) continue
      if (avoidAt && at.distanceTo(avoidAt) < radius + avoidRadius + 0.3) continue   // the two circles never touch
      if (at.distanceTo(aroundWorld) < radius + 0.5) continue   // you arrive outside the circle
      const n = at.clone().sub(core).normalize()
      const [t1, t2] = basis(n)
      let score = 0
      for (let j = 0; j < 16; j++) {
        const b = (j / 16) * Math.PI * 2
        if (onIsland(at.clone().addScaledVector(t1, Math.cos(b) * radius).addScaledVector(t2, Math.sin(b) * radius))) score++
      }
      if (!best || score > best.score) best = { score, at }
    }
  }
  if (!best) return null
  const local = planetGroup.worldToLocal(best.at.clone())
  return { position: local, normal: local.clone().normalize() }
}

/** Stand a prop on `spot` (+Y up the normal) with its front (+Z) towards `target`. */
function faceTowards(spot, target) {
  const q = new THREE.Quaternion().setFromUnitVectors(WORLD_UP, spot.normal)
  if (!target) return q
  const want = target.clone().sub(spot.position)
  want.addScaledVector(spot.normal, -want.dot(spot.normal))
  if (want.lengthSq() < 1e-4) return q
  want.normalize()
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
  const angle = Math.atan2(spot.normal.dot(new THREE.Vector3().crossVectors(front, want)), front.dot(want))
  return new THREE.Quaternion().setFromAxisAngle(spot.normal, angle).multiply(q)
}

// --- Starfield ---
const stars = new Starfield()
scene.add(stars.points)

// --- Shooting Stars ---
const shootingStars = new ShootingStars()
scene.add(shootingStars.group)

// --- Sky decor (critical atmosphere first; extras deferred after reveal) ---
const skyDecor = new SkyDecor(qualitySettings.skyTier)
scene.add(skyDecor.group)

// --- The loading screen: a flight in toward the planet (scene/LoaderApproach) ---
// Moves the loading camera with the download and takes the sky along. Updated in the !sceneStarted
// branch; the real planet takes over from its stand-in picture once the camera is parked.
const loaderApproach = new LoaderApproach({
  renderer,
  camera: camSystem.camera,
  skyGroups: [stars.points, shootingStars.group, skyDecor.group],
  reducedMotion,
  standInUrl: ASSET_BASE + 'loader-planet.webp',
})
scene.add(loaderApproach.group)

// --- The weather: every island's own, all round him while he stands on it (scene/Weather.js) ---
const weatherSky = new THREE.Group()
planetGroup.add(weatherSky)
const weathers = []
for (const [name, what] of Object.entries(WEATHER)) {
  const w = new Weather(what), sky = new THREE.Group()
  sky.add(w.mesh)
  weatherSky.add(sky)
  weathers.push({ name, w, sky, r: 11.6 })       // r: how far it is from the planet's middle, read from where he stands
}
const _weatherV = new THREE.Vector3()
function tickWeather(dt) {
  const t = performance.now() / 1000, much = qualitySettings.particleScale
  const on = !reducedMotion && much >= 0.05 && !hsStage?.isOpen()       // Hui Sin's stage has snow of its own
  for (const q of weathers) {
    const here = q.name === activeIslandName, want = here && on ? 1 : 0
    if (!want && !q.w.mesh.visible) continue
    q.w.opacity += (want - q.w.opacity) * Math.min(1, dt * (want ? 0.9 : 2.4))
    const dir = islandDirs[q.name]
    if (!dir || !q.w.mesh.visible) continue
    if (here && isGrounded) q.r = planetGroup.worldToLocal(_weatherV.copy(modelGroup.position)).length()
    q.sky.position.copy(dir).multiplyScalar(q.r)
    q.sky.quaternion.setFromUnitVectors(WORLD_UP, dir)
    q.w.much = Math.max(0.3, much)
    q.w.blow(dt, t)
    q.w.update(t, camSystem.camera, renderer.domElement.height)
  }
}

// Restore settings now that optional scene systems exist (avoids TDZ on skyDecor)
settingsOverlay.applyRestored()

// --- Procedural Character (fallback while FBX loads) ---
const character = new Character()
character.group.position.set(0, PLANET_RADIUS + 0.9, 0)
scene.add(character.group)

// --- 3D Model ---
const modelGroup = new THREE.Group()
modelGroup.position.set(0, PLANET_RADIUS + 0.9, 0)
modelGroup.rotation.order = 'YXZ'                // (so the swing can lean him about his own side-to-side line, whichever way he faces)
scene.add(modelGroup)
let fbxInScene = false

// ─── Animation controller ────────────────────────────────────────────────────
const animCtrl  = new AnimationController()
let   modelLoaded = false

// ─── Load character model + animations ──────────────────────────────────────
const LOCO_BASE      = ASSET_BASE + 'locomotionNEW/'
const gltfCharLoader = new GLTFLoader()

gltfCharLoader.load(LOCO_BASE + GAIT.body, gltf => {
  const root = gltf.scene

  // 2.2 units tall at full size, feet at y=0
  const box = new THREE.Box3().setFromObject(root)
  root.scale.setScalar(2.2 * SIZE / box.getSize(new THREE.Vector3()).y)
  const box2 = new THREE.Box3().setFromObject(root)
  root.position.y = -box2.min.y

  root.traverse(c => {
    if (!c.isMesh) return
    c.castShadow = true
    _charRoot = root
    ;(Array.isArray(c.material) ? c.material : [c.material]).forEach(mm => mm && _charFadeMats.push(mm))
    const m = c.material
    if (m && m.isMeshStandardMaterial) {
      // The Tripo material is roughness 0.9 (dead matte) — light can't make any
      // highlight, so he reads flat. Bring it down for a soft sheen that lets
      // the key/rim lights give him form and pop.
      m.roughness = 0.62
      // Re-inject his own base texture as a gentle self-glow. This lifts his
      // colours off the dark background and counters the ACES tone-mapping +
      // flat-fill wash, making him brighter and more saturated — without any
      // harsh light that would expose the mesh's surface bumps.
      if (m.map) {
        m.emissiveMap = m.map
        m.emissive.setRGB(1, 1, 1)
        m.emissiveIntensity = 0.16
        _charMats.push(m)   // tracked so the explore view can brighten his glow
      }
      m.needsUpdate = true
    }
  })

  modelGroup.add(root)
  // Its shaders compile and its textures upload in the background; it stays hidden until they have,
  // so the first frame it's drawn in costs nothing extra. The load's warm-up waits for this.
  root.visible = false
  _charPrepared = precompile(renderer, root, camSystem.camera, scene)
    .then(() => uploadTextures(renderer, texturesOf(root)))
    .then(() => { root.visible = true })
  // his see-through versions (he fades out of close-ups and Hui Sin's picture), once things are quiet
  _charPrepared.then(() => whenQuiet(() => readyToFade(root, _charFadeMats, () => root.visible && modelGroup.visible && charFade === 1))).catch(() => {})
  fbxInScene = true
  character.group.visible = false

  // Load walk + run clips (separate Tripo GLBs, same rig) in parallel, then
  // hand all three to the controller. Bone names match, so they bind directly.
  const loadGLB = p => new Promise((res, rej) => gltfCharLoader.load(p, res, undefined, rej))
  const clipOf  = r => (r.status === 'fulfilled' ? (r.value.animations[0] || null) : null)
  Promise.allSettled([
    loadGLB(LOCO_BASE + GAIT.walk),
    loadGLB(LOCO_BASE + GAIT.run),
    loadGLB(LOCO_BASE + 'idleagree.glb'),
    loadGLB(LOCO_BASE + 'idlecall.glb'),
    loadGLB(LOCO_BASE + 'idlegreet.glb'),
    loadGLB(LOCO_BASE + 'climb.glb'),
  ]).then(([w, r, a, c, g, cl]) => {
    const walkClip = clipOf(w)
    const runClip  = clipOf(r)
    if (!walkClip) console.warn('[AnimCtrl] walk.glb had no animation')
    if (!runClip)  console.warn('[AnimCtrl] run.glb had no animation')
    // Random idle variations played while standing still on the globe
    const emotes = [clipOf(a), clipOf(c), clipOf(g)].filter(Boolean)

    // idle is the static bind pose (built by the controller); walk/run animate
    // ...and the same three by name for the About emote buttons, each cut to where its gesture is
    // (the greet opens with three seconds of standing; the call holds the phone to his ear for twelve)
    const named = { greet: { clip: clipOf(g), from: 3.2, to: 7.0 }, agree: { clip: clipOf(a), from: 0.8, to: 3.7 }, call: { clip: clipOf(c), from: 2.6, to: 8.2 } }
    animCtrl.loadGlbClips(root, { idle: null, walk: walkClip, run: runClip, emotes, named, climb: clipOf(cl), loops: GAIT.loops })
    modelLoaded = true

    // how he sits and fishes: not needed to begin with, so it comes once things are quiet
    whenQuiet(async () => animCtrl.setupSeat(root, (await loadGLB(LOCO_BASE + 'seat.glb')).animations)).catch(err => console.warn('[AnimCtrl] he cannot sit down:', err))

    _handL = root.getObjectByName('L_Hand')
    _footBones.L = root.getObjectByName('L_Foot')
    _footBones.R = root.getObjectByName('R_Foot')

    // Traverse bones for About overlay mouse tracking
    root.traverse(obj => {
      if (!obj.isBone && obj.type !== 'Bone') return
      const lower = obj.name.toLowerCase()
      for (const [k, ps] of Object.entries(_ABOUT_BONE_PATTERNS)) {
        if (!_aboutBones[k] && ps.some(p => lower.includes(p))) {
          _aboutBones[k] = obj
          _aboutBase[k] = { x: obj.rotation.x, y: obj.rotation.y }
        }
      }
    })
  })

}, undefined, err => console.error(GAIT.body + ' load error:', err))

// ─── Controls ────────────────────────────────────────────────────────────────
const controls = new Controls()

// ─── Jump key ────────────────────────────────────────────────────────────────
const JUMP_VEL = 4.5   // clears about 0.45: his jump shrank a little with him
const GRAVITY  = 22
let jumpOffset   = 0
let jumpVelocity = 0
let isGrounded   = true

// ─── About overlay: single-renderer presentation mode ────────────────────────
// When true, render loop skips overwriting modelGroup position/rotation so
// GSAP can animate the character freely inside the main scene.
let presentationMode       = false
let presentationJumpOffset = 0
// True only during the E-press rise: GSAP owns the character's yaw so he turns
// to face the camera WHILE flying up (one fluid motion instead of fly-then-spin).
// The per-frame rotation lock below is suppressed while this is true.
let presentationTurning    = false
let _savedCamDist          = 14.5
// Drives the About sun/lights independently of presentationMode so they can
// rise with the character on the way up, and fade out the instant the exit
// pan-out begins (before presentationMode is released ~350 ms later).
let aboutLightsOn          = false

// Bone refs for mouse tracking (populated after GLB loads)
const _aboutBones = { head: null, neck: null, spine: null, leftEye: null, rightEye: null }
// Bind-pose rotations of the tracked bones. Head, neck and spine are set ABSOLUTELY (bind pose +
// offset): additive '+=' compounds every frame, because the mixer writes .quaternion but not .rotation,
// and twists the upper body into spaghetti.
const _aboutBase = {}
const _aboutOffsets = {
  head:     { x: 0, y: 0 },
  neck:     { x: 0, y: 0 },
  spine:    { x: 0, y: 0 },
  leftEye:  { x: 0, y: 0 },
  rightEye: { x: 0, y: 0 },
}
let _aboutMX = 0, _aboutMY = 0
document.addEventListener('mousemove', e => {
  _aboutMX =  (e.clientX / window.innerWidth)  * 2 - 1
  _aboutMY = -(e.clientY / window.innerHeight) * 2 + 1
})

const _ABOUT_BONE_PATTERNS = {
  head:     ['head'],
  neck:     ['neck'],
  spine:    ['spine1', 'spine2', 'spine'],
  leftEye:  ['lefteye', 'eye.l', 'eye_l', 'eyel', 'left_eye'],
  rightEye: ['righteye', 'eye.r', 'eye_r', 'eyer', 'right_eye'],
}
const _ABOUT_TRACK_CFG = {
  head:  { yaw: 0.35, pitch: 0.22, lerp: 0.08, yc: 0.45, pc: 0.30 },
  neck:  { yaw: 0.18, pitch: 0.10, lerp: 0.06, yc: 0.25, pc: 0.18 },
  spine: { yaw: 0.06, pitch: 0.03, lerp: 0.04, yc: 0.12, pc: 0.08 },
  eyes:  { yaw: 0.55, pitch: 0.35, lerp: 0.14, yc: 0.35, pc: 0.25 },
}

function _applyAboutTracking() {
  const { clamp, lerp } = THREE.MathUtils
  const mx = _aboutMX, my = _aboutMY
  const parts = [
    { key: 'head',  bone: _aboutBones.head,  cfg: _ABOUT_TRACK_CFG.head  },
    { key: 'neck',  bone: _aboutBones.neck,  cfg: _ABOUT_TRACK_CFG.neck  },
    { key: 'spine', bone: _aboutBones.spine, cfg: _ABOUT_TRACK_CFG.spine },
  ]
  for (const { key, bone, cfg } of parts) {
    if (!bone) continue
    const off = _aboutOffsets[key]
    off.y = lerp(off.y, clamp(mx * cfg.yaw,   -cfg.yc, cfg.yc), cfg.lerp)
    off.x = lerp(off.x, clamp(my * cfg.pitch, -cfg.pc, cfg.pc), cfg.lerp)
    const base = _aboutBase[key] || { x: 0, y: 0 }
    bone.rotation.y = base.y + off.y
    bone.rotation.x = base.x + off.x
  }
  const ec = _ABOUT_TRACK_CFG.eyes
  for (const key of ['leftEye', 'rightEye']) {
    const bone = _aboutBones[key]
    if (!bone) continue
    const off = _aboutOffsets[key]
    off.y = lerp(off.y, clamp( mx * ec.yaw,   -ec.yc, ec.yc), ec.lerp)
    off.x = lerp(off.x, clamp(-my * ec.pitch, -ec.pc, ec.pc), ec.lerp)
    bone.rotation.y += off.y
    bone.rotation.x += off.x
  }
}

let spaceHeld = false
document.addEventListener('keydown', e => {
  if (e.key !== ' ' && e.key !== 'Spacebar') return
  // Don't fight text inputs / overlays
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
  if (isAnyOverlayOpen() || ui.isPanelOpen()) return
  e.preventDefault()
  spaceHeld = true
  tryJump()
})
document.addEventListener('keyup', e => {
  if (e.key === ' ' || e.key === 'Spacebar') spaceHeld = false
})

function tryJump() {
  if (!isGrounded || !modelLoaded) return
  if (sat()) { sat().stand(); return }                               // up out of the chair, or off the swing, first

  // triggerJump picks the right variant (idle/walk/run jump) automatically
  if (!animCtrl.triggerJump()) return

  jumpVelocity = JUMP_VEL
  isGrounded   = false
  _jumpSounding = true
  sfx.jump()
}
let _jumpSounding = false   // a player jump is in the air (so the landing thumps)
let _teleDest     = null    // where the current warp lands (islands flown past stay quiet)
let _stepTimer    = 0       // seconds to the next footstep (stand-in character only)
let _sinceMoving  = 1       // seconds since movement input stopped

// Footsteps follow the animation, not a timer: each foot's height above the
// character's root is tracked, and a step plays on the frame the foot stops
// falling (its touchdown), as long as that's in the bottom third of its swing.
// It re-arms once the foot lifts again, so one contact is one step. The
// swing's floor and ceiling relax slowly, so walk and run each re-fit.
const _footBones = { L: null, R: null }
let _handL = null                             // the hand that holds the fishing rod
const _footSt    = { L: { down: true, lo: Infinity, hi: -Infinity, y: 0, falling: false },
                     R: { down: true, lo: Infinity, hi: -Infinity, y: 0, falling: false } }
const _footV     = new THREE.Vector3()
const _ringP = new THREE.Vector3(), _ringN = new THREE.Vector3(), _ringQ = new THREE.Quaternion()
let _stillRing = 0.5        // seconds to the next slow ring while he stands on the water

/**
 * A ring on the water under a point near him (a foot, his middle), given where it is in the world.
 * The sea is firm under him; the rings are what say that this is on purpose (scene/Ripples.js).
 */
function ringAt(world, size, life, strength) {
  // the water under that point itself, not under his middle: the sea is made of flat faces, and a foot
  // can be over the next one (the ring then bends to whatever faces it spreads across: scene/Ripples.js)
  const f = footing.ready ? footing.floorAt(world.x, world.z, world.y + 0.6 * SIZE) : null
  if (!f || f.y < world.y - 0.6 * SIZE || !footing.water.has(f.object)) return
  _ringN.set(f.nx, f.ny, f.nz).applyQuaternion(_ringQ.copy(planetGroup.quaternion).invert())
  planetGroup.worldToLocal(_ringP.set(world.x, f.y, world.z))
  ripples.spawn(_ringP, _ringN, size, life, strength)
}

// Sets a point of the planet down on the sea under it (for the rings: scene/Ripples.js)
const _ringRay = new THREE.Raycaster(), _ringO = new THREE.Vector3(), _ringC = new THREE.Vector3()
_ringRay.firstHitOnly = true
ripples.seaAt = (p) => {
  if (!footing.ready || !footing.water.size) return false
  _ringC.setFromMatrixPosition(planetGroup.matrixWorld)
  planetGroup.localToWorld(_ringO.copy(p).setLength(p.length() + 1.5))
  _ringRay.ray.origin.copy(_ringO)
  _ringRay.ray.direction.copy(_ringC).sub(_ringO).normalize()
  _ringRay.far = 4
  let best = null
  for (const m of footing.water) { const hit = _ringRay.intersectObject(m, false)[0]; if (hit && (!best || hit.distance < best.distance)) best = hit }
  if (!best) return false
  planetGroup.worldToLocal(p.copy(best.point))
  return true
}

/**
 * A print in the snow under a point near him (a foot, one of Lucky's paws), given where it is in the
 * world. Arctic's snow and Desert's sand take one (scene/Snowprints.js), and it is gone in half a minute.
 */
const BOOT_LENGTH = 0.40 * SIZE, PAW_LENGTH = 0.15 * SIZE
const _printTo = new THREE.Vector3()
const _printLast = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]   // per foot, and Lucky's two pairs
const _printToe = new THREE.Vector3(), _printHeel = new THREE.Vector3()
function printAt(world, kind, length, depth, turn = modelGroup.rotation.y, last = kind) {
  if (!footing.ready) return
  // The ground under the print itself, not under Eric's middle: Lucky trots a few steps off, the planet
  // curves away and the snow is made of flat faces, so a print laid on the face under Eric hung in the
  // air or sank (Eric, 26 Dec 2026: line them up properly).
  const reach = 0.5 * SIZE
  const f = footing.floorAt(world.x, world.z, world.y + reach)
  if (!f || f.y < world.y - reach || f.steep || footing.water.has(f.object)) return
  const island = meshToIsland.get(f.object) ?? getIslandAncestor(f.object)
  const prints = island === ARCTIC_ISLAND ? snowprints : island === DESERT_ISLAND ? sandprints : null
  if (!prints) return
  const y = f.y
  _ringN.set(f.nx, f.ny, f.nz)
  // its toe and its heel each on the ground under them, so a print across a crease lies along both faces;
  // one that would hang over a ledge or run up a rock is not pressed at all
  const sx = Math.sin(turn), cz = Math.cos(turn), half = length * 0.5
  const toe = footing.floorAt(world.x + sx * half, world.z + cz * half, y + reach)
  if (!toe || footing.water.has(toe.object)) return
  _printToe.set(world.x + sx * half, toe.y, world.z + cz * half)
  const heel = footing.floorAt(world.x - sx * half, world.z - cz * half, y + reach)
  if (!heel || footing.water.has(heel.object)) return
  _printHeel.set(world.x - sx * half, heel.y, world.z - cz * half)
  const mid = (_printToe.y + _printHeel.y) / 2
  if (Math.abs(_printToe.y - _printHeel.y) > length * 0.7 || Math.abs(y - mid) > 0.05 * SIZE) return
  _ringP.set(world.x, Math.max(y, mid), world.z)
  planetGroup.worldToLocal(_ringP)
  // walking on the spot against a wall presses no new print
  if (last >= 0) { if (_printLast[last].distanceToSquared(_ringP) < 0.012) return; _printLast[last].copy(_ringP) }
  _ringQ.copy(planetGroup.quaternion).invert()
  _ringN.applyQuaternion(_ringQ)
  _printTo.copy(_printToe).sub(_printHeel).applyQuaternion(_ringQ)
  prints.spawn(_ringP, _ringN, _printTo, kind, length, depth)
}

/** The middle of a boot's sole, in the world. (The foot's bone is at his ankle, near the heel: a ring or a print centred there sat behind the boot.) */
const SOLE_AHEAD = 0.075 * SIZE
function soleAt(side) {
  const t = modelGroup.rotation.y
  _footBones[side].getWorldPosition(_footV)
  _footV.x += Math.sin(t) * SOLE_AHEAD; _footV.z += Math.cos(t) * SOLE_AHEAD
  return _footV
}

/** He has come down from a jump or a climb. */
function landed() {
  sfx.land(onWater ? 'sea' : activeIslandName)
  if (onWater) ringAt(modelGroup.position, 2.3, 1.9, 1)
  else if (_footBones.L && _footBones.R) {
    printAt(soleAt('L'), BOOT_L, BOOT_LENGTH, 1, undefined, -1)
    printAt(soleAt('R'), BOOT_R, BOOT_LENGTH, 1, undefined, -1)
  }
}

function stepFromFeet(dt, allowed, sprint) {
  for (const side of ['L', 'R']) {
    const st = _footSt[side]
    _footBones[side].getWorldPosition(_footV)
    modelGroup.worldToLocal(_footV)
    const y  = _footV.y
    const dy = y - st.y
    st.y = y
    st.lo = Math.min(y, st.lo + dt * 0.15)
    st.hi = Math.max(y, st.hi - dt * 0.15)
    const swing = st.hi - st.lo
    const wasFalling = st.falling
    st.falling = dy < -1e-4
    if (swing < 0.04) { st.down = true; st.pressed = true; continue }     // standing still
    // a print in the snow each time the foot comes down into the bottom of its swing (a looser test
    // than the sound's: a step that makes no sound still leaves its mark)
    const touched = !st.down && wasFalling && !st.falling && y < st.lo + swing * 0.35
    if (!st.pressed && (touched || y < st.lo + swing * 0.2)) {      // (or, at the latest, when the step sounds: no step goes without its print)
      st.pressed = true
      if (allowed) printAt(soleAt(side), side === 'L' ? BOOT_L : BOOT_R, BOOT_LENGTH, sprint ? 0.92 : 0.78)
    } else if (st.pressed && y > st.lo + swing * 0.5) st.pressed = false
    if (touched) {
      st.down = true
      if (allowed) {
        sfx.footstep(onWater ? 'sea' : activeIslandName, sprint, side === 'L' ? -1 : 1)
        if (onWater) ringAt(soleAt(side), sprint ? 1.25 : 1.0, 1.5, 1)
      }
    } else if (st.down && y > st.lo + swing * 0.45) {
      st.down = false
    }
  }
}

/**
 * The same facing as `to`, written as the angle nearest `from`. His heading and the camera's angle
 * both keep counting whole turns as he walks in circles, so turning him "to" one of them could spin
 * him round as many times as he had circled. This way he never turns more than half way round.
 */
function shortTurn(from, to) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

// ─── Shared "open island panel" logic ────────────────────────────────────────
function openIslandPanel() {
  if (islandUIState !== 'near' || !activeIslandName) return
  if (activeIslandName === LAVA_ISLAND && lavaWorks && lavaWorks.last >= 0) openStrataAt(lavaWorks.roles[lavaWorks.last])   // Strata opens at the layer whose column he last passed
  islandUIState = 'detail'
  ui.hidePopup()

  if (activeIslandName === 'meadow_island') {
    sfx.open('card', 'meadow_island')
    luckyWatchHim()                      // Lucky stays on the grass and watches him go up
    // 1. Character jumps up from the planet — the same one the player sees
    if (modelLoaded) {
      animCtrl.triggerJump()
      jumpVelocity = JUMP_VEL * 2.5
      isGrounded   = false

      // Turn to face the camera WHILE rising, so the lift and the flip read as
      // ONE motion instead of "fly up, then spin". presentationTurning hands
      // yaw ownership to GSAP for the duration of the rise — the per-frame
      // rotation lock is suppressed while it's true. power2.out front-loads the
      // turn so he's essentially facing camera by the time he reaches the top,
      // then a gentle settle. (camera sits at yaw _yaw behind char → -_yaw faces it)
      if (fbxInScene) {
        presentationTurning = true
        gsap.killTweensOf(modelGroup.rotation)
        gsap.to(modelGroup.rotation, { y: shortTurn(modelGroup.rotation.y, -camSystem._yaw), duration: 0.5, ease: 'power2.out' })
      }
    }

    // 2. Camera starts zooming in immediately (same frame as the jump). If a
    //    hop from the night shell is still easing the camera back, finish that
    //    first so the About zoom saves the real resting distance.
    if (_distRestoreTo != null) {
      gsap.killTweensOf(camSystem, '_distTarget')
      camSystem._distTarget = _distRestoreTo
      _distRestoreTo = null
    }
    _savedCamDist = camSystem._distTarget
    camSystem._distTarget = 2.5 * SIZE  // closer = character bigger on screen

    // 3. ~360 ms later (near apex of the jump): freeze character floating in
    //    mid-air. The turn (started on E press) is already settling, so we just
    //    hand the freeze to presentationMode and open the CSS overlay.
    setTimeout(() => {
      presentationMode       = true
      presentationJumpOffset = jumpOffset
      isGrounded             = true   // triggers idle-breathing crossfade
      presentationTurning    = false  // presentationMode now owns the transform

      // Clear tracking offsets so there's no jump on first frame
      for (const v of Object.values(_aboutOffsets)) { v.x = 0; v.y = 0 }

      refreshAboutCards()
      aboutOverlay.open()
      // Lights come on only now — after he's up at the top, not on E press
      aboutLightsOn = true
    }, 360)

    return
  }

  if (activeIslandName === ARCTIC_ISLAND && openHuiSinStage()) return
  ui.openPanel(ISLANDS[activeIslandName], activeIslandName)
}


function closeIslandPanel() {
  if (islandUIState !== 'detail') return
  islandUIState = 'near'
  ui.closePanel()
  if (activeIslandName) ui.showPopup(ISLANDS[activeIslandName], activeIslandName)
}

// ─── Hopping between islands from inside a panel (‹ › and arrow keys) ───────
// The order walks the planet: start at the meadow, then always step to the
// nearest island not yet in the list, so › is a short hop to a neighbour and
// the "02 / 06" label counts the same way you'd walk it.
let HOP_ORDER  = []
let _satFree = false
let _hopTarget = null
let _hopLandedAt = 0   // when the hop's teleport finished; 0 while still flying
// The six in the order you walk them. It used to be worked out from how near each island's middle is
// to the last one, and Mountain and the Pirate Ship are almost exactly as far from Arctic as each other,
// so a small change to an island's outline could swap them. Written down, it cannot.
function computeHopOrder() {
  const left = ISLAND_NAMES.filter(n => islandDirs[n])
  if (!left.length) return
  if (WALK_ORDER.every(n => left.includes(n)) && left.length === WALK_ORDER.length) {
    HOP_ORDER = WALK_ORDER.slice()
    ui.setIslandOrder(HOP_ORDER)
    return
  }
  // a world with islands missing or added: nearest neighbour from Meadow
  const order = [left.includes('meadow_island') ? 'meadow_island' : left[0]]
  left.splice(left.indexOf(order[0]), 1)
  while (left.length) {
    const from = islandDirs[order[order.length - 1]]
    let best = 0
    for (let i = 1; i < left.length; i++) {
      if (islandDirs[left[i]].dot(from) > islandDirs[left[best]].dot(from)) best = i
    }
    order.push(left.splice(best, 1)[0])
  }
  HOP_ORDER = order
  ui.setIslandOrder(order)
}

function hopIsland(dir) {
  if (islandUIState !== 'detail' || isTeleporting || !HOP_ORDER.includes(activeIslandName)) return
  islandUIState = 'near'
  ui.closePanel()
  hopFrom(activeIslandName, dir)
}

/** Teleport to the island after (dir 1) or before (dir -1) `from` and open it on landing. */
function hopFrom(from, dir) {
  const i = HOP_ORDER.indexOf(from)
  if (i < 0 || isTeleporting || HOP_ORDER.length < 2) return
  const next = HOP_ORDER[(i + dir + HOP_ORDER.length) % HOP_ORDER.length]
  _hopTarget   = next
  _hopLandedAt = 0
  startTeleport(next)
}

// ── About: Character Select ─────────────────────────────────────────────────
// Emotes: greet, agree and call are the clips Eric made for this rig, each played from where its gesture starts.
let _aboutTrackHold = 0          // until then, head tracking yields to an emote clip
let _aboutTrackHeld = false
function aboutEmote(name) {
  if (!aboutOverlay.isOpen() || !presentationMode || !modelLoaded) return
  const dur = animCtrl.playEmote(name)
  if (dur) { _aboutTrackHold = performance.now() + (dur + 0.4) * 1000; _aboutTrackHeld = true }
  return dur
}
/** His head follows the pointer, except while an emote clip is using it. */
function aboutTrackingTick() {
  if (performance.now() < _aboutTrackHold) return
  if (_aboutTrackHeld) {
    _aboutTrackHeld = false
    // pick the tracking up from wherever the clip left his head, so nothing snaps
    for (const key of ['head', 'neck', 'spine']) {
      const bone = _aboutBones[key], base = _aboutBase[key], cfg = _ABOUT_TRACK_CFG[key]
      if (!bone || !base) continue
      _aboutOffsets[key].y = THREE.MathUtils.clamp(bone.rotation.y - base.y, -cfg.yc, cfg.yc)
      _aboutOffsets[key].x = THREE.MathUtils.clamp(bone.rotation.x - base.x, -cfg.pc, cfg.pc)
    }
  }
  _applyAboutTracking()
}
/** Where his head is on screen: his speech bubble sits beside it. */
const _aboutHeadV = new THREE.Vector3()
function tickAboutAnchor() {
  if (_aboutBones.head) { _aboutBones.head.getWorldPosition(_aboutHeadV); _aboutHeadV.y += 0.14 * SIZE }
  else { modelGroup.getWorldPosition(_aboutHeadV); _aboutHeadV.y += 1.9 * SIZE }
  const up = _aboutHeadV.y
  _aboutHeadV.project(camSystem.camera)
  const x = (_aboutHeadV.x * 0.5 + 0.5) * window.innerWidth, y = (-_aboutHeadV.y * 0.5 + 0.5) * window.innerHeight
  // the top of his hair, the same way (the bubble sits above it on phones)
  _aboutHeadV.unproject(camSystem.camera); _aboutHeadV.y = up + 0.5 * SIZE; _aboutHeadV.project(camSystem.camera)
  aboutOverlay.setAnchor(x, y, (-_aboutHeadV.y * 0.5 + 0.5) * window.innerHeight)
}
/** The quest log and the music card, as things stand right now. */
function refreshAboutCards() {
  const order = HOP_ORDER.length ? HOP_ORDER : ISLAND_NAMES
  aboutOverlay.setQuests(order.map(name => ({
    name, title: ISLANDS[name].section, where: ISLANDS[name].name, color: ISLANDS[name].color,
    found: visitedIslands.has(name), here: name === 'meadow_island',
  })))
  syncAboutMusic()
}
/** A quest was pressed: close About, let him drop, then warp there and open it. */
function warpFromAbout(name) {
  if (_aboutHopPending || !aboutOverlay.isOpen() || !islandDirs[name]) return
  _aboutHopPending = true
  aboutOverlay.close()
  setTimeout(() => {
    _aboutHopPending = false
    _hopTarget   = name
    _hopLandedAt = 0
    startTeleport(name)
  }, reducedMotion ? 380 : 680)
}
// Now playing: one of the Jukebox's own records, played here at a gentle level.
const ABOUT_OWNER = 'about'
let _aboutTrack = 0
function syncAboutMusic() {
  aboutOverlay.setMusic({ title: HOUSE_LOOPS[_aboutTrack].title, playing: audio.isPlaying(ABOUT_OWNER), soundOn: audio.soundOn })
}
async function aboutMusic(action) {
  const wasPlaying = audio.isPlaying(ABOUT_OWNER)
  if (action === 'next') _aboutTrack = (_aboutTrack + 1) % HOUSE_LOOPS.length
  if (action === 'toggle' && wasPlaying) { audio.stop(ABOUT_OWNER); audio.setLevel(audio.fullLevel); syncAboutMusic(); return }
  if (action === 'next' && !wasPlaying) { sfx.click(); syncAboutMusic(); return }      // nothing on: just flip to the next record
  const pattern = await fetchPattern(HOUSE_LOOPS[_aboutTrack])
  if (pattern && aboutOverlay.isOpen()) { audio.setLevel(0.55, true); audio.play(pattern, ABOUT_OWNER) }
  syncAboutMusic()
}

// The About screen (meadow) has its own chrome, so it hops through here: close
// it, let the character's drop finish (onStartClose: 200 ms + 400 ms turn),
// then fly on.
let _aboutHopPending = false
function hopFromAbout(dir) {
  if (_aboutHopPending || !aboutOverlay.isOpen()) return
  _aboutHopPending = true
  aboutOverlay.close()
  setTimeout(() => {
    _aboutHopPending = false
    hopFrom('meadow_island', dir)
  }, reducedMotion ? 380 : 680)
}

/** Called every frame: once a hop's teleport lands, open the island it landed on. */
function tickHop() {
  if (!_hopTarget || isTeleporting) return
  if (!_hopLandedAt) _hopLandedAt = performance.now()
  if (activeIslandName === _hopTarget && islandUIState === 'near' && !isAnyOverlayOpen()) {
    _hopTarget = null
    openIslandPanel()
  } else if (performance.now() - _hopLandedAt > 1500) {
    _hopTarget = null   // landed somewhere unexpected; just leave the player there
    if (activeIslandName && islandUIState === 'near') ui.showPopup(ISLANDS[activeIslandName], activeIslandName)
  }
}

// World-side half of each panel shell (the DOM half lives in ui/panelShells.js).
//   frost  the world slides left so the planet stays in view beside the pane
//   night  the camera pulls far back so the planet shrinks into space
//   eruption the ground gives a short shake as the embers burst
const _viewShift = { x: 0, appliedX: 0, w: 0, h: 0 }
let _nightSavedDist = null
let _distRestoreTo  = null   // where a closing night shell is still easing the camera back to
function applyViewShift() {
  const cam = camSystem.camera
  const w = window.innerWidth, h = window.innerHeight
  const x = Math.round(_viewShift.x * 10) / 10
  if (x === _viewShift.appliedX && w === _viewShift.w && h === _viewShift.h) return
  _viewShift.appliedX = x; _viewShift.w = w; _viewShift.h = h
  if (Math.abs(x) < 0.5) cam.clearViewOffset()
  else cam.setViewOffset(w, h, x, 0, w, h)
}
function shellWorldFx(phase, shell, card) {
  const open = phase === 'open'
  if (open) sfx.open(shell, activeIslandName)
  else      sfx.close(shell, activeIslandName)
  if (shell === 'frost') {
    // Centre the planet in the space the pane leaves free (desktop only).
    let target = 0
    if (open && window.innerWidth > 640) {
      const r = card.getBoundingClientRect()
      target = Math.max(0, (window.innerWidth - r.left) / 2)
    }
    gsap.to(_viewShift, {
      x: target,
      duration: reducedMotion ? 0 : (open ? 0.85 : 0.55),
      ease: open ? 'power3.out' : 'power2.inOut',
      overwrite: true,
    })
  } else if (_viewShift.x !== 0) {
    gsap.to(_viewShift, { x: 0, duration: reducedMotion ? 0 : 0.5, ease: 'power2.inOut', overwrite: true })
  }

  if (shell === 'night') {
    if (open) {
      if (_nightSavedDist == null) _nightSavedDist = camSystem._distTarget
      gsap.to(camSystem, { _distTarget: 58, duration: reducedMotion ? 0 : 1.3, ease: 'power2.inOut', overwrite: true })
    } else if (_nightSavedDist != null) {
      _distRestoreTo = _nightSavedDist
      gsap.to(camSystem, {
        // eases in as well as out, so the planet is still far off when the night sky clears
        // and you see it come back up to meet you (it used to be home before the sky had faded)
        _distTarget: _nightSavedDist, duration: reducedMotion ? 0 : 0.95, ease: 'power2.inOut', overwrite: true,
        onComplete: () => { _distRestoreTo = null },
      })
      _nightSavedDist = null
    }
  }

  if (shell === 'eruption' && open && !reducedMotion) {
    const cv = document.getElementById('canvas')
    cv?.animate([
      { transform: 'translate(0, 0)' },
      { transform: 'translate(-3px, 2px)' },
      { transform: 'translate(3px, -1px)' },
      { transform: 'translate(-2px, 1px)' },
      { transform: 'translate(1px, 0)' },
      { transform: 'translate(0, 0)' },
    ], { duration: 340, delay: 140, easing: 'linear' })
  }
}

// ─── Opening whatever point of interest you're standing next to ─────────────
function openPoi(poi = activePoi) {
  if (!poi || isAnyOverlayOpen() || ui.isPanelOpen()) return
  poi.found = true
  poi.marker.setDiscovered(true)
  _subPromptPoi = null
  ui.hideSubPopup()
  poi.open()
}

// Popup tap / click callback (works for both mouse and touch)
ui.onPopupTap    = openIslandPanel
ui.onSubPopupTap = openPoi

/**
 * Dev only (scripts/capture-loader-planet.mjs): the loader's stand-in picture. The planet exactly as
 * the loading view shows it (its pose, its lights, the islands not yet found), from where the loading
 * camera parks, on a transparent background. A second renderer, so the page's canvas is untouched.
 * @returns {string} a PNG data URL
 */
function shootLoaderPlanet(size = 1536) {
  if (!import.meta.env.DEV) return ''
  const r2 = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  r2.setPixelRatio(1)
  r2.setSize(size, size, false)
  r2.toneMapping = renderer.toneMapping
  r2.toneMappingExposure = renderer.toneMappingExposure
  r2.outputColorSpace = renderer.outputColorSpace
  r2.shadowMap.enabled = renderer.shadowMap.enabled
  r2.shadowMap.type = renderer.shadowMap.type
  r2.setClearColor(0x000000, 0)
  const cam = new THREE.PerspectiveCamera(STAND_IN_FOV, 1, 0.1, 2000)
  cam.position.set(0, 0, LOADER_EYE)
  cam.lookAt(0, 0, 0)
  const bg = scene.background
  scene.background = null
  const hidden = []
  for (const c of scene.children) {
    if (c === planetGroup || c.isLight || c.isCamera || c === lighting.sceneGroup || !c.visible) continue
    c.visible = false
    hidden.push(c)
  }
  r2.render(scene, cam)
  const url = r2.domElement.toDataURL('image/png')
  for (const c of hidden) c.visible = true
  scene.background = bg
  r2.dispose()
  r2.forceContextLoss()
  return url
}

if (import.meta.env.DEV) {
  // Dev-only probe for tuning the poi triggers. Stripped from the build.
  window.__ew = {
    get island() { return activeIslandName },
    // Walking rules (character/Footing.js): what each thing is, where he stands, and a way to stand him somewhere.
    get footing() { return footing },
    // The sea (scene/Afloat.js): what moves on it, and `bottle()` sets the bottle adrift a few steps from him
    get afloat() { return afloat },
    get ship() { return pirateShip },
    get prints() { return snowprints },
    get sandprints() { return sandprints },
    get hearth() { return hearth },
    get critters() { return critters },
    get tricks() { return { canPat: canPat(), pat: patLucky, fetch: _fetch && { phase: _fetch.phase, t: _fetch.t }, fetchIn: _fetchIn, stay: _luckyStay, ball: { carried: snowball.carried, lying: snowball.lying, shown: snowball.mesh.visible }, sitting: !!lucky?.sitting } },
    get cam() { return camSystem },
    get cannon() { return cannon },
    get broadside() { return broadside },
    get fireworks() { return fireworks }, luck,
    get dolphins() { return dolphins },
    fire(show) { return show ? fireShow(show) : cannon?.fire() },
    get onWater() { return onWater },
    bottle: (near = true) => { makeBottle(); return castBottle(true, near) },
    get bottleAt() { return bottle?.out ? bottle.group.position.clone().normalize().toArray() : null },
    get anim() { return animCtrl },
    set size(v) { _trySize = v },
    get stand() {
      const here = new THREE.Vector3(0, 1, 0).applyQuaternion(planetGroup.quaternion.clone().invert())
      return { y: floorY, jump: jumpOffset, heading, turn: modelGroup.rotation.y, speed: walkVel, island: activeIslandName, at: here.toArray().map(v => +v.toFixed(5)) }
    },
    // Stand him over a point of the planet (a direction in the planet's own space), facing `h`
    put: (dir, h = heading) => {
      planetGroup.quaternion.setFromUnitVectors(new THREE.Vector3().fromArray(dir).normalize(), new THREE.Vector3(0, 1, 0))
      planetGroup.updateMatrixWorld(true)
      heading = h; walkVel = 0; jumpOffset = 0; jumpVelocity = 0; isGrounded = true; floorY = null
    },
    // Turn him to face a point of the planet (planet space) without stopping him: a scripted walk steers with it
    faceTo: (at) => { const w = planetGroup.localToWorld(new THREE.Vector3().fromArray(at)); heading = Math.atan2(w.x, -w.z); return Math.hypot(w.x, w.z) },
    // Where Hui Sin would stand for a given turn and distance (in the world file's own space), for tuning
    spotFor: (turn, out) => { const sp = huiSinSpot(turn, out); return sp && planetModel.worldToLocal(planetGroup.localToWorld(sp.position.clone())).toArray() },
    // Where the world and the props built onto it ended up (to compare before and after a new world file)
    get world() {
      if (!planetModel) return null
      const at = (o) => o ? planetModel.worldToLocal(o.getWorldPosition(new THREE.Vector3())).toArray().map(v => +v.toFixed(4)) : null
      return {
        scale: planetModel.scale.x, position: planetModel.position.toArray(),
        dirs: Object.fromEntries(Object.entries(islandDirs).map(([k, v]) => [k, v.toArray().map(n => +n.toFixed(4))])),
        counts: Object.fromEntries(Object.entries(islandMeshes).map(([k, v]) => [k, v.length])),
        order: HOP_ORDER,
        // how bright each island's code-built props are right now (1 awake, about 0.5 asleep)
        lit: Object.fromEntries(Object.entries(islandLit).map(([k, list]) => [k, list.map(e => {
          const m = [...e.mats].find(x => x._litColor.r > 0.05)
          return m ? +(m.color.r / m._litColor.r).toFixed(2) : null
        })])),
        props: { board: at(doodleBoard?.group), jukebox: at(jukeboxProp?.group), huiSin: at(huiSin?.group), lucky: at(lucky?.group), photo: at(photoPost?.group), phone: at(phoneBox?.group) },
      }
    },
    get near()   { return activePoi?.key ?? null },
    get pois() {
      return POIS.map(p => ({
        key:    p.key,
        island: p.island,
        range:  +p.range.toFixed(2),
        dist:   +p.marker.distanceTo(modelGroup.position).toFixed(2),
        at:     pacesAt(p.island, planetGroup.worldToLocal(p.marker.group.getWorldPosition(new THREE.Vector3())))?.map(n => +n.toFixed(2)),
        near:   p.near,
        found:  p.found,
      }))
    },
    // Force one open without walking to it: __ew.openPoi('wall')
    openPoi: (key) => openPoi(POIS.find(p => p.key === key)),
    // Warp to an island and open its panel: __ew.dive('lava_island')
    dive: (name) => {
      closeAnyOpenOverlay()
      if (islandUIState === 'detail') { islandUIState = 'near'; ui.closePanel() }
      if (activeIslandName === name) { openIslandPanel(); return }
      _hopTarget = name
      _hopLandedAt = 0
      startTeleport(name)
    },
    hop: (dir) => hopIsland(dir),
    shootingStars,
    glow,
    sfx,
    worldJukebox,
    get jukebox() { return jukeboxProp },
    get board() { return doodleBoard },
    get lucky() { return lucky },
    get me() { return modelGroup.position },
    get where() { return { island: activeIslandName, onWater, grounded: isGrounded, heading: modelGroup.rotation.y } },
    get audioOwner() { return audio.owner },
    feet: () => ({ L: { ..._footSt.L }, R: { ..._footSt.R } }),
    get order() { return HOP_ORDER.slice() },
    // for taking pictures of the world: the scene, the camera, his model
    get scene() { return scene },
    get planet() { return planetGroup },
    get renderer() { return renderer },
    get model() { return planetModel },
    get islands() { return islandObjects },
    get camera() { return camSystem.camera },
    get char() { return _charRoot },
    get cam() { return camSystem },
    get about() { return aboutOverlay },
    get approach() { return loaderApproach },
    get THREE() { return THREE },
    // Hui Sin, for testing: __ew.huisin.wave(), .nod(), .talk(true), .think(true), .hop(), .shake(), and
    // __ew.huisin.place(turnDeg, out) to try another spot round the igloo
    get huisin() { return huiSin },
    huisinPlace(turnDeg, out, faceDeg, waitRight = WAIT_RIGHT, waitBack = WAIT_BACK) {
      const spot = huiSinSpot(turnDeg, out, faceDeg)
      if (!spot || !huiSin) return false
      standOnPlanet(huiSin.group, spot.position, spot.quaternion)
      if (photoPost) placePhotoPost(spot)
      const wait = !luckyFriend && lucky && surfaceAt(ARCTIC_ISLAND, planetGroup.localToWorld(besideHuiSin(spot, waitRight, waitBack)))
      if (wait) { luckySpots = [wait]; placeLucky(0) }
      return true
    },
    get stage() { return hsStage },
    get photoPost() { return photoPost },
    get phone() { return phoneBox },
    get calls() { return phoneCalls },
    get desert() { return desertLife },
    get meadow() { return meadowLife },
    get waypost() { return waypost },
    get cairns() { return cairns },
    get peak() { return peak },
    get scope() { return { eye: _scEye, lens: _scLens, tube: _scTube } },
    get volcano() { return volcano },
    get builtGround() { return builtGround },
    get summit() { return summit },
    get lava() { return lavaWorks },
    get stars() { return starGuide },
    get scopeAt() { return _scAt },
    openStars: openStarGuide,
    eruptLava,
    groundAt,
    pacesAt,
    get fishing() { return fishing },
    get swing() { return { tree: swingTree, on: swinging } },
    get hoop() { return hoop }, get rally() { return rally },
    get camp() { return baseCamp }, get goat() { return goat }, get flags() { return prayerFlags }, get book() { return summitBook }, logbook, get glider() { return paraglider }, get glide() { return gliding },
    get forge() { return forge }, get lagoon() { return lagoon }, get obsidian() { return obsidian }, get stone() { return coolStone }, erupt: () => eruptLava(),
    get desk() { return desk },
    typing: typingDesk,
    openDesk, exitDesk,
    get message() { return messageLeaves },
    // Lucky, for testing: __ew.lucky.goto(0) turns the planet so waiting spot 0 is under you,
    // __ew.lucky.here() sits him beside you, __ew.lucky.forget() has him waiting again next load
    lucky: {
      get state() { return { ready: !!lucky?.ready, friend: luckyFriend, spots: luckySpots.length, spot: luckySpot, near: !!luckyPoi?.near, busy: !!lucky?.busy, side: _luckySide, watching: _luckyWatching } },
      get group() { return lucky?.group },
      goto(i) {
        const w = planetGroup.localToWorld(luckySpots[i].position.clone()).normalize()
        planetGroup.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(w, WORLD_UP))
      },
      here() {
        const spot = surfaceAt(ARCTIC_ISLAND, modelGroup.position.clone().add(new THREE.Vector3(1.25, 0, 0.5)))
        if (!spot) return false
        luckySpots.push(spot); placeLucky(luckySpots.length - 1)
        return true
      },
      hello: () => helloLucky(),
      forget() { try { localStorage.removeItem(LUCKY_KEY) } catch { /* fine */ } },
      home() { _luckyUntil = 0 },                    // his time is up: he goes home as soon as Eric is free
    },
    // the things that undo themselves, for testing: __ew.kept.flagDown() ends the flag's time
    kept: {
      get state() { return { flag: summit?.state, flagLeft: Math.round((_flagUntil - Date.now()) / 1000), lucky: luckyFriend, luckyLeft: Math.round((_luckyUntil - Date.now()) / 1000), home: _luckyHome, fireworksFound: luck.seen.size, chain: luck.chain } },
      flagDown() { _flagUntil = 0 },
    },
    get rings() { return poiRings.map(r => ({ key: r.poi.key, laid: r.laid, shown: +r.ring.shown.toFixed(2), dashes: r.ring._dashes.filter(e => !e.off).length, of: r.ring._dashes.length, at: (() => { const p = r.at(Math.max(0, r.which ? r.which() : 0), new THREE.Vector3()); if (!p) return null; if (r.parent) planetGroup.worldToLocal(r.parent.localToWorld(p)); return p.toArray() })() })) },
  }
}
// ✕ / backdrop click inside the world panel → run the canonical close so
// islandUIState resyncs and the approach prompt returns.
ui.onClosePanel = closeIslandPanel
ui.onHop        = hopIsland
aboutOverlay.onHop = hopFromAbout
aboutOverlay.onEmote = aboutEmote
aboutOverlay.onWarp  = warpFromAbout
aboutOverlay.onMusic = aboutMusic
aboutOverlay.onBlip  = (ch, n) => sfx.talk(ch, n)
ui.onShell      = shellWorldFx

// ─── Island interaction keys + global ESC + M for map ────────────────────────
document.addEventListener('keydown', e => {
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
  const key = e.key.toLowerCase()

  // ESC always closes the topmost layer (overlays first, then detail panel)
  if (e.key === 'Escape') {
    if (closeAnyOpenOverlay()) { e.preventDefault(); return }
    if (sat()) { sat().stand(); e.preventDefault(); return }
    if (islandUIState === 'detail') { closeIslandPanel(); e.preventDefault(); return }
  }

  if (aboutOverlay.isOpen() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    hopFromAbout(e.key === 'ArrowLeft' ? -1 : 1)
    return
  }
  // About: keys 1 to 3 are his emotes, Space or Enter makes him talk (unless a button has the focus)
  if (!e.ctrlKey && !e.metaKey && !e.altKey && aboutOverlay.key(e.key)) { e.preventDefault(); return }
  if (aboutOverlay.isOpen() && (e.key === ' ' || e.key === 'Enter') && !t?.closest?.('button, a')) { e.preventDefault(); aboutOverlay.talk(); return }

  // Hui Sin's stage: the same keys as any island (the box has its own, for while you are typing in it)
  if (hsStage?.isOpen()) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); hopFromStage(e.key === 'ArrowLeft' ? -1 : 1) }
    else if (key === 'e' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) hsStage.close()
    return
  }

  // the note from the bottle: the key that unrolled it (or E) puts it away
  if (bottleNote.isOpen() && (key === 'f' || key === 'e') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); bottleNote.close(); return }

  if (isAnyOverlayOpen()) return  // suppress gameplay keys while a modal is up

  if (islandUIState === 'detail' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.defaultPrevented) {
    const content = document.getElementById('wp-content')
    if (!content || !content.contains(document.activeElement)) {
      e.preventDefault()
      hopIsland(e.key === 'ArrowLeft' ? -1 : 1)
      return
    }
  }

  if ((key === 'e' || key === 'f') && !e.repeat) uiPress()
  if (key === 'e') {
    if (islandUIState === 'detail') closeIslandPanel()
    else { ui.pressPopup(); openIslandPanel() }
  }
  // F opens whatever point of interest you're standing next to
  if (key === 'f' && sat()) { if (!e.repeat) sat().press(); return }
  if (key === 'f') { ui.pressSubPopup(); openPoi() }
  // While a detail panel is open, only Esc / E / X act — ignore the map key
  if (key === 'm' && !ui.isPanelOpen()) mapOverlay.toggle()
})

// ─── Resize ──────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight)
  camSystem.resize(window.innerWidth / window.innerHeight)
})

// ─── Modal-open watcher: suspends camera / keyboard input while overlays up ──
// True whenever a modal overlay OR the island detail panel is open — i.e. the
// player is "viewing" something and all world movement must freeze.
function isInputLocked() {
  return isAnyOverlayOpen() || ui.isPanelOpen()
}

let _wasInputLocked = false
function syncOverlayInputGate() {
  const locked = isInputLocked()
  if (locked === _wasInputLocked) return
  _wasInputLocked = locked
  controls.setEnabled(!locked)       // WASD / sprint
  camSystem.setInputEnabled(!locked) // scroll zoom + RMB look + touch camera drag
  if (locked) spaceHeld = false
}

// ─── Arrival / reveal choreography (readiness owned by LoadDirector above) ───
let wasCharReveal = false
/** Teleport-in intro: -1 idle, else seconds elapsed while playing */
let teleportInAge = -1
const TELEPORT_IN_SEC = 0.82

function easeOutBack(t) {
  const c1 = 1.60158
  const c3 = c1 + 1
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
}

let _playWarmStarted = false
/** The character's model being prepared (compiled + uploaded), once it has loaded. */
let _charPrepared = null
/** Set by warmPlayView: the next loading frame draws one pixel of the play view first (warmShadowPrograms). */
let _shadowWarm = null
/** Bumped to cancel an in-flight warm after a deadline. */
let _playWarmToken = 0
/** When someone last walked or turned the camera (for quiet moments, see whenQuiet). */
let _lastActiveAt = 0
let _introOpenedAt = 0
/**
 * Run `fn` at a quiet moment: while the intro card is up, or once nobody has moved for a second and
 * nothing is open. For one-off work that can't be split, so its hitch lands where nothing is moving.
 */
function whenQuiet(fn) {
  return new Promise(resolve => {
    const check = () => {
      const now = performance.now()
      const reading = introOverlay.isOpen() && now - _introOpenedAt > 1200        // open, and done animating in
      const idle = _introOverlayOpened && !introOverlay.isOpen() && now - _lastActiveAt > 1000 && !isAnyOverlayOpen() && !ui.isPanelOpen()
      const quiet = reading || idle
      if (quiet) resolve(fn())
      else setTimeout(check, 250)
    }
    check()
  })
}
/** Delay deferred BVH / sky until intro zoom has settled. */
let _postIntroDeferredDone = false
let _introOverlayOpened = false
/** @type {number[]|null} */
let _introFrameSamples = null
let _introFrameLogged = false

function tryBeginReveal() {
  if (_revealScheduled || loadDirector?.isFatal) return
  if (!loadDirector?.isReady || !_arrivalDone) return
  _revealScheduled = true

  // Let any run of pops still sounding finish before the welcome.
  const dwell = Math.max(loadDirector.minDwellMs, _popClock - performance.now() + 120)
  const start = () => {
    if (sfx.live) { _welcomed = true; sfx.welcome() }
    loadDirector.beginReveal()
    startScene()
  }
  if (dwell > 0) setTimeout(start, dwell)
  else start()
}

/**
 * Get the play view ready under the loader, so the zoom into the character is only a camera move.
 * Nothing here blocks a frame: the loading view keeps drawing throughout.
 *   1. the character's shaders and textures (started when its model loaded), and the island particles'
 *   2. every texture the scene still hasn't uploaded, a few per frame
 *   3. the shadow pass's depth programs: the one kind compileAsync can't prepare. One pixel of the
 *      play view is drawn inside the next frame, before that frame's own drawing (warmShadowPrograms).
 * The old warm-up drew the play view into an off-screen target, which compiles a different shader
 * variant from the screen's: a 1.4 s freeze for programs the screen then compiled again.
 * @param {number} warmToken invalidated if the deadline gives up on it
 */
async function warmPlayView(warmToken) {
  if (!planetModel || loadDirector?.isFatal) return
  loadDirector?.beginWarmingPlay()
  perfMark('play_warm_start')
  const stillActive = () => warmToken === _playWarmToken && !loadDirector?.hasPlayWarmed

  if (_charPrepared) await _charPrepared
  if (!stillActive()) return
  await precompile(renderer, weatherSky, camSystem.camera, scene)
  if (!stillActive()) return
  await uploadTextures(renderer, texturesOf(scene))
  if (!stillActive()) return
  await new Promise(resolve => { _shadowWarm = resolve })

  perfMark('play_warm_end')
  perfMeasure('play_warm_gpu', 'play_warm_start', 'play_warm_end')
}

/**
 * The world's first draws, a slice of meshes per loading frame, one pixel each. Compiling shaders
 * doesn't cover everything a first draw does: each mesh's vertex buffers go up to the GPU then, and on
 * Windows the D3D layer compiles one more version of a shader for every vertex format it's first drawn
 * with (the world's compressed meshes use packed 16-bit positions, not the default). All at once, that
 * was 115 ms on the frame the world appeared. So each slice holds at most one shader-and-format pair
 * the GPU hasn't seen, plus any number of meshes it has, within a triangle budget. Culling is off for
 * the slice, so the far side of the planet is ready too.
 */
const _vp = new THREE.Vector4(), _sc = new THREE.Vector4()
let _firstDraws = null          // { list, seen, resolve } while slices remain
const TRIS_PER_SLICE = 60000, MESHES_PER_SLICE = 32, NEW_PAIRS_PER_SLICE = 1
function firstDrawsInSlices(drawables) {
  if (!drawables.length) return Promise.resolve()
  // meshes that share a shader-and-format pair go together, so the pairs come one after another
  const list = [...drawables].sort((a, b) => (drawKey(a) < drawKey(b) ? -1 : 1))
  return new Promise(resolve => { _firstDraws = { list, seen: new Set(), resolve } })
}
/** Which shader a mesh is drawn with, and in which vertex format. */
function drawKey(o) {
  if (o._drawKey) return o._drawKey
  const g = o.geometry, m = Array.isArray(o.material) ? o.material[0] : o.material
  const prog = m ? renderer.properties.get(m).currentProgram?.id ?? m.type : ''
  const attrs = g ? Object.entries(g.attributes).map(([n, a]) => {
    const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array
    return `${n}:${a.itemSize}${arr?.constructor.name.slice(0, 4)}${a.normalized ? 'n' : ''}${a.isInterleavedBufferAttribute ? 'i' : ''}`
  }).sort().join(',') : ''
  o._drawKey = `${prog}|${attrs}|${g?.index ? g.index.array.constructor.name.slice(0, 6) : '-'}`
  return o._drawKey
}
const triangles = (o) => {
  const g = o.geometry
  if (!g) return 0
  return g.index ? g.index.count / 3 : (g.getAttribute('position')?.count || 0) / 3
}
function stepFirstDraws() {
  const fd = _firstDraws
  if (!fd || !planetModel) return
  const slice = new Set()
  for (let tris = 0, fresh = 0; fd.list.length && tris < TRIS_PER_SLICE && slice.size < MESHES_PER_SLICE;) {
    const key = drawKey(fd.list[0])
    if (!fd.seen.has(key)) { if (fresh >= NEW_PAIRS_PER_SLICE) break; fresh++; fd.seen.add(key) }
    const o = fd.list.shift()
    slice.add(o); tris += triangles(o)
  }
  const hidden = [], culled = []
  planetModel.traverse(o => {
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return
    if (slice.has(o)) { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) } }
    else if (o.visible) { o.visible = false; hidden.push(o) }
  })
  const modelWas = planetModel.visible
  planetModel.visible = true
  renderer.getViewport(_vp); renderer.getScissor(_sc)
  const scissorWas = renderer.getScissorTest()
  renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.setViewport(0, 0, 1, 1)
  try {
    renderer.render(scene, camSystem.camera)
  } finally {
    renderer.setViewport(_vp); renderer.setScissor(_sc); renderer.setScissorTest(scissorWas)
    planetModel.visible = modelWas
    for (const o of hidden) o.visible = true
    for (const o of culled) o.frustumCulled = true
  }
  if (!fd.list.length) { _firstDraws = null; fd.resolve() }
}

/**
 * One pixel of the play view (the world, and him in it), drawn at the start of a loading frame. The
 * shadow pass runs in full, so its depth programs compile now, on the parked frame; everything else in
 * it is already compiled. The frame's own drawing that follows covers that pixel.
 */
const _warmCam = new THREE.PerspectiveCamera()
function warmShadowPrograms() {
  if (!planetModel) return
  _warmCam.copy(camSystem.camera, false)
  const charY = PLANET_RADIUS + 0.9, pitch = 0.38, dist = 16, pivotY = charY + 0.75     // the play orbit (Camera.js)
  _warmCam.position.set(0, pivotY + Math.sin(pitch) * dist, Math.cos(pitch) * dist)
  _warmCam.lookAt(0, pivotY, 0)
  _warmCam.updateMatrixWorld(true)
  const him = fbxInScene ? modelGroup : character.group
  const was = [planetModel.visible, him.visible]
  planetModel.visible = true
  him.visible = true
  him.position.set(0, charY, 0)
  // the weather shows from the first moment of play: its first draw happens here too
  // (it's invisible at zero opacity, and one pixel besides)
  const sparks = []
  weatherSky.traverse(o => { if (o.isMesh) { sparks.push([o, o.visible]); o.visible = true } })
  renderer.getViewport(_vp); renderer.getScissor(_sc)
  const scissorWas = renderer.getScissorTest()
  renderer.setScissorTest(true)
  renderer.setScissor(0, 0, 1, 1)
  renderer.setViewport(0, 0, 1, 1)
  try {
    renderer.render(scene, _warmCam)
  } finally {
    renderer.setViewport(_vp); renderer.setScissor(_sc); renderer.setScissorTest(scissorWas)
    planetModel.visible = was[0]; him.visible = was[1]
    for (const [o, v] of sparks) o.visible = v
  }
}

/** After planet arrival + first frame: warm play view, then Ready → reveal. */
async function maybeStartPlayWarm() {
  if (_playWarmStarted || loadDirector?.isFatal) return
  if (!_arrivalDone) return
  if (!loadDirector?.hasFirstFrame) return
  if (loadDirector?.hasPlayWarmed) {
    tryBeginReveal()
    return
  }
  _playWarmStarted = true
  const warmToken = ++_playWarmToken
  if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('perf')) {
    console.log('[load] play warm start')
  }
  // Never hold Ready on the warm-up (a driver that never reports a shader as linked, a hidden tab)
  const deadline = new Promise(resolve => setTimeout(resolve, 15000))
  try {
    await Promise.race([warmPlayView(warmToken), deadline])
  } catch (err) {
    console.error('Play warm failed:', err)
  }
  _playWarmToken++                 // a warm still running past the deadline stops at its next step
  _shadowWarm = null
  loadDirector?.markPlayWarmed()
  loadDirector?.flush?.()
  revealRealPlanet()
  tryBeginReveal()
}

// Called when world.glb has compiled. The planet doesn't fly in any more: the loading camera has been
// flying toward a picture of it (LoaderApproach). Once the camera is parked where the picture was
// taken, the play view warms up (warmPlayView, off screen, which also draws the real planet for the
// first time: its textures upload in that same pause rather than in a second one), and then the real
// planet takes the picture's place (revealRealPlanet). Same spot, same pose, same pixels.
function triggerArrival(model) {
  const finishArrival = () => {
    if (_arrivalDone) return
    _arrivalDone = true
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('perf')) {
      console.log('[load] arrival done → play warm')
    }
    // Next frame: let the real globe paint before GPU warm hitches the thread
    requestAnimationFrame(() => maybeStartPlayWarm())
  }
  model.rotation.y = 0
  const parked = () => {
    if (_arrivalDone) return
    if (import.meta.env.DEV && window.location.search.includes('loaderShot')) {
      // scripts/capture-loader-planet.mjs: the picture is taken now, then the world carries on
      model.visible = true
      requestAnimationFrame(() => { window.__loaderShot = shootLoaderPlanet(); finishArrival() })
      return
    }
    finishArrival()
  }
  loaderApproach.whenParked(parked)
  // Failsafe: never hold Ready on the flight (a backgrounded tab, a stalled frame loop)
  setTimeout(() => {
    if (_arrivalDone) return
    console.warn('[load] arrival failsafe')
    loaderApproach.park()
    parked()
  }, 6000)
}

/** After the warm-up: the real planet in, its picture out. Both line up exactly, so nothing changes on screen. */
function revealRealPlanet() {
  // scripts/handover.mjs: the frame before the swap and the frame after it, to compare (dev only)
  const probe = import.meta.env.DEV && window.location.search.includes('handover')
  const frame = () => { renderer.render(scene, camSystem.camera); return canvas.toDataURL('image/png') }
  const before = probe ? frame() : null
  if (planetModel) planetModel.visible = true
  loaderApproach.handOver()
  if (probe) window.__handover = { before, after: frame() }
}

function startScene() {
  loaderApproach.clear()
  afloat.start()
  pirateShip.start()
  ui.endWarm()
  sceneStarted = true
  loadDirector?.markLive()
  perfMark('loader_dismiss')
  perfMeasure('time_to_dismiss', 'module_eval', 'loader_dismiss')

  if (loaderEl) loaderEl.classList.add('fade-out')

  // Character + HUD reveal with the crossfade (no empty underlay)
  const hudRevealEls = [hudLeftEl, hudBtnsEl, controlsHintEl, document.getElementById('touch-controls')]
  hudRevealEls.forEach((el, i) => {
    if (el) setTimeout(() => el.classList.remove('hud-hidden'), (reducedMotion ? 80 : 200) + i * 120)
  })
  setTimeout(() => {
    if (loaderEl) loaderEl.style.display = 'none'
  }, reducedMotion ? 400 : 1400)

  // The intro card, the sky's extras, the island panels and the travel globe wait for the zoom to settle (see animate)

  if (isPerfEnabled()) setTimeout(() => perfSummary(), 100)
}

// ─── Render loop ─────────────────────────────────────────────────────────────
const clock   = new THREE.Clock()
let   time    = 0
let   idleTimer = 0
const WALK_SPEED = GAIT.speed[0] / 11.7   // radians of planet a second (11.7: how far the ground is from its middle)
const TURN_SPEED = 2.4
const SPRINT_MULT = GAIT.speed[1] / GAIT.speed[0]
const DAMP = 5.0
let heading  = 0
let walkVel  = 0
const _walkAxis = new THREE.Vector3()
const _walkQ    = new THREE.Quaternion()
const _autoQ    = new THREE.Quaternion()
const _savedQ   = new THREE.Quaternion()

// What stops him and what he steps up is in character/Footing.js. Here: how his height follows the ground.
const MAX_STEP        = 1.5   // (the old world file only) the tallest thing walked up
const CLIMB_SPEED     = 5.0   // units/sec when stepping up
const STEP_DOWN_SPEED = 9.0   // units/sec when stepping down
const SINK_MAX        = 0.06  // going up a slope his feet never lag further than this under the ground
const FLOOR_REACH     = 1.0 * SIZE   // the ground is looked for from this far above his feet
let smoothSurfY = PLANET_RADIUS
let floorY = null             // the ground truly under him last frame (smoothSurfY eases toward it)
let _trySize = 1              // dev only (__ew.size): Eric at another size, to judge the world's scale by eye

// ─── Climbing ────────────────────────────────────────────────────────────────
// A few things are too tall to step onto but are meant to be stood on: the ship is an island. Keep
// walking into one for a moment and, if there is a place on top to set him down, up he goes by himself:
// no key, no prompt. He climbs it with his own climb clip: he reaches up, tucks and pushes, and the game
// lifts him by as much as the clip says he has risen, then carries him over the edge to that place.
// (Without the clip the climb is a jump, only higher: straight up past the edge, then across.)
const CLIMB_CLEAR = 0.35      // how far over the top the jump carries him
const CLIMB_PUSH  = 0.18      // seconds of walking into it before he goes up (brushing past it is not a climb)
const CLIMB_PACE  = 1.25      // the clip, a little quicker than it was made
const CLIMB_OVER  = [0.5, 0.95]   // he crosses the edge while the clip has him between this much of the way up
let _climbPush = 0            // how long he has been walking into something he can climb
let _hop = null               // the climb under way: { x, z, left, speed, rise, base }, and `clip: true, dist` when his clip drives it
let _climbRest = 0            // once up he stands a moment: forward is not read until it is let go, or this runs out
function climbUp(land) {
  if (!land || _hop || !isGrounded || !modelLoaded || floorY === null || isInputLocked()) return false
  const { x, z, dist, rise } = land
  heading = Math.atan2(x, -z)                            // face where he is going
  walkVel = 0
  if (animCtrl.triggerClimb(CLIMB_PACE)) {
    jumpVelocity = 0
    isGrounded = false
    _jumpSounding = true                                 // his feet are heard coming down on top
    _hop = { x, z, left: dist, dist, rise, base: floorY, clip: true }
    return true
  }
  animCtrl.triggerJump()
  jumpVelocity = Math.sqrt(2 * GRAVITY * (rise + CLIMB_CLEAR))
  isGrounded = false
  _jumpSounding = true
  sfx.jump()
  // he is above the top for about this long; the crossing is fitted into most of it
  const over = (Math.sqrt(2 * GRAVITY * CLIMB_CLEAR) / GRAVITY) * 2
  _hop = { x, z, left: dist, speed: dist / (over * 0.75), rise, base: floorY }
  return true
}

let _pageHidden = document.hidden
document.addEventListener('visibilitychange', () => {
  _pageHidden = document.hidden
  if (!_pageHidden) clock.getDelta() // drop accumulated time after resume
  sfx.setHidden(_pageHidden)
})

function animate() {
  requestAnimationFrame(animate)
  if (_pageHidden || loadDirector?.isFatal) return

  const dt = Math.min(clock.getDelta(), 0.05)
  time += dt

  // Pause input the moment any overlay opens/closes
  syncOverlayInputGate()

  if (!sceneStarted) {
    _loaderElapsed += dt
    // Soft download fallback when Content-Length is missing (never reaches 100 alone)
    loadDirector?.nudgeDownloadFallback(_loaderElapsed)
    loadDirector?.tick(dt)

    // Nothing is drawn until the first frame's shaders are ready (see the end of this file): the page's
    // own background and the HTML loader cover the canvas meanwhile.
    if (!_skyCompiled) return

    character.group.visible = false
    modelGroup.visible = false
    // a friend already: he's in the scene but has no spot until Eric is in the world, so he waits unseen
    if (lucky && luckyFriend) lucky.group.visible = false
    loaderApproach.update(dt, loadDirector?.downloadFraction ?? 0)
    if (_firstDraws) {
      try { stepFirstDraws() } catch (err) { console.warn('[load] first draws skipped:', err); const fd = _firstDraws; _firstDraws = null; fd?.resolve() }
    }
    if (_shadowWarm) {
      const done = _shadowWarm
      _shadowWarm = null
      try { warmShadowPrograms() } catch (err) { console.warn('[load] shadow warm skipped:', err) }
      done()
    }
    renderer.render(scene, camSystem.camera)

    if (_pendingMeaningfulFrame && planetModel && canvas.clientWidth > 0) {
      _pendingMeaningfulFrame = false
      loadDirector?.markFirstMeaningfulFrame()
      maybeStartPlayWarm()
    }
    return
  }

  scenePlayTime += dt
  loadDirector?.tick(dt)

  // the sea moves first, so that what he walks into this frame is where it is this frame
  if (!afloat.roomGiven && afloat.ready && footing.ready) afloat.giveRoom(seaFirst)     // where the icebergs may wander: found a sliver a frame
  afloat.update(dt, reducedMotion)
  tickPirateShip(dt)
  tickMeadow(dt)
  tickDesk(dt)
  tickMountain(dt)
  tickMoment(dt)
  tickArctic(dt)
  tickDesert(dt)
  tickDesertLife(dt)
  tickLava(dt)
  ripples.update(dt)
  snowprints.update(dt); sandprints.update(dt)
  snowball.update(dt)
  puffs.update(dt)
  tickBottle(dt)

  // ?perf=1: sample frame times for the first second after reveal
  if (isPerfEnabled() && scenePlayTime <= 1.05) {
    if (!_introFrameSamples) _introFrameSamples = []
    _introFrameSamples.push(dt * 1000)
    if (scenePlayTime > 1 && !_introFrameLogged) {
      _introFrameLogged = true
      const arr = _introFrameSamples
      const max = Math.max(...arr)
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length
      console.log(`[perf] first_1s_frames: n=${arr.length} avg=${avg.toFixed(1)}ms max=${max.toFixed(1)}ms`)
    }
  }

  // Adaptive DPR (auto quality only): ease toward 1 if frames are heavy
  if (_adaptiveDprEnabled && qualitySettings.preset === 'auto') {
    _adaptiveFrameTotal += dt * 1000
    _adaptiveFrameSamples++
    if (_adaptiveFrameSamples >= ADAPTIVE_DPR_SAMPLES) {
      const avg = _adaptiveFrameTotal / _adaptiveFrameSamples
      _adaptiveFrameSamples = 0
      _adaptiveFrameTotal = 0
      const target = avg > ADAPTIVE_DPR_BUDGET_MS
        ? Math.max(ADAPTIVE_DPR_MIN, _currentDpr - 0.15)
        : Math.min(qualitySettings.dpr, _currentDpr + 0.05)
      if (Math.abs(target - _currentDpr) > 0.04) {
        _currentDpr = target
        renderer.setPixelRatio(_currentDpr)
      }
    }
  }

  // While viewing a panel/overlay, freeze every world input (keys are already
  // cleared by the gate; this also silences touch movement + idle auto-rotate).
  const uiLocked = isInputLocked()

  const keys   = controls.keys
  const sprint = keys.has('shift')
  const speed  = WALK_SPEED * (sprint ? SPRINT_MULT : 1.0)

  // ── Touch joystick input ── (zeroed while a panel is open)
  const tJX = uiLocked ? 0 : (touchCtrl?.joyX ?? 0)   // -1 … 1 (left / right)
  const tJY = uiLocked ? 0 : (touchCtrl?.joyY ?? 0)   // -1 … 1 (up/forward = negative screen-Y)

  // Touch map button (drain the flag, but ignore while locked)
  if (touchCtrl?.takeMap() && !uiLocked) mapOverlay.toggle()

  // Touch camera orbit
  if (touchCtrl && !uiLocked) {
    const { dx, dy } = touchCtrl.popCamDelta()
    if (dx || dy) camSystem.applyTouchDelta(dx, dy)
  }

  // Touch interact button — still allowed to CLOSE an open island panel, but
  // never while a different modal overlay is up.
  if (touchCtrl?.takeInteract() && !isAnyOverlayOpen()) {
    if (islandUIState === 'detail') closeIslandPanel()
    else openIslandPanel()
  }

  // Touch jump (ignored while locked)
  if (touchCtrl?.takeJump() && !uiLocked) tryJump()

  // ── Movement intent (keyboard + joystick) — always computed ──
  const tFwd = tJY < -0.15
  const tBwd = tJY >  0.15
  const tLft = tJX < -0.15
  const tRgt = tJX >  0.15
  // Movement is allowed in the air — keeps forward momentum through the jump
  // mid climb he does not steer: the hop takes him where it was going
  if (_hop && isGrounded) { _hop = null; _climbRest = 0.7 }
  const climbing = !!_hop || !!sat()
  const wantFwd = keys.has('w') || keys.has('arrowup') || tFwd
  // in the fishing chair: any step gets him up (the key that walked him there has to be let go first)
  if (sat()) {
    const step = wantFwd || tBwd || tLft || tRgt || ['s', 'a', 'd', 'arrowdown', 'arrowleft', 'arrowright'].some(k => keys.has(k))
    if (!step) _satFree = true
    else if (_satFree) sat().stand()
    idleTimer = 0; walkVel = 0
  } else _satFree = false
  // he does not walk straight on across the deck and off the far side because the key was still down
  if (_climbRest > 0) _climbRest = wantFwd ? _climbRest - dt : 0
  const fwd    = !climbing && _climbRest <= 0 && wantFwd
  const bwd    = !climbing && (keys.has('s') || keys.has('arrowdown')  || tBwd)
  const lft    = !climbing && (keys.has('a') || keys.has('arrowleft')  || tLft)
  const rgt    = !climbing && (keys.has('d') || keys.has('arrowright') || tRgt)
  const moving = fwd || bwd || lft || rgt
  if (moving || camSystem._rmbDown) _lastActiveAt = performance.now()

  if (moving || uiLocked) idleTimer = 0; else idleTimer += dt

  // Contextual controls hint — hide while moving / in a panel, fade back when idle
  if (controlsHintEl && hintsEnabled) {
    if (moving || uiLocked) {
      if (hintShown) { hintShown = false; controlsHintEl.classList.add('faded') }
    } else if (idleTimer > HINT_IDLE_SHOW && !hintShown) {
      hintShown = true; controlsHintEl.classList.remove('faded')
    }
  }

  let needSurfaceRay = true
  let surfY

  if (isTeleporting) {
    // ── Teleport slerp — overrides planet movement ──
    teleportProgress = Math.min(1, teleportProgress + dt / TELEPORT_DURATION)
    planetGroup.quaternion.slerpQuaternions(_teleStartQ, _teleTargetQ, easeInOutCubic(teleportProgress))
    if (teleportProgress >= 1) isTeleporting = false
    walkVel *= Math.exp(-DAMP * dt)   // bleed velocity so we don't lurch on landing
  } else {
    // ── Normal planet rotation from movement ──
    if (lft) heading -= TURN_SPEED * dt * (tLft ? Math.min(1, Math.abs(tJX) * 1.35) : 1)
    if (rgt) heading += TURN_SPEED * dt * (tRgt ? Math.min(1, Math.abs(tJX) * 1.35) : 1)

    const walkTarget = fwd ? speed : bwd ? -speed : 0
    walkVel += (walkTarget - walkVel) * (1 - Math.exp(-DAMP * dt))

    if (_hop) {
      // the climb: once his feet are over the top, across to where he lands (no walls: the place was checked)
      walkVel = 0
      const feet = floorY + jumpOffset
      // (with his clip: across as it lifts him over the edge; without: at a steady pace once he is above it)
      const d = !_hop.clip ? (feet - _hop.base >= _hop.rise + 0.04 ? Math.min(_hop.left, _hop.speed * dt) : 0)
        : Math.max(0, _hop.left - _hop.dist * (1 - THREE.MathUtils.smoothstep(animCtrl.climbNow().rise, CLIMB_OVER[0], CLIMB_OVER[1])))
      if (d > 0 && _hop.left > 0) {
        _walkAxis.set(-_hop.z, 0, _hop.x)
        _walkQ.setFromAxisAngle(_walkAxis, d / feet)
        planetGroup.quaternion.premultiply(_walkQ)
        planetGroup.updateMatrixWorld(true)
        _hop.left -= d
      }
    } else if (Math.abs(walkVel) > 0.001 && footing.ready && floorY !== null) {
      // He goes the way he faces, (sin h, 0, -cos h), and the planet turns the other way under him.
      // The step is checked first: a wall stops it or turns it along the wall, an edge too tall stops it.
      const feet = floorY + jumpOffset, turn = walkVel * dt, way = Math.sign(turn)
      const step = footing.plan(Math.sin(heading) * way, -Math.cos(heading) * way, Math.abs(turn) * feet, feet, !isGrounded)
      // walking on into something he can climb: after a moment, up he goes
      const up = isGrounded && way > 0 && footing.touched
      if (!up) _climbPush = 0
      else if ((_climbPush += dt) > CLIMB_PUSH) {
        _climbPush = 0
        climbUp(footing.landing(-up.nx, -up.nz, floorY, up.label))
      }
      if (_hop) {
        // on his way up
      } else if (step) {
        _walkAxis.set(-step.z, 0, step.x)
        _walkQ.setFromAxisAngle(_walkAxis, step.dist / feet)
        planetGroup.quaternion.premultiply(_walkQ)
        planetGroup.updateMatrixWorld(true)              // the ground is read again below, from where he now is
      } else {
        walkVel = 0                                      // against a wall he has no speed stored up
      }
    } else if (sat()) {
      needSurfaceRay = true                              // he is being walked to the chair, or sits in it
    } else if (footing.ready && floorY !== null && isGrounded && !_hop && Math.abs(walkVel) <= 0.001) {
      // standing still: if he has been set down inside something (after a fall, a warp, a prop moved
      // onto him), he is eased out of it
      const out = footing.plan(0, 0, 0, floorY, false)
      if (out && out.slid && out.dist > 1e-4) {
        _walkAxis.set(-out.z, 0, out.x)
        _walkQ.setFromAxisAngle(_walkAxis, out.dist / floorY)
        planetGroup.quaternion.premultiply(_walkQ)
        planetGroup.updateMatrixWorld(true)
        needSurfaceRay = true
      }
    } else if (Math.abs(walkVel) > 0.001) {
      _savedQ.copy(planetGroup.quaternion)
      _walkAxis.set(Math.cos(heading), 0, Math.sin(heading))
      _walkQ.setFromAxisAngle(_walkAxis, walkVel * dt)
      planetGroup.quaternion.premultiply(_walkQ)

      if (isGrounded) {
        surfY = sampleSurfaceHeight()
        needSurfaceRay = false
        if (surfY - smoothSurfY > MAX_STEP) {
          planetGroup.quaternion.copy(_savedQ)
          needSurfaceRay = true
        }
        // Obstacle layer check: block if a non-terrain mesh sits above the walkable floor
        if (terrainLayerActive && !needSurfaceRay) {
          obstacleRay.set(_rayOrigin, _rayDir)
          const obstHits = obstacleRay.intersectObject(planetModel, true)
          if (obstHits.length > 0 && obstHits[0].point.y > surfY + 0.25) {
            planetGroup.quaternion.copy(_savedQ)
            needSurfaceRay = true
          }
        }
      }
    }

    // (the planet used to turn slowly by itself once he had stood still for five seconds: taken out on
    // 26 Dec 2026, Eric found it mid, and it carried away whatever a visitor had stopped to look at)
  }

  // Jump physics (skip when presentation mode holds the character in place)
  if (_hop?.clip && !isGrounded && !presentationMode) {
    // climbing: his feet are as far up as his clip has taken him, measured from where he started
    const now = animCtrl.climbNow()
    jumpOffset = Math.max(0, _hop.base + _hop.rise * now.rise - floorY)
    jumpVelocity = 0
    if (now.over) {
      _hop.clip = false                                  // set down: whatever is left of the way is an ordinary fall
      if (jumpOffset <= 0.02) { jumpOffset = 0; isGrounded = true; if (_jumpSounding) { _jumpSounding = false; landed() } }
    }
  } else if (!isGrounded && !presentationMode) {
    jumpVelocity -= GRAVITY * dt
    jumpOffset   += jumpVelocity * dt
    if (jumpOffset <= 0) {
      jumpOffset = 0; jumpVelocity = 0; isGrounded = true
      if (_jumpSounding) { _jumpSounding = false; landed() }
      // If space is still held, queue another jump on next frame
      if (spaceHeld) tryJump()
    }
  } else if (presentationMode) {
    jumpOffset = presentationJumpOffset  // hold frozen height
  }

  if (needSurfaceRay) {
    const known = footing.ready && floorY !== null && !isTeleporting && !presentationMode
    surfY = sampleSurfaceHeight(known ? floorY + jumpOffset + FLOOR_REACH : Infinity)
    // Mid jump the ground can change under him (he clears an edge, or runs up a slope): he keeps the
    // height he is at, so he lands on the new ground and is not lifted by it.
    if (known && !isGrounded) jumpOffset = Math.max(0, jumpOffset - (surfY - floorY))
  }
  floorY = surfY

  // Smooth surface following — prevents snap on step-on/step-off
  if (!isGrounded || isTeleporting) {
    smoothSurfY = surfY        // airborne or teleporting: snap for accurate landing
  } else if (surfY > smoothSurfY) {
    smoothSurfY = Math.max(Math.min(surfY, smoothSurfY + CLIMB_SPEED * dt), surfY - SINK_MAX)
  } else {
    smoothSurfY = Math.max(surfY, smoothSurfY - STEP_DOWN_SPEED * dt)
  }

  const charWorldY = smoothSurfY + jumpOffset
  _feetY = charWorldY

  const charRotY = Math.PI - heading
  // World transform (y / rot / scale) applied after camera + teleport-in, below

  // ── Animation update ──
  if (modelLoaded) {
    // No random idle emotes while exploring — the inspected character stays calm
    animCtrl.emotesEnabled = !presentationMode && !aboutOverlay.isOpen()
    // AnimationController owns all state decisions — just feed it inputs
    animCtrl.update(dt, moving || !!sat()?.walking, sprint && moving, !isGrounded, sat() ? sat().pace : walkVel * (floorY || 11.7))
    // Mouse tracking for About overlay: applied AFTER mixer so offsets sit on
    // top of the animation pose rather than fighting it
    if (aboutOverlay.isOpen() && !IS_TOUCH) aboutTrackingTick()
  } else {
    // Procedural fallback while GLB/FBX loads
    character.update(dt, moving, time, !isGrounded)
  }

  // ── Sound: a footstep the moment a foot touches down, ambience ducking ──
  const canStep = isGrounded && !isTeleporting && !uiLocked && !presentationMode
  _sinceMoving = moving ? 0 : _sinceMoving + dt
  if (_footBones.L && _footBones.R && modelLoaded) {
    // the last step as he stops still lands, so allow a beat after letting go
    stepFromFeet(dt, canStep && _sinceMoving < 0.35, sprint)
  } else if (moving && canStep) {
    // procedural stand-in character (model still loading): plain cadence
    _stepTimer -= dt
    if (_stepTimer <= 0) {
      sfx.footstep(onWater ? 'sea' : activeIslandName, sprint)
      if (onWater) ringAt(modelGroup.position, 1.0, 1.5, 1)
      _stepTimer = sprint ? 0.27 : 0.38
    }
  } else {
    _stepTimer = 0.1
  }
  // standing on the water: a slow ring now and then, so the sea still answers him
  if (onWater && isGrounded && canStep && !moving) {
    if ((_stillRing -= dt) <= 0) { _stillRing = 2.7; ringAt(modelGroup.position, 1.5, 2.4, 0.7) }
  } else _stillRing = 0.6
  sfx.tick({ panelOpen: ui.isPanelOpen() || aboutOverlay.isOpen() })

  // ── Island HUD state (activeIslandName from sampleSurfaceHeight) ──
  if (islandUIState !== 'detail') {
    if (activeIslandName) {
      const isNewFind = !visitedIslands.has(activeIslandName)
      if (islandUIState !== 'near' || ui._lastIsland !== activeIslandName) {
        islandUIState    = 'near'
        ui._lastIsland   = activeIslandName
        document.documentElement.style.setProperty('--ic', ISLANDS[activeIslandName]?.color || '#FBBF24')   // the HUD's glow takes the island's colour
        // Mid-hop the planet spins past other islands; keep their prompts quiet
        if (!_hopTarget) {
          ui.showPopup(ISLANDS[activeIslandName], activeIslandName)
          if (!isNewFind) sfx.arrive(activeIslandName)
        }
      }
      // Track visited islands
      if (isNewFind) {
        visitedIslands.add(activeIslandName)
        // Islands a warp flies past are still marked found, but only the one
        // you land on plays its jingle.
        if (!(isTeleporting || _hopTarget) || activeIslandName === (_hopTarget || _teleDest)) {
          sfx.found(activeIslandName, visitedIslands.size, ISLAND_NAMES.length)
        }
        mapOverlay.markVisited(activeIslandName)
        if (icCountEl) icCountEl.textContent = String(visitedIslands.size)
        hpPips.forEach((p, i) => p.classList.toggle('hp-pip--on', i < visitedIslands.size))
        hudBreath(hpPips[visitedIslands.size - 1])
        if (visitedIslands.size === ISLAND_NAMES.length && !_allDiscoveredShown) {
          _allDiscoveredShown = true
          showDiscoverToast(`<span class="dt-row">${svgIcon('trophy', 16)}<span><strong>All 6 islands found!</strong> You've seen everything.</span></span>`, 5000)
        }
      }
    } else if (islandUIState === 'near') {
      islandUIState  = 'exploring'
      document.documentElement.style.setProperty('--ic', '#FBBF24')
      ui._lastIsland = null
      ui.hidePopup()
    }
  } else {
    // Auto-close detail panel if player walks off
    if (!activeIslandName || activeIslandName !== ui._lastIsland) {
      islandUIState  = 'exploring'
      ui._lastIsland = null
      ui.closePanel()
      ui.hidePopup()
    }
  }

  // ── Points of interest (nested prompt above the island one) ───────────────
  if (POIS.length) {
    // The character never moves in world space, the planet turns under it, so
    // a plain world-distance check is all the proximity test we need. Two props
    // on one island can overlap, so the closest one wins the prompt and the key.
    let nearest     = null
    let nearestDist = Infinity
    for (const poi of POIS) {
      const dist = (poi.anywhere || poi.island === activeIslandName)
        ? (poi.measure ? poi.measure() : poi.marker.distanceTo(modelGroup.position))
        : Infinity
      poi.dist = dist
      poi.near = dist < poi.range
      poi.marker.update(dt, poi.near, reducedMotion)
      if (poi.near && dist < nearestDist) { nearest = poi; nearestDist = dist }
    }
    activePoi = sat() ? null : nearest
    tickRings(dt)
    // The gramophone's circle: step in and it plays a random loop from the
    // shelf, fading as you walk out. F opens the shelf (and stops it).
    if (jukeboxProp) {
      const d = activeIslandName === MEADOW_ISLAND
        ? jukeboxProp.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity
      // Silent until you step inside; once in, walking out fades it over
      // about a step (0.8 units) and then it stops.
      if (d < JUKEBOX_ZONE) _jbHeard = true
      else if (d > JUKEBOX_ZONE + 0.8) _jbHeard = false
      const presence = !_jbHeard ? 0 : d < JUKEBOX_ZONE ? 1 : 1 - (d - JUKEBOX_ZONE) / 0.8
      worldJukebox.update(dt, presence, !isInputLocked() && !_pageHidden)
      jukeboxProp.update(dt, {
        playing: audio.playing, inZone: d < JUKEBOX_ZONE, near: d < JUKEBOX_ZONE * 1.4,
        reducedMotion, bpm: audio._pattern?.bpm,
      })
    }
    if (doodleBoard) {
      const db = activeIslandName === MEADOW_ISLAND
        ? doodleBoard.group.getWorldPosition(_jbPos).distanceTo(modelGroup.position) : Infinity
      doodleBoard.update(dt, reducedMotion, db < BOARD_ZONE)
    }
    if (lucky && !luckyFriend) {
      const awake = activeIslandName === ARCTIC_ISLAND
      let face = 0
      // he turns to Eric as he comes over
      if (awake) { lucky.group.worldToLocal(_luckyV.copy(modelGroup.position)); face = Math.atan2(_luckyV.x, _luckyV.z) }
      lucky.update(dt, { awake, near: !!luckyPoi?.near, calm: reducedMotion, face })
      // one bark as Eric steps into his circle
      const inRing = awake && !!luckyPoi?.near
      if (inRing && !_luckyInRing && !isInputLocked()) sfx.bark()
      _luckyInRing = inRing
    }
    if (luckyRing) {
      if (luckyFriend) luckyRing.group.visible = false          // he's come along: nothing left to step into
      else if (activeIslandName === ARCTIC_ISLAND) {
        if (!_luckyRingSet) { _luckyRingSet = true; luckyRing.conform(groundUnder(luckyRing.group)) }
        luckyRing.update(dt, { lit: _luckyInRing, near: _luckyInRing, reducedMotion, bpm: 70 })
      }
    }
    if (huiSin) {
      const awake = activeIslandName === ARCTIC_ISLAND
      let dist = Infinity, face = 0
      if (awake) { huiSin.group.worldToLocal(_hsV.copy(modelGroup.position)); dist = _hsV.length(); face = Math.atan2(_hsV.x, _hsV.z) }
      huiSin.update(dt, { awake, dist, face, calm: reducedMotion })
      hsStage?.tick(camSystem.camera)
    }
    updateCharFade(dt)
    updateScopeFade(dt)
    updateWayFade(dt)
    // Once you're standing on Meadow, turn the props to face the camera.
    // Done here rather than at load because the planet turns after loading.
    if (activeIslandName === MEADOW_ISLAND && !isTeleporting) {
      if (doodleBoard && !doodleBoard.faced) {
        faceToCamera(doodleBoard.group)
        doodleBoard.conformRing(groundUnder(doodleBoard.group))
        doodleBoard.faced = true
      }
      if (jukeboxProp && !jukeboxProp.faced) {
        faceToCamera(jukeboxProp.group)
        jukeboxProp.conformRing(groundUnder(jukeboxProp.group))
        jukeboxProp.faced = true
      }
    }

    const wantSub = (activePoi && (islandUIState === 'near' || activePoi.anywhere) && !isInputLocked()) ? activePoi : null
    if (wantSub !== _subPromptPoi) {
      _subPromptPoi = wantSub
      if (wantSub) {
        ui.showSubPopup({
          iconKey: wantSub.iconKey,
          title:   wantSub.title,
          sub:     wantSub.found ? wantSub.foundSub : wantSub.sub,
          color:   wantSub.color,
          keycap:  'F',
        })
      } else {
        ui.hideSubPopup()
      }
    }
  }

  // ── Island highlight: dim when inactive, full colour + glow when active ──
  // Throttle full mesh lerps unless the active island changed or still settling.
  const LERP_K = 3.5
  const lerpF  = 1 - Math.exp(-LERP_K * dt)
  if (activeIslandName !== _prevActiveIslandForLerp) {
    _islandLerpSettling = 0.55
    _prevActiveIslandForLerp = activeIslandName
  }
  if (_islandLerpSettling > 0) _islandLerpSettling -= dt
  // a model that loads late (Hui Sin, Lucky) has materials the last pass never saw: look again now and then
  if ((_litScan += dt) > 0.5) {
    _litScan = 0
    matchPropsToIslands()
  }
  if (_islandLerpSettling > 0 || _forceIslandLerp) {
    _forceIslandLerp = false
    for (let i = 0; i < ISLAND_NAMES.length; i++) {
      const name   = ISLAND_NAMES[i]
      const meshes = islandMeshes[name]
      if (!meshes || !meshes.length) continue
      const isActive       = name === activeIslandName
      const targetEmissive = (isActive && !ISLANDS[name].noGlow) ? (ISLANDS[name].glow ?? 0.45) : 0
      const targetBright   = isActive ? 1.0 : 0.50
      dimIslandProps(name, targetBright, lerpF)
      for (let j = 0; j < meshes.length; j++) {
        const m  = meshes[j]
        const oc = m.material._origColor
        if (oc) {
          m.material.color.r += (oc.r * targetBright - m.material.color.r) * lerpF
          m.material.color.g += (oc.g * targetBright - m.material.color.g) * lerpF
          m.material.color.b += (oc.b * targetBright - m.material.color.b) * lerpF
        }
        if (m.material._isFloor) {
          m.material.emissiveIntensity += (targetEmissive - m.material.emissiveIntensity) * lerpF
          if (isActive) {
            m.material.emissive.setHex(ISLAND_COLOR_HEX[name])
          } else if (m.material.emissiveIntensity < 0.002) {
            m.material.emissive.set(0, 0, 0)
          }
        }
      }
    }
  }

  // ── Island spotlight ──
  const spotTarget = activeIslandName ? 6.0 : 0
  islandSpot.intensity += (spotTarget - islandSpot.intensity) * lerpF
  if (activeIslandName) {
    _islandSpotColor.setHex(ISLAND_COLOR_HEX[activeIslandName])
    islandSpot.color.lerp(_islandSpotColor, lerpF)
  }

  // ── Tracking sun ──
  // Intensity: soft glow everywhere, brightens to full golden-hour on island arrival
  const sunTargetInt = activeIslandName ? 5.0 : 4.0
  lighting.sunLight.intensity += (sunTargetInt - lighting.sunLight.intensity) * lerpF
  const sunLerpF = 1 - Math.exp(-1.2 * dt)
  if (activeIslandName) {
    const idx = ISLAND_NAMES.indexOf(activeIslandName)
    if (idx >= 0) {
      _sunTargetPos.copy(_SUN_DIRS[idx])
      lighting.sunLight.position.lerp(_sunTargetPos, sunLerpF)
    }
    // Color: mostly warm gold, with a subtle hint of the island's accent color
    _islandSpotColor.setHex(ISLAND_COLOR_HEX[activeIslandName])
    _warmGoldColor.set(0xFFD080).lerp(_islandSpotColor, 0.18)
    lighting.sunLight.color.lerp(_warmGoldColor, lerpF)
  } else {
    // No island: sun tracks ahead of the character's heading — orbits as you turn
    const headingLerpF = 1 - Math.exp(-2.5 * dt)
    _sunTargetPos.set(Math.sin(heading) * 55, 50, -Math.cos(heading) * 55)
    lighting.sunLight.position.lerp(_sunTargetPos, headingLerpF)
    lighting.sunLight.color.lerp(_warmGoldColor.set(0xFFE8C0), lerpF)
  }

  // ── About presentation: reuse the dominant scene sun (no extra lights) ──
  // The explore view mostly lights him from WITHIN — his own texture as a strong
  // self-glow (emissive) — so he reads bright and colourful with no creepy
  // directional shadows. The two suns are kept gentle, just for a hint of form.
  {
    const onLights = aboutLightsOn
    const emiTarget = onLights ? 1.15 : 0.16   // self-glow: his OWN colour carries the brightness
    for (let i = 0; i < _charMats.length; i++) {
      const m = _charMats[i]
      m.emissiveIntensity += (emiTarget - m.emissiveIntensity) * lerpF
    }
    // Raise the camera framing so his head isn't cut off (taller-than-default model)
    camSystem._pivotYExtra += ((onLights ? 0.7 * SIZE : 0) - camSystem._pivotYExtra) * lerpF
  }

  if (aboutLightsOn) {
    // "Front" = horizontal direction from character toward the camera
    _presFront.copy(camSystem.camera.position).sub(modelGroup.position)
    _presFront.y = 0
    if (_presFront.lengthSq() < 1e-4) _presFront.set(0, 0, 1)
    _presFront.normalize()
    // Camera's horizontal right axis — used to split the two suns left/right
    camSystem.camera.getWorldDirection(_camDir)
    _camRight.crossVectors(_camDir, WORLD_UP).normalize()

    // Aim point: his chest. Both suns point here.
    _presSunPos.set(modelGroup.position.x, modelGroup.position.y + 1.4 * SIZE, modelGroup.position.z)

    const FWD = 8, UP = 8, SIDE = 5.5   // front-top angle + how far the pair straddle
    const SUN_PWR = 0.7                 // minimal — just a hint of form; the self-glow does the work

    // Main sun: front-top, offset to one side
    _sunTargetPos.copy(_presSunPos)
      .addScaledVector(_presFront, FWD)
      .addScaledVector(_camRight, -SIDE)
    _sunTargetPos.y = modelGroup.position.y + UP
    lighting.sunLight.position.lerp(_sunTargetPos, sunLerpF)
    lighting.sunLight.target.position.lerp(_presSunPos, sunLerpF)
    lighting.sunLight.target.updateMatrixWorld()
    lighting.sunLight.intensity += (SUN_PWR - lighting.sunLight.intensity) * lerpF

    // Second sun: exact same light, mirrored to the opposite side — even fill,
    // no dark side.
    const sun2 = lighting.presentationSun2
    _sun2Off.copy(_presSunPos)
      .addScaledVector(_presFront, FWD)
      .addScaledVector(_camRight, SIDE)
    _sun2Off.y = modelGroup.position.y + UP
    sun2.position.lerp(_sun2Off, sunLerpF)
    sun2.target.position.copy(_presSunPos)
    sun2.target.updateMatrixWorld()
    sun2.color.copy(lighting.sunLight.color)   // exact same sun
    sun2.intensity += (SUN_PWR - sun2.intensity) * lerpF
  } else {
    // Return the sun's aim to the world origin for normal planet lighting
    lighting.sunLight.target.position.lerp(_ZERO_VEC, sunLerpF)
    lighting.sunLight.target.updateMatrixWorld()
    // Fade the second sun out
    lighting.presentationSun2.intensity += (0 - lighting.presentationSun2.intensity) * lerpF
  }

  // While a detail panel / About is open, skip decorative GPU work so glass UI
  // isn't fighting a full sky + particle + shadow update every frame.
  const uiDetailOpen = islandUIState === 'detail' || aboutOverlay.isOpen()
  renderer.shadowMap.autoUpdate = !uiDetailOpen

  stars.update(time)
  if (!uiDetailOpen) {
    if (!reducedMotion) shootingStars.update(dt, camSystem.camera)
    skyDecor.update(dt, time, reducedMotion)
    tickWeather(dt)
  }
  if (_shake > 0.001) camSystem.camera.position.sub(_shakeOff)
  camSystem.update(dt, charWorldY, heading, moving)
  shakeCamera(dt)

  // He appears with the loader crossfade (Ready already required a meaningful frame), with a little
  // teleport-in pop, while the camera may still be gliding in.
  let teleportScale = 1
  let teleportLift = 0
  let teleportTwist = 0

  if (!wasCharReveal) { wasCharReveal = true; teleportInAge = 0 }
  character.group.visible = !fbxInScene
  modelGroup.visible = true

  if (teleportInAge >= 0) {
    teleportInAge += dt
    const t = Math.min(1, teleportInAge / TELEPORT_IN_SEC)
    teleportScale = Math.max(0.04, easeOutBack(t))
    teleportLift = (1 - t) * (1 - t) * 2.4
    teleportTwist = Math.sin(t * Math.PI * 3.25) * (1 - t) * 1.05
    if (t >= 1) {
      teleportInAge = -1
      teleportScale = 1
      teleportLift = 0
      teleportTwist = 0
    }
  }

  if (!presentationMode) {
    const carried = swinging?.on ? swinging.lift : null                // the swing carries him, as a jump lifts him
    const flown = gliding?.on ? gliding.y : null                       // the wing has him: he is as high as it holds him (never under the ground)
    modelGroup.position.set(carried ? carried.x : 0, flown !== null ? Math.max(flown, charWorldY) : charWorldY + teleportLift + (carried ? carried.y : 0) - _wade, carried ? carried.z : 0)
    modelGroup.rotation.x = swinging?.on ? swinging.lean : 0
    modelGroup.rotation.z = gliding?.on ? gliding.bank : 0
    modelGroup.scale.setScalar(teleportScale * _trySize)
    character.group.position.set(0, charWorldY + teleportLift, 0)
    character.group.scale.setScalar(teleportScale * SIZE)
    // During the E-press rise GSAP owns the yaw (turn-to-face-camera), so don't
    // fight it. Position/scale still update so he flies up normally.
    if (!presentationTurning) {
      modelGroup.rotation.y      = charRotY + teleportTwist
      character.group.rotation.y = charRotY + teleportTwist
    }
    if (gliding?.on) paraglider.follow(modelGroup)
  }

  // After intro zoom settles: deferred BVH, sky extras, welcome overlay
  const introSettled =
    reducedMotion ||
    camSystem._introKBlend >= 1 ||
    scenePlayTime > 2.2
  if (introSettled && !_postIntroDeferredDone) {
    _postIntroDeferredDone = true
    // Everything that waits for the zoom, one after another and never on top of each other: the sky's
    // extras (compiled before they appear), then the island panels and the Pirate Ship's globe (painted
    // in slices, compiled in the background). The collision trees started back during the load.
    scheduleDeferredBvh()
    const later = (fn, ms) => new Promise(r => setTimeout(() => (window.requestIdleCallback || ((f) => f()))(() => r(fn()), { timeout: 1000 }), ms))
    later(() => skyDecor.enableDeferred(qualitySettings.skyTier), 300)
      .then(() => whenQuiet(prebuildIslandPanels))
      .then(() => whenQuiet(() => warmTravel(() => whenQuiet(() => {}))))
      // and three small jobs for later moments, a breath apart so no frame carries two: the telescope's sky is made,
      // its shaders are built, and so is the one for the paper at the summit
      .then(() => later(() => whenQuiet(makeStarGuide), 600))
      .then(() => later(() => whenQuiet(warmStarGuide), 600))
      .then(() => later(() => whenQuiet(warmSummit), 600))
      .then(() => later(() => whenQuiet(warmDesk), 600))
      .then(() => later(() => loadKeys('lavender'), 300))
      .then(() => later(() => whenQuiet(() => warmHyperJump()), 600))
  }
  if (introSettled && !_introOverlayOpened) {
    _introOverlayOpened = true
    const returning = IntroOverlay.seenBefore()
    introOverlay.open(returning)
    _introOpenedAt = performance.now()
  }

  // the rod, the line and what hangs on it follow his hands, so they move once he has
  fishingSpot?.update(dt, { hand: _handL, camera: camSystem.camera, height: renderer.domElement.height, on: activeIslandName === ARCTIC_ISLAND, calm: reducedMotion })
  if (lucky && luckyFriend) tickLuckyFriend(dt, moving)
  tickHop()
  applyViewShift()
  if (aboutOverlay.isOpen()) tickAboutAnchor()
  // Behind a full-screen panel (Mountain's Game Hub) nothing of the world shows, so it isn't drawn: on a
  // laptop that GPU time is what the panel's video needs. Everything above still ticks, so the world is
  // exactly where it should be on the first frame the panel starts to leave.
  if (_drawAhead.length && !ui.worldCovered) _drawAhead.shift()()          // one hidden first draw a frame (firstDrawAhead)
  starGuide?.update(dt)
  if (starGuide?.active) { starGuide.render(renderer); glow.render() }               // the telescope's sky, in place of the world
  else if (!ui.worldCovered) { renderer.render(scene, camSystem.camera); glow.render(); liquidGlass.render(time) }
}

// The first frame. The sky's and the loader's shaders compile on the GPU in the background before
// anything is drawn (that used to block the page for half a second on the first draw). The sound
// starts in the same window: creating the audio context blocks the page for about half a second on
// some machines (the browser starting its audio service), and here that overlaps the GPU's work
// instead of adding to it.
// (Not the island particles: one large shader that Windows' D3D compiler is slow with, and only seen
// once play starts, so the warm-up prepares it, on the parked frame, where its hitch can't be seen.)
let _skyCompiled = false
// (Their first use is left to the first frame: it happens before anything 3D is on screen, where a
// driver still finishing a shader can't be seen waiting.)
precompileSliced(renderer, scene.children.filter(c => c !== planetGroup), camSystem.camera, scene, { touch: false }).then(() => { _skyCompiled = true })
if (settingsOverlay.soundOn) sfx.unlock()
// The Pirate Ship's globe draws in a small WebGL context of its own. Making one blocks the page for
// 0.1 to 0.35 s, and so does its first resize, so both happen here as well, in the same window.
try {
  const globeRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  globeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  globeRenderer.setSize(560, 560, false)
  // the first request for each extension is a round trip to the GPU process (later it was 0.1 s, queued
  // behind the world's own frames): ask for them all now
  const gl = globeRenderer.getContext()
  for (const name of gl.getSupportedExtensions() || []) gl.getExtension(name)
  globeRenderer.capabilities.getMaxAnisotropy()
  adoptGlobeRenderer(globeRenderer)
} catch { /* the globe makes its own when it's needed */ }
// the sky's extras, made after the zoom, are compiled before they appear (SkyDecor.enableDeferred)
skyDecor.prepare = (groups) => precompileSliced(renderer, groups, camSystem.camera, scene)
  .then(() => uploadTextures(renderer, groups.reduce((set, g) => texturesOf(g, set), new Set())))
animate()
