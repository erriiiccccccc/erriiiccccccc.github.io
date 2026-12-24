"""One-off, 24 Dec 2026: the Pirate Ship's barrels, crates and ropes become objects of their own.

    blender -b assets/source/world.blend -P scripts/world/cargo.py -- look <folder>   (changes nothing: pictures of what it would take)
    blender -b assets/source/world.blend -P scripts/world/cargo.py -- save            (does it and saves)

world.blend is not in git, so this file is the record of what changed. The copy from before is
assets/source/world.before-cargo.blend. Running it twice does no harm: the second time finds nothing.

Everything on the ship was one mesh with the hull, so the game could only treat a barrel like the
hull: something to stand on and a wall to walk into. Five barrels, four crates and the ropes down
from the mainmast made her deck a maze. They are cut out of `pirate:ship` here, unchanged and where
they were, as two objects:

    pirate:cargo     the barrels and crates
    pirate:rigging   the ropes from the mainmast to the rails

The game lets him walk through both (`cargo` and `rigging` in src/character/Footing.js). The stairs,
the rails, the masts, the wheel and the guns stay part of the ship.

Pieces are told apart the way scripts/world/ship.py does it: every face of the ship is its own loose
piece, so a "piece" is the set of faces whose corners touch.
"""
import bpy, bmesh, sys, shutil, os
import numpy as np
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAVE = 'save' in ARGS
LOOK = ARGS[ARGS.index('look') + 1] if 'look' in ARGS else None

ship = bpy.data.objects['pirate:ship']
me = ship.data
sea = bpy.data.objects['planet:sea']
centre = sum((sea.matrix_world @ Vector(c) for c in sea.bound_box), Vector()) / 8
MW = ship.matrix_world.copy()

# ── the ship's own frame: x along the keel toward the bow, y across, z up from the planet ──
world = np.array([MW @ v.co for v in me.vertices])
mid = Vector(world.mean(axis=0))
up = (mid - centre).normalized()
flat = world - np.array(mid)
flat = flat - np.outer(flat @ np.array(up), np.array(up))
keel = Vector(np.linalg.eigh(np.cov(flat.T))[1][:, -1])
keel = (keel - up * keel.dot(up)).normalized()
across = up.cross(keel).normalized()
along, beam = flat @ np.array(keel), flat @ np.array(across)
span = along.max() - along.min()
ends = [np.ptp(beam[along < along.min() + span * 0.15]), np.ptp(beam[along > along.max() - span * 0.15])]
if ends[0] < ends[1]: keel = -keel
across = up.cross(keel).normalized()
F = Matrix((keel, across, up))
FT = F.transposed()
frame = np.array([F @ (Vector(p) - centre) for p in world])
lo, hi = frame.min(axis=0), frame.max(axis=0)
L, B, H = hi - lo

# ── pieces: sets of vertices that share a place ──
parent = list(range(len(me.vertices)))
def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]; a = parent[a]
    return a
place = {}
for i, p in enumerate(frame):
    key = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
    if key in place: parent[find(i)] = find(place[key])
    else: place[key] = i
for poly in me.polygons:
    vs = list(poly.vertices)
    for v in vs[1:]: parent[find(v)] = find(vs[0])
pieces = {}
for i in range(len(me.vertices)): pieces.setdefault(find(i), []).append(i)

def kind(vs):
    """What a piece is, from its size as a share of the ship (so it holds if she is stretched again)."""
    P = frame[vs]
    d = (P.max(axis=0) - P.min(axis=0)) / (L, B, H)
    c = ((P.max(axis=0) + P.min(axis=0)) / 2 - lo) / (L, B, H)
    foot = (P.min(axis=0)[2] - lo[2]) / H
    on_deck = foot > 0.24 and 0.1 < c[1] < 0.9                      # not a gun in her side, not the stairs (they start lower)
    if on_deck and len(vs) > 600 and 0.03 < d[0] < 0.08 and 0.05 < d[2] < 0.1 and d[1] < 0.2: return 'barrel'
    if on_deck and len(vs) < 70 and 0.02 < d[0] < 0.045 and 0.03 < d[2] < 0.05 and d[1] < 0.09: return 'crate'
    if len(vs) < 70 and d[0] < 0.06 and d[1] > 0.2 and d[2] > 0.08 and foot < 0.55:
        # a rope: long across and up, and almost nothing in it. A yard is as long but lies flat; a sail is gone already.
        thin = np.linalg.eigvalsh(np.cov((P - P.mean(axis=0)).T))
        if thin[1] < thin[2] * 0.02 or len(vs) < 40: return 'rope'
    return None

