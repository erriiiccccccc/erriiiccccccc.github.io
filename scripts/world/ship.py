"""One-off, 24 Dec 2026: the Pirate Ship gets a wider, longer deck, and new sails.

    blender -b assets/source/world.blend -P scripts/world/ship.py -- look <folder>   (changes nothing: pictures of what it would do)
    blender -b assets/source/world.blend -P scripts/world/ship.py -- save            (does it and saves)

world.blend is not in git, so this file is the record of what changed. The copy from before is
assets/source/world.before-ship.blend. Do not run it twice: the ship would grow again.

The deck was barely three of Eric's steps across, and the black sails hung down to it, so there
was no walking round on board. Three things change:

1. The hull is stretched along its keel and across its beam, and not at all in height. Small things
   on it (barrels, crates, the wheel, posts, the guns' muzzles) are carried along whole, so a barrel
   stays round; long things (the hull, rails, stairs, ropes, masts with their yards) stretch.
2. The black cloth comes off: every sail and both skull flags. They were faces of the same mesh as
   the hull, so he walked into them like walls.
3. New sails go up where the old ones hung, each its own object ("pirate:sail_1", biggest first),
   plain canvas, with a little belly as if the wind were in them, and one small flag at the top of
   the mainmast ("pirate:flag"). The game finds them by name: it lets him walk through them, moves
   them in the wind, prints Eric's photos on the sails and the Malaysian flag on the flag
   (src/scene/PirateShip.js). Each has UVs running 0 to 1 across and up it for that.

The ship is one mesh in which every face is its own loose piece, painted from one picture. So cloth
is told from wood by the paint (cloth is black, grey or white; wood is brown) and by where it is
(above the deck), and pieces are told apart by which corners touch.
"""
import bpy, bmesh, sys, shutil, os, json
import numpy as np
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAVE = 'save' in ARGS
LOOK = ARGS[ARGS.index('look') + 1] if 'look' in ARGS else None

LONGER, WIDER = 1.22, 1.38           # along the keel, across the beam. Height is left alone.
SAIL_GRID = (18, 14)                 # quads across and up each sail
FLAG_GRID = (14, 8)
BELLY = 0.07                         # how far a sail bows out, as a share of its width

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
if ends[0] < ends[1]: keel = -keel                       # the bow is the narrow end (the stern is square)
across = up.cross(keel).normalized()
F = Matrix((keel, across, up))                           # world -> frame (about the planet's middle)
FT = F.transposed()
frame = np.array([F @ (Vector(p) - centre) for p in world])
lo, hi = frame.min(axis=0), frame.max(axis=0)

# ── which corners touch: pieces are sets of vertices that share a place ──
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

# ── the paint under each face ──
img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)
W, H = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
uv = me.uv_layers.active.data
def paint(u, v):
    return px[int(min(max(v, 0), 0.9999) * H), int(min(max(u, 0), 0.9999) * W), :3]

cloth_faces = []
for poly in me.polygons:
    uvs = [Vector(uv[l].uv) for l in poly.loop_indices]
    c = sum(uvs, Vector((0, 0))) / len(uvs)
    samples = [c] + [c.lerp(q, 0.6) for q in uvs]
    grey = sum(1 for s in samples if (lambda rgb: float(rgb.max() - rgb.min()) < 0.09 or float(rgb.max()) < 0.16)(paint(s.x, s.y)))
    z = float(np.mean([frame[v][2] for v in poly.vertices]))
    if grey * 2 > len(samples) and z > lo[2] + (hi[2] - lo[2]) * 0.3:
        cloth_faces.append(poly.index)

# cloth faces that touch make one sheet; a sheet is a sail or a flag if it is big and high enough
sheet = {}
for fi in cloth_faces:
    sheet.setdefault(find(me.polygons[fi].vertices[0]), []).append(fi)
# a sheet can be joined to wood at a shared corner, so group by the cloth's own corners only
cparent = {}
def cfind(a):
    cparent.setdefault(a, a)
    while cparent[a] != a:
        cparent[a] = cparent[cparent[a]]; a = cparent[a]
    return a
ckey = lambda v: (round(frame[v][0], 5), round(frame[v][1], 5), round(frame[v][2], 5))
for fi in cloth_faces:
    ks = [ckey(v) for v in me.polygons[fi].vertices]
    for k in ks[1:]: cparent[cfind(k)] = cfind(ks[0])
