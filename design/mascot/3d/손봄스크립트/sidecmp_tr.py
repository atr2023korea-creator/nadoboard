import bpy, math, sys, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
SH=r"C:\project-app\project-nado\design\mascot\sheet"
P=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-트렐리스.blend")
sc=bpy.context.scene; sc.render.resolution_x=471; sc.render.resolution_y=628
cd=bpy.data.cameras.new('S'); cd.type='ORTHO'; cd.ortho_scale=0.30
co=bpy.data.objects.new('S',cd); sc.collection.objects.link(co); sc.camera=co
def shot(yaw,name):
    a=math.radians(yaw); t=Vector((0,-0.01,1.40))
    co.location=t+Vector((math.sin(a)*3,-math.cos(a)*3,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=name; bpy.ops.render.render(write_still=True)
    r=bpy.data.images.load(name); B=np.array(r.pixels[:]).reshape(628,471,4); al=B[...,3:4]; B=B*al+(1-al); B[...,3]=1; return B
def refcrop(fn):
    ref=bpy.data.images.load(SH+"\\"+fn); W,H=ref.size; A=np.array(ref.pixels[:]).reshape(H,W,4)
    # rows are bottom-up in Blender; head centre z=1.40 -> display y 331.6 -> orig 440 from top
    cy=H-440; cx=862 if fn=='side.jpg' else 960
    return A[cy-314:cy+314, cx-235:cx+236]
out=[]
for yaw,fn in ((90,'side.jpg'),(0,'front.jpg')):
    B=shot(yaw,D+"\\"+P+"_tmp.png"); A=refcrop(fn)
    out.append(np.concatenate([A,np.zeros((628,6,4))+[0.5,0.5,0.5,1],B],axis=1))
C=np.concatenate([out[0],np.ones((10,out[0].shape[1],4)),out[1]],axis=0)
o=bpy.data.images.new("c",C.shape[1],C.shape[0],alpha=True); o.pixels[:]=C.ravel(); o.filepath_raw=D+"\\"+P+"_코비교.png"; o.file_format='PNG'; o.save()
print("DONE")
