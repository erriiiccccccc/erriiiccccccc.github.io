"""One-off, 23 Dec 2026: the igloo sized to Eric and given a real way in.

    blender -b assets/source/world.blend -P scripts/world/igloo.py -- [pictures folder]          (shows it, saves nothing)
    blender -b assets/source/world.blend -P scripts/world/igloo.py -- [pictures folder] save

world.blend is not in git, so this file is the record. The copy from before is
assets/source/world.before-igloo.blend. Do not run it twice.

Before: the dome stood 1.4 high, lower than Eric (1.65), and its door was one small arch, 0.6 high,
sunk halfway into the wall with a loose slab above it. Now the dome is 1.5 times the size (2.1 high)
and the old arch and slab are gone. In their place: a short tunnel of snow blocks, an arch on two
upright blocks each side, two blocks deep, running from inside the wall to 0.7 out in front of it,
with a dark back so the doorway reads as a way in.
"""
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAVE = 'save' in ARGS
PICS = next((a for a in ARGS if a != 'save'), None)

TIMES = 1.5                    # how much bigger the whole igloo gets
WORLD = 11.0878                # the game's units per Blender unit (WORLD_SCALE in src/main.js)
# the doorway, in the game's units, as it ends up
IN_HALF, UPRIGHT, THICK = 0.45, 0.5, 0.24    # half its opening, how high the sides go before the arch starts, how thick the blocks are
SUNK, GAP = 0.3, 0.014                       # how far the sides go into the snow, and the joint between blocks
BACK, FRONT = 0.55, 0.7                      # the tunnel starts this far inside the wall's foot and ends this far in front of it
ARCH = 5                                     # blocks round the arch

o = bpy.data.objects['arctic:igloo']
me = o.data
M = o.matrix_world.copy()

# ── read the igloo as it is: its pieces, its axis, where the door is ──
bm = bmesh.new()
bm.from_mesh(me)
w = bm.copy()
bmesh.ops.remove_doubles(w, verts=w.verts, dist=1e-5)
seen, parts = set(), []
for v in w.verts:
    if v in seen: continue
    stack, comp = [v], []
    seen.add(v)
    while stack:
        a = stack.pop(); comp.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen: seen.add(b); stack.append(b)
    parts.append(comp)
door = max(parts, key=len)                                   # the old arch: the one piece that is not a 20-point block
rest = [v.co.copy() for c in parts if c is not door for v in c]
sea = bpy.data.objects['planet:sea']
centre = M.inverted() @ (sum((sea.matrix_world @ Vector(c) for c in sea.bound_box), Vector()) / 8)
mid = sum(rest, Vector()) / len(rest)
up = (mid - centre).normalized()
for _ in range(20):                                          # onto the dome's axis
    mid += sum(((p - mid) - up * (p - mid).dot(up) for p in rest), Vector()) / len(rest)
base = min((p - mid).dot(up) for p in rest)
mid += up * base                                             # the axis at the foot of the wall
R = max(((p - mid) - up * (p - mid).dot(up)).length for p in rest)
H = max((p - mid).dot(up) for p in rest)
dc = sum((v.co for v in door), Vector()) / len(door)
out = ((dc - mid) - up * (dc - mid).dot(up)).normalized()
side = up.cross(out)
print(f'IGLOO dome: radius {R * WORLD:.2f}, height {H * WORLD:.2f} in the game now; after: {R * WORLD * TIMES:.2f}, {H * WORLD * TIMES:.2f}')

# the loose slab over the old door: a flat piece lying in the doorway
def is_slab(comp):
    hs = [(v.co - mid).dot(up) for v in comp]
    c = sum((v.co for v in comp), Vector()) / len(comp)
    return max(hs) - min(hs) < 0.006 and abs((c - mid).dot(side)) < 0.02 and (c - mid).dot(out) > 0.08
gone = [door] + [c for c in parts if c is not door and is_slab(c)]
keys = {tuple(round(x, 5) for x in v.co) for c in gone for v in c}
kill = [v for v in bm.verts if tuple(round(x, 5) for x in v.co) in keys]
print(f'IGLOO taking out the old door: {len(gone)} pieces, {len(kill)} points')
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bm.to_mesh(me)
bm.free(); w.free()

# ── the new doorway, built in the igloo's own space ──
k = 1 / (WORLD * TIMES)                                      # the game's units -> this mesh's, as it will be once bigger
P = lambda a, s, h: mid + out * a + side * s + up * h        # along the tunnel, sideways, up
nb = bmesh.new()
white, dark = [], []

def block(profile, a0, a1, into=white):
    """A closed block: a flat outline (sideways, up) pushed from a0 to a1 along the tunnel."""
    near = [nb.verts.new(P(a0, s, h)) for s, h in profile]
    far = [nb.verts.new(P(a1, s, h)) for s, h in profile]
    n = len(profile)
    faces = [nb.faces.new(near), nb.faces.new(far[::-1])]
    faces += [nb.faces.new((near[i], far[i], far[(i + 1) % n], near[(i + 1) % n])) for i in range(n)]
    into.extend(faces)

