"""One-off, 24 Dec 2026: the polar bear's face is finished and his holes are closed.

    blender -b assets/source/world.blend -P scripts/world/bear.py -- [--save]

The model came with open holes where his nose, his eyes, the insides of his ears, the root of his tail
and the inside of one hind leg should be: you looked straight through his nose into an empty head. Each
hole gets a cap (the nose and the eyes rounded, the ears hollowed), and he is painted face by face with a
colour attribute, so that he stays one mesh with one material, which is what the game bends
(src/scene/Critters.js). Without --save nothing is written. Runs once: a mended bear has no holes left.
"""
import bpy, bmesh, os, shutil, sys
from mathutils import Vector

FUR, NOSE, EYE, EAR, LIP = (0.67, 0.60, 0.54), (0.022, 0.019, 0.022), (0.008, 0.008, 0.010), (0.30, 0.225, 0.20), (0.10, 0.075, 0.07)

bear = bpy.data.objects['arctic:polar_bear']
me = bear.data
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
paint = {}

# the holes: runs of edges with a face on one side only
seen, holes = set(), []
for e in bm.edges:
    if not e.is_boundary or e in seen: continue
    run, todo = [], [e]; seen.add(e)
    while todo:
        q = todo.pop(); run.append(q)
        for v in q.verts:
            for f in v.link_edges:
                if f.is_boundary and f not in seen: seen.add(f); todo.append(f)
    holes.append(run)


def cap(run, out, colour):
    """A fan over the hole, its middle moved `out` of (or into) the hole by that share of its width."""
    pairs = []                                             # each edge the way round that the cap needs it: against its own face
    for e in run:
        l = e.link_loops[0]
        pairs.append((l.link_loop_next.vert, l.vert))
    starts, ends = [a for a, _ in pairs], [b for _, b in pairs]
    first, last = [a for a in starts if a not in ends], [b for b in ends if b not in starts]
    pairs += list(zip(last, first))                        # a run that does not meet itself is closed with one more edge
    ring = {v for p in pairs for v in p}
    mid = sum((v.co for v in ring), Vector()) / len(ring)
    n = sum(((a.co - mid).cross(b.co - mid) for a, b in pairs), Vector())
    if n.length < 1e-12: return
    width = max((v.co - mid).length for v in ring)
    if len(ring) == 3:
        if bm.faces.get(list(ring)): return                # a face folded shut against another: nothing is open there
        faces = [bm.faces.new([pairs[0][0], pairs[0][1], next(b for a, b in pairs if a is pairs[0][1])])]
    else:
        c = bm.verts.new(mid + n.normalized() * width * out)
        faces = [bm.faces.new((a, b, c)) for a, b in pairs if a is not b and not bm.faces.get((a, b, c))]
    for f in faces: paint[f] = colour
    if colour is FUR:                                      # his skin is folded where these are: closed from both sides
        for f in faces:
            f.normal_update()
            for way in (1, -1):                            # (a hair apart, so that neither fights the other)
                side = bm.faces.new([bm.verts.new(v.co + f.normal * 3e-4 * way) for v in (f.verts if way > 0 else reversed(f.verts))])
                paint[side] = colour


for run in holes:
    c = sum((v.co for e in run for v in e.verts), Vector()) / (2 * len(run))
    if c.x > 0.064: what, args = 'nose', (0.42, NOSE)
    elif c.x > 0.055: what, args = 'eye', (0.5, EYE)
    elif c.x > 0.04: what, args = 'ear', (-0.45, EAR)
    else: what, args = 'body', (0.0, FUR)
    print(f'BEAR closed: {what}, {len(run)} edges round it')
    cap(run, *args)

# his mouth: the small faces just under the nose
for f in bm.faces:
    if f in paint: continue
    m = f.calc_center_median()
    if m.x > 0.0655 and m.z < 0.0625 and f.normal.x > 0.35: paint[f] = LIP

col = bm.loops.layers.float_color.new('Color')
for f in bm.faces:
    f.smooth = False
    r, g, b = paint.get(f, FUR)
    for l in f.loops: l[col] = (r, g, b, 1)
bm.to_mesh(me); bm.free(); me.update()
me.color_attributes.active_color = me.color_attributes['Color']
me.color_attributes.render_color_index = me.color_attributes.active_color_index

mat = me.materials[0]; nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
node = nt.nodes.new('ShaderNodeVertexColor'); node.layer_name = 'Color'
nt.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
mat.use_backface_culling = False                           # and seen from both sides, so no crack in him ever shows the sky
print(f'BEAR now {len(me.polygons)} faces')
if '--save' in sys.argv:
    keep = os.path.join(os.path.dirname(bpy.data.filepath), 'world.before-bear.blend')
    if not os.path.exists(keep): shutil.copy2(bpy.data.filepath, keep)
    bpy.ops.wm.save_mainfile(); print('BEAR saved')
