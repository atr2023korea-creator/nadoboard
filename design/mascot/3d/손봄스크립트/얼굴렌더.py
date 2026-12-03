import bpy, math, sys
from mathutils import Vector
D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
F = sys.argv[sys.argv.index('--') + 1]; P = sys.argv[sys.argv.index('--') + 2]
bpy.ops.wm.open_mainfile(filepath=F)
sc = bpy.context.scene; co = sc.camera; cd = co.data
ch = bpy.data.objects['char1']; Ht = max((ch.matrix_world @ Vector(c)).z for c in ch.bound_box)
def shot(yaw, name, tz, scale, rx, ry):
    cd.ortho_scale = scale; sc.render.resolution_x = rx; sc.render.resolution_y = ry
    t = Vector((0, 0, tz)); a_ = math.radians(yaw)
    co.location = t + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "\\" + name; bpy.ops.render.render(write_still=True)
shot(0, P + "_f0.png", 0.895 * Ht, Ht * 0.17, 1000, 1000)
shot(0, P + "_full0.png", Ht / 2, Ht * 1.05, 600, 1000)
print("DONE"); sys.stdout.flush()
