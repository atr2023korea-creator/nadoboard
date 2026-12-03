import bpy, bmesh, math, sys
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
sys.path.insert(0,D); import common
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"C:\project-app\project-nado\design\mascot\3d\나도리_리깅.glb")
arm=bpy.data.objects['Armature']; ob=bpy.data.objects['Mesh_0']; me=ob.data
print("CUSTOMNORMALS", me.has_custom_normals, "ANIMS", [a.name for a in bpy.data.actions])
img=bpy.data.images['Image_0']; W,H=img.size; px=img.pixels[:]
def classify(r,g,b):
    if b>r+0.03 and r<0.2: return 'navy'
    if r>0.5 and g>0.35 and r>b+0.1: return 'skin'
    if r>0.7 and g>0.7 and b>0.7: return 'white'
    return 'other'
bm=bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
uvl=bm.loops.layers.uv.active
# ---- 1. skirt faces: collect stats then delete
navy=[]; dele=[]; ncol=[0,0,0,0]
for f in bm.faces:
    c=f.calc_center_median()
    if 0.665<c.z<0.995 and (c.x/0.21)**2+((c.y+0.005)/0.175)**2<=1:
        u=sum(l[uvl].uv.x for l in f.loops)/len(f.loops); v=sum(l[uvl].uv.y for l in f.loops)/len(f.loops)
        i=(int((v%1)*H)*W+int((u%1)*W))*4; r,g,b=px[i],px[i+1],px[i+2]
        k=classify(r,g,b)
        if k=='skin':
            # skin far from thigh axis = junk
            lx=0.05 if c.x>0 else -0.055
            if math.hypot(c.x-lx, c.y+0.01) > 0.095 and c.z<0.9: dele.append(f)
            continue
        dele.append(f)
        if k=='navy': navy.append(c.copy()); ncol[0]+=r;ncol[1]+=g;ncol[2]+=b;ncol[3]+=1
navy_rgb=tuple(x/ncol[3] for x in ncol[:3])
bmesh.ops.delete(bm, geom=dele, context='FACES')
print("DELETED", len(dele), "NAVYRGB", navy_rgb)
# ---- 2. face fix
def target(x,z):
    zc=max(1.30,min(1.405,z))
    yc=-0.064+(zc-1.31)*(-0.096+0.064)/(1.395-1.31)   # straight receding line chin->nose
    k=9.0+ (1.40-zc)*60
    return yc+k*x*x
region=[]
for v in bm.verts:
    p=v.co
    if 1.298<p.z<1.408 and abs(p.x)<0.055 and p.y<-0.045:
        w=1.0
        w*=min(1,(1.408-p.z)/0.012)*min(1,(p.z-1.298)/0.01)*min(1,(0.055-abs(p.x))/0.015)
        region.append((v,max(0,w)))
pushed=0
for v,w in region:
    t=target(v.co.x,v.co.z)
    if v.co.y<t:
        v.co.y = v.co.y + (t-v.co.y)*w; pushed+=1
rset={v:w for v,w in region}
for it in range(12):
    newp={}
    for v,w in region:
        if len(v.link_edges)==0: continue
        avg=sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges)
        newp[v]=v.co.lerp(avg,0.5*w)
    for v,p in newp.items(): v.co=p
chin=[v for v in bm.verts if 1.298<v.co.z<1.348 and abs(v.co.x)<0.045 and v.co.y<-0.04]
for it in range(20):
    newp={}
    for v in chin:
        if not v.link_edges: continue
        avg=sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges)
        w=min(1,(1.348-v.co.z)/0.008)*min(1,(v.co.z-1.298)/0.006)*min(1,(0.045-abs(v.co.x))/0.012)
        newp[v]=v.co.lerp(avg,0.6*max(0,w))
    for v,p in newp.items(): v.co=p
print("FACE region", len(region), "pushed", pushed, "chin", len(chin))
bm.to_mesh(me); bm.free()
if me.has_custom_normals:
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
for p in me.polygons: p.use_smooth=True
import numpy as np
arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
me.calc_loop_triangles(); uvd=me.uv_layers.active.data
def wfun(p):
    if p.y>-0.04: return 0.0
    wz=min(1,(1.342-p.z)/0.006+0)*1 if p.z>1.336 else (min(1,(p.z-1.296)/0.006) if p.z<1.302 else 1)
    wz=max(0,min(1,(1.348-p.z)/0.006))*max(0,min(1,(p.z-1.296)/0.006))
    wx=max(0,min(1,(0.045-abs(p.x))/0.01))
    return wz*wx
