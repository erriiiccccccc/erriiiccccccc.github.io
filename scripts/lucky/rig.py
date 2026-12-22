# Lucky: decimate, paint, rig. Usage: blender -b lucky_prep.blend -P rig.py -- outdir poses.json [export.glb]
import bpy, sys, math, json, bmesh
from mathutils import Vector, Euler, Matrix
args = sys.argv[sys.argv.index('--')+1:]
out, poses_path = args[0], args[1]
export = args[2] if len(args) > 2 else None
o = bpy.data.objects['Lucky']; me = o.data
bpy.context.view_layer.objects.active = o; o.select_set(True)

m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = 3600 / len(me.polygons)
bpy.ops.object.modifier_apply(modifier='dec')
print('TRIS', len(me.polygons))

# paint: one flat colour per face, by where the face is. Matched to the real Lucky: golden fawn,
# dark brown ears, dark rings round his eyes, a dark nose, a thin white stripe from the nose up to
# between his eyes, a grey grizzled muzzle with a paler chin, a white bib and white toes.
COAT, EAR, RING = (0.75, 0.49, 0.28), (0.36, 0.22, 0.14), (0.17, 0.11, 0.08)
BRIDGE, NOSE, BLAZE = (0.26, 0.21, 0.18), (0.06, 0.05, 0.05), (0.93, 0.90, 0.84)
GREY, CHIN, WHITE = (0.70, 0.67, 0.63), (0.76, 0.73, 0.69), (0.95, 0.92, 0.86)
EYES = [Vector((sx * .064, -.412, .862)) for sx in (1, -1)]
col = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
for p in me.polygons:
    c, n = p.center, p.normal
    ax = abs(c.x)
    k = COAT
    if c.z < 0.07: k = WHITE                                                        # toes
    if c.y < -0.15 and n.y < -0.2 and 0.36 < c.z < 0.72 and ax < 0.085: k = WHITE      # bib
    if 0.68 < c.z < 0.85 and (c.y < -0.43 or (c.y < -0.395 and c.z < 0.79)):
        k = CHIN if c.z < 0.745 else GREY                                           # muzzle, chin
    if c.y < -0.43 and 0.80 < c.z < 0.84 and ax < 0.045: k = BRIDGE                   # top of the nose
    if c.y < -0.37 and 0.835 < c.z < 0.915 and ax < (0.024 if c.z < 0.88 else 0.016):
        k = BLAZE                                                                   # stripe between the eyes
    if c.y < -0.47 and 0.79 < c.z < 0.865 and ax < 0.045: k = NOSE
    if min((c - e).length for e in EYES) < 0.026: k = RING                          # round the eyes
    if (c.z > 0.905 and ax > 0.05 and c.y > -0.39) or c.z > 0.955: k = EAR            # ears
    for li in p.loop_indices: col.data[li].color_srgb = (*k, 1)
    p.use_smooth = False

# his ears aren't cropped: fold the model's upright ones over into flaps that hang out and forward
for v in me.vertices:
    q = v.co
    if not (q.z > 0.89 and abs(q.x) > 0.045 and q.y > -0.39): continue
    sx = 1 if q.x > 0 else -1
    w = min(1, max(0, (q.z - 0.895) / 0.035)); w = w * w * (3 - 2 * w)
    hinge = Vector((sx * 0.092, q.y, 0.912))
    R = Matrix.Rotation(sx * math.radians(150) * w, 4, (0, 1, 0)) @ Matrix.Rotation(math.radians(30) * w, 4, 'X')
    v.co = hinge + (R @ (q - hinge))
mat = bpy.data.materials.new('Lucky'); mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']
vc = mat.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
mat.node_tree.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.9; bsdf.inputs['Metallic'].default_value = 0
me.materials.clear(); me.materials.append(mat)

