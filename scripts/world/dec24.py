"""One-off, 24 Dec 2026: the telescope moves off the spot where Eric lands, and the polar bear's mesh is mended.

    blender -b assets/source/world.blend -P scripts/world/dec24.py            (shows what it would do)
    blender -b assets/source/world.blend -P scripts/world/dec24.py -- save    (does it and saves)

world.blend is not in git, so this file is the record of what changed. The copy from before is
assets/source/world.before-dec24.blend. Do not run it twice: it would move the telescope again.

The telescope stood half a step from where Eric starts and where he comes down after About Me, so with
walls being walls he landed inside its legs. It goes about three steps away, to the right of the
Doodle Wall as the camera sees it. It is carried round the planet's middle, so it stays upright, and
then set down on the ground under its new place. (The Doodle Wall and the Jukebox used to be placed
from the telescope; the game now places them from a fixed point, MEADOW_ANCHOR in src/main.js.)

The polar bear: every face was a loose piece and a star of faces round the tail faced inwards, which
showed as a dark, broken patch on its back end. The faces are joined at the seams, each is turned to
face out (tested by counting how many times a line from just in front of it leaves the body), faces
buried inside the body are removed, and the borrowed normals are dropped for plain flat faces.
"""
import bpy, bmesh, sys, shutil, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

SAVE = 'save' in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else False

sea = bpy.data.objects['planet:sea']
centre = sum((sea.matrix_world @ Vector(c) for c in sea.bound_box), Vector()) / 8


def middle(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return sum(pts, Vector()) / 8


def ground(island, way):
    """How far from the planet's middle the island's top is, going out along `way`."""
    inv = island.matrix_world.inverted()
    start = centre + way * 3.0
    ok, at, _n, _i = island.ray_cast(inv @ start, (inv.to_3x3() @ -way).normalized(), distance=2.5 / island.matrix_world.to_scale()[0])
    return (island.matrix_world @ at - centre).length if ok else None


# ── the telescope ────────────────────────────────────────────────────────────
# Where it goes: a point of the file's own space, worked out in the game as 2.2 game units toward the
# Doodle Wall from where Eric lands and 2.3 to the right of that line. Only its direction from the
# planet's middle is used; the ground under it decides the height.
TARGET = Vector((0.27462, 0.30646, 1.01236))
NEW_WAY = (TARGET - centre).normalized()

scope = bpy.data.objects['meadow:telescope']
meadow = bpy.data.objects['meadow:island']
old_mid = middle(scope)
old_way = (old_mid - centre).normalized()
g_old, g_new = ground(meadow, old_way), ground(meadow, NEW_WAY)
print(f'TELESCOPE middle {tuple(round(v, 4) for v in old_mid)}  ground under it {g_old}  ground at the new place {g_new}')
if g_old is None or g_new is None:
    raise SystemExit('TELESCOPE: no ground found, nothing changed')
turn = old_way.rotation_difference(NEW_WAY).to_matrix().to_4x4()
scope.matrix_world = Matrix.Translation(centre) @ turn @ Matrix.Translation(-centre) @ scope.matrix_world
bpy.context.view_layer.update()
scope.matrix_world = Matrix.Translation(NEW_WAY * (g_new - g_old)) @ scope.matrix_world
bpy.context.view_layer.update()
new_mid = middle(scope)
print(f'TELESCOPE moved {(new_mid - old_mid).length:.4f} (world units of the file), now at {tuple(round(v, 4) for v in new_mid)}, '
      f'raised by {g_new - g_old:+.4f}')

# ── the polar bear ───────────────────────────────────────────────────────────
bear = bpy.data.objects['arctic:polar_bear']
me = bear.data
bm = bmesh.new()
bm.from_mesh(me)
before = (len(bm.verts), len(bm.faces))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.normal_update()
bm.faces.ensure_lookup_table()
tree = BVHTree.FromBMesh(bm)
size = max(bear.dimensions) / max(bear.matrix_world.to_scale())
EPS = size * 2e-3
WAYS = [Vector((0.31, 0.57, 0.76)).normalized(), Vector((-0.64, 0.21, -0.74)).normalized(), Vector((0.12, -0.93, 0.35)).normalized()]


def inside(p):
    """Is this point inside the body? A line from it to far away crosses the skin an odd number of times."""
    votes = 0
    for way in WAYS:
        n, at = 0, p
        while n < 64:
            hit = tree.ray_cast(at, way)
            if hit[0] is None:
                break
            n += 1
            at = hit[0] + way * (size * 1e-5)
        votes += n % 2
    return votes >= 2


turned, buried, sheets = [], [], 0
for f in bm.faces:
    if f.calc_area() < 1e-12:
        continue
    c = f.calc_center_median()
    front, back = inside(c + f.normal * EPS), inside(c - f.normal * EPS)
    if front and back:
        buried.append(f)
    elif front and not back:
        turned.append(f)
    elif not front and not back:
        sheets += 1
print(f'BEAR {before[0]} points, {before[1]} faces -> joined: {len(bm.verts)} points. Faces turned to face out: {len(turned)}. '
      f'Buried inside, removed: {len(buried)}. Thin sheets left alone: {sheets}.')
for f in turned:
    f.normal_flip()
bmesh.ops.delete(bm, geom=buried, context='FACES')
for f in bm.faces:
    f.smooth = False
bm.normal_update()
bm.to_mesh(me)
bm.free()
if 'custom_normal' in me.attributes:
    me.attributes.remove(me.attributes['custom_normal'])
me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))      # flat faces: the low-poly look it had
me.update()
print(f'BEAR now {len(me.vertices)} points, {len(me.polygons)} faces, borrowed normals: {me.has_custom_normals}, used by {me.users} object(s)')

if SAVE:
    here = bpy.data.filepath
    keep = os.path.join(os.path.dirname(here), 'world.before-dec24.blend')
    if not os.path.exists(keep):
        shutil.copy2(here, keep)
    bpy.ops.wm.save_mainfile()
    print('SAVED', here, '(the copy from before:', keep + ')')
else:
    print('Nothing saved. Add "-- save" to do it.')
