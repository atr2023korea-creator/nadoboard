import bpy, bmesh, math, numpy as np
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-촬영_고침5.blend")
ob=bpy.data.objects['Mesh_0']; me=ob.data
bm=bmesh.new(); bm.from_mesh(me)
EZ=1.414
# 레퍼런스 옆모습 윤곽(side.jpg 행, 가장 앞 열). 눈 행 378, 턱 끝 행 646 -> 3D 눈 1.414, 턱 1.31
R=[380,388,396,404,412,420,428,436,444,452,460,468,476,484,492,500,508,516,524,532,540,548,556,564,572,580,588,596,604,612,620,628,636,644]
C=[750,764,767,768,765,760,750,739,728,729,736,740,744,752,752,753,761,772,778,774,778,780,780,780,780,781,782,785,786,789,792,795,804,821]
C[7]=739
for it in range(2):
    es=[e for e in bm.edges if all(abs(v.co.x)<0.03 and 1.365<v.co.z<EZ+0.012 and v.co.y<-0.05 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts)>4])
def mid(z):
    for tx,tz in ((0.005,0.0025),(0.012,0.004)):
        s=[v.co.y for v in bm.verts if abs(v.co.x)<tx and abs(v.co.z-z)<tz and v.co.y<-0.03]
        if s: return min(s)
    return None
CZ=None
for k in range(80):
    z=1.36-k*0.001; m=mid(z)
    if m is None or m>-0.06: CZ=z; break
print("CHIN z",CZ)
S=(EZ-CZ)/(646-378)
RZ=np.array([EZ-(r-378)*S for r in R]); RC=np.array(C,float)
RC=np.convolve(np.pad(RC,1,mode='edge'),[0.25,0.5,0.25],'valid')
ye=mid(RZ[0])
tgt=ye+(RC-RC[0])*S          # 앞 = -y, 열이 크면 뒤
cur=np.array([mid(z) if mid(z) is not None else np.nan for z in RZ],float); cur=np.where(np.isnan(cur),tgt,cur)
# 코 부분(행 420~500)을 뺀 바탕선
base=tgt.copy(); i0,i1=R.index(420),R.index(500)
base[i0:i1+1]=np.interp(RZ[i0:i1+1],[RZ[i1],RZ[i0]],[tgt[i1],tgt[i0]])
dB=base-cur; dN=tgt-base
print("ye",round(ye,4)); print("z,cur,tgt",[(round(a,3),round(b,4),round(c,4)) for a,b,c in zip(RZ[::3],cur[::3],tgt[::3])])
zs=RZ[::-1]; dBs=dB[::-1]; dNs=dN[::-1]
for v in bm.verts:
    p=v.co
    if p.y>0.0 or abs(p.x)>0.075 or p.z<CZ-0.02 or p.z>EZ+0.01: continue
    t=max(0,min(1,-p.y/0.03))*max(0,min(1,(p.z-CZ+0.02)/0.02))*max(0,min(1,(EZ+0.01-p.z)/0.01))
    b=np.interp(p.z,zs,dBs); n=np.interp(p.z,zs,dNs)
    gB=math.exp(-(p.x/0.032)**2); gN=math.exp(-(p.x/0.0065)**2)
    p.y+=t*(b*gB+n*gN)
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth=True
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침8.blend", copy=True)
bpy.ops.object.select_all(action='DESELECT')
for nm in ('Armature','Mesh_0','나도리_치마','잉크펜','나도리_속바지'): bpy.data.objects[nm].select_set(True)
bpy.ops.export_scene.gltf(filepath=D+r"\나도리_리깅_고침8.glb", use_selection=True, export_format='GLB')
print("DONE")
