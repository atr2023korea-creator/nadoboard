import bpy, bmesh, sys, math, numpy as np, colorsys
from mathutils import Vector, Matrix
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
M=r"C:\project-app\project-nado\design\mascot\3d"
SRC=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else M+r"\나도리-촬영_고침3.blend"
OUT=sys.argv[sys.argv.index('--')+2] if '--' in sys.argv else "고침4"
bpy.ops.wm.open_mainfile(filepath=SRC)
arm=bpy.data.objects['Armature']; ob=bpy.data.objects['Mesh_0']; me=ob.data; mat=me.materials[0]
links=mat.node_tree.links
base_node=[l.from_node for l in links if l.to_socket.name=='Base Color'][0]
img=base_node.image; W,H=img.size
arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
def texc(u,v): return arr[int((v%1)*H)%H,int((u%1)*W)%W,:3]

# ---------- A. remove old skirt object + leftover junk under skirt
old=bpy.data.objects.get('나도리_치마')
if old: bpy.data.objects.remove(old)
bm=bmesh.new(); bm.from_mesh(me); uvl=bm.loops.layers.uv.active
def fcol(f):
    u=sum(l[uvl].uv.x for l in f.loops)/len(f.loops); v=sum(l[uvl].uv.y for l in f.loops)/len(f.loops); return texc(u,v)
dele=[]
for f in bm.faces:
    c=f.calc_center_median()
    if 0.62<c.z<1.0 and (c.x/0.21)**2+((c.y+0.005)/0.175)**2<=1:
        r,g,b=fcol(f)
        skin = r>0.5 and g>0.35 and r>b+0.1
        navyc = b>r+0.03 and r<0.2
        if c.z>0.972 and not navyc: continue
        lx=0.05 if c.x>0 else -0.055
        if c.z<0.665 and skin: continue
        if (not skin) or (math.hypot(c.x-lx,c.y+0.01)>0.095 and c.z<0.9): dele.append(f)
