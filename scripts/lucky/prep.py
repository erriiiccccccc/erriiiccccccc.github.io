import bpy, sys, math, bmesh
from mathutils import Vector, Matrix
src, out = sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.stl_import(filepath=src)
o = bpy.context.selected_objects[0]; o.name='Lucky'
me = o.data
me.transform(o.matrix_world); o.matrix_world = Matrix()
me.transform(Matrix.Rotation(math.radians(90), 4, 'X'))   # feet down (-Z), nose to -Y
zs=[v.co.z for v in me.vertices]; ys=[v.co.y for v in me.vertices]; xs=[v.co.x for v in me.vertices]
h=max(zs)-min(zs)
me.transform(Matrix.Translation((-(max(xs)+min(xs))/2, -(max(ys)+min(ys))/2, -min(zs))))
me.transform(Matrix.Scale(1/h, 4))
bm=bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.5), verts=bm.verts, edges=bm.edges)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me); bm.free()
print('AFTER', len(me.vertices), len(me.polygons))
V=[v.co.copy() for v in me.vertices]
print('BB', [round(min(c[i] for c in V),3) for i in range(3)], [round(max(c[i] for c in V),3) for i in range(3)])
print('--- z slices: per quadrant (x side, front y<0 / back y>0): n, cx, cy, yrange')
z=0.0
while z<1.0:
    row=[]
    sl=[c for c in V if z<=c.z<z+0.05]
    for nm,f in (('FL',lambda c:c.x>0 and c.y<0),('FR',lambda c:c.x<0 and c.y<0),('BL',lambda c:c.x>0 and c.y>=0),('BR',lambda c:c.x<0 and c.y>=0)):
        q=[c for c in sl if f(c)]
        if q: row.append(f"{nm} n{len(q)} x{sum(c.x for c in q)/len(q):+.2f} y[{min(c.y for c in q):+.2f},{max(c.y for c in q):+.2f}]")
    print(f"z{z:.2f}", ' | '.join(row)); z+=0.05
print('--- y slices: n, z range, x halfwidth')
y=-0.6
while y<0.6:
    sl=[c for c in V if y<=c.y<y+0.05]
    if sl: print(f"y{y:+.2f} n{len(sl)} z[{min(c.z for c in sl):.2f},{max(c.z for c in sl):.2f}] xw{max(abs(c.x) for c in sl):.2f}")
    y+=0.05
bpy.ops.wm.save_as_mainfile(filepath=out+'/lucky_prep.blend')
mat = bpy.data.materials.new('m'); mat.diffuse_color=(0.8,0.5,0.25,1); me.materials.append(mat)
sc = bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.show_cavity=True
sc.render.resolution_x=900; sc.render.resolution_y=900
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=1.4
c=Vector((0,0,0.5))
for name, d in {'side':(1,0,0),'front':(0,-1,0),'top':(0,0,1)}.items():
    d=Vector(d); cam.location=c+d*5
    cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{out}/prep_{name}.png'; bpy.ops.render.render(write_still=True)
