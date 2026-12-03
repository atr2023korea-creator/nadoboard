import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
M=r"C:\project-app\project-nado\design\mascot\3d"
SH=r"C:\project-app\project-nado\design\mascot\sheet"
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
P=args[0] if args else "툰_"
OUTLINE=float(args[1]) if len(args)>1 else 0.0012
SHADOW=float(args[2]) if len(args)>2 else 0.35
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-촬영_고침6.blend")
sc=bpy.context.scene
arm=bpy.data.objects['Armature']
# remove old lights/cams
for o in list(bpy.data.objects):
    if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o)
SHADOW_COL=(0.80,0.72,0.78,1)
def toonify(mat):
    if not mat or not mat.use_nodes: return
    nt=mat.node_tree; N=nt.nodes; L=nt.links
    bsdf=next((n for n in N if n.type=='BSDF_PRINCIPLED'),None)
    if not bsdf: return
    out=next(n for n in N if n.type=='OUTPUT_MATERIAL')
    bc=bsdf.inputs['Base Color']
    src=bc.links[0].from_socket if bc.links else None
    dif=N.new('ShaderNodeBsdfDiffuse'); dif.inputs['Color'].default_value=(1,1,1,1)
    nl=bsdf.inputs['Normal'].links
    s2r=N.new('ShaderNodeShaderToRGB'); L.new(dif.outputs[0],s2r.inputs[0])
    ramp=N.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation='CONSTANT'
    e=ramp.color_ramp.elements; e[0].position=0; e[0].color=SHADOW_COL; e[1].position=SHADOW; e[1].color=(1,1,1,1)
    L.new(s2r.outputs['Color'],ramp.inputs['Fac'])
    mix=N.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs['Factor'].default_value=1
    if src: L.new(src, mix.inputs[6])
    else: mix.inputs[6].default_value=bc.default_value
    L.new(ramp.outputs['Color'], mix.inputs[7])
    em=N.new('ShaderNodeEmission'); L.new(mix.outputs[2], em.inputs['Color'])
    L.new(em.outputs[0], out.inputs['Surface'])
