import bpy, sys, math, numpy as np
from mathutils import Vector
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
SC=float(sys.argv[sys.argv.index('--')+1])
bpy.ops.wm.open_mainfile(filepath=D+r"\나도리-촬영_고침8.blend")
C=Vector((0.0,0.0,1.40))
def s(t): t=max(0.0,min(1.0,t)); return t*t*(3-2*t)
def wgt(p):
    wz=s((p.z-1.275)/0.035)
    ff=s((-0.03-p.y)/0.02)*s((0.068-abs(p.x))/0.02)*s((p.z-1.30)/0.02)*s((1.455-p.z)/0.02)
    rn=math.hypot(p.x,p.y+0.005); fn=s((0.058-rn)/0.012)*s((1.345-p.z)/0.025)
    fe=max(s((0.032-(p-Vector((sx*0.075,0.0,1.385))).length)/0.02) for sx in (1,-1))
    return wz*(1-max(ff,fn,fe))
def move(p):
    d=p-C; t=Vector((C.x+d.x*(1-(1-SC)*0.5), C.y+d.y*SC, C.z+d.z*SC))
    return p+(t-p)*wgt(p)
ob=bpy.data.objects['Mesh_0']
for v in ob.data.vertices: v.co=move(v.co)
pen=bpy.data.objects.get('잉크펜')
if pen:
    mw=pen.matrix_world; mi=mw.inverted()
    for v in pen.data.vertices: v.co=mi@move(mw@v.co)
bpy.ops.wm.save_as_mainfile(filepath=D+r"\나도리-촬영_고침9.blend", copy=True)
print("DONE")
