import bpy, bmesh, sys, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
M=r"C:\project-app\project-nado\design\mascot\3d"
bpy.ops.wm.open_mainfile(filepath=M+r"\나도리-촬영_고침.blend")
ob=bpy.data.objects['Mesh_0']; me=ob.data
mat=me.materials[0]
# ---- 1. floating hair bits
bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
seen=set(); kill=[]; sizes=[]
for v0 in bm.verts:
    if v0 in seen: continue
    st=[v0]; seen.add(v0); cv=[]
    while st:
        v=st.pop(); cv.append(v)
        for e in v.link_edges:
            o=e.other_vert(v)
            if o not in seen: seen.add(o); st.append(o)
    zc=sum(v.co.z for v in cv)/len(cv)
    if len(cv)<120 and zc>1.22: kill+=cv; sizes.append((len(cv),round(zc,3)))
bmesh.ops.delete(bm, geom=kill, context='VERTS')
print("HAIRBITS", len(sizes), sizes)
# ---- 2. chin faces back to main material
for f in bm.faces: f.material_index=0
bm.to_mesh(me); bm.free()
while len(me.materials)>1: me.materials.pop(index=1)
# ---- 3. textures
nodes=mat.node_tree.nodes
base_node=[l.from_node for l in mat.node_tree.links if l.to_socket.name=='Base Color'][0]
nmap=[l.from_node for l in mat.node_tree.links if l.to_socket.name=='Normal'][0]
norm_node=[l.from_node for l in mat.node_tree.links if l.to_node==nmap and l.to_socket.name=='Color'][0]
img=base_node.image; nimg=norm_node.image
W,H=img.size; NW,NH=nimg.size
arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
narr=np.array(nimg.pixels[:],dtype=np.float32).reshape(NH,NW,4)
me.calc_loop_triangles(); uvd=me.uv_layers.active.data
V=[v.co.copy() for v in me.vertices]
def tex(a,u,v,w,h): return a[int((v%1)*h)%h,int((u%1)*w)%w,:3]
def cen(lt): return (V[lt.vertices[0]]+V[lt.vertices[1]]+V[lt.vertices[2]])/3
samp=[]
for lt in me.loop_triangles:
    c=cen(lt)
    if 1.36<c.z<1.375 and 0.02<abs(c.x)<0.04 and c.y<-0.05:
        for li in lt.loops: samp.append(tex(arr,*uvd[li].uv,W,H))
skin=np.median(np.array(samp),axis=0); print("SKIN",skin)
def inzone(c): return 1.285<c.z<1.455 and abs(c.x)<0.075 and c.y<-0.025
ztris=[lt for lt in me.loop_triangles if inzone(cen(lt))]
# smooth per-vertex skin color field (seam-free, in 3D)
zv=set(i for lt in ztris for i in lt.vertices)
acc={i:[np.zeros(3),0] for i in zv}
for lt in ztris:
    for li,vi in zip(lt.loops,lt.vertices):
        c=tex(arr,*uvd[li].uv,W,H)
        if np.abs(c-skin).max()<0.16: acc[vi][0]+=c; acc[vi][1]+=1
vc={i:(a/n if n else None) for i,(a,n) in acc.items()}
nb={i:set() for i in zv}
for e in me.edges:
    a,b=e.vertices
    if a in zv and b in zv: nb[a].add(b); nb[b].add(a)
for i in zv:
    if vc[i] is None: vc[i]=skin.copy()
for it in range(6):
    nv={}
    for i in zv:
        ns=[vc[j] for j in nb[i]]
        nv[i]=0.5*vc[i]+0.5*(sum(ns)/len(ns)) if ns else vc[i]
    vc=nv
def zonew(p):
    if p.y>-0.025: return 0.0
    m=max(0,min(1,(0.036-abs(p.x))/0.006))*max(0,min(1,(1.368-p.z)/0.004))*max(0,min(1,(p.z-1.347)/0.004))
    return (1-m)*max(0,min(1,(1.455-p.z)/0.012))*max(0,min(1,(p.z-1.285)/0.008))*max(0,min(1,(0.075-abs(p.x))/0.015))
def chinw(p):
    if p.y>-0.04: return 0.0
    return max(0,min(1,(1.348-p.z)/0.006))*max(0,min(1,(p.z-1.296)/0.006))*max(0,min(1,(0.045-abs(p.x))/0.01))
cntc=cntn=0
FLAT=np.array([0.5,0.5,1.0],dtype=np.float32)
for lt in ztris:
    P=[V[i] for i in lt.vertices]; C=[vc[i] for i in lt.vertices]
    pts=[(uvd[li].uv.x*W,uvd[li].uv.y*H) for li in lt.loops]
    x0=int(min(p[0] for p in pts))-1; x1=int(max(p[0] for p in pts))+2
    y0=int(min(p[1] for p in pts))-1; y1=int(max(p[1] for p in pts))+2
    (ax,ay),(bx,by),(cx_,cy_)=pts; den=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
    if abs(den)<1e-9: continue
    for py in range(y0,y1):
        for px_ in range(x0,x1):
            X=px_+0.5; Y=py+0.5
            l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den; l2=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/den; l3=1-l1-l2
            if min(l1,l2,l3)<-0.1: continue
            p=P[0]*l1+P[1]*l2+P[2]*l3
            yy=py%H; xx=px_%W
            cw=chinw(p)
            if cw>0:
                arr[yy,xx,:3]=arr[yy,xx,:3]*(1-cw)+skin*cw; cntc+=1
            col=arr[yy,xx,:3]; d=np.abs(col-skin).max()
            sk=max(0.0,min(1.0,(0.16-d)/0.06))   # 1=plain skin, 0=feature (eye, mouth, brow, hair)
            w=zonew(p)
            if w<=0: continue
            sm=C[0]*l1+C[1]*l2+C[2]*l3
            ws=w*sk*0.85
            if ws>0: arr[yy,xx,:3]=col*(1-ws)+sm*ws
            # normal: flatten everywhere on skin, and also on features (painted, no real bump)
            if col.sum()>1.2 or sk>0:  # skip dark hair strands lying on face
                wn=w; ny=yy*NH//H; nx=xx*NW//W
                narr[ny,nx,:3]=narr[ny,nx,:3]*(1-wn)+FLAT*wn; cntn+=1
print("PAINT chin",cntc,"normal",cntn)
img2=img.copy(); img2.name='Image_0_고침2'; img2.pixels[:]=arr.ravel(); img2.pack(); base_node.image=img2
nimg2=nimg.copy(); nimg2.name='normal_고침2'; nimg2.pixels[:]=narr.ravel(); nimg2.pack(); norm_node.image=nimg2
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침2.blend", copy=True)
for o in bpy.context.view_layer.objects: o.select_set(o.name in ('Armature','Mesh_0','나도리_치마'))
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_고침2.glb", use_selection=True, export_format='GLB')
print("DONE")
