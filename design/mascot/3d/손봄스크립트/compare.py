import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix, Quaternion
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
sys.path.insert(0,D); import common
SH=r"C:\project-app\project-nado\design\mascot\sheet"
G=sys.argv[sys.argv.index('--')+1]; P=sys.argv[sys.argv.index('--')+2]
ARMDEG=float(sys.argv[sys.argv.index('--')+3]) if len(sys.argv)>sys.argv.index('--')+3 else 40
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=D+"\\"+G)
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
def rot_world(bn, axis, deg):
    b=arm.data.bones[bn]; pb=arm.pose.bones[bn]; pb.rotation_mode='QUATERNION'
    R=Matrix.Rotation(math.radians(deg),3,axis); Rr=b.matrix_local.to_3x3()
    pb.rotation_quaternion=(Rr.inverted()@R@Rr).to_quaternion()
for side,sg in (('Left',1),('Right',-1)):
    b=arm.data.bones['mixamorig:%sArm'%side]; v=b.tail_local-b.head_local
    a=math.degrees(math.atan2(-v.z, abs(v.x)))
    rot_world('mixamorig:%sArm'%side,'Y', sg*ARMDEG)
    print("ARM",side,round(a,1))
common.setup_scene()
sc=bpy.context.scene; sc.render.resolution_x=562; sc.render.resolution_y=1000
sc.render.film_transparent=True; sc.view_settings.exposure=-0.25
cd=bpy.data.cameras.new('O'); cd.type='ORTHO'; cd.ortho_scale=1.633
co=bpy.data.objects.new('O',cd); sc.collection.objects.link(co); sc.camera=co
for name,yaw in (('front',0),('side',90),('back',180)):
    a=math.radians(yaw); t=Vector((0,0,0.794))
    co.location=t+Vector((math.sin(a)*5,-math.cos(a)*5,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    out=D+"\\"+P+name+".png"; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
    r=bpy.data.images.load(out); ref=bpy.data.images.load(SH+"\\"+name+".jpg"); ref.scale(562,1000)
    A=np.array(ref.pixels[:]).reshape(1000,562,4); B=np.array(r.pixels[:]).reshape(1000,562,4); al=B[...,3:4]; B=B*al+(1-al); B[...,3]=1
    C=np.concatenate([A,np.zeros((1000,8,4))+[0.5,0.5,0.5,1],B],axis=1)
    o=bpy.data.images.new("c",C.shape[1],1000,alpha=True); o.pixels[:]=C.ravel(); o.filepath_raw=D+"\\"+P+"비교_"+name+".png"; o.file_format='PNG'; o.save()
