// How Eric gets about: which body he wears, which clips he walks and runs with, and how fast he goes.
//
//   old   his clips as Tripo made them. They cover about 0.8 (walk) and 2.2 (run) units a second and the game
//         takes him over the ground at 6.1 and 11, so his feet slide.
//   new   the same two clips made into clean loops (scripts/eric/gait.mjs), on a body whose clothes bend
//         better (scripts/eric/soften.mjs), a little slower, each clip played as fast as he is really going.
//
// WALK is the one that is used. Add ?walk=new or ?walk=old to the address to try the other.
const WALK = 'new'

const GAITS = {
  // speed: units a second over the ground (walking, with Shift)
  old: { body: 'ericlowpolyskeleton.glb', walk: 'walk.glb', run: 'run.glb', speed: [6.13, 11.03], loops: null },
  // covers: how far each loop goes in a second as it was made; most: the most it is hurried
  new: { body: 'eric.glb', walk: 'jog.glb', run: 'sprint.glb', speed: [2.5, 8], loops: { walk: { covers: 1.21, most: 1.2 }, run: { covers: 2.16, most: 1.7 } } },
}
let asked = null
try { asked = new URLSearchParams(location.search).get('walk') } catch { /* no address to read */ }
export const GAIT = GAITS[asked] || GAITS[WALK]
