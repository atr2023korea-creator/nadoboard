# 겹쳐 보기: 레퍼런스 실루엣(빨강)과 3D 실루엣(파랑), 겹침(회색)을 눈·턱 높이로 맞춰 수치로 비교
import bpy, math, sys, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
P=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-툰.blend")
sc=bpy.context.scene; sc.render.use_freestyle=False; RW,RH=471,628; sc.render.resolution_x=RW; sc.render.resolution_y=RH
cd=bpy.data.cameras.new('S'); cd.type='ORTHO'; cd.ortho_scale=0.30
co=bpy.data.objects.new('S',cd); sc.collection.objects.link(co); sc.camera=co
t=Vector((0,-0.01,1.40)); co.location=t+Vector((3,0,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=D+"\ov_tmp.png"; bpy.ops.render.render(write_still=True)
r=bpy.data.images.load(D+"\ov_tmp.png"); B=np.array(r.pixels[:]).reshape(RH,RW,4)[::-1]; m3=B[...,3]>0.5
pm=0.30/RH; z2row=lambda z:(RH/2)-(z-1.40)/pm
e3,c3=z2row(1.414),z2row(1.322)
ref=bpy.data.images.load(r"C:\project-app\project-nado\design\mascot\sheet\side.jpg"); W,H=ref.size
A=np.array(ref.pixels[:],dtype=np.float32).reshape(H,W,4)[::-1,:,:3]; mr=A.mean(2)<0.93
eR,cR=378,646; s=(cR-eR)/(c3-e3)
# 머리 뒤쪽 끝(눈 높이)으로 가로 맞춤
# 입 높이 얼굴 앞선으로 가로 맞춤
m3r=int(z2row(1.355)); bx3=np.nonzero(m3[m3r])[0].min(); mRr=int(eR+(m3r-e3)*s); bxR=np.nonzero(mr[mRr,500:1300])[0].min()+500
yy,xx=np.mgrid[0:RH,0:RW]; ry=np.clip((eR+(yy-e3)*s).astype(int),0,H-1); rx=np.clip((bxR+(xx-bx3)*s).astype(int),0,W-1)
mR=mr[ry,rx]
O=np.ones((RH,RW,3)); O[mR&~m3]=[0.9,0.2,0.2]; O[m3&~mR]=[0.2,0.4,0.95]; O[mR&m3]=[0.75,0.75,0.75]
# 레퍼런스 선(어두운 선)을 검게 겹침
lineR=A[ry,rx].mean(2)<0.35; O[lineR]=[0,0,0]
head=yy<z2row(1.29)
print("HEAD ref-only",int((mR&~m3&head).sum()),"3D-only",int((m3&~mR&head).sum()))
print("ref-only px",int((mR&~m3).sum()),"3D-only px",int((m3&~mR).sum()),"both",int((mR&m3).sum()))
out=np.concatenate([O,np.ones((RH,RW,1))],2)[::-1]
o=bpy.data.images.new("o",RW,RH,alpha=True); o.pixels[:]=out.ravel(); o.filepath_raw=D+"\\"+P+"_겹침.png"; o.file_format='PNG'; o.save(); print("DONE")