groups = {}
for fi in cloth_faces:
    groups.setdefault(cfind(ckey(me.polygons[fi].vertices[0])), []).append(fi)

sails, gone = [], set()
for faces in groups.values():
    vs = sorted({v for fi in faces for v in me.polygons[fi].vertices})
    P = frame[vs]
    size = P.max(axis=0) - P.min(axis=0)
    area = sum(me.polygons[fi].area for fi in faces)
    if max(size) < 0.03 or area < 0.001 or size[2] < 0.01: continue    # a mast's black cap, a barrel's hoop, the dark floor of the crow's nest: they stay
    gone.update(faces)
    sails.append({'P': P, 'size': size, 'area': area, 'mid': P.mean(axis=0)})

def corners(P):
    """The four corners of a sheet: top and bottom at each side. Its plane is found first."""
    c = P.mean(axis=0)
    w, v = np.linalg.eigh(np.cov((P - c).T))
    n = v[:, 0]
    zup = np.array([0, 0, 1.0]); vup = zup - n * (zup @ n); vup /= np.linalg.norm(vup)
    side = np.cross(vup, n); side /= np.linalg.norm(side)
    a, b = (P - c) @ side, (P - c) @ vup
    pick = lambda sa, sb: P[np.argmax(sa * a / (np.abs(a).max() + 1e-9) + sb * b / (np.abs(b).max() + 1e-9))]
    return {'tl': pick(-1, 1), 'tr': pick(1, 1), 'bl': pick(-1, -1), 'br': pick(1, -1), 'n': n, 'thick': float(np.sqrt(max(w[0], 0)))}

# ── 1. the stretch ──
x0, y0 = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
def stretch(p):
    return np.array([x0 + (p[0] - x0) * LONGER, y0 + (p[1] - y0) * WIDER, p[2]])

pieces = {}
for i in range(len(me.vertices)): pieces.setdefault(find(i), []).append(i)
new = frame.copy()
carried = 0
for vs in pieces.values():
    P = frame[vs]
    d = P.max(axis=0) - P.min(axis=0)
    small = max(d[0], d[1]) < 0.06
    square = min(d[0], d[1]) > 0.7 * max(d[0], d[1])
    upright = d[2] > 2 * min(d[0], d[1])
    if small and (square or upright) and len(vs) < 600:
        c = (P.max(axis=0) + P.min(axis=0)) / 2
        new[vs] = P + (stretch(c) - c)                    # carried whole
        carried += 1
    else:
        new[vs] = np.array([stretch(p) for p in P])

print(f'SHIP frame lo {lo.round(3)} hi {hi.round(3)} pieces {len(pieces)} carried whole {carried}')
print(f'SHIP cloth: {len(gone)} faces in {len(sails)} sheets')
sails.sort(key=lambda s: -s['area'])
plans = []
for s in sails:
    k = corners(s['P'])
    for name in ('tl', 'tr', 'bl', 'br'): k[name] = stretch(k[name])
    wide = (np.linalg.norm(k['tr'] - k['tl']) + np.linalg.norm(k['br'] - k['bl'])) / 2
    tall = (np.linalg.norm(k['tl'] - k['bl']) + np.linalg.norm(k['tr'] - k['br'])) / 2
    k.update(wide=wide, tall=tall, mid=stretch(s['mid']), area=s['area'])
    plans.append(k)
    print(f"SHIP sheet area {s['area']:.4f} size {s['size'].round(3)} mid {s['mid'].round(3)} -> {wide:.3f} wide x {tall:.3f} tall, thick {k['thick']:.4f}")

if not (SAVE or LOOK):
    print('SHIP nothing changed (add "-- look <folder>" for pictures or "-- save")'); sys.exit(0)

if SAVE:
    src = bpy.data.filepath
    keep = os.path.join(os.path.dirname(src), 'world.before-ship.blend')
    if not os.path.exists(keep): shutil.copy2(src, keep)

# ── write the hull back, without the cloth ──
inv = MW.inverted()
for i, v in enumerate(me.vertices):
    v.co = inv @ (centre + FT @ Vector(new[i]))
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context='FACES')
bm.to_mesh(me); bm.free(); me.update()