samp=[]; tris=[]
for lt in me.loop_triangles:
    c=sum((me.vertices[i].co for i in lt.vertices),Vector())/3
    if 1.36<c.z<1.375 and 0.02<abs(c.x)<0.04 and c.y<-0.05:
        for li in lt.loops:
            u,v=uvd[li].uv; samp.append(arr[int((v%1)*H)%H,int((u%1)*W)%W,:3])
    if 1.29<c.z<1.355 and abs(c.x)<0.06 and c.y<-0.035: tris.append(lt)
skin=np.median(np.array(samp),axis=0); print("SKIN", skin, len(samp), "TRIS", len(tris))
def paint(arr,W,H,tris,wf,color):
    cnt=0
    for lt in tris:
        P=[me.vertices[i].co.copy() for i in lt.vertices]
        U=[uvd[li].uv.copy() for li in lt.loops]
        pts=[(u.x*W,u.y*H) for u in U]
        x0=int(min(p[0] for p in pts))-1; x1=int(max(p[0] for p in pts))+2
        y0=int(min(p[1] for p in pts))-1; y1=int(max(p[1] for p in pts))+2
        (ax,ay),(bx,by),(cx_,cy_)=pts; den=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
        if abs(den)<1e-9: continue
        for py in range(y0,y1):
            for pxx in range(x0,x1):
                X=pxx+0.5; Y=py+0.5
                l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den; l2=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/den; l3=1-l1-l2
                if min(l1,l2,l3)<-0.08: continue
                p=P[0]*l1+P[1]*l2+P[2]*l3; w=wf(p)
                if w<=0: continue
                yy=py%H; xx=pxx%W
                arr[yy,xx,:3]=arr[yy,xx,:3]*(1-w)+color*w; cnt+=1
    return cnt
painted=paint(arr,W,H,tris,wfun,skin)
nimg=bpy.data.images['normal']; NW,NH=nimg.size
narr=np.array(nimg.pixels[:],dtype=np.float32).reshape(NH,NW,4)
def wn(p):
    if p.y>-0.035: return 0.0
    return max(0,min(1,(1.405-p.z)/0.008))*max(0,min(1,(p.z-1.294)/0.006))*max(0,min(1,(0.06-abs(p.x))/0.012))
ntris=[lt for lt in me.loop_triangles if (lambda c: 1.285<c.z<1.415 and abs(c.x)<0.07 and c.y<-0.03)(sum((me.vertices[i].co for i in lt.vertices),Vector())/3)]
npainted=paint(narr,NW,NH,ntris,wn,np.array([0.5,0.5,1.0],dtype=np.float32))
nimg2=nimg.copy(); nimg2.name='normal_fixed'; nimg2.pixels[:]=narr.ravel(); nimg2.pack()
for n in ob.active_material.node_tree.nodes:
    if n.type=='TEX_IMAGE' and n.image==nimg: n.image=nimg2
print("NPAINTED", npainted)
img2=img.copy(); img2.name='Image_0_fixed'; img2.pixels[:]=arr.ravel()
img2.pack()
for n in ob.active_material.node_tree.nodes:
    if n.type=='TEX_IMAGE' and n.image==img: n.image=img2
print("PAINTED", painted)
# ---- 3. new pleated skirt
import statistics
def pct(a,q):
    a=sorted(a); return a[int(q*(len(a)-1))]
zs=[0.70,0.73,0.76,0.79,0.82,0.85,0.88,0.91,0.94,0.97,0.99]
prof=[]
for z in zs:
    s=[c for c in navy if abs(c.z-z)<0.015]
    xmin,xmax=pct([c.x for c in s],0.02),pct([c.x for c in s],0.98)
    ymin,ymax=pct([c.y for c in s],0.02),pct([c.y for c in s],0.98)
    prof.append((z,(xmin+xmax)/2,(xmax-xmin)/2,ymin,ymax))
    print("PROF",z,[round(v,3) for v in prof[-1][1:]])
