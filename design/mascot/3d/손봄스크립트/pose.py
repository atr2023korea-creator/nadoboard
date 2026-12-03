import bpy, math, sys
from mathutils import Vector, Matrix
D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
bpy.ops.wm.open_mainfile(filepath=r"C:\Users\pc\Documents\Codex\2026-12-03\new-chat\outputs\나도리-메시웃음-툰.blend")
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
print("BONES", [b.name for b in arm.pose.bones]); sys.stdout.flush()
AW = arm.matrix_world.inverted().to_3x3()
def reset():
    for pb in arm.pose.bones: pb.matrix_basis.identity()
    bpy.context.view_layer.update()
def aim(bn, tw, child):
    pb = arm.pose.bones[bn]; bpy.context.view_layer.update()
    d = (arm.pose.bones[child].head - pb.head).normalized(); t = (AW @ Vector(tw)).normalized()
    ax = d.cross(t)
    if ax.length < 1e-6: return
    R = Matrix.Rotation(d.angle(t), 4, ax.normalized()); h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()
def arms_down():
    for sd, sx in (("Left", 1), ("Right", -1)):
        aim(sd + "Arm", (0.17 * sx, 0.06, -1), sd + "ForeArm"); aim(sd + "ForeArm", (0.10 * sx, -0.45, -1), sd + "Hand")
L, R_ = ("Left", 1), ("Right", -1)
POSES = {
 "stand": lambda: arms_down(),
 "armscross": lambda: [ (aim(s + "Arm", (0.30 * x, -0.25, -1), s + "ForeArm"), aim(s + "ForeArm", (-1.0 * x, -0.35, 0.12), s + "Hand")) for s, x in (L, R_)],
 "handhip": lambda: [ (aim(s + "Arm", (0.85 * x, 0.15, -0.9), s + "ForeArm"), aim(s + "ForeArm", (-0.55 * x, -0.15, -0.75), s + "Hand")) for s, x in (L, R_)],
 "gesture": lambda: (aim("LeftArm", (0.17, 0.06, -1), "LeftForeArm"), aim("LeftForeArm", (0.1, -0.45, -1), "LeftHand"), aim("RightArm", (-0.9, -0.15, 0.45), "RightForeArm"), aim("RightForeArm", (-0.15, -0.2, 1), "RightHand")),
 "reach": lambda: (aim("LeftArm", (0.17, 0.06, -1), "LeftForeArm"), aim("LeftForeArm", (0.1, -0.45, -1), "LeftHand"), aim("RightArm", (-0.15, -1, 0.05), "RightForeArm"), aim("RightForeArm", (-0.1, -1, 0.1), "RightHand")),
 "walk": lambda: (aim("LeftUpLeg", (0.03, -0.38, -1), "LeftLeg"), aim("LeftLeg", (0.03, -0.05, -1), "LeftFoot"), aim("RightUpLeg", (-0.03, 0.30, -1), "RightLeg"), aim("RightLeg", (-0.03, 0.55, -1), "RightFoot"),
                  aim("LeftArm", (0.15, 0.35, -1), "LeftForeArm"), aim("LeftForeArm", (0.1, 0.1, -1), "LeftHand"), aim("RightArm", (-0.15, -0.35, -1), "RightForeArm"), aim("RightForeArm", (-0.1, -0.7, -1), "RightHand")),
}
sc = bpy.context.scene; co = sc.camera; cd = co.data
ch = next(o for o in bpy.data.objects if o.name == 'char1'); Ht = max((ch.matrix_world @ Vector(c)).z for c in ch.bound_box)
def shot(yaw, name):
    cd.ortho_scale = Ht * 1.08; sc.render.resolution_x = 600; sc.render.resolution_y = 900
    t = Vector((0, 0, Ht / 2)); a_ = math.radians(yaw)
    co.location = t + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "\\" + name; bpy.ops.render.render(write_still=True)
for k, f in POSES.items():
    reset(); f(); shot(30, "pose_%s.png" % k)
print("DONE"); sys.stdout.flush()
