# Rebuilding Lucky

`public/lucky/lucky.glb` is made from `assets/source/lucky/boxer.stl` (see CREDITS.md for where it came from) with Blender 5.1, in two steps. Run from the repo root, with `blender` on your PATH and a scratch folder `out/`:

```
blender -b -P scripts/lucky/prep.py -- assets/source/lucky/boxer.stl out
blender -b out/lucky_prep.blend -P scripts/lucky/rig.py -- out scripts/lucky/poses.json out/lucky.glb
npx gltf-transform meshopt out/lucky.glb public/lucky/lucky.glb
```

- `prep.py` stands him upright (nose to -Y, feet at 0, one unit tall) and saves `lucky_prep.blend`.
- `rig.py` cuts him to 3,600 triangles, paints him to match the real Lucky (coat, ears, eye rings, nose, grey muzzle, bib, toes), folds the ears over, builds the skeleton, and renders each pose in `poses.json` so you can check the bones bend well.
- The moves themselves are not in the file. `src/scene/Lucky.js` turns the bones.
