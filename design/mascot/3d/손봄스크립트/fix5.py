import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
M=r"C:\project-app\project-nado\design\mascot\3d"
bpy.ops.wm.open_mainfile(filepath=M+r"\나도리-촬영_고침4.blend")
arm=bpy.data.objects['Armature']; ob=bpy.data.objects['Mesh_0']; me=ob.data
# ---------- nose mark (texture)
bn=[l.from_node for l in me.materials[0].node_tree.links if l.to_socket.name=='Base Color'][0]
img=bn.image; W,H=img.size; arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
me.calc_loop_triangles(); uvd=me.uv_layers.active.data; V=[v.co.copy() for v in me.vertices]
def cen(lt): return (V[lt.vertices[0]]+V[lt.vertices[1]]+V[lt.vertices[2]])/3
NC=Vector((-0.002,0,1.387)); NOSE=np.array([0.86,0.58,0.54],dtype=np.float32)
cnt=0
for lt in me.loop_triangles:
    c=cen(lt)
    if not (abs(c.x-NC.x)<0.012 and abs(c.z-NC.z)<0.01 and c.y<-0.06): continue
    P=[V[i] for i in lt.vertices]; pts=[(uvd[li].uv.x*W,uvd[li].uv.y*H) for li in lt.loops]
    x0=int(min(p[0] for p in pts))-1; x1=int(max(p[0] for p in pts))+2; y0=int(min(p[1] for p in pts))-1; y1=int(max(p[1] for p in pts))+2
    (ax,ay),(bx,by),(cx_,cy_)=pts; den=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
    if abs(den)<1e-9: continue
    for py in range(y0,y1):
        for px_ in range(x0,x1):
            X=px_+0.5; Y=py+0.5
            l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den; l2=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/den; l3=1-l1-l2
            if min(l1,l2,l3)<-0.1: continue
            p=P[0]*l1+P[1]*l2+P[2]*l3
            d=math.hypot((p.x-NC.x)/0.0036,(p.z-NC.z)/0.0019)
            if d<1.3:
                w=max(0,min(1,(1.3-d)/0.5)); yy=py%H; xx=px_%W
                arr[yy,xx,:3]=arr[yy,xx,:3]*(1-w)+NOSE*w; cnt+=1
img2=img.copy(); img2.name='Image_0_고침5'; img2.pixels[:]=arr.ravel(); img2.pack(); bn.image=img2
print("NOSE px", cnt)
# ---------- safety shorts (속바지)
def loft(bm, rings_spec, cap_top=True, cap_bot=True, seg=48):
    rings=[]
    for z,cx,cy,rx,ryf,ryb in rings_spec:
        ring=[]
        for k in range(seg):
            a=2*math.pi*k/seg; sx,sy=math.sin(a),-math.cos(a); ry=ryf if sy<0 else ryb
            ring.append(bm.verts.new((cx+sx*rx, cy+sy*ry, z)))
        rings.append(ring)
    for r0,r1 in zip(rings,rings[1:]):
        for k in range(seg): bm.faces.new((r0[k],r0[(k+1)%seg],r1[(k+1)%seg],r1[k]))
    if cap_top: bm.faces.new(rings[0])
    if cap_bot: bm.faces.new(rings[-1][::-1])
bm=bmesh.new()
pel=[]
for i in range(12):
    t=i/11; z=1.0-0.22*t
    pel.append((z,0.0,-0.02+0.008*t,0.095+0.037*t,0.085-0.004*t,0.072+0.006*t))
loft(bm,pel)
for sx in (1,-1):
    loft(bm,[(0.82,sx*0.072,-0.01,0.072,0.072,0.072),(0.76,sx*0.074,-0.01,0.071,0.071,0.071),(0.715,sx*0.074,-0.01,0.0705,0.0705,0.0705)])
mm=bpy.data.meshes.new('속바지'); bm.to_mesh(mm); bm.free()
so=bpy.data.objects.new('나도리_속바지',mm); bpy.context.scene.collection.objects.link(so)
bpy.ops.object.select_all(action='DESELECT'); so.select_set(True); bpy.context.view_layer.objects.active=so
rm=so.modifiers.new('R','REMESH'); rm.mode='VOXEL'; rm.voxel_size=0.004
bpy.ops.object.modifier_apply(modifier='R')
sm=so.modifiers.new('S','SMOOTH'); sm.iterations=4; sm.factor=0.5
bpy.ops.object.modifier_apply(modifier='S')
for p in mm.polygons: p.use_smooth=True
mt=bpy.data.materials.new('속바지_남색'); mt.use_nodes=True; bs=mt.node_tree.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value=(*[c**2.2 for c in (0.13,0.14,0.24)],1); bs.inputs['Roughness'].default_value=0.8
mm.materials.append(mt)
gs={n:so.vertex_groups.new(name=n) for n in ['mixamorig:Hips','mixamorig:LeftUpLeg','mixamorig:RightUpLeg']}
for v in mm.vertices:
    tl=max(0,min(1,(0.86-v.co.z)/0.12)); s=max(-1,min(1,v.co.x/0.074))
    wl=0.9*tl*((s+1)/2)**2; wr=0.9*tl*((1-s)/2)**2
    gs['mixamorig:Hips'].add([v.index],max(0,1-wl-wr),'REPLACE'); gs['mixamorig:LeftUpLeg'].add([v.index],wl,'REPLACE'); gs['mixamorig:RightUpLeg'].add([v.index],wr,'REPLACE')
so.parent=arm; am=so.modifiers.new('Armature','ARMATURE'); am.object=arm
print("SHORTS verts", len(mm.vertices))
# skirt follows thighs: hem weight to the nearer leg up to 1.0
sk=bpy.data.objects['나도리_치마']; skm=sk.data
for g in list(sk.vertex_groups): sk.vertex_groups.remove(g)
G={n:sk.vertex_groups.new(name=n) for n in ['mixamorig:Hips','mixamorig:LeftUpLeg','mixamorig:RightUpLeg']}
ZT,ZH=0.975,0.69
for v in skm.vertices:
    t=max(0,min(1,(ZT-v.co.z)/(ZT-ZH))); wt=t**1.2
    rx=0.090+0.073*(t**0.7); s=max(-1,min(1,v.co.x/rx)); f=(s+1)/2; f=f*f*(3-2*f)
    G['mixamorig:Hips'].add([v.index],1-wt,'REPLACE'); G['mixamorig:LeftUpLeg'].add([v.index],wt*f,'REPLACE'); G['mixamorig:RightUpLeg'].add([v.index],wt*(1-f),'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침5.blend", copy=True)
bpy.ops.object.select_all(action='DESELECT')
for nm in ('Armature','Mesh_0','나도리_치마','잉크펜','나도리_속바지'): bpy.data.objects[nm].select_set(True)
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_고침5.glb", use_selection=True, export_format='GLB')
print("DONE")