# skeleton. Blender axes: +Z up, nose to -Y, his left is +X. Every bone's local X is world X,
# so "rx" always means the same thing: positive tips a nose down / swings a leg back.
B = [  # name, parent, head, tail, deform
 ('root',   None,     (0, .30, 0),      (0, .30, .20),    False),
 ('hips',   'root',   (0, .30, .60),    (0, .39, .57),    True),
 ('spine',  'hips',   (0, .30, .60),    (0, .05, .60),    True),
 ('chest',  'spine',  (0, .05, .60),    (0, -.20, .63),   True),
 ('neck',   'chest',  (0, -.20, .66),   (0, -.33, .84),   True),
 ('head',   'neck',   (0, -.33, .84),   (0, -.48, .80),   True),
 ('tail',   'hips',   (0, .32, .64),    (0, .41, .70),    True),
]
for s, sx in (('L', 1), ('R', -1)):
    B += [
     (f'ear{s}',     'head',        (sx*.092, -.33, .912), (sx*.13, -.355, .845), True),   # the folded flap
     (f'upperarm{s}', 'chest',      (sx*.105, -.22, .58),  (sx*.105, -.20, .39),  True),
     (f'forearm{s}', f'upperarm{s}', (sx*.105, -.20, .39), (sx*.105, -.225, .13), True),
     (f'paw{s}',     f'forearm{s}', (sx*.105, -.225, .13), (sx*.11, -.29, .02),   True),
     (f'thigh{s}',   'hips',        (sx*.11, .30, .55),    (sx*.11, .25, .36),    True),
     (f'shin{s}',    f'thigh{s}',   (sx*.11, .25, .36),    (sx*.12, .455, .22),   True),
     (f'foot{s}',    f'shin{s}',    (sx*.12, .455, .22),   (sx*.14, .40, .02),    True),
    ]
arm = bpy.data.armatures.new('LuckyRig'); rig = bpy.data.objects.new('LuckyRig', arm)
bpy.context.scene.collection.objects.link(rig)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name, parent, h, t, deform in B:
    b = arm.edit_bones.new(name); b.head = h; b.tail = t; b.use_deform = deform
    if parent: b.parent = arm.edit_bones[parent]
    y = (b.tail - b.head).normalized()
    b.align_roll(Vector((1, 0, 0)).cross(y))
bpy.ops.object.mode_set(mode='OBJECT')
o.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
unw = sum(1 for v in me.vertices if not v.groups)
print('UNWEIGHTED', unw, 'GROUPS', len(o.vertex_groups))
for pb in rig.pose.bones: pb.rotation_mode = 'XYZ'

if export:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); rig.select_set(True)
    bpy.ops.export_scene.gltf(filepath=export, export_format='GLB', use_selection=True, export_animations=False,
        export_yup=True, export_skins=True, export_vertex_color='MATERIAL', export_all_vertex_colors=True,
        export_normals=True, export_texcoords=False, export_materials='EXPORT')
    print('EXPORTED', export)

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'VERTEX'
sc.display.shading.show_cavity = True
sc.render.resolution_x = 640; sc.render.resolution_y = 560; sc.render.film_transparent = False
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.5
gm = bpy.data.meshes.new('g'); gm.from_pydata([(-2,-2,0),(2,-2,0),(2,2,0),(-2,2,0)], [], [(0,1,2,3)])
g = bpy.data.objects.new('ground', gm); sc.collection.objects.link(g)
poses = json.load(open(poses_path))
for pname, pose in poses.items():
    for pb in rig.pose.bones: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
    for bname, v in pose.items():
        if bname == 'drop': rig.pose.bones['root'].location = (0, -v[0], v[1] if len(v) > 1 else 0); continue
        names = [bname + 'L', bname + 'R'] if bname + 'L' in rig.pose.bones else [bname]
        for nme in names:
            sgn = -1 if nme.endswith('R') and nme[:-1] + 'L' in rig.pose.bones else 1
            v3 = (list(v) + [0, 0])[:3]
            rig.pose.bones[nme].rotation_euler = (math.radians(v3[0]), math.radians(v3[1]) * sgn, math.radians(v3[2]) * sgn)
    for vname, d in {'side': (1, 0, 0), 'q': (-0.8, -1, 0.45)}.items():
        d = Vector(d).normalized(); cam.location = Vector((0, 0, 0.45)) + d * 5
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{out}/pose_{pname}_{vname}.png'; bpy.ops.render.render(write_still=True)
