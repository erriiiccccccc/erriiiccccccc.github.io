"""Island ground: one colour per island, and slopes where the cliffs were.

Used by build.py. Every island keeps the flat plates it was drawn with. The vertical walls that
used to belong to the planet body (and were a different colour) are thrown away, and each open
edge of a plate gets a bank in the island's own material that eases down to whatever is below it:
the next plate, or the sea bed.
"""
import math
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SEA_R = 1.0241          # radius of the sea's corners; its flat faces dip to about 1.006
FLOOR_R = 0.972         # banks that reach the sea carry on down to here, well under the water
BANK_DEG = 33.0         # average steepness of a bank
MIN_DROP = 0.0035       # edges lower than this are left alone (same level, or a crease)
STEPS = (0.34, 0.67, 1.0)


def ease(t):
    """Rounded at the top, rounded at the foot."""
    return t * t * (3 - 2 * t)


BIT_SIZE = 0.12         # a loose piece smaller than this is an ornament (a snow block), not ground


def mark_bits(bm):
    """Small loose pieces drawn into an island's mesh are kept exactly as drawn: all their sides,
    and no banks. Returns the layer that marks their faces and how many pieces there were."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bit = bm.faces.layers.int.new('bit')
    seen = set(); pieces = 0
    for start in bm.faces:
        if start in seen:
            continue
        group = [start]; seen.add(start); i = 0
        while i < len(group):
            for v in group[i].verts:
                for g in v.link_faces:
                    if g not in seen:
                        seen.add(g); group.append(g)
            i += 1
        pts = [v.co for g in group for v in g.verts]
        size = max(max(p[k] for p in pts) - min(p[k] for p in pts) for k in range(3))
        if size < BIT_SIZE:
            pieces += 1
            for g in group:
                g[bit] = 1
    return bit, pieces


def top_faces_only(bm, bit=None):
    """Keep what you can stand on; drop walls and undersides."""
    gone = []
    for f in bm.faces:
        if bit is not None and f[bit]:
            continue
        c = f.calc_center_median()
        if f.normal.dot(c.normalized()) < 0.7:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    return len(gone)


def tree_of(bm):
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    return BVHTree.FromBMesh(bm)


def radius_below(trees, point, own_r):
    """The highest ground under `point` that is lower than own_r: (radius, tree index, face index).
    None = open sea."""
    d = point.normalized()
    best = None
    for ti, t in enumerate(trees):
        # walk down through every layer under the point
        origin = d * 3.0
        dist = 2.9
        while True:
            hit = t.ray_cast(origin, -d, dist)
            if hit[0] is None:
                break
            r = hit[0].length
            if r < own_r - 1e-4:
                if best is None or r > best[0]:
                    best = (r, ti, hit[2])
                break
            origin = d * (r - 1e-4)
            dist = r - 1e-4 - 0.1
            if dist <= 0:
                break
    return best


def add_banks(bm, mat_index, all_trees, report, other_ground=None, bit=None):
    """Give every open edge a bank. Returns how many were built."""
    bm.verts.ensure_lookup_table(); bm.edges.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    rims = [e for e in bm.edges if len(e.link_faces) == 1 and not (bit is not None and e.link_faces[0][bit])]
    tan = math.tan(math.radians(BANK_DEG))
    info = {}                      # edge -> (outward, drop, run)
    for e in rims:
        f = e.link_faces[0]
        a, b = e.verts[0].co, e.verts[1].co
        mid = (a + b) / 2
        up = mid.normalized()
        out = (b - a).cross(up).normalized()
        if out.dot(mid - f.calc_center_median()) < 0:
            out = -out
        r_mid = mid.length
        found = radius_below(all_trees, mid + out * 0.006, r_mid)
        below = found[0] if found else None
        sea = below is None or below < SEA_R - 0.02
        target = FLOOR_R if sea else below - 0.0015
        # ground of another kind below (a pond, ice): keep a short lip so the bank does not bury it
        lip = bool(found) and not sea and other_ground is not None and other_ground(found[1], found[2])
        drop = r_mid - target
        if drop < MIN_DROP:
            continue
        # a bank to the sea is judged on the part you can see
        seen = (r_mid - 1.012) if sea else drop
        run = seen / tan * (drop / seen)
        if lip:
            run = drop * 0.3
        info[e] = (out, drop, run, sea)
    made = 0
    ring = {}                      # (edge, vert) -> [points down the bank]
    for e, (out, drop, run, sea) in info.items():
        cols = []
        for v in e.verts:
            pts = [v]
            for t in STEPS:
                p = v.co + out * (run * t)
                p = p.normalized() * (v.co.length - drop * ease(t))
                pts.append(bm.verts.new(p))
            ring[(e, v)] = pts
            cols.append(pts)
        f0 = e.link_faces[0]
        for k in range(len(STEPS)):
            quad = [cols[0][k], cols[1][k], cols[1][k + 1], cols[0][k + 1]]
            nf = bm.faces.new(quad)
            nf.material_index = mat_index
            nf.smooth = False
            nf.normal_update()
            if nf.normal.dot(nf.calc_center_median()) < 0:
                nf.normal_flip()
            made += 1
    # corners that open outwards leave a wedge between two banks: fill it
    by_vert = {}
    for (e, v) in ring:
        by_vert.setdefault(v, []).append(e)
    for v, es in by_vert.items():
        if len(es) != 2:
            continue
        e1, e2 = es
        o1, o2 = info[e1][0], info[e2][0]
        t1 = (v.co - e1.other_vert(v).co).normalized()
        if o2.dot(t1) <= 0.02:
            continue                               # an inside corner: the banks already meet
        p1, p2 = ring[(e1, v)], ring[(e2, v)]
        angle = o1.angle(o2)
        mids = None
        if angle > math.radians(35):
            om = (o1 + o2).normalized()
            drop = (info[e1][1] + info[e2][1]) / 2
            run = (info[e1][2] + info[e2][2]) / 2
            mids = [v]
            for t in STEPS:
                p = v.co + om * (run * t)
                mids.append(bm.verts.new(p.normalized() * (v.co.length - drop * ease(t))))
        strips = [(p1, mids), (mids, p2)] if mids else [(p1, p2)]
        for s1, s2 in strips:
            for k in range(len(STEPS)):
                loop = [s1[k], s2[k], s2[k + 1], s1[k + 1]] if k else [s1[0], s2[1], s1[1]]
                try:
                    nf = bm.faces.new(loop)
                except ValueError:
                    continue
                nf.material_index = mat_index
                nf.smooth = False
                nf.normal_update()
                if nf.normal.dot(nf.calc_center_median()) < 0:
                    nf.normal_flip()
                made += 1
    # A bank whose end meets nothing is open there, and you could see in under it: it stops with no
    # neighbour, or its neighbour is a different bank (one runs to the sea, the next only down to
    # the plate below). Close every end that is still open with a small wall.
    ends = 0
    for (e, v), pts in ring.items():
        sides = [bm.edges.get((pts[k], pts[k + 1])) for k in range(len(STEPS))]
        if not any(se is not None and len(se.link_faces) == 1 for se in sides):
            continue
        away = (v.co - e.other_vert(v).co).normalized()
        foot = bm.verts.new(v.co.normalized() * pts[-1].co.length)
        for k in range(len(STEPS), 0, -1):
            try:
                nf = bm.faces.new([foot, pts[k], pts[k - 1]])
            except ValueError:
                continue
            nf.material_index = mat_index
            nf.smooth = False
            nf.normal_update()
            if nf.normal.dot(away) < 0:
                nf.normal_flip()
            made += 1
        ends += 1
    report['bank_ends_closed'] = ends
    report['rim_edges'] = len(rims)
    report['banked_edges'] = len(info)
    report['sea_edges'] = sum(1 for i in info.values() if i[3])
    report['bank_faces'] = made
    return made
