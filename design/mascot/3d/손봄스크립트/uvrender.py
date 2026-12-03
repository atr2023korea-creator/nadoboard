# 사용: -- 블렌드출력접두 yaw cx cz scale  -> 접두_col.png, 접두_uv.exr (Mesh_0 UV를 화면에)
import bpy, sys, math
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; P=a[0]; yaw=float(a[1]); cz=float(a[2]); sc_=float(a[3]); cx=float(a[4]) if len(a)>4 else 0
sc=bpy.context.scene; sc.render.resolution_x=sc.render.resolution_y=1024; sc.render.resolution_percentage=100
sc.frame_set(1)
cd=bpy.data.cameras.new('UVC'); cd.type='ORTHO'; cd.ortho_scale=sc_
co=bpy.data.objects.new('UVC',cd); sc.collection.objects.link(co); sc.camera=co
t=Vector((cx,0,cz)); r=math.radians(yaw)
co.location=t+Vector((math.sin(r)*3,-math.cos(r)*3,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
sc.render.film_transparent=True
sc.render.image_settings.file_format='PNG'; sc.render.filepath=P+"_col.png"; bpy.ops.render.render(write_still=True)
# UV pass
ob=bpy.data.objects['Mesh_0']
m=bpy.data.materials.new('UVM'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links
for n in list(N): N.remove(n)
o=N.new('ShaderNodeOutputMaterial'); e=N.new('ShaderNodeEmission'); u=N.new('ShaderNodeUVMap'); L.new(u.outputs[0],e.inputs[0]); L.new(e.outputs[0],o.inputs[0])
blk=bpy.data.materials.new('BLK'); blk.use_nodes=True; bn=blk.node_tree.nodes
for n in list(bn): bn.remove(n)
bo=bn.new('ShaderNodeOutputMaterial'); be=bn.new('ShaderNodeEmission'); be.inputs[0].default_value=(0,0,0,1); blk.node_tree.links.new(be.outputs[0],bo.inputs[0])
for x in bpy.data.objects:
    for md in getattr(x,"modifiers",[]):
        if md.type=="SOLIDIFY": md.show_render=False
    if x.type!='MESH': continue
    for s in x.material_slots:
        s.material = (m if (x==ob and s.material and s.material.name=='Material_0.001') else blk)
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='32'
sc.render.filepath=P+"_uv.exr"; bpy.ops.render.render(write_still=True)
import os; os._exit(0)