ri, ro, j, g = IN_HALF * k, (IN_HALF + THICK) * k, UPRIGHT * k, GAP * k
a_in, a_mid, a_out = R - BACK * k, R + (FRONT - BACK) / 2 * k, R + FRONT * k
for a0, a1, shift in ((a_in, a_mid - g / 2, 0.0), (a_mid + g / 2, a_out, 0.5)):
    # two upright blocks a side, then the arch; the second row's joints sit half a block round from the first's
    for sgn in (1, -1):
        block([(sgn * ri, -SUNK * k), (sgn * ro, -SUNK * k), (sgn * ro, j - g), (sgn * ri, j - g)], a0, a1)
    n = ARCH + (1 if shift else 0)
    edges = [0.0] + [math.pi * (i + (shift if shift else 0) * 0 + 1) / n for i in range(n - 1)] + [math.pi]
    if shift:                                                # one more block, the end ones half width
        edges = [0.0] + [math.pi * (i + 0.5) / ARCH for i in range(ARCH)] + [math.pi]
    for t0, t1 in zip(edges, edges[1:]):
        pad = g / 2 / ro                                     # the joint, as an angle
        t0, t1 = t0 + pad, t1 - pad
        mids = [t0 + (t1 - t0) * i / 3 for i in range(4)]    # four points along each curve, so a block bends with the arch
        outline = [(math.cos(t) * ri, j + math.sin(t) * ri) for t in mids] + [(math.cos(t) * ro, j + math.sin(t) * ro) for t in reversed(mids)]
        block(outline, a0, a1)
# the dark inside: one flat piece just in front of the wall's foot, the shape of the doorway and a little over
rd, a_d = (IN_HALF + THICK * 0.5) * k, R + 0.04 * k
ring = [(-rd, -SUNK * k), (rd, -SUNK * k)] + [(math.cos(t) * rd, j + math.sin(t) * rd) for t in (math.pi * i / 14 for i in range(15))]
dv = [nb.verts.new(P(a_d, s, h)) for s, h in ring]
dark.append(nb.faces.new(dv))
bmesh.ops.recalc_face_normals(nb, faces=white)
nb.normal_update()
if dark[0].normal.dot(out) < 0: bmesh.ops.reverse_faces(nb, faces=dark)
for f in nb.faces: f.smooth = False

m_dark = bpy.data.materials.get('arctic:igloo.dark') or bpy.data.materials.new('arctic:igloo.dark')
m_dark.use_nodes = True
bsdf = next(n for n in m_dark.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.012, 0.018, 0.035, 1)
bsdf.inputs['Roughness'].default_value = 0.95
m_dark.diffuse_color = (0.012, 0.018, 0.035, 1)      # what Blender's own viewport shows
tm = bpy.data.meshes.new('igloo_door')
tm.materials.append(me.materials[0]); tm.materials.append(m_dark)
for f in dark: f.material_index = 1
nb.to_mesh(tm); nb.free()
t = bpy.data.objects.new('igloo_door', tm)
o.users_collection[0].objects.link(t)
t.matrix_world = M
bpy.context.view_layer.update()
for ob in bpy.context.view_layer.objects: ob.select_set(False)
t.select_set(True); o.select_set(True)
bpy.context.view_layer.objects.active = o
with bpy.context.temp_override(active_object=o, selected_objects=[o, t], selected_editable_objects=[o, t]):
    bpy.ops.object.join()
print('IGLOO door built:', len(o.data.polygons), 'faces in all, materials', [m.name for m in o.data.materials])

# ── bigger, about the foot of its axis, so it stays sitting where it sat ──
foot = M @ mid
o.matrix_world = Matrix.Translation(foot) @ Matrix.Scale(TIMES, 4) @ Matrix.Translation(-foot) @ M
bpy.context.view_layer.update()
print(f'IGLOO now {max(o.dimensions) * WORLD:.2f} across in the game')

if PICS:
    for ob in bpy.data.objects: ob.hide_render = ob.name not in ('arctic:igloo', 'arctic:island')
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'; scn.display.shading.show_backface_culling = True
    scn.render.resolution_x, scn.render.resolution_y = 900, 700
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam
    cam.data.lens = 50; cam.data.clip_start = 0.001
    R3 = o.matrix_world.to_3x3()
    wu, wo = (R3 @ up).normalized(), (R3 @ out).normalized(); ws = wu.cross(wo)
    for i, (ang, elev, dist) in enumerate([(0, 0.2, 0.75), (0.7, 0.25, 0.75), (-0.7, 0.25, 0.75), (1.57, 0.25, 0.8), (0, 0.9, 0.8), (0, 0.1, 0.45)]):
        d = (wo * math.cos(ang) + ws * math.sin(ang)) * math.cos(elev) + wu * math.sin(elev)
        loc = foot + wu * (0.06 * TIMES) + d * dist
        x = wu.cross(d).normalized(); y = d.cross(x)
        cam.matrix_world = Matrix(((x.x, y.x, d.x, loc.x), (x.y, y.y, d.y, loc.y), (x.z, y.z, d.z, loc.z), (0, 0, 0, 1)))
        scn.render.filepath = f'{PICS}/after-{i}.png'
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    for ob in bpy.data.objects: ob.hide_render = False

if SAVE:
    bpy.ops.wm.save_mainfile()
    print('IGLOO saved')
else:
    print('IGLOO not saved (add "save")')
