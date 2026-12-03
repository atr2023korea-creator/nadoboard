# 민머리 모델 손보기 2: 시트 정면·옆 그림을 얼굴·귀·두피에 입히기 → 툰 재질·외곽선 → 팔 내리기 → 저장·렌더
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector, Matrix

D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
O = "C:/Users/pc/Documents/Codex/2026-12-03/new-chat/outputs"
a = sys.argv[sys.argv.index('--') + 1:]; SRC = a[0]; OUT = a[1]; P = a[2]; EARX = float(a[3]) if len(a) > 3 else 0.078; EARN = float(a[4]) if len(a) > 4 else 0.95
EZ = 1.3971; SF, EYF = 2197.0, 389.0; SS, EYS = 1910.0, 424.0
bpy.ops.wm.open_mainfile(filepath=SRC)
ob = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 1000); me = ob.data
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mat0 = me.materials[0]; img = next(l.from_node for l in mat0.node_tree.links if l.to_socket.name == 'Base Color').image
W, H = img.size; tex = np.array(img.pixels[:], np.float32).reshape(H, W, 4)
mw = np.array(ob.matrix_world)
V = np.array([v.co[:] for v in me.vertices]); V = V @ mw[:3, :3].T + mw[:3, 3]
row = V[np.abs(V[:, 2] - EZ) < 0.0015]; MCX = (row[:, 0].min() + row[:, 0].max()) / 2; MCY = (row[:, 1].min() + row[:, 1].max()) / 2
MK = np.load(D + "/bmask.npz"); MF, ML = MK['front'], MK['left']
def rc(mask, y):
    xs = np.where(mask[y])[0]; c = int(np.median(xs)); l = c; r = c
    while mask[y, l - 1]: l -= 1
    while mask[y, r + 1]: r += 1
    return (l + r) / 2
RCF = rc(MF, 389); RCS = rc(ML, 424); print("가운데 모델", round(MCX, 4), round(MCY, 4), "시트", RCF, RCS)
refskin = (0.996, 0.784, 0.725)
# 바탕 질감의 피부색(목·팔·다리)을 시트 피부색으로
S = tex[..., :3]
sk = (S[..., 0] > 0.8) & (S[..., 1] > 0.55) & (S[..., 1] < 0.85) & (S[..., 2] > 0.45) & (S[..., 2] < 0.8) & (S[..., 0] - S[..., 2] > 0.18)
S[sk] = 0.15 * S[sk] + 0.85 * np.array(refskin); tex[..., :3] = S
img.pixels[:] = tex.ravel(); img.update(); img.pack()
def lin(c): return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
imF = bpy.data.images.load(D + "/bclean_front.png"); imS = bpy.data.images.load(D + "/bclean_left.png"); imF.pack(); imS.pack()
FW, FH = imF.size; SWd, SHd = imS.size
# 머리 면 고르기: 정면 / 옆 / 그 밖(피부)
ZH = 1.30
me.update()
mF = len(me.materials); mS = mF + 1; mK = mF + 2
uvl = me.uv_layers.active.data
cnt = [0, 0, 0]
for p in me.polygons:
    c = V[list(p.vertices)].mean(0)
    if c[2] < ZH: continue
    n = np.array(p.normal[:])  # 배율은 같으므로 방향만
    ny, nx, nz = n[1], n[0], n[2]
    fronty = c[1] < MCY + 0.01
    inface = abs(c[0] - MCX) < 0.060 and c[1] < MCY - 0.045 and c[2] < EZ + 0.05
    inear = abs(c[0] - MCX) > EARX and abs(c[2] - (EZ - 0.02)) < 0.042 and -0.012 < c[1] < 0.07
    if inear and abs(nx) < EARN: p.material_index = mF; cnt[0] += 1
    elif inface or (abs(ny) >= abs(nx) * 0.9 and fronty): p.material_index = mF; cnt[0] += 1
    elif abs(nx) > 0.25 and c[1] < MCY + 0.12: p.material_index = mS; cnt[1] += 1
    else: p.material_index = mK; cnt[2] += 1
    for li, vi in zip(p.loop_indices, p.vertices):
        w = V[vi]
        if p.material_index == mF:
            uvl[li].uv = ((RCF + (w[0] - MCX) * SF) / FW, 1 - (EYF + (EZ - w[2]) * SF) / FH)
        elif p.material_index == mS:
            uvl[li].uv = ((RCS + (w[1] - MCY) * SS) / SWd, 1 - (EYS + (EZ - w[2]) * SS) / SHd)
