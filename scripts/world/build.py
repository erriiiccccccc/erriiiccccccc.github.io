"""Tidy the world: one object per prop, named "<place>:<item>", standing on the ground.

    blender -b -P scripts/world/build.py -- <in.glb> <out.blend> <out.glb> <report.json>

What it does, in order:
  1. Puts the planet's centre at 0,0,0.
  2. Joins each prop's pile of imported parts into one object, with its origin at its foot,
     its Z pointing up out of the ground and its scale at 1. Copies of the same prop share one mesh.
  3. Cuts the few props that carry far more triangles than anyone can see.
  4. Rebuilds the island ground (islands.py): one colour per island, slopes instead of cliffs.
  5. Stands the props on the new ground.
  6. Merges materials and pictures that are the same, and names what is left.
  7. Sorts everything into one collection per place, saves the .blend and exports the .glb.

Places: meadow, lava, desert, arctic, mountain, pirate (the six you can visit), sea (anything
afloat that belongs to no island) and planet (the sea itself and the core under it).
"""
import bpy, bmesh, sys, os, re, json, math, hashlib, colorsys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import islands as isl

SRC, OUT_BLEND, OUT_GLB, REPORT = sys.argv[sys.argv.index('--') + 1:][:4]

ISLANDS = {'meadow_island': 'meadow', 'lava_island': 'lava', 'desert_island': 'desert',
           'arctic_island': 'arctic', 'mountain_island': 'mountain'}
GROUND_MAT = {'meadow': 'grass', 'lava': 'rock', 'desert': 'sand', 'arctic': 'snow', 'mountain': 'rock'}
NICE = {'bigrock': 'big_rock', 'rockgroup': 'rock_group', 'fishingboat': 'fishing_boat', 'cruise': 'cruise_ship',
        'snow tree': 'snow_tree', 'fishing rod': 'fishing_rod', 'fishing bucket': 'fishing_bucket', 'pirate_ship': 'ship'}
# Triangles a prop is allowed, where the model it came from was built for close-ups it never gets.
BUDGET = {'jetski': 9000, 'skull': 4000, 'fishing_rod': 4000}
# Things that stand in the water but belong to an island all the same (they light up with it).
# They are left exactly where they stand: nothing here is "seated" on the sea.
BELONGS = {'dock': 'meadow'}
# Props with a wide foot are laid flat on the ground under them; the rest only move up or down.
LAY_FLAT = {'igloo', 'tent', 'chair', 'fishing_bucket', 'telescope', 'skull', 'polar_bear', 'fox', 'snowman'}
UP_DOWN = {'snow_tree', 'cactus', 'signpost', 'tumbleweed', 'fishing_rod'}
EMBED = 0.0008

report = {'items': [], 'islands': {}, 'notes': []}


def meshes_under(o):
    out = [o] if o.type == 'MESH' else []
    for c in o.children:
        out += meshes_under(c)
    return out


