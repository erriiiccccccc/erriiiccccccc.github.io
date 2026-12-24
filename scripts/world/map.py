"""
The planet, unwrapped: the flat world map the Island Map screen shows.

  blender -b assets/source/world.blend -P scripts/world/map.py -- <out.png> <out.json> [width]

It looks straight down at every point of the planet (one ray per pixel, from space towards the
centre) and paints what it finds there in its own colour, with a little shading from the slope so
hills read as hills. The projection is Mercator, the one Google Maps uses, so shapes keep their
proportions everywhere.

Where "north" is, is ours to choose (the planet has no poles), so it is chosen to flatter the map:
the two poles go where they are farthest from any island, and the left and right edges of the map
are cut through the widest stretch of open sea. Nothing is squashed against a pole or split in two.
Once chosen it stays, so the map people know does not rearrange itself; it is chosen again only when land
has moved onto a pole or across the cut, or when asked: npm run world:map -- replan

The .json says how to get from a direction on the planet to a place on the picture (the game uses
it for "you are here"), and where each island sits.
"""
import bpy, sys, json, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
OUT_PNG, OUT_JSON = argv[0], argv[1]
W = int(argv[2]) if len(argv) > 2 else 2560
REPLAN = 'replan' in argv                   # choose north afresh, even if the last one still works
SEA_PLACES = ('planet',)                    # the ball itself: drawn as sea
AFLOAT = ('sea',)                           # boats, whales, icebergs: drawn, but they are nobody's island


