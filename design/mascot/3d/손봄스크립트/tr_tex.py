import bpy, math, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
T=r"C:\project-app\trellis"; SH=r"C:\project-app\project-nado\design\mascot\sheet"
bpy.ops.wm.open_mainfile(filepath=D+r"\tr_raw.blend")
sc=bpy.context.scene; ob=[o for o in sc.objects if o.type=='MESH'][0]; ob.name='나도리_트렐리스'
ob.rotation_euler=(0,0,math.pi); bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
import bmesh
bm=bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(ob.data); bm.free()
W0=np.array([v.co[:] for v in ob.data.vertices]); c0=(W0.min(0)+W0.max(0))/2
for v in ob.data.vertices: v.co.x-=c0[0]; v.co.y-=c0[1]
V=np.array([v.co[:] for v in ob.data.vertices]); lo,hi=V.min(0),V.max(0); Hm=hi[2]-lo[2]
def bbox(fn):
    im=bpy.data.images.load(T+"\\"+fn); W,H=im.size; A=np.array(im.pixels[:]).reshape(H,W,4)[...,3]
    ys,xs=np.nonzero(A>0.5); return im,W,H,xs.min(),xs.max(),ys.min(),ys.max()   # rows bottom-up
mat=bpy.data.materials.new('트렐리스_투사'); mat.use_nodes=True; nt=mat.node_tree; N=nt.nodes; L=nt.links
for n in list(N): N.remove(n)
out=N.new('ShaderNodeOutputMaterial'); geo=N.new('ShaderNodeNewGeometry'); sp=N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'],sp.inputs[0])
sn=N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'],sn.inputs[0])
def proj(fn, axis, sign, mlo, mhi):
    im,W,H,x0,x1,y0,y1=bbox(fn)
    # 모델 높이 lo..hi -> 그림 y0..y1 ; 가로: 모델 중심 -> 그림 중심, 같은 배율
    k=(y1-y0)/Hm; cxm=(mlo+mhi)/2; cxi=(x0+x1)/2
    m1=N.new('ShaderNodeMath'); m1.operation='MULTIPLY_ADD'; L.new(sp.outputs[axis],m1.inputs[0]); m1.inputs[1].default_value=sign*k/W; m1.inputs[2].default_value=(cxi-sign*k*cxm)/W
    m2=N.new('ShaderNodeMath'); m2.operation='MULTIPLY_ADD'; L.new(sp.outputs['Z'],m2.inputs[0]); m2.inputs[1].default_value=k/H; m2.inputs[2].default_value=(y0-k*lo[2])/H
    cv=N.new('ShaderNodeCombineXYZ'); L.new(m1.outputs[0],cv.inputs[0]); L.new(m2.outputs[0],cv.inputs[1])
    tx=N.new('ShaderNodeTexImage'); tx.image=im; tx.extension='CLIP'; tx.interpolation='Cubic'; L.new(cv.outputs[0],tx.inputs[0]); return tx.outputs['Color'], tx.outputs['Alpha']
(cF,aF)=proj('in_front.png','X',1,lo[0],hi[0]); (cB,aB)=proj('in_back.png','X',-1,lo[0],hi[0]); (cS,aS)=proj('in_side.png','Y',1,lo[1],hi[1])
# 왼쪽 옆(-x)은 옆 그림을 그대로(좌우 대칭으로 봄)
def wt(sock,op,p):
    a=N.new('ShaderNodeMath'); a.operation=op; L.new(sock,a.inputs[0]); a.inputs[1].default_value=0.0
    b=N.new('ShaderNodeMath'); b.operation='POWER'; L.new(a.outputs[0],b.inputs[0]); b.inputs[1].default_value=p; return b.outputs[0]
ng=N.new('ShaderNodeMath'); ng.operation='MULTIPLY'; L.new(sn.outputs['Y'],ng.inputs[0]); ng.inputs[1].default_value=-1
wF=wt(ng.outputs[0],'MAXIMUM',6); wB=wt(sn.outputs['Y'],'MAXIMUM',6)
ab=N.new('ShaderNodeMath'); ab.operation='ABSOLUTE'; L.new(sn.outputs['X'],ab.inputs[0]); wS=wt(ab.outputs[0],'MAXIMUM',6)
def am(w,a):
    p=N.new('ShaderNodeMath'); p.operation='POWER'; L.new(a,p.inputs[0]); p.inputs[1].default_value=4
    m=N.new('ShaderNodeMath'); m.operation='MULTIPLY_ADD'; L.new(w,m.inputs[0]); L.new(p.outputs[0],m.inputs[1]); m.inputs[2].default_value=1e-4; return m.outputs[0]
