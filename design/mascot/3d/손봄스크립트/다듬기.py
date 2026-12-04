# 나도리 머리카락-툰 → 잉크펜(오른쪽 관자놀이, 펜촉 위) + 머리 윤기 띠 + 셔츠 흰색 정리 → 저장·렌더
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT, P = a[0], a[1], a[2]
D = "C:/project-app/project-nado/design/mascot/3d/다듬기1204/렌더"
EZ = 1.3971
bpy.ops.wm.open_mainfile(filepath=SRC)
arm = bpy.data.objects["Armature"]; body = bpy.data.objects["char1"]; hair = bpy.data.objects["나도리 머리카락"]
ol = bpy.data.materials["나도리 외곽선"]
def lin(c): return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
def toonmat(name, col, shade=(0.70, 0.66, 0.78), attr=None, hl=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
    out = nt.nodes.new("ShaderNodeOutputMaterial"); dif = nt.nodes.new("ShaderNodeBsdfDiffuse"); s2r = nt.nodes.new("ShaderNodeShaderToRGB"); L(dif.outputs[0], s2r.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.interpolation = 'CONSTANT'
    rp.color_ramp.elements[0].color = (*shade, 1); rp.color_ramp.elements[1].position = 0.005; rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    L(s2r.outputs["Color"], rp.inputs["Fac"])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    if attr:
        at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = attr
        m2 = nt.nodes.new("ShaderNodeMix"); m2.data_type = 'RGBA'; m2.inputs[6].default_value = (*lin(col), 1); m2.inputs[7].default_value = (*lin(hl), 1)
        L(at.outputs["Fac"], m2.inputs[0]); L(m2.outputs[2], mx.inputs[6])
    else: mx.inputs[6].default_value = (*lin(col), 1)
    L(rp.outputs["Color"], mx.inputs[7]); em = nt.nodes.new("ShaderNodeEmission"); L(mx.outputs[2], em.inputs["Color"]); L(em.outputs[0], out.inputs["Surface"])
    return m
# ---------- 1. 머리 윤기 띠 (애니식 하이라이트: 정수리 아래 띠, 끝이 뾰족한 짧은 줄) ----------
hm = hair.data; hw = np.array(hair.matrix_world)
# 잘린 머리카락 가장자리(계단 모양)를 가장자리 선을 따라 매끈하게
SMI = int(a[5]) if len(a) > 5 else 12
bmh = bmesh.new(); bmh.from_mesh(hm)
bv = [v for v in bmh.verts if v.is_boundary]
for _ in range(SMI):
    newp = {}
    for v in bv:
        nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
        if len(nb) == 2: newp[v] = v.co * 0.5 + (nb[0].co + nb[1].co) * 0.25
    for v, c in newp.items(): v.co = c
bmh.to_mesh(hm); bmh.free(); hm.update(); print("가장자리 매끈 꼭짓점", len(bv))
HV = np.array([v.co[:] for v in hm.vertices]) @ hw[:3, :3].T + hw[:3, 3]
HN = np.array([v.normal[:] for v in hm.vertices]) @ hw[:3, :3].T; HN /= np.linalg.norm(HN, axis=1, keepdims=True) + 1e-9
cx, cy = (HV[:, 0].min() + HV[:, 0].max()) / 2, (HV[:, 1].min() + HV[:, 1].max()) / 2
# 앞머리: 일자 끝을 뾰족한 가닥 끝으로(가닥 끝을 아래로 당김)
BANGW = float(a[3]) if len(a) > 3 else 0.018
fr = (np.abs(HV[:, 0] - cx) < 0.066) & (HV[:, 1] < cy - 0.045) & (HV[:, 2] < EZ + 0.06)
bins = np.round((HV[:, 0] - cx) / 0.004).astype(int); edge = {}
for i in np.where(fr)[0]: edge[bins[i]] = min(edge.get(bins[i], 9), HV[i, 2])
ez_ = np.array([edge.get(bb, 9) for bb in bins])
xx = (HV[:, 0] - cx); ph = (xx / 0.021 + 0.30) % 1.0
tri = np.clip(1 - np.abs(ph - 0.5) * 2, 0, 1) ** 1.6
dd = HV[:, 2] - ez_
fall = np.clip(1 - dd / 0.035, 0, 1) ** 1.5
side = 1 + 0.0 * np.clip((np.abs(xx) - 0.035) / 0.04, 0, 1)    # 눈 옆 가닥은 더 길게
dz = np.where(fr, -BANGW * tri * fall * side, 0)
HV[:, 2] += dz
inv = np.linalg.inv(hw)
for i in np.where(dz != 0)[0]: hm.vertices[i].co = Vector((inv[:3, :3] @ HV[i] + inv[:3, 3]).tolist())
hm.update(); print("앞머리 가닥 당긴 꼭짓점", int((dz != 0).sum()))
# 윤기 띠: 셰이더에서 픽셀 단위로(머리 중심 빈 물체 좌표 기준)
emp = bpy.data.objects.new("머리 윤기 기준", None); bpy.context.scene.collection.objects.link(emp)
emp.location = (cx, cy, EZ); bpy.context.view_layer.update()
mwe = emp.matrix_world.copy(); emp.parent = hair; emp.matrix_world = mwe
def lin2(c): return lin(c)
m = bpy.data.materials.new("나도리 머리카락 툰2"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
def N(t, **k):
    n = nt.nodes.new(t)
    for kk, vv in k.items(): setattr(n, kk, vv)
    return n
def M(op, x, y=None, z=None):
    n = N("ShaderNodeMath", operation=op)
    for i, v in enumerate((x, y, z)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: L(v, n.inputs[i])
    return n.outputs[0]
tc = N("ShaderNodeTexCoord", object=emp); sp = N("ShaderNodeSeparateXYZ"); L(tc.outputs["Object"], sp.inputs[0])
X, Y, Z = sp.outputs[0], sp.outputs[1], sp.outputs[2]
th_ = M('ARCTAN2', X, M('MULTIPLY', Y, -1)); ab = M('ABSOLUTE', th_)
zc_ = M('MULTIPLY_ADD', ab, -0.014 / math.pi, 0.080)
K = 38.0
u = M('MULTIPLY', th_, K / (2 * math.pi)); ii = M('FLOOR', u); ff = M('SUBTRACT', M('FRACT', u), 0.5)
rr = M('FRACT', M('MULTIPLY', M('SINE', M('MULTIPLY', ii, 12.9898)), 43758.5453))
ln = M('MULTIPLY_ADD', rr, 0.014, 0.009)                  # 줄 길이 반 0.6~1.8cm
zo = M('MULTIPLY', M('SUBTRACT', rr, 0.5), 0.010)
tt = M('DIVIDE', M('SUBTRACT', M('SUBTRACT', Z, zc_), zo), ln)
at_ = M('ABSOLUTE', tt)
wd = M('MULTIPLY', M('POWER', M('MAXIMUM', M('SUBTRACT', 1, at_), 0), 0.9), M('MULTIPLY_ADD', rr, 0.10, 0.12))
m1 = M('MULTIPLY', M('LESS_THAN', M('ABSOLUTE', ff), wd), M('GREATER_THAN', rr, 0.30))
gm = N("ShaderNodeNewGeometry"); sn = N("ShaderNodeSeparateXYZ"); L(gm.outputs["Normal"], sn.inputs[0])
rad = M('ADD', M('MULTIPLY', sn.outputs[0], X), M('MULTIPLY', sn.outputs[1], Y))
m2 = M('GREATER_THAN', rad, 0); m3 = M('LESS_THAN', sn.outputs[2], 0.75)
mask = M('MULTIPLY', M('MULTIPLY', m1, m2), m3)
out = N("ShaderNodeOutputMaterial"); dif = N("ShaderNodeBsdfDiffuse"); s2r = N("ShaderNodeShaderToRGB"); L(dif.outputs[0], s2r.inputs[0])
rp = N("ShaderNodeValToRGB"); rp.color_ramp.interpolation = 'CONSTANT'
rp.color_ramp.elements[0].color = (0.66, 0.55, 0.70, 1); rp.color_ramp.elements[1].position = 0.005; rp.color_ramp.elements[1].color = (1, 1, 1, 1)
L(s2r.outputs["Color"], rp.inputs["Fac"])
c2 = N("ShaderNodeMix", data_type='RGBA'); c2.inputs[6].default_value = (*lin((0.66, 0.33, 0.22)), 1); c2.inputs[7].default_value = (*lin((0.92, 0.60, 0.48)), 1); L(mask, c2.inputs[0])
mx = N("ShaderNodeMix", data_type='RGBA', blend_type='MULTIPLY'); mx.inputs[0].default_value = 1; L(c2.outputs[2], mx.inputs[6]); L(rp.outputs["Color"], mx.inputs[7])
em = N("ShaderNodeEmission"); L(mx.outputs[2], em.inputs["Color"]); L(em.outputs[0], out.inputs["Surface"])
hm.materials[0] = m
# ---------- 2. 잉크펜 ----------
hb = "Head" if "Head" in arm.data.bones else next(b.name for b in arm.data.bones if b.name.lower().endswith("head"))
def side_x(z, s=-1):
    sel = HV[np.abs(HV[:, 2] - z) < 0.004]
    return sel[:, 0].min() if s < 0 else sel[:, 0].max()
PZ0 = EZ - 0.015                     # 펜 아래(귀 위 뒤) 높이
x0 = side_x(PZ0) - 0.002
PX = float(a[4]) if len(a) > 4 else 0.024
basept = Vector((x0 + PX, 0.022, PZ0 + 0.002))
dirv = Vector((-math.sin(math.radians(20)), math.sin(math.radians(30)), 1)).normalized()   # 바깥·뒤로 기울고 펜촉 위
LEN, R = 0.115, 0.0052
pcoll = []
def cyl(name, r1, r2, l, start, mat, verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=l, end_fill_type='NGON')
    o = bpy.context.active_object; o.name = name
    q = Vector((0, 0, 1)).rotation_difference(dirv)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q
    o.location = start + dirv * (l / 2)
    o.data.materials.append(mat); o.data.materials.append(ol)
    for p in o.data.polygons: p.use_smooth = True
    md = o.modifiers.new("외곽선", 'SOLIDIFY'); md.thickness = 0.0009; md.offset = 1; md.use_flip_normals = True; md.material_offset = 1; md.use_rim = False
    pcoll.append(o); return o
mblack = toonmat("잉크펜 몸통", (0.06, 0.06, 0.08), (0.6, 0.6, 0.7))
mmetal = toonmat("잉크펜 쇠", (0.62, 0.62, 0.66), (0.55, 0.55, 0.62))
s = basept
cyl("잉크펜 몸통", R * 0.75, R, LEN * 0.70, s, mblack); s = s + dirv * LEN * 0.70
cyl("잉크펜 쇠고리", R * 1.05, R * 1.05, LEN * 0.06, s, mmetal); s = s + dirv * LEN * 0.06
cyl("잉크펜 손잡이", R * 0.95, R * 0.8, LEN * 0.10, s, mblack); s = s + dirv * LEN * 0.10
cyl("잉크펜 펜촉", R * 0.75, 0.0003, LEN * 0.16, s, mmetal, 12)
bpy.ops.object.select_all(action='DESELECT')
for o in pcoll: o.select_set(True)
bpy.context.view_layer.objects.active = pcoll[0]; bpy.ops.object.join(); pen = bpy.context.active_object; pen.name = "잉크펜"
mwk = pen.matrix_world.copy(); pen.parent = arm; pen.parent_type = 'BONE'; pen.parent_bone = hb
bpy.context.view_layer.update(); pen.matrix_world = mwk
print("펜 시작", tuple(round(x, 4) for x in basept), "머리 옆 x", round(x0, 4))
# ---------- 3. 셔츠 흰색 정리(분홍 기 빼기) ----------
bm_ = body.data.materials[0]
img = next(n.image for n in bm_.node_tree.nodes if n.type == 'TEX_IMAGE')
W, H = img.size; T = np.array(img.pixels[:], np.float32).reshape(H, W, 4)
C = T[..., :3]; mn = C.min(2); mxv = C.max(2)
wh = (mn > 0.72) & (mxv - mn < 0.20) & (C[..., 0] - C[..., 2] < 0.12)   # 흰 옷(피부 제외)
C[wh] = np.array([0.97, 0.97, 1.0]) * (0.6 + 0.4 * C[wh].mean(1, keepdims=True))
T[..., :3] = C; img.pixels[:] = T.ravel(); img.update(); img.pack()
print("흰 옷 텍셀", int(wh.sum()))
sm_ = bpy.data.materials["나도리 얼굴 옆"]; si = next(n.image for n in sm_.node_tree.nodes if n.type == 'TEX_IMAGE')
sw, sh = si.size; S2 = np.array(si.pixels[:], np.float32).reshape(sh, sw, 4); C2 = S2[..., :3]
rows = (sh - 1 - np.arange(sh))[:, None]          # 그림 위에서부터 행 번호
r_, g_, b_ = C2[..., 0], C2[..., 1], C2[..., 2]
hairpx = (r_ > 0.40) & (r_ - g_ > 0.20) & (g_ > 0.42 * r_) & (b_ < 0.80 * g_) & (C2.mean(2) < 0.62) & (rows > 367)
C2[hairpx] = lin((0.996, 0.784, 0.725)) if False else (0.996, 0.784, 0.725)
S2[..., :3] = C2; si.pixels[:] = S2.ravel(); si.update(); si.pack(); print("옆얼굴 머리색 얼룩 텍셀", int(hairpx.sum()))
# 귀: 정면 그림이 옆으로 늘어나 얼룩진 귀를 피부 단색으로
skm = toonmat("나도리 귀 피부", (0.996, 0.784, 0.725), (0.86, 0.72, 0.80))
bme = body.data; bme.materials.append(skm); kE = len(bme.materials) - 1
for _ in range(4): bme.materials.append(ol)
# 외곽선 재질 칸 맞추기: Solidify material_offset 뒤에 외곽선 하나 더
sol = next(m for m in body.modifiers if m.type == 'SOLIDIFY')
bw_ = np.array(body.matrix_world); BV = np.array([v.co[:] for v in bme.vertices]) @ bw_[:3, :3].T + bw_[:3, 3]
row = BV[np.abs(BV[:, 2] - EZ) < 0.0015]; MCX = (row[:, 0].min() + row[:, 0].max()) / 2
nE = 0
for p_ in bme.polygons:
    if p_.material_index not in (1, 2): continue
    c = BV[list(p_.vertices)].mean(0)
    if abs(c[0] - MCX) > 0.074 and abs(c[2] - (EZ - 0.02)) < 0.046 and -0.02 < c[1] < 0.075: p_.material_index = kE; nE += 1
print("귀 면", nE, "재질 수", len(bme.materials), "외곽선 오프셋", sol.material_offset)
# 소매 끝: 질감 속 너덜거리는 흰/피부 경계를 3D 위치 기준 곧은 선으로 다시 칠함 + 얇은 소매선
def fillpoly(TXa, pts, colr):
    P_ = np.array(pts); x0_, y0_ = np.floor(P_.min(0)).astype(int); x1_, y1_ = np.ceil(P_.max(0)).astype(int)
    x0_ = max(x0_ - 1, 0); y0_ = max(y0_ - 1, 0); x1_ = min(x1_ + 1, TXa.shape[1] - 1); y1_ = min(y1_ + 1, TXa.shape[0] - 1)
    gx, gy = np.meshgrid(np.arange(x0_, x1_ + 1) + 0.5, np.arange(y0_, y1_ + 1) + 0.5)
    inside = np.zeros(gx.shape, bool)
    for k in range(1, len(P_) - 1):
        a_, b_, c_ = P_[0], P_[k], P_[k + 1]
        def ed(p0, p1): return (p1[0] - p0[0]) * (gy - p0[1]) - (p1[1] - p0[1]) * (gx - p0[0])
        e1, e2, e3 = ed(a_, b_), ed(b_, c_), ed(c_, a_)
        inside |= ((e1 >= -1) & (e2 >= -1) & (e3 >= -1)) | ((e1 <= 1) & (e2 <= 1) & (e3 <= 1))
    sub = TXa[y0_:y1_ + 1, x0_:x1_ + 1, :3]; sub[inside] = colr
bme = body.data; uvd = bme.uv_layers.active.data
img2 = next(n.image for n in bme.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
TW, TH = img2.size; TX = np.array(img2.pixels[:], np.float32).reshape(TH, TW, 4)
bw_ = np.array(body.matrix_world); BV = np.array([v.co[:] for v in bme.vertices]) @ bw_[:3, :3].T + bw_[:3, 3]
SKIN = np.array([0.996, 0.784, 0.725]); WHITE = np.array([0.97, 0.97, 1.0]); LINE = np.array([0.55, 0.45, 0.50])
def texat(uv): return TX[min(int(uv[1] * TH), TH - 1), min(int(uv[0] * TW), TW - 1), :3]
nfix = 0
bmb = bmesh.new(); bmb.from_mesh(bme)
bvb = [v for v in bmb.verts if v.is_boundary]
for _ in range(15):
    newp = {}
    for v in bvb:
        nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
        if len(nb) == 2: newp[v] = v.co * 0.5 + (nb[0].co + nb[1].co) * 0.25
    for v, c in newp.items(): v.co = c
bmb.to_mesh(bme); bmb.free(); bme.update(); print("몸 가장자리 매끈 꼭짓점", len(bvb))
img2.pixels[:] = TX.ravel(); img2.update(); img2.pack(); print("소매 면 다시 칠함", nfix)
# 외곽선 색을 시트 선처럼 더 진하게
on_ = ol.node_tree; mxo = next(n for n in on_.nodes if n.type == 'MIX'); mxo.inputs[6].default_value = (0.06, 0.035, 0.035, 1)
# 팔을 몸 쪽으로(시트처럼 손이 치마 옆에 닿게)
AX = float(a[6]) if len(a) > 6 else 0.10; FX = float(a[7]) if len(a) > 7 else 0.05
for pb_ in arm.pose.bones:
    if "Arm" in pb_.name or "Hand" in pb_.name or "Shoulder" in pb_.name: pb_.matrix_basis.identity()
bpy.context.view_layer.update(); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
AW = arm.matrix_world.inverted().to_3x3()
def aim(bn, tw, child):
    pb = arm.pose.bones[bn]; bpy.context.view_layer.update()
    d = (arm.pose.bones[child].head - pb.head).normalized(); t = (AW @ Vector(tw)).normalized(); ax = d.cross(t)
    if ax.length < 1e-6: return
    Rm = Matrix.Rotation(d.angle(t), 4, ax.normalized()); h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ Rm @ Matrix.Translation(-h) @ pb.matrix; bpy.context.view_layer.update()
for sd, sx in (("Left", 1), ("Right", -1)):
    aim(sd + "Arm", (AX * sx, 0.04, -1), sd + "ForeArm"); aim(sd + "ForeArm", (FX * sx, -0.30, -1), sd + "Hand")
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
# ---------- 렌더 ----------
sc = bpy.context.scene; co = sc.camera; cd = co.data; cd.type = 'ORTHO'
sc.world.color = (0.25, 0.25, 0.25)
def shot(yaw, name, tz, scale, rx_, ry_):
    cd.ortho_scale = scale; sc.render.resolution_x = rx_; sc.render.resolution_y = ry_
    tt = Vector((0, 0, tz)); a_ = math.radians(yaw)
    co.location = tt + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (tt - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "/" + name; bpy.ops.render.render(write_still=True)
for yaw in (0, 90, 180, 270): shot(yaw, P + "_face_%03d.png" % yaw, EZ + 0.02, 0.36, 600, 600)
sc.render.film_transparent = True
for yaw in (0, 270, 180): shot(yaw, P + "_full_%03d.png" % yaw, 1.55 / 2, 1.62, 600, 1100)
sc.render.film_transparent = False
print("DONE")
