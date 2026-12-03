import bpy, math
from mathutils import Vector
def setup_scene():
    sc=bpy.context.scene
    sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x=600; sc.render.resolution_y=800; sc.render.resolution_percentage=100
    sc.view_settings.view_transform='Standard'
    w=bpy.data.worlds.new('W'); sc.world=w; w.use_nodes=True
    bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(0.25,0.25,0.25,1); bg.inputs[1].default_value=0.5
    for name,loc,energy,size in [('Key',(-1.5,-2.5,2.5),160,2),('Fill',(2,-2,1.5),50,2),('Rim',(0.5,2.5,2.2),120,1.5)]:
        ld=bpy.data.lights.new(name,'AREA'); ld.energy=energy; ld.size=size; ld.color=(1.0,0.97,0.94)
        lo=bpy.data.objects.new(name,ld); sc.collection.objects.link(lo); lo.location=loc
        d=Vector((0,0,1.0))-lo.location; lo.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    if 'Icosphere' in bpy.data.objects: bpy.data.objects['Icosphere'].hide_render=True
def shoot(path, target, dist, yaw_deg, height, lens=50):
    sc=bpy.context.scene
    cd=bpy.data.cameras.get('Cam') or bpy.data.cameras.new('Cam'); cd.lens=lens
    co=bpy.data.objects.get('Cam') or bpy.data.objects.new('Cam',cd)
    if co.name not in sc.collection.objects: sc.collection.objects.link(co)
    a=math.radians(yaw_deg); t=Vector(target)
    co.location=t+Vector((math.sin(a)*dist,-math.cos(a)*dist,height-t.z))
    co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    sc.camera=co; sc.render.filepath=path; bpy.ops.render.render(write_still=True)
SHOTS=[('정면',(0,0,0.80),3.2,0,0.95,50),('3분의4',(0,0,0.80),3.2,35,0.95,50),
       ('얼굴정면',(0,-0.03,1.38),0.75,0,1.40,50),('얼굴옆',(0,-0.03,1.38),0.75,80,1.40,50),('치마뒤',(0,0,0.82),1.6,160,0.95,50)]
def shoot_all(prefix):
    for n,t,d,y,h,l in SHOTS: shoot(prefix+n+'.png',t,d,y,h,l)