print("머리 면 정면/옆/피부", cnt)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
for p_ in me.polygons: p_.use_smooth = True
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); me.update()
def toon(src_img, name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
    out = nt.nodes.new("ShaderNodeOutputMaterial"); t = nt.nodes.new("ShaderNodeTexImage"); t.image = src_img
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse"); s2r = nt.nodes.new("ShaderNodeShaderToRGB"); L(dif.outputs[0], s2r.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.interpolation = 'CONSTANT'
    rp.color_ramp.elements[0].color = (0.86, 0.83, 0.90, 1); rp.color_ramp.elements[1].position = 0.005; rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    L(s2r.outputs["Color"], rp.inputs["Fac"])
    mx_ = nt.nodes.new("ShaderNodeMix"); mx_.data_type = 'RGBA'; mx_.blend_type = 'MULTIPLY'; mx_.inputs[0].default_value = 1
    L(t.outputs["Color"], mx_.inputs[6]); L(rp.outputs["Color"], mx_.inputs[7])
    em = nt.nodes.new("ShaderNodeEmission"); L(mx_.outputs[2], em.inputs["Color"]); L(em.outputs[0], out.inputs["Surface"])
    return m
me.materials[0] = toon(img, "나도리 몸 툰")
me.materials.append(toon(imF, "나도리 얼굴 정면")); me.materials.append(toon(imS, "나도리 얼굴 옆"))
km = toon(imF, "나도리 두피"); km.node_tree.nodes.remove(next(n for n in km.node_tree.nodes if n.type == 'TEX_IMAGE'))
mixn = next(n for n in km.node_tree.nodes if n.type == 'MIX'); mixn.inputs[6].default_value = (*lin(refskin), 1)
me.materials.append(km)
ol = bpy.data.materials.new("나도리 외곽선"); ol.use_nodes = True; ol.use_backface_culling = True
on = ol.node_tree; on.nodes.clear(); oo = on.nodes.new("ShaderNodeOutputMaterial"); oe = on.nodes.new("ShaderNodeEmission")
om = on.nodes.new("ShaderNodeMix"); om.data_type = 'RGBA'; om.blend_type = 'MULTIPLY'; om.inputs[0].default_value = 1
om.inputs[6].default_value = (0.25, 0.10, 0.08, 1); om.inputs[7].default_value = (1, 1, 1, 1); on.links.new(om.outputs[2], oe.inputs["Color"]); on.links.new(oe.outputs[0], oo.inputs["Surface"])
NM = len(me.materials)
for _ in range(NM): me.materials.append(ol)
sc_ = ob.matrix_world.to_scale()
mod = ob.modifiers.new("외곽선", 'SOLIDIFY'); mod.thickness = 0.0026 / abs(sc_.x); mod.offset = 1; mod.use_flip_normals = True; mod.material_offset = NM; mod.use_rim = False
sc = bpy.context.scene
sun = bpy.data.lights.new("해", 'SUN'); sun.energy = 3; so = bpy.data.objects.new("해", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(40), 0, math.radians(15))
w_ = bpy.data.worlds.new('w'); sc.world = w_; w_.color = (1, 1, 1)
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = eng; break
    except Exception: pass
sc.view_settings.view_transform = 'Standard'
if arm.animation_data: arm.animation_data.action = None
for pb_ in arm.pose.bones: pb_.matrix_basis.identity()
bpy.context.view_layer.update(); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
AW = arm.matrix_world.inverted().to_3x3()
def aim(bn, tw, child):
    pb = arm.pose.bones[bn]; bpy.context.view_layer.update()
    d = (arm.pose.bones[child].head - pb.head).normalized(); t = (AW @ Vector(tw)).normalized(); ax = d.cross(t)
    if ax.length < 1e-6: return
    R = Matrix.Rotation(d.angle(t), 4, ax.normalized()); h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix; bpy.context.view_layer.update()
for sd, sx in (("Left", 1), ("Right", -1)):
    aim(sd + "Arm", (0.17 * sx, 0.06, -1), sd + "ForeArm"); aim(sd + "ForeArm", (0.10 * sx, -0.45, -1), sd + "Hand")
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
co = sc.camera; cd = co.data; cd.type = 'ORTHO'; Ht = 1.55
def shot(yaw, name, tz, scale, rx_, ry_):
    cd.ortho_scale = scale; sc.render.resolution_x = rx_; sc.render.resolution_y = ry_
    t = Vector((0, 0, tz)); a_ = math.radians(yaw)
    co.location = t + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "/" + name; bpy.ops.render.render(write_still=True)
for yaw in (0, 90, 180, 270): shot(yaw, P + "_%03d.png" % yaw, Ht / 2, Ht * 1.08, 500, 900)
for yaw in (0, 30, 90, 270): shot(yaw, P + "_face_%03d.png" % yaw, EZ + 0.01, 0.30, 600, 600)
print("DONE")
