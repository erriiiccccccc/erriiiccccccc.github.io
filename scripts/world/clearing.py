"""One-off, 24 Dec 2026: room to walk between Arctic's snow trees.

    blender -b assets/source/world.blend -P scripts/world/clearing.py -- look <folder>   (changes nothing: numbers and pictures)
    blender -b assets/source/world.blend -P scripts/world/clearing.py -- save            (does it and saves)

world.blend is not in git, so this file is the record of what changed. The copy from before is
assets/source/world.before-clearing.blend. Running it twice does no harm: the second time finds nothing.

Eight trees stood so close that their skirts touched: seven of the gaps were narrower than Eric, so he
walked in and got stuck. The two in the middle of the clump go (`snow_tree_4` and `snow_tree_5`: five of
the seven narrow gaps were theirs). The other six slide apart, each as little as will do, until every gap is
at least GAP wide, on ground as level as where they stood.
"""
import bpy, sys, os, math, shutil
from mathutils import Vector, Quaternion
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAVE = 'save' in ARGS
LOOK = ARGS[ARGS.index('look') + 1] if 'look' in ARGS else None

GONE = ('arctic:snow_tree_4', 'arctic:snow_tree_5')
SKIRT = 0.096                         # how wide a tree is at the height of his body, from its middle
GAP = 0.105                           # skirt to skirt: a little over twice his width (0.042)
SHORE = 0.075                         # level ground this far round each tree's middle

D = bpy.data.objects
if GONE[0] not in D:
    print('CLEARING nothing to do'); sys.exit(0)
sea, ground = D['planet:sea'], D['arctic:island']
centre = sum((sea.matrix_world @ Vector(c) for c in sea.bound_box), Vector()) / 8
trees = sorted((o for o in D if o.name.startswith('arctic:snow_tree_') and o.name not in GONE), key=lambda o: o.name)
dg = bpy.context.evaluated_depsgraph_get()
tree = BVHTree.FromPolygons([ground.matrix_world @ v.co for v in ground.data.vertices], [p.vertices[:] for p in ground.data.polygons])

def floor(d):
    """The ground under a direction from the planet's middle: how far out it is, or None off the island."""
    hit, n, _, _ = tree.ray_cast(centre + d * 3, -d)
    if hit is None or n.dot(d) < 0.8: return None
    return (hit - centre).length
def round_about(d, r):
    a = d.orthogonal().normalized(); b = d.cross(a)
    return [(d + (a * math.cos(t) + b * math.sin(t)) * r).normalized() for t in (i * math.pi / 4 for i in range(8))]
def level(d):
    """Level ground all round, so no tree hangs over an edge or stands half in a step."""
    h = floor(d)
    if h is None: return False
    return all((g := floor(q)) is not None and abs(g - h) < 0.03 for q in round_about(d, SHORE))

# what else stands there: middle, and how wide it is on the ground
others = []
for o in D:
    if o.type != 'MESH' or not o.name.startswith('arctic:') or o in trees or o.name in GONE or o is ground: continue
    if any(k in o.name for k in ('fox', 'snowman', 'chair', 'bucket', 'rod')): continue       # walked through
    me = [o.matrix_world @ v.co for v in o.data.vertices]
    others.append((o.name, me))

start = [(t.matrix_world.translation - centre).normalized() for t in trees]
R0 = [(t.matrix_world.translation - centre).length for t in trees]
R = sum(R0) / len(R0)
was_level = [level(d) for d in start]
NEED = 2 * SKIRT + GAP

def cost(ds, i, d):
    c = (d - start[i]).length * R
    bad = 0.0
    for j, e in enumerate(ds):
        if j != i: bad += max(0, NEED - (d - e).length * R)
    for _, vs in others:
        near = min((v - centre).normalized().__sub__(d).length for v in vs) * R
        bad += max(0, SKIRT + GAP - near)
    if not level(d): bad += 0.2
    return bad * 30 + c

# each tree in turn looks round where it is for somewhere better, with smaller and smaller steps
ds = list(start)
for step in (0.05, 0.035, 0.025, 0.015, 0.01, 0.006, 0.004):
    for _ in range(12):
        moved = False
        for i in range(len(ds)):
            best, at = cost(ds, i, ds[i]), None
            for q in round_about(ds[i], step / R) + round_about(ds[i], 2 * step / R):
                c = cost(ds, i, q)
                if c < best - 1e-6: best, at = c, q
            if at is not None: ds[i] = at; moved = True
        if not moved: break

for i, t in enumerate(trees):
    gaps = [(ds[i] - e).length * R - 2 * SKIRT for j, e in enumerate(ds) if j != i]
    print(f'CLEARING {t.name}: moved {(ds[i] - start[i]).length * R:.3f}, nearest tree now {min(gaps):.3f} away (skirt to skirt), level {was_level[i]} -> {level(ds[i])}')

def place(t, d0, d1, r0):
    """Slide it along the ground: turned with the planet, and at the same depth in the snow as before."""
    f0, f1 = floor(d0), floor(d1)
    turn = d0.rotation_difference(d1)
    m = t.matrix_world.copy()
    q = turn @ m.to_quaternion()
    t.rotation_mode = 'QUATERNION'; t.rotation_quaternion = q
    t.location = centre + d1 * (r0 + ((f1 - f0) if f0 and f1 else 0))

if SAVE or LOOK:
    for i, t in enumerate(trees): place(t, start[i], ds[i], R0[i])
    for n in GONE: bpy.data.objects.remove(D[n], do_unlink=True)
if SAVE:
    path = bpy.data.filepath
    keep = os.path.join(os.path.dirname(path), 'world.before-clearing.blend')
    if not os.path.exists(keep): shutil.copy(path, keep)
    bpy.ops.wm.save_mainfile(filepath=path)
    print('CLEARING saved')
if LOOK:
    sc = bpy.context.scene
    mid = sum(ds, Vector()).normalized()
    cam = bpy.data.objects.new('look', bpy.data.cameras.new('look')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.35
    aim = (Vector((1.0, -0.08, 0.1)) - centre).normalized()
    cam.location = centre + aim * 4; cam.rotation_euler = (-aim).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = sc.render.resolution_y = 900
    sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_shadows = True
    sc.render.filepath = os.path.join(LOOK, 'clearing.png'); bpy.ops.render.render(write_still=True)