def tris(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


def corners_world(o):
    return [o.matrix_world @ Vector(c) for c in o.bound_box]


# ── 0. load ──────────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
view = bpy.context.view_layer
for o in list(bpy.data.objects):
    if o.name == 'Icosphere' and not o.material_slots:      # the importer's own helper shape
        bpy.data.objects.remove(o)

# How the game used to fit the planet (three.js Box3.setFromObject over every mesh), so the new file
# can be shown at exactly the same size and place. Blender x,y,z is three.js x,z,-y.
lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
for o in bpy.data.objects:
    if o.type == 'MESH':
        for c in corners_world(o):
            for i in range(3):
                lo[i] = min(lo[i], c[i]); hi[i] = max(hi[i], c[i])
C = bpy.data.objects['sea'].matrix_world.translation.copy()
box_centre = (lo + hi) / 2
off = box_centre - C
report['old_fit'] = {'half_diagonal': (hi - lo).length / 2, 'centre_minus_planet_three': [off.x, off.z, -off.y]}

# ── 1. planet centre to the origin ───────────────────────────────────────────
for o in bpy.data.objects:
    if o.parent is None:
        o.location = o.location - C
view.update()

# ── 2. which place is each prop in ───────────────────────────────────────────
ground_objs = {n: bpy.data.objects[n] for n in list(ISLANDS) + ['sea']}


def bvh_of(o):
    me = o.data
    return BVHTree.FromPolygons([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


old_trees = {n: bvh_of(o) for n, o in ground_objs.items()}


def place_under(point):
    d = point.normalized(); best = (0, 'sea')
    for n, t in old_trees.items():
        hit = t.ray_cast(d * 3, -d, 2.9)
        if hit[0] is not None and hit[0].length > best[0]:
            best = (hit[0].length, n)
    return ISLANDS.get(best[1], 'sea')


def nice_name(raw):
    m = re.match(r'^(.*?)[ _]?(\d+)$', raw)
    base, num = (m.group(1), m.group(2)) if m else (raw, None)
    base = NICE.get(base, base).strip().lower().replace(' ', '_')
    return base, num


props = []            # (object, place, base, number)
for root in [o for o in bpy.data.objects if o.parent is None]:
    if root.name in ISLANDS or root.name in ('sea', 'globe'):
        continue
    ms = meshes_under(root)
    if not ms:
        bpy.data.objects.remove(root); continue
    before = sum(tris(m.data) for m in ms)
    pts = [c for m in ms for c in corners_world(m)]
    centre = sum(pts, Vector()) / len(pts)
    place = 'pirate' if root.name == 'pirate_ship' else place_under(centre)
    base, num = nice_name(root.name)
    afloat = place == 'sea'
    place = BELONGS.get(base, place)
    Mroot = root.matrix_world.copy()
    old_name = root.name
    # one object
    keep = ms[0]
    if len(ms) > 1:
        with bpy.context.temp_override(active_object=keep, object=keep, selected_objects=ms, selected_editable_objects=ms):
            bpy.ops.object.join()
    Mkeep = keep.matrix_world.copy()
    keep.parent = None
    keep.matrix_world = Mkeep
    # express the mesh in the root's frame, so copies of a prop come out identical
    keep.data.transform(Mroot.inverted() @ Mkeep)
    keep.matrix_world = Mroot
    for o in [root] + list(root.children_recursive):
        if o != keep and o.name in bpy.data.objects:
            bpy.data.objects.remove(o)
    props.append({'o': keep, 'place': place, 'base': base, 'num': num, 'old': old_name,
                  'tris_before': before, 'parts': len(ms), 'afloat': afloat})
view.update()

# ── 2b. a sane frame: origin at the foot, Z up out of the ground, scale 1 ────
AXES = [Vector(a) for a in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
for p in props:
    o = p['o']; me = o.data; M = o.matrix_world.copy(); M3 = M.to_3x3()
    vs = np.array([v.co[:] for v in me.vertices])
    mid_local = Vector(((vs.min(0) + vs.max(0)) / 2).tolist())
    up_world = (M @ mid_local).normalized()
    up_local = (M3.inverted() @ up_world).normalized()
    a = max(AXES, key=lambda ax: ax.dot(up_local))
    lean = math.degrees(a.angle(up_local))
    p['lean_from_radial'] = round(lean, 2)
    x = next(ax for ax in AXES if abs(ax.dot(a)) < 0.5)
    z_w = (M3 @ a).normalized()
    x_w = (M3 @ x); x_w = (x_w - z_w * x_w.dot(z_w)).normalized()
    y_w = z_w.cross(x_w)
    R = Matrix((x_w, y_w, z_w)).transposed()
    F = R.to_4x4()                      # origin filled in below
    D = F.inverted() @ M
    me.transform(D)
    if D.determinant() < 0:
        me.flip_normals()
    vs = np.array([v.co[:] for v in me.vertices])
    foot = Vector(((vs[:, 0].min() + vs[:, 0].max()) / 2, (vs[:, 1].min() + vs[:, 1].max()) / 2, vs[:, 2].min()))
    me.transform(Matrix.Translation(-foot))
    F.translation = F @ foot
    o.matrix_world = F
    p['height'] = float(vs[:, 2].max() - vs[:, 2].min())
    me.update()
view.update()

# ── 2c. copies share one mesh ────────────────────────────────────────────────
def mat_key(m):
    if m is None or not m.node_tree:
        return ('none',)
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        return ('odd', m.name)
    def val(name):
        s = b.inputs.get(name)
        if s is None: return None
        if s.is_linked:
            n = s.links[0].from_node
            seen = []
            stack = [n]
            while stack:
                k = stack.pop()
                if k.type == 'TEX_IMAGE' and k.image:
                    seen.append(image_key(k.image))
                for i in k.inputs:
                    for l in i.links: stack.append(l.from_node)
            return ('tex', tuple(sorted(seen)))
        v = s.default_value
        return tuple(round(x, 3) for x in v) if hasattr(v, '__len__') else round(v, 3)
    return tuple(val(n) for n in ('Base Color', 'Metallic', 'Roughness', 'Alpha', 'Normal', 'Emission Color', 'Emission Strength',
                                  'Specular IOR Level', 'Specular Tint', 'IOR')) + (m.use_backface_culling, getattr(m, 'surface_render_method', ''))


_img_keys = {}
def image_key(img):
    if img.name not in _img_keys:
        data = img.packed_file.data if img.packed_file else img.name.encode()
        _img_keys[img.name] = hashlib.md5(data).hexdigest()
    return _img_keys[img.name]


# pictures first, then materials
by_img = {}
for img in list(bpy.data.images):
    if not img.packed_file: continue
    k = image_key(img)
    if k in by_img:
        img.user_remap(by_img[k]); bpy.data.images.remove(img)
    else:
        by_img[k] = img
_img_keys.clear()
n_mat_before = len(bpy.data.materials)
by_mat = {}
for m in list(bpy.data.materials):
    k = mat_key(m)
    if k in by_mat:
        m.user_remap(by_mat[k]); bpy.data.materials.remove(m)
    else:
        by_mat[k] = m
report['materials_before'] = n_mat_before


def mesh_key(me):
    vs = np.array([v.co[:] for v in me.vertices])
    return (len(me.vertices), len(me.polygons), tuple(np.round(vs.min(0), 3)), tuple(np.round(vs.max(0), 3)),
            tuple(np.round(vs.mean(0), 3)), tuple(m.name if m else '' for m in me.materials))


by_mesh = {}
for p in props:
    k = mesh_key(p['o'].data)
    if k in by_mesh:
        old = p['o'].data
        p['o'].data = by_mesh[k]
        p['shared'] = True
        if old.users == 0: bpy.data.meshes.remove(old)
    else:
        by_mesh[k] = p['o'].data

# ── 3. cut what cannot be seen ───────────────────────────────────────────────
done = set()
for p in props:
    o = p['o']; me = o.data
    target = BUDGET.get(p['base'])
    if not target or me.name in done or tris(me) <= target * 1.2:
        continue
    done.add(me.name)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=p['height'] * 2e-4)
    bm.to_mesh(me); bm.free()
    mod = o.modifiers.new('cut', 'DECIMATE')
    mod.ratio = target / max(1, tris(me))
    holder = o
    if me.users > 1:                       # apply needs a single user: do it on a stand-in
        holder = bpy.data.objects.new('tmp', me.copy()); scene.collection.objects.link(holder)
        o.modifiers.remove(mod)
        mod = holder.modifiers.new('cut', 'DECIMATE'); mod.ratio = target / max(1, tris(me))
    with bpy.context.temp_override(object=holder, active_object=holder, selected_objects=[holder]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    new = holder.data
    if 'custom_normal' in new.attributes:
        new.attributes.remove(new.attributes['custom_normal'])
    for poly in new.polygons: poly.use_smooth = True
    new.set_sharp_from_angle(angle=math.radians(40))
    if holder is not o:
        for q in props:
            if q['o'].data == me: q['o'].data = new
        bpy.data.objects.remove(holder)
        if me.users == 0: bpy.data.meshes.remove(me)
        done.add(new.name)
view.update()

# ── 4. island ground ─────────────────────────────────────────────────────────
ground = {}
for old_name, place in ISLANDS.items():
    o = bpy.data.objects[old_name]
    me = o.data
    me.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    bm = bmesh.new(); bm.from_mesh(me)
    r = {'faces_before': len(bm.faces)}
    bit, r['loose_pieces_kept'] = isl.mark_bits(bm)
    r['walls_removed'] = isl.top_faces_only(bm, bit)
    ground[place] = (o, bm, r, bit)
trees = [isl.tree_of(bm) for (_, bm, _, _) in ground.values()]
# the island's own colour is the one most of its ground already wears
mains = []; face_mats = []
for place, (o, bm, r, bit) in ground.items():
    area = {}
    for f in bm.faces:
        area[f.material_index] = area.get(f.material_index, 0) + f.calc_area()
    mains.append(max(area, key=area.get))
    face_mats.append([f.material_index for f in bm.faces])
other_ground = lambda ti, fi: fi is not None and face_mats[ti][fi] != mains[ti]
for gi, (place, (o, bm, r, bit)) in enumerate(ground.items()):
    main = mains[gi]
    isl.add_banks(bm, main, trees, r, other_ground, bit)
    for f in bm.faces: f.smooth = False
    bm.faces.layers.int.remove(bit)
    me = o.data
    if 'custom_normal' in me.attributes:
        me.attributes.remove(me.attributes['custom_normal'])
    bm.normal_update()
    bm.to_mesh(me); me.update()
    r['faces_after'] = len(bm.faces)
    report['islands'][place] = r
    o.name = f'{place}:island'; me.name = f'{place}:island'
    # its ground gets a material of its own, so no island shares a colour with anything else
    for i, slot in enumerate(o.material_slots):
        m = slot.material
        if m is None: continue
        label = GROUND_MAT[place] if i == main else ('ice' if place == 'arctic' else f'ground_{i}')
        if m.users > 1:
            m = m.copy(); slot.material = m
        m.name = f'{place}:{label}'

# the old planet body was only ever the walls and the sea bed: a plain core takes its place
core_mat = bpy.data.objects['globe'].material_slots[0].material.copy()
bpy.data.objects.remove(bpy.data.objects['globe'])
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.965)
core_me = bpy.data.meshes.new('planet:core'); bm.to_mesh(core_me); bm.free()
core = bpy.data.objects.new('planet:core', core_me); scene.collection.objects.link(core)
core_mat.name = 'planet:core'; core_me.materials.append(core_mat)
sea = bpy.data.objects['sea']
sea.name = 'planet:sea'; sea.data.name = 'planet:sea'
sea_mat = sea.material_slots[0].material
if sea_mat.users > 1:
    sea_mat = sea_mat.copy(); sea.material_slots[0].material = sea_mat
sea_mat.name = 'planet:sea'
view.update()

# ── 5. stand the props on the ground ─────────────────────────────────────────
# Most props were already seated, so the rule is to leave a seated prop alone. One that floats is
# lowered until it touches. One with a wide foot that rocks on the ground is laid flat, but only when
# that plainly helps (the spread of its foot above the ground at least halves).
land = [isl.tree_of(bm) for (_, bm, _, _) in ground.values()]
sea_tree = bvh_of(sea)


def ground_at(d, with_sea=True):
    """Highest ground along direction d, as a point."""
    best = None
    for t in land + ([sea_tree] if with_sea else []):
        hit = t.ray_cast(d * 3, -d, 2.9)
        if hit[0] is not None and (best is None or hit[0].length > best.length):
            best = hit[0]
    return best


def foot(o, frac=0.05):
    """The prop's lowest points (lowest along the way up out of the planet), in world space."""
    M = o.matrix_world
    up = M.translation.normalized()
    vs = np.array([(M @ v.co)[:] for v in o.data.vertices])
    h = vs @ np.array(up[:])
    idx = np.where(h <= h.min() + (h.max() - h.min()) * frac)[0]
    if len(idx) < 8:
        idx = np.argsort(h)[:8]
    if len(idx) > 400:
        idx = idx[:: len(idx) // 400]
    return [Vector(vs[i].tolist()) for i in idx]


def seat(o):
    """How the foot sits: gaps above the ground (minus = sunk), and the ground points under it."""
    gaps = []; hits = []
    for w in foot(o):
        g = ground_at(w.normalized(), False)
        if g is not None:
            gaps.append(w.length - g.length); hits.append(g)
    return np.array(gaps), hits


def old_ground_at(d):
    best = None
    for n, t in old_trees.items():
        if n == 'sea': continue
        hit = t.ray_cast(d * 3, -d, 2.9)
        if hit[0] is not None and (best is None or hit[0].length > best.length):
            best = hit[0]
    return best


for p in props:
    o = p['o']; base = p['base']
    p['moved'] = 0.0; p['tilted'] = 0.0; p['seat'] = None; p['raised'] = 0.0
    if p['afloat'] or p['place'] == 'pirate':
        continue
    # a new bank under a prop that stood beside a wall: lift it by as much as the ground rose
    rise = []
    for w in foot(o):
        a = old_ground_at(w.normalized()); b = ground_at(w.normalized(), False)
        if a is not None and b is not None: rise.append(b.length - a.length)
    if rise and float(np.median(rise)) > 0.002:
        up_by = float(np.median(rise))
        o.matrix_world.translation = o.matrix_world.translation + o.matrix_world.translation.normalized() * up_by
        p['raised'] = round(up_by, 5)
        view.update()
    if base not in LAY_FLAT and base not in UP_DOWN:
        continue
    gaps, hits = seat(o)
    if len(gaps) < 4:
        continue
    spread = float(np.percentile(gaps, 90) - np.percentile(gaps, 10))
    p['seat'] = [round(float(np.percentile(gaps, q)), 4) for q in (10, 50, 90)]
    if base in LAY_FLAT and spread > 0.004 and len(hits) >= 6:
        A = np.array([h[:] for h in hits]); c = A.mean(0)
        n = Vector(np.linalg.svd(A - c)[2][2].tolist())
        if n.dot(Vector(c.tolist())) < 0: n = -n
        F = np.array([w[:] for w in foot(o)]); fc = F.mean(0)
        z = Vector(np.linalg.svd(F - fc)[2][2].tolist())        # the foot's own plane
        if z.dot(Vector(fc.tolist())) < 0: z = -z
        ang = math.degrees(z.angle(n))
        if 0.5 < ang < 20:
            keep = o.matrix_world.copy()
            loc = Vector(fc.tolist())
            o.matrix_world = Matrix.Translation(loc) @ z.rotation_difference(n).to_matrix().to_4x4() @ Matrix.Translation(-loc) @ keep
            view.update()
            g2, _ = seat(o)
            s2 = float(np.percentile(g2, 90) - np.percentile(g2, 10)) if len(g2) else 9
            if s2 < spread * 0.5:
                p['tilted'] = round(ang, 2); gaps = g2
            else:
                o.matrix_world = keep; view.update()
    low = float(np.percentile(gaps, 20))
    if low > 0.0006:                                             # floating: bring it down to touch
        shift = -low - EMBED
        o.matrix_world.translation = o.matrix_world.translation + o.matrix_world.translation.normalized() * shift
        p['moved'] = round(shift, 5)
        view.update()
    g3, _ = seat(o)
    p['seat_after'] = [round(float(np.percentile(g3, q)), 4) for q in (10, 50, 90)] if len(g3) else None
view.update()

# anything afloat that the new banks now reach
for p in props:
    if p['place'] != 'sea': continue                   # (the dock is meant to reach its island)
    o = p['o']; worst = 0.0
    vs = o.data.vertices
    for i in range(0, len(vs), max(1, len(vs) // 600)):
        w = o.matrix_world @ vs[i].co
        g = ground_at(w.normalized(), False)
        if g is not None and g.length > isl.SEA_R - 0.012:
            worst = max(worst, g.length - (isl.SEA_R - 0.012))
    p['over_bank'] = round(worst, 4)

# ── 6. names ─────────────────────────────────────────────────────────────────
counts = {}
for p in props:
    counts[(p['place'], p['base'])] = counts.get((p['place'], p['base']), 0) + 1
for p in props:
    many = counts[(p['place'], p['base'])] > 1
    p['name'] = f"{p['place']}:{p['base']}" + (f"_{p['num']}" if (many and p['num']) else '')
for p in props:
    p['o'].name = p['name']
for p in props:
    me = p['o'].data
    me.name = f"{p['place']}:{p['base']}" if me.users > 1 else p['name']


def colour_word(m):
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if b is None: return 'plain'
    s = b.inputs['Base Color']
    if s.is_linked: return 'painted'
    r, g, bl = [c ** (1 / 2.2) for c in s.default_value[:3]]
    h, sat, v = colorsys.rgb_to_hsv(r, g, bl)
    if v < 0.2: return 'black'
    if sat < 0.15: return 'white' if v > 0.8 else 'grey'
    h *= 360
    if h < 20 or h >= 340: return 'red' if v > 0.5 else 'brown'
    if h < 45: return 'brown' if v < 0.75 else 'orange'
    if h < 70: return 'yellow' if v > 0.6 else 'olive'
    if h < 170: return 'green'
    if h < 200: return 'teal'
    if h < 260: return 'blue'
    return 'purple'


users = {}
for p in props:
    for slot in p['o'].material_slots:
        if slot.material: users.setdefault(slot.material.name, set()).add((p['place'], p['base']))
taken = {m.name for m in bpy.data.materials if ':' in m.name}
for m in list(bpy.data.materials):
    if ':' in m.name or m.name not in users: continue
    owners = users[m.name]
    stem = (lambda pb: f'{pb[0]}:{pb[1]}')(next(iter(owners))) if len(owners) == 1 else 'shared:' + '+'.join(sorted({b for _, b in owners}))[:40]
    name = f'{stem}.{colour_word(m)}'; n = 2
    while name in taken:
        name = f'{stem}.{colour_word(m)}_{n}'; n += 1
    taken.add(name); m.name = name
for m in list(bpy.data.materials):
    if m.users == 0: bpy.data.materials.remove(m)
for i, img in enumerate(sorted(bpy.data.images, key=lambda i: i.name)):
    owners = sorted({m.name.split('.')[0] for m in bpy.data.materials if m.node_tree and any(n.type == 'TEX_IMAGE' and n.image == img for n in m.node_tree.nodes)})
    if img.users == 0:
        bpy.data.images.remove(img)
    elif owners:
        img.name = f'{owners[0]}.picture_{i + 1}'
for me in list(bpy.data.meshes):
    if me.users == 0: bpy.data.meshes.remove(me)

# ── 7. collections, save, export ─────────────────────────────────────────────
order = ['planet', 'meadow', 'lava', 'desert', 'arctic', 'mountain', 'pirate', 'sea']
cols = {}
for n in order:
    c = bpy.data.collections.new(n); scene.collection.children.link(c); cols[n] = c
for o in list(bpy.data.objects):
    place = o.name.split(':')[0]
    for c in list(o.users_collection): c.objects.unlink(o)
    cols.get(place, scene.collection).objects.link(o)
for c in list(bpy.data.collections):
    if c.name not in cols and not c.objects and not c.children:
        bpy.data.collections.remove(c)
view.update()

for p in props:
    o = p['o']
    report['items'].append({'name': p['name'], 'was': p['old'], 'place': p['place'], 'parts_joined': p['parts'],
                            'tris_before': p['tris_before'], 'tris': tris(o.data), 'shares_mesh': o.data.users > 1,
                            'lean_from_radial_deg': p['lean_from_radial'], 'laid_flat_deg': p['tilted'], 'moved_up': p['moved'], 'raised_with_bank': p.get('raised', 0), 'seat': p.get('seat'), 'seat_after': p.get('seat_after'),
                            'over_bank': p.get('over_bank', 0)})
report['items'].sort(key=lambda r: r['name'])
report['materials_after'] = len(bpy.data.materials)
report['objects_after'] = len(bpy.data.objects)
report['tris_after'] = sum(tris(o.data) for o in bpy.data.objects if o.type == 'MESH')
json.dump(report, open(REPORT, 'w'), indent=1)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_yup=True, export_cameras=False, export_lights=False,
                          export_animations=False, export_skins=False, export_morph=False, export_extras=False)
print('BUILD OK', report['objects_after'], 'objects', report['tris_after'], 'tris', report['materials_after'], 'materials')
