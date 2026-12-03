import bpy, bmesh, math, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-촬영_고침5.blend")
ob=bpy.data.objects['Mesh_0']; me=ob.data
bn=[l.from_node for l in me.materials[0].node_tree.links if l.to_socket.name=='Base Color'][0]
img=bn.image; W,H=img.size; arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
bm=bmesh.new(); bm.from_mesh(me); uvl=bm.loops.layers.uv.active
# eye height from green texels
ez=[]
for f in bm.faces:
    c=f.calc_center_median()
    if 0.015<abs(c.x)<0.05 and c.y<-0.05 and 1.38<c.z<1.46:
        u=sum(l[uvl].uv.x for l in f.loops)/len(f.loops); v=sum(l[uvl].uv.y for l in f.loops)/len(f.loops)
        r,g,b=arr[int((v%1)*H)%H,int((u%1)*W)%W,:3]
        if g>r+0.12 and g>b: ez.append(c.z)
EZ=float(np.median(ez)) if ez else 1.414; NZ=EZ-0.031
print("EYE z",round(EZ,4),"n",len(ez),"NOSE z",round(NZ,4))
# refine mesh around nose (2 passes)
for it in range(2):
    es=[e for e in bm.edges if all(abs(v.co.x)<0.03 and NZ-0.025<v.co.z<EZ+0.015 and v.co.y<-0.05 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts)>4])
def prof_y(z):
    s=[v.co.y for v in bm.verts if abs(v.co.x)<0.004 and abs(v.co.z-z)<0.003 and v.co.y<-0.04]
    return min(s) if s else None
yn=prof_y(NZ); ye=prof_y(EZ)
TIP=min(yn,ye if ye else yn)-0.0185
A=yn-TIP
print("surf y at nose",round(yn,4),"at eye",ye and round(ye,4),"push",round(A,4))
for v in bm.verts:
    p=v.co
    if p.y>-0.04 or abs(p.x)>0.03: continue
    dz=p.z-NZ
    # 들창코: 콧등은 오목하게(위로 갈수록 빨리 줄어듦), 코밑은 짧게 비스듬히 올라감
    if dz>0: u=min(1,dz/0.030); gz=(1-u)**2.2
    else: u=min(1,-dz/0.0065); gz=(1-u)**1.3
    gz*= 1.0 if dz>-0.0005 else 1.0
    wx=0.0055 if dz<=0 else 0.0055-0.0015*min(1,dz/0.02)
    gx=math.exp(-(p.x/wx)**2)
    p.y-=A*gz*gx
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth=True
# move painted nose mark to new tip underside (keep it small & soft)
print("verts", len(me.vertices))
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침7.blend", copy=True)
bpy.ops.object.select_all(action='DESELECT')
for nm in ('Armature','Mesh_0','나도리_치마','잉크펜','나도리_속바지'): bpy.data.objects[nm].select_set(True)
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_고침7.glb", use_selection=True, export_format='GLB')
print("DONE")