# skirt to reference navy
sk=bpy.data.objects.get('나도리_치마')
if sk:
    bs=next(n for n in sk.data.materials[0].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=(*[c**2.2 for c in (0.20,0.22,0.37)],1)
# flat anime face skin + blush (texture copy)
ob=bpy.data.objects['Mesh_0']; me=ob.data
bn=[l.from_node for l in me.materials[0].node_tree.links if l.to_socket.name=='Base Color'][0]
img=bn.image; W,H=img.size; arr=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
me.calc_loop_triangles(); uvd=me.uv_layers.active.data; V=[v.co.copy() for v in me.vertices]
skin=np.array([1.0,0.83,0.77],dtype=np.float32); blush=np.array([1.0,0.70,0.70],dtype=np.float32)
def cen(lt): return (V[lt.vertices[0]]+V[lt.vertices[1]]+V[lt.vertices[2]])/3
tris=[lt for lt in me.loop_triangles if 1.27<cen(lt).z<1.47 and cen(lt).y<-0.01 and abs(cen(lt).x)<0.09]
for lt in tris:
    PP=[V[i] for i in lt.vertices]; pts=[(uvd[li].uv.x*W,uvd[li].uv.y*H) for li in lt.loops]
    x0=int(min(p[0] for p in pts))-1; x1=int(max(p[0] for p in pts))+2; y0=int(min(p[1] for p in pts))-1; y1=int(max(p[1] for p in pts))+2
    (ax,ay),(bx,by),(cx_,cy_)=pts; den=(by-cy_)*(ax-cx_)+(cx_-bx)*(ay-cy_)
    if abs(den)<1e-9: continue
    for py in range(y0,y1):
        for px_ in range(x0,x1):
            X=px_+0.5; Y=py+0.5
            l1=((by-cy_)*(X-cx_)+(cx_-bx)*(Y-cy_))/den; l2=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/den; l3=1-l1-l2
            if min(l1,l2,l3)<-0.1: continue
            p=PP[0]*l1+PP[1]*l2+PP[2]*l3; yy=py%H; xx=px_%W; c=arr[yy,xx,:3]
            d=np.abs(c-skin).max(); sk_=max(0.0,min(1.0,(0.2-d)/0.06))
            if sk_<=0: continue
            mm=max(0,min(1,(0.038-abs(p.x))/0.006))*max(0,min(1,(1.369-p.z)/0.004))*max(0,min(1,(p.z-1.346)/0.004))
            w=(1-mm)*sk_*max(0,min(1,(1.47-p.z)/0.01))*max(0,min(1,(p.z-1.27)/0.01))
            col=skin.copy()
            bd=math.hypot((abs(p.x)-0.042)/0.016,(p.z-1.372)/0.009)
            if bd<1 and p.y<-0.06: col=col+(blush-col)*0.55*(1-bd*bd)
            arr[yy,xx,:3]=c*(1-w)+col*w
img2=img.copy(); img2.name='툰_피부'; img2.pixels[:]=arr.ravel(); img2.pack(); bn.image=img2
for m in bpy.data.materials: toonify(m)
# outline (inverted hull)
ol=bpy.data.materials.new('외곽선'); ol.use_nodes=True; nt=ol.node_tree
for n in list(nt.nodes):
    if n.type!='OUTPUT_MATERIAL': nt.nodes.remove(n)
em=nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value=(0.06,0.035,0.03,1)
nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
ol.use_backface_culling=True
if hasattr(ol,'use_backface_culling_shadow'): ol.use_backface_culling_shadow=True
for nm in ('Mesh_0','나도리_치마','잉크펜','나도리_속바지'):
    o=bpy.data.objects.get(nm)
    if not o: continue
    n=len(o.data.materials); o.data.materials.append(ol)
    s=o.modifiers.new('외곽선','SOLIDIFY'); s.thickness=OUTLINE*(0.6 if nm=='잉크펜' else 1); s.offset=1
    s.use_flip_normals=True; s.material_offset=n; s.use_rim=False
# light
ld=bpy.data.lights.new('툰_해','SUN'); ld.energy=3.2; ld.angle=math.radians(2)
lo=bpy.data.objects.new('툰_해',ld); sc.collection.objects.link(lo); lo.rotation_euler=(math.radians(50),0,math.radians(-30))
w=bpy.data.worlds.new('툰_세상'); sc.world=w; w.use_nodes=True
bgn=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bgn.inputs[1].default_value=0.0
sc.view_settings.view_transform='Standard'; sc.view_settings.exposure=0
sc.render.film_transparent=True
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-툰.blend", copy=True)
# pose arms for comparison (not saved)
def rot_world(bn, axis, deg):
    b=arm.data.bones[bn]; pb=arm.pose.bones[bn]; pb.rotation_mode='QUATERNION'
    R=Matrix.Rotation(math.radians(deg),3,axis); Rr=b.matrix_local.to_3x3()
    pb.rotation_quaternion=(Rr.inverted()@R@Rr).to_quaternion()
rot_world('mixamorig:LeftArm','Y',22); rot_world('mixamorig:RightArm','Y',-22)
sc.render.resolution_x=562; sc.render.resolution_y=1000
cd=bpy.data.cameras.new('O'); cd.type='ORTHO'; cd.ortho_scale=1.633
co=bpy.data.objects.new('O',cd); sc.collection.objects.link(co); sc.camera=co
def comp(out, refname, name):
    r=bpy.data.images.load(out); W,H=r.size
    B=np.array(r.pixels[:]).reshape(H,W,4); al=B[...,3:4]; B=B*al+(1-al); B[...,3]=1
    if refname:
        ref=bpy.data.images.load(SH+"\\"+refname); ref.scale(W,H)
        A=np.array(ref.pixels[:]).reshape(H,W,4)
        B=np.concatenate([A,np.zeros((H,8,4))+[0.5,0.5,0.5,1],B],axis=1)
    o=bpy.data.images.new("c",B.shape[1],H,alpha=True); o.pixels[:]=B.ravel(); o.filepath_raw=name; o.file_format='PNG'; o.save()
for name,yaw in (('front',0),('side',90),('back',180)):
    a=math.radians(yaw); t=Vector((0,0,0.794))
    co.location=t+Vector((math.sin(a)*5,-math.cos(a)*5,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    out=D+"\\"+P+name+".png"; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
    comp(out, name+".jpg", D+"\\"+P+"비교_"+name+".png")
# face close-up (perspective)
sc.render.resolution_x=600; sc.render.resolution_y=800
cp=bpy.data.cameras.new('F'); cp.lens=50; cf=bpy.data.objects.new('F',cp); sc.collection.objects.link(cf); sc.camera=cf
for name,yaw in (('얼굴정면',0),('얼굴3분의4',35)):
    a=math.radians(yaw); t=Vector((0,-0.03,1.38))
    cf.location=t+Vector((math.sin(a)*0.75,-math.cos(a)*0.75,0.02)); cf.rotation_euler=(t-cf.location).to_track_quat('-Z','Y').to_euler()
    out=D+"\\"+P+name+".png"; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
    comp(out, None, out)
# pose tests
POSES={
 '걷기':[('mixamorig:LeftUpLeg','X',-28),('mixamorig:RightUpLeg','X',18),('mixamorig:RightLeg','X',20),('mixamorig:LeftArm','X',20),('mixamorig:RightArm','X',-20)],
 '달리기':[('mixamorig:LeftUpLeg','X',-50),('mixamorig:LeftLeg','X',60),('mixamorig:RightUpLeg','X',25),('mixamorig:RightLeg','X',70),('mixamorig:LeftArm','X',35),('mixamorig:RightArm','X',-35)],
 '앉기':[('mixamorig:LeftUpLeg','X',-85),('mixamorig:RightUpLeg','X',-85),('mixamorig:LeftLeg','X',85),('mixamorig:RightLeg','X',85),('mixamorig:LeftArm','X',-35),('mixamorig:RightArm','X',-35),('mixamorig:LeftForeArm','X',-30),('mixamorig:RightForeArm','X',-30)],
 '손흔들기':[('mixamorig:RightArm','Y',-140),('mixamorig:RightForeArm','Y',-20)],
}
VIEW={'걷기':90,'달리기':60,'앉기':80,'손흔들기':20}
sc.render.resolution_x=600; sc.render.resolution_y=800
cd2=bpy.data.cameras.new('P'); cd2.type='ORTHO'; cd2.ortho_scale=1.9
cp2=bpy.data.objects.new('P',cd2); sc.collection.objects.link(cp2); sc.camera=cp2
for pname,rots in POSES.items():
    for pb in arm.pose.bones: pb.rotation_mode='QUATERNION'; pb.rotation_quaternion=(1,0,0,0)
    rot_world('mixamorig:LeftArm','Y',22); rot_world('mixamorig:RightArm','Y',-22)
    for bn_,axn,deg in rots:
        b=arm.data.bones[bn_]; pb=arm.pose.bones[bn_]
        R=Matrix.Rotation(math.radians(deg),3,axn); Rr=b.matrix_local.to_3x3()
        pb.rotation_quaternion=(Rr.inverted()@R@Rr).to_quaternion()@pb.rotation_quaternion if False else ((Rr.inverted()@R@Rr).to_quaternion()@pb.rotation_quaternion)
    bpy.context.view_layer.update()
    a=math.radians(VIEW[pname]); t=Vector((0,0,0.80 if pname!='앉기' else 0.70))
    cp2.location=t+Vector((math.sin(a)*5,-math.cos(a)*5,0.0)); cp2.rotation_euler=(t-cp2.location).to_track_quat('-Z','Y').to_euler()
    out=D+"\\"+P+"자세_"+pname+".png"; sc.render.filepath=out; bpy.ops.render.render(write_still=True); comp(out,None,out)
print("DONE")