for i in range(len(prof)-2,-1,-1):
    a=prof[i]; b=prof[i+1]
    prof[i]=(a[0],a[1],max(a[2],b[2]),min(a[3],b[3]),max(a[4],b[4]))
Z_TOP=1.012; Z_HEM=0.695; NR=40; NA=192; NP=24
def interp(z):
    if z>=prof[-1][0]: return prof[-1]
    if z<=prof[0][0]: return prof[0]
    for a,b in zip(prof,prof[1:]):
        if a[0]<=z<=b[0]:
            t=(z-a[0])/(b[0]-a[0]); return tuple(a[i]+(b[i]-a[i])*t for i in range(5))
verts=[];faces=[];weights=[]
for i in range(NR+1):
    t=i/NR; z=Z_TOP+(Z_HEM-Z_TOP)*t
    _,cx,rx,ymin,ymax=interp(z)
    grow=1.0+0.03*t + (0.04 if z>0.99 else 0)  # slightly outside original surface
    cy=(ymin+ymax)/2; ryf=(cy-ymin); ryb=(ymax-cy)
    amp=0.002+0.009*t
    for j in range(NA):
        a=2*math.pi*j/NA
        ph=(j*NP/NA)%1.0; tri=abs(ph*2-1)  # triangle wave 0..1
        sx,sy=math.sin(a),-math.cos(a)  # j=0 front (-y)
        ry=ryf if sy<0 else ryb
        r=1.0
        x=cx+sx*rx*grow; y=cy+sy*ry*grow
        n=Vector((sx/rx, sy/ry,0)).normalized() if rx>0 and ry>0 else Vector((sx,sy,0))
        p=Vector((x,y,z))+n*(amp*(tri-0.5)*2)
        verts.append(p)
        s=max(-1,min(1,sx))
        wl=0.75*t**1.3*((s+1)/2)**2; wr=0.75*t**1.3*((1-s)/2)**2
        weights.append((1-wl-wr,wl,wr))
for i in range(NR):
    for j in range(NA):
        a=i*NA+j; b=i*NA+(j+1)%NA; faces.append((a,b,b+NA,a+NA))
sm=bpy.data.meshes.new('Skirt'); sm.from_pydata([tuple(v) for v in verts],[],faces); sm.update()
so=bpy.data.objects.new('Skirt',sm); bpy.context.scene.collection.objects.link(so)
for p in sm.polygons: p.use_smooth=True
mat=bpy.data.materials.new('Skirt_Navy'); mat.use_nodes=True
bsdf=mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Base Color'].default_value=(*[c**2.2 for c in navy_rgb],1); bsdf.inputs['Roughness'].default_value=0.75
sm.materials.append(mat)
# thickness
sol=so.modifiers.new('Solid','SOLIDIFY'); sol.thickness=0.004; sol.offset=-1
bpy.context.view_layer.objects.active=so
for o in bpy.context.view_layer.objects: o.select_set(o==so)
bpy.ops.object.modifier_apply(modifier='Solid')
# weights (solidify copies verts; recompute by position)
names=['mixamorig:Hips','mixamorig:LeftUpLeg','mixamorig:RightUpLeg']
gs=[so.vertex_groups.new(name=n) for n in names]
for v in sm.vertices:
    t=max(0,min(1,(Z_TOP-v.co.z)/(Z_TOP-Z_HEM)))
    _,cx,rx,_,_=interp(v.co.z); s=max(-1,min(1,(v.co.x-cx)/max(rx,1e-3)))
    wl=0.75*t**1.3*((s+1)/2)**2; wr=0.75*t**1.3*((1-s)/2)**2
    for g,w in zip(gs,(1-wl-wr,wl,wr)): g.add([v.index],w,'REPLACE')
so.parent=arm; am=so.modifiers.new('Armature','ARMATURE'); am.object=arm
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리_손봄_작업.blend")
# ---- export
for o in bpy.context.view_layer.objects: o.select_set(o.name in ('Armature','Mesh_0','Skirt'))
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_손봄.glb", use_selection=True, export_format='GLB')
common.setup_scene(); common.shoot_all(D+"\후_")
