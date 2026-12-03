import bpy, sys, math, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
M=r"C:\project-app\project-nado\design\mascot\3d"
bpy.ops.wm.open_mainfile(filepath=M+r"\나도리-촬영_고침2.blend")
ob=bpy.data.objects['Mesh_0']; me=ob.data; mat=me.materials[0]
links=mat.node_tree.links
base_node=[l.from_node for l in links if l.to_socket.name=='Base Color'][0]
nmap=[l.from_node for l in links if l.to_socket.name=='Normal'][0]
norm_node=[l.from_node for l in links if l.to_node==nmap and l.to_socket.name=='Color'][0]
img=base_node.image; nimg=norm_node.image; print("IMGS",img.name,nimg.name)
W,H=img.size; NW,NH=nimg.size
arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
narr=np.array(nimg.pixels[:],dtype=np.float32).reshape(NH,NW,4)
me.calc_loop_triangles(); uvd=me.uv_layers.active.data
V=[v.co.copy() for v in me.vertices]
def tex(u,v): return arr[int((v%1)*H)%H,int((u%1)*W)%W,:3]
def cen(lt): return (V[lt.vertices[0]]+V[lt.vertices[1]]+V[lt.vertices[2]])/3
skin=np.array([1.0,0.8078,0.749],dtype=np.float32)
def rad(p): return math.hypot(p.x+0.003,p.y+0.015)
def zonew(p):
    # neck cylinder z 1.20..1.335 + chest V z 1.15..1.22 front
    wn=max(0,min(1,(1.335-p.z)/0.01))*max(0,min(1,(p.z-1.19)/0.01))*max(0,min(1,(0.085-rad(p))/0.015))
    wc=max(0,min(1,(1.225-p.z)/0.01))*max(0,min(1,(p.z-1.14)/0.01))*max(0,min(1,(0.08-abs(p.x))/0.015))*(1.0 if p.y<0 else 0.0)
    return max(wn,wc)
def inzone(c): return zonew(c)>0 or (1.13<c.z<1.345 and rad(c)<0.1)
ztris=[lt for lt in me.loop_triangles if inzone(cen(lt))]
zv=set(i for lt in ztris for i in lt.vertices)
acc={i:[np.zeros(3),0] for i in zv}
for lt in ztris:
    for li,vi in zip(lt.loops,lt.vertices):
        c=tex(*uvd[li].uv)
        if np.abs(c-skin).max()<0.2: acc[vi][0]+=c; acc[vi][1]+=1
vc={i:(a/n if n else skin.copy()) for i,(a,n) in acc.items()}
nb={i:set() for i in zv}
for e in me.edges:
    a,b=e.vertices
    if a in zv and b in zv: nb[a].add(b); nb[b].add(a)
for it in range(10):
    vc={i:(0.5*vc[i]+0.5*sum(vc[j] for j in nb[i])/len(nb[i])) if nb[i] else vc[i] for i in zv}
FLAT=np.array([0.5,0.5,1.0],dtype=np.float32); cc=cn=0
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
            p=P[0]*l1+P[1]*l2+P[2]*l3; w=zonew(p)
            if w<=0: continue
            yy=py%H; xx=px_%W; col=arr[yy,xx,:3]
            sk=max(0.0,min(1.0,(0.2-np.abs(col-skin).max())/0.06))
            if sk<=0: continue
            ws=w*sk*0.9
            arr[yy,xx,:3]=col*(1-ws)+(C[0]*l1+C[1]*l2+C[2]*l3)*ws; cc+=1
            ny=yy*NH//H; nx=xx*NW//W
            narr[ny,nx,:3]=narr[ny,nx,:3]*(1-w*sk)+FLAT*(w*sk); cn+=1
print("PAINT",cc,cn,"TRIS",len(ztris))
img2=img.copy(); img2.name='Image_0_고침3'; img2.pixels[:]=arr.ravel(); img2.pack(); base_node.image=img2
nimg2=nimg.copy(); nimg2.name='normal_고침3'; nimg2.pixels[:]=narr.ravel(); nimg2.pack(); norm_node.image=nimg2
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침3.blend", copy=True)
for o in bpy.context.view_layer.objects: o.select_set(o.name in ('Armature','Mesh_0','나도리_치마'))
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_고침3.glb", use_selection=True, export_format='GLB')
print("DONE")
