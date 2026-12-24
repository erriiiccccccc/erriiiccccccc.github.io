# Makes the phone box on Desert out of the downloaded one (see CREDITS.md for where it came from).
#
#   blender -b --factory-startup -P scripts/props/phonebox.py -- assets/source/phonebox/london_red_phone_box.glb out/phonebox.glb [out/preview]
#   npx gltf-transform meshopt out/phonebox.glb public/desert/phonebox.glb
#
# The download is 2.4 MB, nearly all of it photo textures. This keeps its shape and drops the photos: every face gets one flat colour, painted as if it had stood in the dunes for years (sand
# blasted into it low down, bleached on top and on the side the wind comes from). It comes out as three
# pieces the game can move apart: `shell`, `door` (its origin on the hinge) and the panes of each.
# The panes are cut here, one by one, so that a pane can be missing. Metres, feet at 0. The door is on the front (-Y here, +Z in the game), hinged on its left.
import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
look = args[2] if len(args) > 2 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

DOOR = ('Leftdoor', 'Rucha', 'Petli')
# the download's door faces -X: a quarter turn brings it to the front
TURN = Matrix.Rotation(math.radians(90), 4, 'Z')


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return Vector([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c])


RED, DEEP, IRON, SAND, PALE, BRASS = map(lin, ('#b3201f', '#7a1a19', '#55525c', '#dcae6e', '#e8a08c', '#c9a24a'))
def rnd(f, salt):
    """The same number for every triangle of one flat piece, so a panel is one shade and not a patchwork."""
    c, n = f.calc_center_median(), f.normal
    return random.Random(hash((salt, round(n.x * 4), round(n.y * 4), round(n.z * 4), round(c.dot(n) * 40), round(c.z * 1.6)))).random()


sstep = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))

pieces = {'shell': bmesh.new(), 'door': bmesh.new(), 'shell_glass': bmesh.new(), 'door_glass': bmesh.new()}
kind = {k: b.faces.layers.int.new('kind') for k, b in pieces.items()}      # what a face was: 0 painted iron, 1 the plinth, 2 the handle

for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(TURN @ o.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    name = o.name
    if name.startswith('LP_WIDOW'): bm.free(); continue                    # one sheet a side: see the panes below
    key = 'door' if name.startswith(DOOR) else 'shell'
    dst, k = pieces[key], kind[key]
    for f in bm.faces:
        vs = [dst.verts.new(v.co) for v in f.verts]
        try: nf = dst.faces.new(vs)
        except ValueError: continue
        nf[k] = 2 if name.startswith(('Rucha', 'Petli')) else 1 if name.startswith('Body') and f.calc_center_median().z < 0.085 else 0
    bm.free()

# the panes: three across (a wide one in the middle), six up, between the glazing bars. The door has lost one.
ACROSS, UP, GONE = (-0.262, -0.107, 0.076, 0.232), (0.385, 0.617, 0.845, 1.074, 1.303, 1.532, 1.785), (2, 4)
for i in range(3):
    for j in range(6):
        a, b, lo, hi = ACROSS[i], ACROSS[i + 1], UP[j], UP[j + 1]
        if (i, j) != GONE: pieces['door_glass'].faces.new([pieces['door_glass'].verts.new(v) for v in ((a, -0.456, lo), (b, -0.456, lo), (b, -0.456, hi), (a, -0.456, hi))])
        for x in (-0.478, 0.449):
            g = pieces['shell_glass']
            g.faces.new([g.verts.new(v) for v in ((x, a + 0.022, lo), (x, b + 0.022, lo), (x, b + 0.022, hi), (x, a + 0.022, hi))])

HINGE = Vector((-0.322, -0.45, 0))
made = []
for key, bm in pieces.items():
    k = kind[key]
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(key)
    if not key.endswith('glass'):
        col = bm.loops.layers.float_color.new('Color')
        for f in bm.faces:
            c = f.calc_center_median()
            base = (IRON if f[k] == 1 else BRASS if f[k] == 2 else RED).copy()
            if f[k] == 0:
                if c.z > 2.24 and f.normal.z < 0.35: base = base.lerp(DEEP, 0.35)             # under the dome
                if abs(f.normal.z) < 0.3 and max(abs(c.x), abs(c.y)) < 0.40: base = base.lerp(DEEP, 0.7)   # inside
            base = base * (1 + (rnd(f, 2) - 0.5) * 0.12)
            dust = 0.12 * rnd(f, 1) ** 2
            for l in f.loops:                                   # corner by corner, so a tall panel fades and is not cut in two
                z, y = l.vert.co.z, l.vert.co.y
                tone = base.lerp(SAND, 0.6 * sstep(1.3, 0.3, z) + dust)
                l[col] = (*tone.lerp(PALE, 0.3 * sstep(1.4, 2.5, z) * (1.0 if y > 0 else 0.4)), 1)     # the wind and the sun come from behind it
    if key.startswith('door'):
        bm.transform(Matrix.Translation(-HINGE))
    bm.to_mesh(me)
    bm.free()
    if me.color_attributes: me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0
    o = bpy.data.objects.new(key, me)
    bpy.context.scene.collection.objects.link(o)
    if key.startswith('door'): o.location = HINGE
    m = bpy.data.materials.new('glass' if key.endswith('glass') else 'paint')
    me.materials.append(m)
    made.append(o)
    print('PIECE', key, len(me.polygons))

for o in list(bpy.data.objects):
    if o not in made: bpy.data.objects.remove(o)
for o in made: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_apply=True, export_materials='PLACEHOLDER',
                          export_vertex_color='ACTIVE', export_normals=False, export_texcoords=False, export_yup=True)

if look:
    s = bpy.context.scene
    s.render.engine = 'BLENDER_WORKBENCH'
    s.display.shading.light = 'STUDIO'
    s.display.shading.color_type = 'VERTEX'
    s.display.shading.show_cavity = True
    s.view_settings.view_transform = 'Standard'
    s.render.resolution_x, s.render.resolution_y = 560, 860
    s.render.image_settings.file_format = 'JPEG'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = 60
    bpy.data.objects['door'].rotation_euler.z = bpy.data.objects['door_glass'].rotation_euler.z = -1.0
    mid = Vector((0, 0, 1.3))
    for n, d in {'front': (0.35, -1, 0.2), 'back': (-0.6, 1, 0.35), 'side': (1, -0.3, 0.2)}.items():
        v = Vector(d).normalized()
        cam.location = mid + v * 5.4
        cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = f'{look}-{n}.jpg'
        bpy.ops.render.render(write_still=True)