# ── 3. the new cloth ──
def material(name, colour):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = 0.9
    return m

def cloth(name, tl, tr, bl, br, grid, belly, mat):
    """A sheet between four corners, bowed toward the bow, its UVs 0 to 1 across (u) and up (v)."""
    nu, nv = grid
    n = np.cross(tr - tl, bl - tl); n /= np.linalg.norm(n)
    if n[0] < 0: n = -n                                   # it fills toward the bow
    wide = np.linalg.norm(tr - tl)
    verts, uvs, faces = [], [], []
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            p = (bl * (1 - u) + br * u) * (1 - v) + (tl * (1 - u) + tr * u) * v
            # held along the yard at its top; fullest a little below the middle
            bow = np.sin(np.pi * u) * np.sin(np.pi * (1 - v) ** 0.75) ** 0.9 * belly * wide
            verts.append(tuple(inv @ (centre + FT @ Vector(p + n * bow))))
            uvs.append((u, v))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces.append((a, a + 1, a + nu + 2, a + nu + 1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new(name='UVMap')
    for loop in mesh.loops: layer.data[loop.index].uv = uvs[loop.vertex_index]
    for poly in mesh.polygons: poly.use_smooth = True
    mesh.materials.append(mat)
    mesh.update()
    o = bpy.data.objects.get(name)
    if o: bpy.data.objects.remove(o, do_unlink=True)
    o = bpy.data.objects.new(name, mesh)
    o.matrix_world = MW
    for col in ship.users_collection: col.objects.link(o)
    return o

canvas = material('pirate:sail.canvas', (0.86, 0.80, 0.66))
bunting = material('pirate:flag.cloth', (0.80, 0.12, 0.12))
made = []
flags = [k for k in plans if k['wide'] * k['tall'] < 0.006]            # the two small skull flags
big = [k for k in plans if k['wide'] * k['tall'] >= 0.006]
for i, k in enumerate(big):
    o = cloth(f'pirate:sail_{i + 1}', k['tl'], k['tr'], k['bl'], k['br'], SAIL_GRID, BELLY, canvas)
    made.append({'name': o.name, 'wide': round(float(k['wide']), 4), 'tall': round(float(k['tall']), 4)})
if flags:
    k = max(flags, key=lambda f: f['mid'][2])             # the one at the top of the mainmast; the other is not put back
    o = cloth('pirate:flag', k['tl'], k['tr'], k['bl'], k['br'], FLAG_GRID, 0.0, bunting)
    made.append({'name': o.name, 'wide': round(float(k['wide']), 4), 'tall': round(float(k['tall']), 4)})
for m in made: print('SHIP made', json.dumps(m))

if LOOK:
    for o in bpy.data.objects: o.hide_render = not o.name.startswith('pirate:')
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE'
    scene.render.resolution_x, scene.render.resolution_y = 1200, 900
    cam_d = bpy.data.cameras.new('look'); cam = bpy.data.objects.new('look', cam_d); scene.collection.objects.link(cam)
    scene.camera = cam
    cam_d.type = 'ORTHO'; cam_d.clip_end = 100
    cam_d.ortho_scale = max(hi[0] - lo[0], hi[2] - lo[2]) * LONGER * 1.12
    c = centre + FT @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2))
    def shoot(name, frm, upv):
        d = (FT @ Vector(frm)).normalized()
        y = (FT @ Vector(upv)).normalized(); x = y.cross(d).normalized(); y = d.cross(x)
        cam.matrix_world = Matrix.Translation(c + d * 5) @ Matrix((x, y, d)).transposed().to_4x4()
        scene.render.filepath = os.path.join(LOOK, name + '.png')
        bpy.ops.render.render(write_still=True)
    shoot('side', (0, 1, 0), (0, 0, 1)); shoot('top', (0, 0, 1), (0, 1, 0))
    shoot('front', (1, 0, 0), (0, 0, 1)); shoot('quarter', (0.6, 0.7, 0.45), (0, 0, 1)); shoot('aft', (-0.7, -0.5, 0.4), (0, 0, 1))
    print('SHIP pictures in', LOOK)

if SAVE:
    bpy.ops.wm.save_mainfile()
    print('SHIP saved', bpy.data.filepath)
