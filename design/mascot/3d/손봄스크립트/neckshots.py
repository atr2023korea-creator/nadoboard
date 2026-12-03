import bpy, sys
D=r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\3d"
sys.path.insert(0,D); import common
G=sys.argv[sys.argv.index('--')+1]; P=sys.argv[sys.argv.index('--')+2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=D+"\\"+G)
common.setup_scene()
for n,t,d,y,h in [('목정면',(0,-0.02,1.29),0.38,0,1.30),('목3분의4',(0,-0.02,1.29),0.38,35,1.30),('목옆',(0,-0.02,1.29),0.38,75,1.30),('얼굴정면',(0,-0.03,1.38),0.75,0,1.40)]:
    common.shoot(D+"\\"+P+n+".png",t,d,y,h)