wF=am(wF,aF); wB=am(wB,aB); wS=am(wS,aS)
def mix(c1,w1,c2,w2):
    s=N.new('ShaderNodeMath'); s.operation='ADD'; L.new(w1,s.inputs[0]); L.new(w2,s.inputs[1])
    f=N.new('ShaderNodeMath'); f.operation='DIVIDE'; L.new(w2,f.inputs[0]); L.new(s.outputs[0],f.inputs[1])
    m=N.new('ShaderNodeMix'); m.data_type='RGBA'; L.new(f.outputs[0],m.inputs['Factor']); L.new(c1,m.inputs[6]); L.new(c2,m.inputs[7]); return m.outputs[2], s.outputs[0]
c1,w1=mix(cF,wF,cB,wB); col,wt_all=mix(c1,w1,cS,wS)
cl=N.new('ShaderNodeMath'); cl.operation='MULTIPLY'; cl.use_clamp=True; L.new(wt_all,cl.inputs[0]); cl.inputs[1].default_value=8
hm=N.new('ShaderNodeMix'); hm.data_type='RGBA'; L.new(cl.outputs[0],hm.inputs['Factor']); hm.inputs[6].default_value=(0.456,0.157,0.099,1); L.new(col,hm.inputs[7]); col=hm.outputs[2]
# 툰: 그림자 한 단계
dif=N.new('ShaderNodeBsdfDiffuse'); s2r=N.new('ShaderNodeShaderToRGB'); L.new(dif.outputs[0],s2r.inputs[0])
rp=N.new('ShaderNodeValToRGB'); rp.color_ramp.interpolation='CONSTANT'; e=rp.color_ramp.elements; e[0].color=(0.86,0.80,0.84,1); e[1].position=0.3
L.new(s2r.outputs['Color'],rp.inputs['Fac'])
mm=N.new('ShaderNodeMix'); mm.data_type='RGBA'; mm.blend_type='MULTIPLY'; mm.inputs['Factor'].default_value=1; L.new(col,mm.inputs[6]); L.new(rp.outputs['Color'],mm.inputs[7])
em=N.new('ShaderNodeEmission'); L.new(mm.outputs[2],em.inputs['Color']); L.new(em.outputs[0],out.inputs['Surface'])
ob.data.materials.clear(); ob.data.materials.append(mat)
ol=bpy.data.materials.new('외곽선'); ol.use_nodes=True; ol.use_backface_culling=True
oe=ol.node_tree.nodes.new('ShaderNodeEmission'); oe.inputs['Color'].default_value=(0.06,0.035,0.03,1); ol.node_tree.links.new(oe.outputs[0],ol.node_tree.nodes['Material Output'].inputs['Surface'])
ob.data.materials.append(ol); so=ob.modifiers.new('외곽선','SOLIDIFY'); so.thickness=0.0018; so.offset=1; so.use_flip_normals=True; so.material_offset=1
sc.view_settings.view_transform='Standard'
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-트렐리스.blend")
# 비교: 전신 앞·옆·뒤 + 얼굴
sc.render.resolution_x=562; sc.render.resolution_y=1000; co=sc.camera; co.data.ortho_scale=1.633
def shot(yaw,t,scale,f):
    a=math.radians(yaw); co.data.ortho_scale=scale; co.location=t+Vector((math.sin(a)*5,-math.cos(a)*5,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f; bpy.ops.render.render(write_still=True)
    r=bpy.data.images.load(f); W,H=r.size; B=np.array(r.pixels[:]).reshape(H,W,4); al=B[...,3:4]; B=B*al+(1-al); B[...,3]=1; return B
rows=[]
for yaw,fn in ((0,'front.jpg'),(90,'side.jpg'),(180,'back.jpg')):
    B=shot(yaw,Vector((0,0,0.794)),1.633,D+"/tr_tmp.png")
    ref=bpy.data.images.load(SH+"\\"+fn); ref.scale(562,1000); A=np.array(ref.pixels[:]).reshape(1000,562,4)
    rows.append(np.concatenate([A,np.zeros((1000,6,4))+[.5,.5,.5,1],B],1))
C=np.concatenate(rows,1); o=bpy.data.images.new('c',C.shape[1],1000); o.pixels[:]=C.ravel(); o.filepath_raw=D+"\트렐_비교.png"; o.file_format='PNG'; o.save(); print("DONE")
