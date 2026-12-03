import bpy, math, numpy as np
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=r"C:\project-app\trellis\나도리_trellis_s1.obj", forward_axis='NEGATIVE_Y', up_axis='Z')
ob=bpy.context.selected_objects[0]; V=np.array([v.co[:] for v in ob.data.vertices]); print("BBOX",V.min(0).round(3),V.max(0).round(3))
s=1.55/(V[:,2].max()-V[:,2].min()); ob.scale=(s,s,s); ob.location=(0,0,-V[:,2].min()*s)
for p in ob.data.polygons: p.use_smooth=True
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x=400; sc.render.resolution_y=800; sc.render.film_transparent=True
ld=bpy.data.lights.new('L','SUN'); ld.energy=3; lo=bpy.data.objects.new('L',ld); sc.collection.objects.link(lo); lo.rotation_euler=(math.radians(50),0,math.radians(-30))
w=bpy.data.worlds.new('W'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.6
cd=bpy.data.cameras.new('C'); cd.type='ORTHO'; cd.ortho_scale=1.7; co=bpy.data.objects.new('C',cd); sc.collection.objects.link(co); sc.camera=co
imgs=[]
for i,yaw in enumerate((0,90,180,270)):
    a=math.radians(yaw); t=Vector((0,0,0.80)); co.location=t+Vector((math.sin(a)*5,-math.cos(a)*5,0)); co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    f=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d\tr_v%d.png"%i; sc.render.filepath=f; bpy.ops.render.render(write_still=True)
    r=bpy.data.images.load(f); B=np.array(r.pixels[:]).reshape(800,400,4); al=B[...,3:4]; B=B*al+(1-al); B[...,3]=1; imgs.append(B)
C=np.concatenate(imgs,1); o=bpy.data.images.new('o',1600,800); o.pixels[:]=C.ravel(); o.filepath_raw=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d\tr_views.png"; o.file_format='PNG'; o.save()
bpy.ops.wm.save_as_mainfile(filepath=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d\tr_raw.blend")