def srgb(c):
    c = np.clip(np.asarray(c, dtype=np.float64), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


# ── every triangle of the world, with what colours it ──────────────────────────
dg = bpy.context.evaluated_depsgraph_get()
mats, mat_rgb, mat_img, images = {}, [], [], []
img_ix = {}


def material(m):
    if m is None:
        key = None
    else:
        key = m.name
    if key in mats:
        return mats[key]
    rgb, img = (0.6, 0.6, 0.6), -1
    if m is not None and m.use_nodes:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b:
            sock = b.inputs['Base Color']
            node = sock.links[0].from_node if sock.links else None
            if node is None:
                rgb = tuple(srgb(sock.default_value[:3]))
            elif node.type == 'TEX_IMAGE' and node.image and node.image.size[0] > 0:
                im = node.image
                if im.name not in img_ix:
                    px = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
                    im.pixels.foreach_get(px)
                    px = px.reshape(im.size[1], im.size[0], 4)[:, :, :3]
                    if im.colorspace_settings.name != 'sRGB':
                        px = srgb(px).astype(np.float32)
                    img_ix[im.name] = len(images)
                    images.append(px)
                img = img_ix[im.name]
                rgb = tuple(images[img].reshape(-1, 3).mean(0))
            else:                                # a mix or something cleverer: its first plain colour
                col = next((i for i in node.inputs if i.type == 'RGBA' and not i.links), None)
                rgb = tuple(srgb(col.default_value[:3])) if col else rgb
    mats[key] = len(mat_rgb)
    mat_rgb.append(rgb)
    mat_img.append(img)
    return mats[key]


V, UV, MAT, PLACE = [], [], [], []
places, island_dirs, all_dirs = [], {}, []
for o in bpy.data.objects:
    if o.type != 'MESH' or o.hide_render or ':' not in o.name:
        continue
    place = o.name.split(':')[0]
    if place not in places:
        places.append(place)
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n:
        ev.to_mesh_clear()
        continue
    co = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    mw = np.array(o.matrix_world)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    tv = np.empty(n * 3, dtype=np.int32); me.loop_triangles.foreach_get('vertices', tv)
    tl = np.empty(n * 3, dtype=np.int32); me.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(n, dtype=np.int32); me.loop_triangles.foreach_get('material_index', tm)
    uv = np.zeros((len(me.loops), 2), dtype=np.float64)
    if me.uv_layers.active:
        flat = np.empty(len(me.loops) * 2, dtype=np.float64)
        me.uv_layers.active.data.foreach_get('uv', flat)
        uv = flat.reshape(-1, 2)
    slot = [material(s.material) for s in o.material_slots] or [material(None)]
    V.append(co[tv].reshape(n, 3, 3))
    UV.append(uv[tl].reshape(n, 3, 2))
    MAT.append(np.array(slot, dtype=np.int32)[np.clip(tm, 0, len(slot) - 1)])
    PLACE.append(np.full(n, places.index(place), dtype=np.int32))
    if place not in SEA_PLACES and place not in AFLOAT:
        d = co / np.linalg.norm(co, axis=1, keepdims=True)
        all_dirs.append(d)
        if o.name.endswith(':island') or place not in island_dirs:
            island_dirs.setdefault(place, []).append(d)
    ev.to_mesh_clear()

V = np.concatenate(V); UV = np.concatenate(UV); MAT = np.concatenate(MAT); PLACE = np.concatenate(PLACE)
mat_rgb = np.array(mat_rgb, dtype=np.float64); mat_img = np.array(mat_img, dtype=np.int32)
T = len(V)
bvh = BVHTree.FromPolygons([tuple(p) for p in V.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(T)])
all_dirs = np.concatenate(all_dirs)

# ── where north is ─────────────────────────────────────────────────────────────
# what counts as land for this: corners, and the middles of faces and edges (a big flat face has no corner in its middle)
landtri = V[~np.isin(PLACE, [places.index(p) for p in SEA_PLACES + AFLOAT if p in places])]
pts = np.concatenate([landtri.reshape(-1, 3), landtri.mean(1), (landtri[:, 0] + landtri[:, 1]) / 2, (landtri[:, 1] + landtri[:, 2]) / 2, (landtri[:, 2] + landtri[:, 0]) / 2])
pts = pts / np.linalg.norm(pts, axis=1, keepdims=True)
sample = pts[:: max(1, len(pts) // 9000)]
k = np.arange(4000) + 0.5
phi = np.arccos(1 - 2 * k / 4000); th = np.pi * (1 + 5 ** 0.5) * k
cand = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
cand = cand[cand[:, 2] >= 0]                        # an axis and its opposite are the same pair of poles
reach = np.abs(cand @ sample.T).max(1)              # how close any land comes to this axis (1 = on the pole)


def frame(n):
    a = np.cross(n, [0.0, 0.0, 1.0]) if abs(n[2]) < 0.95 else np.cross(n, [1.0, 0.0, 0.0])
    a /= np.linalg.norm(a)
    return a, np.cross(n, a)


def widest_gap(n):
    """The widest run of longitudes with no land on it at any latitude, and its middle."""
    a, b = frame(n)
    bins = np.zeros(720, dtype=bool)
    bins[np.floor((np.arctan2(sample @ b, sample @ a) + np.pi) / (2 * np.pi) * 720).astype(int) % 720] = True
    best, at, run = 0, 0, 0
    for i in range(1440):
        run = 0 if bins[i % 720] else run + 1
        if run > best and run <= 720:
            best, at = run, i
    return best / 2.0, ((at - best / 2.0 + 0.5) / 720 * 2 * np.pi) - np.pi


def kept():
    """The north and the middle of the last map, while they still work: open sea at both poles and down the cut.
    Without this, sliding one tree can tip the choice below and rearrange the whole Island Map."""
    try:
        last = json.load(open(OUT_JSON))
        n, e = (np.array([v[0], -v[2], v[1]]) for v in (last['north'], last['east0']))     # from the game's axes back to Blender's
    except (OSError, KeyError, ValueError):
        return None
    lat = np.arcsin(np.clip(sample @ n, -1, 1)); lon = np.arctan2(sample @ np.cross(n, e), sample @ e)
    side = math.degrees(math.pi - np.abs(lon).max())                       # open sea either side of the cut
    return (n, e, 2 * side, math.degrees(np.abs(lat).max())) if side > 1.5 and np.abs(lat).max() < math.radians(80) else None


last = None if REPLAN else kept()
if last:
    north, east0, gap, lat_reach = last
else:
    scored = []
    for i in np.argsort(reach)[:400]:
        gap, where = widest_gap(cand[i])
        scored.append((min(gap, 14.0), -reach[i], gap, i, where))    # enough open sea to cut through, then the freest poles
    _, _, gap, i, seam = max(scored)
    north = cand[i]
    a, b = frame(north)
    meadow = np.concatenate(island_dirs.get('meadow', [sample])).mean(0)
    if north @ meadow < 0:                              # Meadow, where you start, sits in the northern half
        north = -north; b = -b; seam = -seam
    lat_reach = math.degrees(math.asin(reach[i]))
    mid = seam + np.pi
    east0 = np.cos(mid) * a + np.sin(mid) * b           # longitude 0, the middle of the map
LAT_MAX = math.radians(min(82.0, max(66.0, lat_reach + 2.5)))      # the map stops just past the last land
east90 = np.cross(north, east0)

# ── one ray per pixel ──────────────────────────────────────────────────────────
M = math.log(math.tan(math.pi / 4 + LAT_MAX / 2))
H = int(round(W * M / math.pi))
xs = ((np.arange(W) + 0.5) / W * 2 - 1) * np.pi
ys = (1 - (np.arange(H) + 0.5) / H * 2) * M
lat = 2 * np.arctan(np.exp(ys)) - np.pi / 2
hit = np.full((H, W), -1, dtype=np.int32)
dist = np.zeros((H, W), dtype=np.float64)
R = 6.0
cast = bvh.ray_cast
for j in range(H):
    cl, sl = math.cos(lat[j]), math.sin(lat[j])
    D = cl * (np.cos(xs)[:, None] * east0 + np.sin(xs)[:, None] * east90) + sl * north
    row = [cast((R * d[0], R * d[1], R * d[2]), (-d[0], -d[1], -d[2])) for d in D.tolist()]
    hit[j] = [r[2] if r[2] is not None else -1 for r in row]
    dist[j] = [r[3] if r[3] is not None else R for r in row]

# ── colour ─────────────────────────────────────────────────────────────────────
ok = hit >= 0
ix = np.where(ok, hit, 0)
cl = np.cos(lat)[:, None]; sl = np.sin(lat)[:, None]
Dx = cl[..., None] * (np.cos(xs)[None, :, None] * east0 + np.sin(xs)[None, :, None] * east90) + sl[..., None] * north
P = Dx * (R - dist)[..., None]
tri = V[ix]
e1 = tri[..., 1, :] - tri[..., 0, :]; e2 = tri[..., 2, :] - tri[..., 0, :]
nrm = np.cross(e1, e2)
nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True), 1e-12)
nrm *= np.sign((nrm * Dx).sum(-1, keepdims=True) + 1e-12)          # facing out
rgb = mat_rgb[MAT[ix]]
tex = mat_img[MAT[ix]]
if (tex >= 0).any():
    pp = P - tri[..., 0, :]
    d11 = (e1 * e1).sum(-1); d12 = (e1 * e2).sum(-1); d22 = (e2 * e2).sum(-1)
    p1 = (pp * e1).sum(-1); p2 = (pp * e2).sum(-1)
    den = np.maximum(d11 * d22 - d12 * d12, 1e-18)
    v = (d22 * p1 - d12 * p2) / den; w = (d11 * p2 - d12 * p1) / den; u = 1 - v - w
    uvs = UV[ix]
    st = u[..., None] * uvs[..., 0, :] + v[..., None] * uvs[..., 1, :] + w[..., None] * uvs[..., 2, :]
    for t, im in enumerate(images):
        m = ok & (tex == t)
        if m.any():
            hh, ww = im.shape[:2]
            px = np.floor((st[m][:, 0] % 1) * ww).astype(int) % ww
            py = np.floor((st[m][:, 1] % 1) * hh).astype(int) % hh
            rgb[m] = im[py, px]

place = np.where(ok, PLACE[ix], places.index('planet') if 'planet' in places else -1)
sea = ~ok | np.isin(place, [places.index(p) for p in SEA_PLACES if p in places])
# a boat or a whale close to a pole would be pulled into a long smear: there, the sea is left empty
for p in AFLOAT:
    if p in places:
        sea |= (place == places.index(p)) & (np.abs(lat)[:, None] > math.radians(60))
land = ~sea

# the map's own light: from the top left, as on every atlas
east = (-np.sin(xs)[None, :, None] * east0 + np.cos(xs)[None, :, None] * east90) * np.ones((H, 1, 1))
up = Dx
nth = np.cross(up, east)
L = up * 0.62 + nth * 0.5 - east * 0.6
L /= np.linalg.norm(L, axis=-1, keepdims=True)
shade = 0.66 + 0.5 * np.clip((nrm * L).sum(-1), 0, 1)
grey = rgb.mean(-1, keepdims=True)
col = np.clip((grey + (rgb - grey) * 1.12) * shade[..., None], 0, 1)


def blur(a, r):
    """A soft blur that wraps round the left and right edges, as the planet does."""
    for _ in range(3):
        p = np.concatenate([a[:, -r:], a, a[:, :r]], 1)
        c = np.cumsum(np.concatenate([np.zeros((a.shape[0], 1)), p], 1), 1)
        a = (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)
        p = np.concatenate([np.repeat(a[:1], r, 0), a, np.repeat(a[-1:], r, 0)], 0)
        c = np.cumsum(np.concatenate([np.zeros((1, a.shape[1])), p], 0), 0)
        a = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
    return a


lf = land.astype(np.float64)
s = W / 2560
shelf = blur(lf, max(2, int(46 * s)))          # the shallows, wide
surf = blur(lf, max(1, int(7 * s)))            # the line of surf at the shore
deep = np.array([0.050, 0.085, 0.240]); mid_ = np.array([0.105, 0.250, 0.500]); shal = np.array([0.230, 0.520, 0.740])
t1 = np.clip(shelf * 2.6, 0, 1)[..., None]; t2 = np.clip(surf * 2.2, 0, 1)[..., None]
water = deep + (mid_ - deep) * t1
water = water + (shal - water) * t2 ** 1.4
vign = (1 - 0.16 * (np.abs(ys)[:, None] / M) ** 2)[..., None]
water = water * vign
shadow = np.clip(blur(lf, max(1, int(5 * s))) * 1.0, 0, 1)
out = np.where(sea[..., None], water, col)
# a thin dark keyline just inside the shore, so islands sit on the water instead of floating in it
edge = np.clip((1 - blur(lf, max(1, int(2 * s)))) * 2.2, 0, 1) * lf
out = np.where(land[..., None], out * (1 - 0.32 * edge[..., None]), out)

img = bpy.data.images.new('world-map', W, H, alpha=False)
rgba = np.concatenate([out, np.ones((H, W, 1))], -1)[::-1].astype(np.float32)
img.pixels.foreach_set(rgba.ravel())
img.filepath_raw = OUT_PNG
img.file_format = 'PNG'
img.save()

# ── where each island is ───────────────────────────────────────────────────────


def to_map(d):
    d = d / np.linalg.norm(d)
    lo = math.atan2(d @ east90, d @ east0)
    la = math.asin(max(-1, min(1, d @ north)))
    return [round(lo / (2 * math.pi) + 0.5, 4), round(0.5 - math.log(math.tan(math.pi / 4 + la / 2)) / (2 * M), 4)]


def gl(v):                                         # Blender's axes to the game's (glTF: y is up)
    return [round(float(v[0]), 6), round(float(v[2]), 6), round(float(-v[1]), 6)]


isl = {}
for p, chunks in island_dirs.items():
    d = np.concatenate(chunks)
    # the middle of the island as the map shows it: the middle of the pixels it covers
    m = (place == places.index(p)) & ok
    if m.any():
        jj, ii = np.nonzero(m)
        isl[p] = {'x': round(float((ii.mean() + 0.5) / W), 4), 'y': round(float((jj.mean() + 0.5) / H), 4),
                  'top': round(float(jj.min() / H), 4), 'w': round(float((ii.max() - ii.min()) / W), 4)}
    else:
        x, y = to_map(d.mean(0))
        isl[p] = {'x': x, 'y': y, 'top': y, 'w': 0}

json.dump({'north': gl(north), 'east0': gl(east0), 'east90': gl(east90), 'm': round(M, 6), 'aspect': round(W / H, 4), 'islands': isl},
          open(OUT_JSON, 'w'), indent=1)
print('MAP OK', W, 'x', H, '| land reaches latitude', round(lat_reach, 1), '| open sea at the edges', round(gap, 1), 'deg |', ', '.join(f"{k} {v['x']},{v['y']}" for k, v in isl.items()))
