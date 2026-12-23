"""One-off, 23 Dec 2026: small props sized to fit Eric, and the dock's faces turned the right way.

    blender -b assets/source/world.blend -P scripts/world/sizes.py            (shows what it would do)
    blender -b assets/source/world.blend -P scripts/world/sizes.py -- save    (does it and saves)

world.blend is not in git, so this file is the record of what changed. The copy from before is
assets/source/world.before-sizes.blend. Do not run it twice: it would size the props up again.

Each prop grows about its own foot (its lowest point, straight under its middle), so it stays sitting
on the ground where it was. The chair and the rod grow about the chair's foot, so the rod stays
leaning where it leans.
"""
import bpy, bmesh, sys
from mathutils import Vector, Matrix

SAVE = 'save' in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else False

# name -> (times bigger, whose foot it grows about)
SIZES = {
    'arctic:chair': (2.0, 'arctic:chair'),
    'arctic:fishing_rod': (2.0, 'arctic:chair'),
    'arctic:fishing_bucket': (1.5, 'arctic:fishing_bucket'),
    'arctic:snowman': (2.0, 'arctic:snowman'),
}
for i in range(1, 8):
    SIZES[f'arctic:fox_{i}'] = (1.25, f'arctic:fox_{i}')

sea = bpy.data.objects['planet:sea']
centre = sum((sea.matrix_world @ Vector(c) for c in sea.bound_box), Vector()) / 8


def points(o):
    return [o.matrix_world @ v.co for v in o.data.vertices]


def foot(o):
    """The lowest point of a prop, straight under its middle."""
    pts = points(o)
    mid = sum(pts, Vector()) / len(pts)
    up = (mid - centre).normalized()
    low = min((p - centre).dot(up) for p in pts)
    return mid + up * (low - (mid - centre).dot(up))


feet = {name: foot(bpy.data.objects[name]) for name in {about for _, about in SIZES.values()}}
for name, (times, about) in sorted(SIZES.items()):
    o = bpy.data.objects[name]
    f = feet[about]
    before = max(o.dimensions)
    o.matrix_world = Matrix.Translation(f) @ Matrix.Scale(times, 4) @ Matrix.Translation(-f) @ o.matrix_world
    bpy.context.view_layer.update()
    print(f'SIZES {name:24s} x{times}  {before:.3f} -> {max(o.dimensions):.3f}  (mesh shared by {o.data.users})')

# The dock: every face of it is a loose piece, and about half point inwards, so light and the game's
# "what is under his feet" rays go through the top of a plank. Join a copy at the seams, let Blender
# work out which way is out, and turn the same faces in the real mesh.
dock = bpy.data.objects['meadow:dock']
bm = bmesh.new()
bm.from_mesh(dock.data)
bm.faces.ensure_lookup_table()
was = [f.normal.copy() for f in bm.faces]
welded = bm.copy()
bmesh.ops.remove_doubles(welded, verts=welded.verts, dist=1e-5)
welded.faces.ensure_lookup_table()
if len(welded.faces) != len(bm.faces):
    print('SIZES dock: faces were lost joining it up, left alone')
else:
    bmesh.ops.recalc_face_normals(welded, faces=welded.faces)
    welded.normal_update()
    turn = [f for f, w, n in zip(bm.faces, welded.faces, was) if w.normal.dot(n) < 0]
    bmesh.ops.reverse_faces(bm, faces=turn)
    bm.to_mesh(dock.data)
    dock.data.update()
    # how many faces look away from the planet's middle now, against before
    out = lambda normals: sum(1 for f, n in zip(bm.faces, normals) if (dock.matrix_world.to_3x3() @ n).dot(dock.matrix_world @ f.calc_center_median() - centre) > 0)
    bm.normal_update()
    print(f'SIZES dock: turned {len(turn)} of {len(bm.faces)} faces; facing the sky before {out(was)}, now {out([f.normal for f in bm.faces])}')
welded.free()
bm.free()

if SAVE:
    bpy.ops.wm.save_mainfile()
    print('SIZES saved')
else:
    print('SIZES not saved (add "-- save")')