take = {'cargo': set(), 'rigging': set()}
for vs in pieces.values():
    k = kind(vs)
    if not k: continue
    P = frame[vs]; d = P.max(axis=0) - P.min(axis=0); c = ((P.max(axis=0) + P.min(axis=0)) / 2 - lo) / (L, B, H)
    print(f'CARGO {k:6s} {len(vs):5d} corners, {d[0]:.3f} x {d[1]:.3f} x {d[2]:.3f}, at {c[0]:.2f} along {c[1]:.2f} across')
    take['rigging' if k == 'rope' else 'cargo'].update(vs)
vert_kind = {v: name for name, vs in take.items() for v in vs}
faces = {name: [p.index for p in me.polygons if vert_kind.get(p.vertices[0]) == name] for name in take}
print('CARGO', {name: len(f) for name, f in faces.items()}, 'faces of', len(me.polygons))

if not (SAVE or LOOK):
    print('CARGO nothing changed (add "-- look <folder>" for pictures or "-- save")'); sys.exit(0)

if LOOK:
    tint = {'cargo': (1, 0.1, 0.1, 1), 'rigging': (0.1, 0.8, 0.2, 1)}
    for m in me.materials: m.diffuse_color = (0.7, 0.66, 0.6, 1)
    for name, fs in faces.items():
        m = bpy.data.materials.new('look.' + name); m.diffuse_color = tint[name]; me.materials.append(m)
        for fi in fs: me.polygons[fi].material_index = len(me.materials) - 1
    for o in bpy.data.objects: o.hide_render = o.name != 'pirate:ship'
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    cam_d = bpy.data.cameras.new('look'); cam = bpy.data.objects.new('look', cam_d); scene.collection.objects.link(cam)
    scene.camera = cam
    cam_d.type = 'ORTHO'; cam_d.clip_end = 100; cam_d.ortho_scale = L * 1.08
    c = centre + FT @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + H * 0.38))
    def shoot(name, frm, upv):
        d = (FT @ Vector(frm)).normalized()
        y = (FT @ Vector(upv)).normalized(); x = y.cross(d).normalized(); y = d.cross(x)
        cam.matrix_world = Matrix.Translation(c + d * 5) @ Matrix((x, y, d)).transposed().to_4x4()
        scene.render.filepath = os.path.join(LOOK, name + '.png')
        bpy.ops.render.render(write_still=True)
    shoot('top', (0, 0, 1), (0, 1, 0)); shoot('port', (0.5, 0.7, 0.6), (0, 0, 1)); shoot('starboard', (-0.5, -0.7, 0.6), (0, 0, 1))
    print('CARGO pictures in', LOOK)
    sys.exit(0)

src = bpy.data.filepath
keep = os.path.join(os.path.dirname(src), 'world.before-cargo.blend')
if not os.path.exists(keep): shutil.copy2(src, keep)

for name, fs in faces.items():
    if not fs: continue
    # a copy of the ship with only these faces left in it; then they come out of the ship
    mesh = me.copy()
    bm = bmesh.new(); bm.from_mesh(mesh); bm.faces.ensure_lookup_table()
    keepers = set(fs)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keepers], context='FACES')
    bm.to_mesh(mesh); bm.free(); mesh.update()
    mesh.name = 'pirate:' + name
    old = bpy.data.objects.get('pirate:' + name)
    if old: bpy.data.objects.remove(old, do_unlink=True)
    o = bpy.data.objects.new('pirate:' + name, mesh)
    o.matrix_world = MW
    for col in ship.users_collection: col.objects.link(o)
    print(f'CARGO made {o.name}: {len(mesh.polygons)} faces')
gone = set(faces['cargo']) | set(faces['rigging'])
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context='FACES')
bm.to_mesh(me); bm.free(); me.update()
print(f'CARGO the ship keeps {len(me.polygons)} faces')
bpy.ops.wm.save_mainfile()
print('CARGO saved', bpy.data.filepath)