bmesh.ops.delete(bm, geom=dele, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
print("JUNK", len(dele))

# ---------- B. hair smoothing (Taubin) on pure-hair verts
def ishair(c):
    r,g,b=c; return 0.25<r<0.85 and 0.45<g/max(r,1e-3)<0.82 and b/max(r,1e-3)<0.62
hv=[]
for v in bm.verts:
    if v.co.z<1.27 or not v.link_loops: continue
    if all(ishair(texc(*l[uvl].uv)) for l in v.link_loops) and not v.is_boundary: hv.append(v)
HAIR_IT=int(sys.argv[sys.argv.index('--')+3]) if '--' in sys.argv and len(sys.argv)>sys.argv.index('--')+3 else 0
for it in range(HAIR_IT):
    for lam in (0.5,-0.53):
        np_={}
        for v in hv:
            avg=sum((e.other_vert(v).co for e in v.link_edges),Vector())/len(v.link_edges)
            np_[v]=v.co+(avg-v.co)*lam
        for v,p in np_.items(): v.co=p
print("HAIRV", len(hv))
bm.to_mesh(me); bm.free()

# ---------- C. texture: socks higher + shoes brown
me.calc_loop_triangles(); uvd=me.uv_layers.active.data; V=[v.co.copy() for v in me.vertices]
def cen(lt): return (V[lt.vertices[0]]+V[lt.vertices[1]]+V[lt.vertices[2]])/3
def fc(lt): return np.mean([texc(*uvd[li].uv) for li in lt.loops],axis=0)
leg=[lt for lt in me.loop_triangles if 0.05<cen(lt).z<0.5 and abs(cen(lt).x)<0.13]
sock=[]; top=0.0
for z in [0.30+i*0.005 for i in range(30)]:
    s=[fc(lt) for lt in leg if abs(cen(lt).z-z)<0.0025]
    if not s: continue
    wf=np.mean([1 if (c.min()>0.75 and c[2]>=c[0]-0.05) else 0 for c in s])
    if wf>0.6: top=z
    if 0.28<z<0.34: sock+=[c for c in s if c.min()>0.75]
sockc=np.median(np.array(sock),axis=0) if sock else np.array([0.93,0.93,0.95])
print("SOCKTOP", top, "SOCKC", sockc)
SOCK_TO=0.425
def raster(tris, fn):
    for lt in tris:
        P=[V[i] for i in lt.vertices]
        pts=[(uvd[li].uv.x*W,uvd[li].uv.y*H) for li in lt.loops]
        x0=int(min(p[0] for p in pts))-1; x1=int(max(p[0] for p in pts))+2
        y0=int(min(p[1] for p in pts))-1; y1=int(max(p[1] for p in pts))+2
        (ax_,ay),(bx,by),(cx_,cy_)=pts; den=(by-cy_)*(ax_-cx_)+(cx_-bx)*(ay-cy_)
        if abs(den)<1e-9: continue
        for py in range(y0,y1):
            for px_ in range(x0,x1):
                X=px_+0.5; Y=py+0.5
                l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den; l2=((cy_-ay)*(X-cx_)+(ax_-cx_)*(Y-cy_))/den; l3=1-l1-l2
                if min(l1,l2,l3)<-0.1: continue
                fn(py%H,px_%W,P[0]*l1+P[1]*l2+P[2]*l3)
if top>0:
    def sockfn(y,x,p):
        if top-0.01<p.z<SOCK_TO:
            w=max(0,min(1,(SOCK_TO-p.z)/0.002))
            g=0.97+0.03*math.sin(p.z*900)
            arr[y,x,:3]=arr[y,x,:3]*(1-w)+sockc*g*w
    raster([lt for lt in leg if top-0.015<cen(lt).z<SOCK_TO+0.01], sockfn)
def shoefn(y,x,p):
    if p.z<0.075:
        c=arr[y,x,:3]
        if c.max()<0.45:
            h,s,v=colorsys.rgb_to_hsv(*c)
            arr[y,x,:3]=colorsys.hsv_to_rgb(0.02,0.62,min(1,v*1.35+0.08))
raster([lt for lt in me.loop_triangles if cen(lt).z<0.08], shoefn)
hs=[]
for lt in me.loop_triangles:
    if cen(lt).z>1.3:
        c=fc(lt)
        if ishair(c): hs.append(c)
hm=np.median(np.array(hs),axis=0); REFH=np.array([0.72,0.45,0.30]); ratio=np.array([1.0,1.0,1.0])
print("HAIRMED",hm,"RATIO",ratio)
def hairfn(y,x,p):
    arr[y,x,:3]=np.clip(arr[y,x,:3]*ratio,0,1)
raster([lt for lt in me.loop_triangles if cen(lt).z>1.22 and ishair(fc(lt))], hairfn)
img2=img.copy(); img2.name='Image_0_'+OUT; img2.pixels[:]=arr.ravel(); img2.pack(); base_node.image=img2

# ---------- D. pen in hair (fit to dark streak)
dk=[cen(lt) for lt in me.loop_triangles if cen(lt).x<-0.07 and 1.38<cen(lt).z<1.53 and fc(lt).sum()<0.4]
print("STREAK", len(dk))
if len(dk)>5:
    A=np.array([[p.x,p.y,p.z] for p in dk]); mu=A.mean(0); u,s,vt=np.linalg.svd(A-mu); ax=Vector(vt[0])
    if ax.z<0: ax=-ax
    proj=(A-mu)@np.array(ax); base=Vector(mu)+ax*proj.min()
    print("STREAKBOX", A.min(0).round(3), A.max(0).round(3))
else:
    ax=Vector((-0.26,0.02,0.965)).normalized(); base=Vector((-0.086,-0.012,1.418))
if ax.z<0.6: ax=Vector((-0.26,0.02,0.965)).normalized()
L=(1.515-base.z)/ax.z
base=base+Vector((0.0,0,0))
print("PEN base",tuple(round(c,3) for c in base),"axis",tuple(round(c,3) for c in ax),"L",round(L,3))
def ring_mesh(name, segs):
    bm=bmesh.new(); rings=[]
    for t,r,fl in segs:
        rings.append([bm.verts.new((r*math.cos(2*math.pi*k/16), r*fl*math.sin(2*math.pi*k/16), t)) for k in range(16)])
    for r0,r1 in zip(rings,rings[1:]):
        for k in range(16): bm.faces.new((r0[k],r0[(k+1)%16],r1[(k+1)%16],r1[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    m=bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); return m
lb=L*0.72; lf=L*0.12; ln=L*0.16
def mk(nm,m,col,metal,rough):
    o=bpy.data.objects.new(nm,m); bpy.context.scene.collection.objects.link(o)
    mt=bpy.data.materials.new(nm+'_재질'); mt.use_nodes=True; bs=mt.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=(*col,1); bs.inputs['Metallic'].default_value=metal; bs.inputs['Roughness'].default_value=rough
    m.materials.append(mt)
    for p in m.polygons: p.use_smooth=True
    return o
parts=[mk('잉크펜',ring_mesh('펜_몸통',[(0,0.0040,1),(lb*0.5,0.0047,1),(lb,0.0042,1)]),(0.01,0.01,0.012),0,0.25),
       mk('잉크펜_쇠',ring_mesh('펜_쇠',[(lb,0.0044,1),(lb+lf,0.0040,1)]),(0.6,0.6,0.62),1,0.3),
       mk('잉크펜_촉',ring_mesh('펜_촉',[(lb+lf,0.0040,0.45),(lb+lf+ln*0.6,0.0026,0.35),(lb+lf+ln,0.0002,0.3)]),(0.75,0.75,0.78),1,0.2)]
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join(); pen=parts[0]; pen.name='잉크펜'
R=Vector((0,0,1)).rotation_difference(ax).to_matrix().to_4x4()
pen.matrix_world=Matrix.Translation(base)@R
bpy.context.view_layer.update()
mw=pen.matrix_world.copy(); pen.parent=arm; pen.parent_type='BONE'; pen.parent_bone='mixamorig:Head'
bpy.context.view_layer.update(); pen.matrix_world=mw

# ---------- E. new knife-pleat skirt to reference dims
Z_TOP=1.015; Z_BAND=0.975; Z_HEM=0.69; NP=18; NA=NP*16; NR=36
def prof(z):
    t=0 if z>=Z_BAND else ((Z_BAND-z)/(Z_BAND-Z_HEM))**0.7
    return 0.090+0.073*t, 0.074+0.076*t, 0.070+0.078*t, -0.03+0.025*t, t
zs=[Z_TOP,1.0,0.99,Z_BAND]+[Z_BAND-(Z_BAND-Z_HEM)*i/NR for i in range(1,NR+1)]
verts=[];faces=[]
for z in zs:
    rx,ryf,ryb,cy,t=prof(z); amp=0 if z>=Z_BAND else 0.010*min(1,t*1.6)
    for j in range(NA):
        a=2*math.pi*j/NA; ph=(j*NP/NA)%1.0
        sx,sy=math.sin(a),-math.cos(a); ry=ryf if sy<0 else ryb
        n=Vector((sx/rx,sy/ry,0)).normalized()
        verts.append(Vector((sx*rx,cy+sy*ry,z))+n*(amp*(ph-0.5)*2))
for i in range(len(zs)-1):
    for j in range(NA):
        a=i*NA+j; b=i*NA+(j+1)%NA; faces.append((a,b,b+NA,a+NA))
sm=bpy.data.meshes.new('Skirt'); sm.from_pydata([tuple(v) for v in verts],[],faces); sm.update()
so=bpy.data.objects.new('나도리_치마',sm); bpy.context.scene.collection.objects.link(so)
for p in sm.polygons: p.use_smooth=True
navy=(0.068,0.10,0.22)
mt=bpy.data.materials.new('치마_남색2'); mt.use_nodes=True; bs=mt.node_tree.nodes['Principled BSDF']
bs.inputs['Base Color'].default_value=(*[c**2.2 for c in navy],1); bs.inputs['Roughness'].default_value=0.75; sm.materials.append(mt)
sol=so.modifiers.new('S','SOLIDIFY'); sol.thickness=0.004; sol.offset=-1
bpy.ops.object.select_all(action='DESELECT'); so.select_set(True); bpy.context.view_layer.objects.active=so
bpy.ops.object.modifier_apply(modifier='S')
gs=[so.vertex_groups.new(name=n) for n in ['mixamorig:Hips','mixamorig:LeftUpLeg','mixamorig:RightUpLeg']]
for v in sm.vertices:
    t=max(0,min(1,(Z_TOP-v.co.z)/(Z_TOP-Z_HEM))); rx=prof(v.co.z)[0]; s=max(-1,min(1,v.co.x/rx))
    wl=0.75*t**1.3*((s+1)/2)**2; wr=0.75*t**1.3*((1-s)/2)**2
    for g,w in zip(gs,(1-wl-wr,wl,wr)): g.add([v.index],w,'REPLACE')
so.parent=arm; am=so.modifiers.new('Armature','ARMATURE'); am.object=arm
bpy.ops.wm.save_as_mainfile(filepath=D+"\\나도리-촬영_"+OUT+".blend", copy=True)
bpy.ops.object.select_all(action='DESELECT')
for o in (arm,ob,so,pen): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=D+"\\나도리_리깅_"+OUT+".glb", use_selection=True, export_format='GLB')
print("DONE")
