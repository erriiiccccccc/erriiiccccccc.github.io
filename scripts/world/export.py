"""Export the world from Blender, after checking every name.

    blender -b assets/source/world.blend -P scripts/world/export.py -- assets/source/world.glb

Run by `npm run world`. It refuses to export if something has no place, so a prop dropped into the
scene without a "<place>:<item>" name is caught here and not in the game.
"""
import bpy, sys

OUT = sys.argv[sys.argv.index('--') + 1]
PLACES = ['planet', 'meadow', 'lava', 'desert', 'arctic', 'mountain', 'pirate', 'sea']
NEED = ['planet:sea', 'meadow:island', 'lava:island', 'desert:island', 'arctic:island', 'mountain:island', 'pirate:ship',
        'meadow:telescope', 'arctic:igloo']          # the game looks these up by name

tops = [o for o in bpy.context.scene.objects if o.parent is None and o.type in ('MESH', 'EMPTY')]
bad = [o.name for o in tops if o.name.split(':')[0] not in PLACES or ':' not in o.name]
missing = [n for n in NEED if n not in bpy.data.objects]
by_place = {}
for o in tops:
    by_place.setdefault(o.name.split(':')[0], []).append(o.name.split(':', 1)[-1])
for place in PLACES:
    print(f'WORLD {place:9s} {len(by_place.get(place, [])):3d}  ' + ', '.join(sorted(by_place.get(place, []))))
if bad or missing:
    if bad: print('WORLD ERROR no place in the name of:', ', '.join(bad), '(name it "<place>:<item>", place one of ' + ', '.join(PLACES) + ')')
    if missing: print('WORLD ERROR the game needs these and they are gone:', ', '.join(missing))
    sys.exit(1)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_cameras=False, export_lights=False,
                          export_animations=False, export_skins=False, export_morph=False, export_extras=False)
print('WORLD OK wrote', OUT)
