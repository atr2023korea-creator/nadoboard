# 다듬은 나도리로 자세 견본 찍기 (tools/ref-sort/taxonomy.js 의 pose 키)
import bpy, math, sys
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; SRC, P = a[0], a[1]
D = "C:/project-app/project-nado/design/mascot/3d/다듬기1204/렌더"
bpy.ops.wm.open_mainfile(filepath=SRC)
arm = bpy.data.objects["Armature"]; bones = [b.name for b in arm.pose.bones]; print("BONES", bones)
AW = arm.matrix_world.inverted().to_3x3()
def B(n): return next(b for b in bones if b.endswith(n))
def reset():
    for pb in arm.pose.bones: pb.matrix_basis.identity()
    bpy.context.view_layer.update()
def aim(bn, tw, child):
    pb = arm.pose.bones[B(bn)]; bpy.context.view_layer.update()
    d = (arm.pose.bones[B(child)].head - pb.head).normalized(); t = (AW @ Vector(tw)).normalized(); ax = d.cross(t)
    if ax.length < 1e-6: return
    R = Matrix.Rotation(d.angle(t), 4, ax.normalized()); h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix; bpy.context.view_layer.update()
def rot(bn, axis, deg):   # 월드 축 기준 회전
    pb = arm.pose.bones[B(bn)]; h = pb.head.copy(); R = Matrix.Rotation(math.radians(deg), 4, (AW @ Vector(axis)).normalized())
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix; bpy.context.view_layer.update()
def move(bn, dw):
    pb = arm.pose.bones[B(bn)]; pb.matrix = Matrix.Translation(AW @ Vector(dw)) @ pb.matrix; bpy.context.view_layer.update()
def arms_down():
    for sd, sx in (("Left", 1), ("Right", -1)):
        aim(sd + "Arm", (0.10 * sx, 0.04, -1), sd + "ForeArm"); aim(sd + "ForeArm", (0.05 * sx, -0.30, -1), sd + "Hand")
L_, R_ = ("Left", 1), ("Right", -1)
def armscross():
    for s, x in (L_, R_): aim(s + "Arm", (0.16 * x, -0.42, -1), s + "ForeArm"); aim(s + "ForeArm", (-0.75 * x, -0.45, 0.22 if x > 0 else 0.14), s + "Hand")
def handhip():
    for s, x in (L_, R_): aim(s + "Arm", (0.85 * x, 0.15, -0.9), s + "ForeArm"); aim(s + "ForeArm", (-0.55 * x, -0.15, -0.75), s + "Hand")
def wave():
    aim("LeftArm", (0.10, 0.04, -1), "LeftForeArm"); aim("LeftForeArm", (0.05, -0.3, -1), "LeftHand")
    aim("RightArm", (-0.9, -0.15, 0.45), "RightForeArm"); aim("RightForeArm", (-0.15, -0.2, 1), "RightHand")
def walk():
    aim("LeftUpLeg", (0.03, -0.38, -1), "LeftLeg"); aim("LeftLeg", (0.03, -0.05, -1), "LeftFoot")
    aim("RightUpLeg", (-0.03, 0.30, -1), "RightLeg"); aim("RightLeg", (-0.03, 0.55, -1), "RightFoot")
    aim("LeftArm", (0.15, 0.35, -1), "LeftForeArm"); aim("LeftForeArm", (0.1, 0.1, -1), "LeftHand")
    aim("RightArm", (-0.15, -0.35, -1), "RightForeArm"); aim("RightForeArm", (-0.1, -0.7, -1), "RightHand")
def run():
    move("Hips", (0, 0, -0.05)); rot("Spine02", (1, 0, 0), 12)
    aim("LeftUpLeg", (0.03, -0.9, -0.6), "LeftLeg"); aim("LeftLeg", (0.03, 0.3, -1), "LeftFoot")
    aim("RightUpLeg", (-0.03, 0.55, -1), "RightLeg"); aim("RightLeg", (-0.03, 1.0, -0.35), "RightFoot")
    aim("LeftArm", (0.2, 0.6, -0.8), "LeftForeArm"); aim("LeftForeArm", (0.05, -0.8, 0.3), "LeftHand")
    aim("RightArm", (-0.2, -0.7, -0.6), "RightForeArm"); aim("RightForeArm", (-0.05, -0.6, 0.8), "RightHand")
def sit():
    move("Hips", (0, 0.10, -0.42))
    for s, x in (L_, R_): aim(s + "UpLeg", (0.08 * x, -1, -0.05), s + "Leg"); aim(s + "Leg", (0.04 * x, -0.1, -1), s + "Foot")
    for s, x in (L_, R_): aim(s + "Arm", (0.15 * x, -0.25, -1), s + "ForeArm"); aim(s + "ForeArm", (0.05 * x, -1, -0.35), s + "Hand")
def crouch():
    move("Hips", (0, 0.08, -0.48)); rot("Spine02", (1, 0, 0), 18); rot("Spine01", (1, 0, 0), 10)
    for s_, x in (L_, R_): aim(s_ + "UpLeg", (0.16 * x, -1, 0.25), s_ + "Leg"); aim(s_ + "Leg", (0.03 * x, 0.30, -1), s_ + "Foot")
    for s_, x in (L_, R_): aim(s_ + "Arm", (0.12 * x, -0.55, -1), s_ + "ForeArm"); aim(s_ + "ForeArm", (-0.25 * x, -1, -0.15), s_ + "Hand")
def lookback():
    arms_down(); rot("Spine02", (0, 0, 1), -15); rot("Spine01", (0, 0, 1), -20); rot("neck", (0, 0, 1), -30); rot("Head", (0, 0, 1), -30)
def tilt():
    arms_down(); rot("Head", (0, 1, 0), 14)
POSES = [("stand", arms_down, 30), ("walk", walk, 30), ("run", run, 60), ("armscross", armscross, 30), ("handhip", handhip, 20),
         ("wave", wave, 25), ("sit", sit, 50), ("crouch", crouch, 60), ("lookback", lookback, 200), ("tilt", tilt, 15)]
sc = bpy.context.scene; co = sc.camera; cd = co.data; cd.type = 'ORTHO'; sc.render.film_transparent = True
chair = None
def shot(yaw, name, Ht=1.55, tz=None):
    cd.ortho_scale = Ht * 1.10; sc.render.resolution_x = 600; sc.render.resolution_y = 900
    t = Vector((0, 0, tz if tz is not None else Ht / 2)); a_ = math.radians(yaw)
    co.location = t + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0.0)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "/" + name; bpy.ops.render.render(write_still=True)
for k, f, yaw in POSES:
    reset(); f()
    if k == "sit":
        hp = arm.matrix_world @ arm.pose.bones[B("Hips")].head; top_ = hp.z - 0.06
        bpy.ops.mesh.primitive_cube_add(size=1, location=(hp.x, hp.y - 0.06, top_ / 2)); chair = bpy.context.active_object; chair.scale = (0.44, 0.40, top_); print("의자 높이", round(top_, 3), "엉덩이", tuple(round(v, 3) for v in hp))
        m = bpy.data.materials.new("의자"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (0.75, 0.72, 0.68, 1); o_ = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0], o_.inputs[0]); chair.data.materials.append(m)
    shot(yaw, "%s_pose_%s.png" % (P, k))
    if chair: bpy.data.objects.remove(chair, do_unlink=True); chair = None
print("DONE")
