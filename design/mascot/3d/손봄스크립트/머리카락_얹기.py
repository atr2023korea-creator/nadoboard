# 민머리 툰 모델에 머리카락 얹기: 예전 Meshy 웃음 모델에서 머리카락 면만 떼어 → 얼굴로 맞춰(닮음 변환 ICP) → 두피 밖으로 밀기 → 툰 재질·외곽선 → 머리 뼈에 붙임
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC = a[0]; OUT = a[1]; P = a[2]
HAIRCOL = (0.70, 0.36, 0.24); GAP = 0.003; BROWD = float(a[3]); EARY = float(a[4]); EART = float(a[5])
D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
GLB = "C:/Users/pc/Documents/Codex/2026-12-03/new-chat/outputs/meshy웃음/나도리웃음_리깅.glb"
EZ = 1.3971
bpy.ops.wm.open_mainfile(filepath=SRC)
bald = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 1000)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
olmat = bpy.data.materials["나도리 외곽선"]
dg = bpy.context.evaluated_depsgraph_get()
# 민머리 바탕 면(외곽선 빼고) BVH
bm0 = bmesh.new(); bm0.from_mesh(bald.data); bm0.transform(bald.matrix_world); bm0.normal_update()
bvhB = BVHTree.FromBMesh(bm0)
VB = np.array([v.co[:] for v in bm0.verts])
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GLB)
new = [o for o in bpy.data.objects if o not in before]
sm = next(o for o in new if o.type == 'MESH' and len(o.data.vertices) > 1000)
me = sm.data
mat0 = me.materials[0]; img = next(l.from_node for l in mat0.node_tree.links if l.to_socket.name == 'Base Color').image
W, H = img.size; tex = np.array(img.pixels[:], np.float32).reshape(H, W, 4)[..., :3]
bm = bmesh.new(); bm.from_mesh(me); bm.transform(sm.matrix_world)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00002)
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); uvb = bm.loops.layers.uv.active
V = np.array([v.co[:] for v in bm.verts]); top = V[:, 2].max(); print("웃음 모델 꼭대기", round(top, 4), "민머리", round(VB[:, 2].max(), 4))
hair, skin = [], []
for f in bm.faces:
    c = np.mean([V[v.index] for v in f.verts], 0)
    if c[2] < top - 0.36: continue
    col = np.mean([tex[min(int(l[uvb].uv.y * H), H - 1), min(int(l[uvb].uv.x * W), W - 1)] for l in f.loops], 0)
    r, g, b = col; lum = col.mean()
    if 0.30 < r < 0.80 and r - g > 0.13 and g - b > -0.02 and lum < 0.55 and lum > 0.16: hair.append(f)
    elif r > 0.85 and 0.6 < g < 0.85 and 0.5 < b < 0.8 and c[2] > top - 0.30: skin.append(f)
print("머리카락 면", len(hair), "피부 면", len(skin))
# 맞추기: 얼굴·목 피부 점을 민머리 표면에 (닮음 변환 ICP)
S = np.array(sorted({v.index for f in skin for v in f.verts})); P0 = V[S]
s = (VB[:, 2].max() - 1.25) / (top - (top - 0.30)) if False else 1.0
t = np.array([0, 0, VB[:, 2].max() - top]); R = np.eye(3)
for it in range(40):
    Q = P0 @ R.T * s + t
    T = np.array([bvhB.find_nearest(Vector(q))[0][:] for q in Q])
    mp, mq = Q.mean(0), T.mean(0); A = (T - mq).T @ (Q - mp)
    U, sg, Vt = np.linalg.svd(A); dR = U @ Vt
    if np.linalg.det(dR) < 0: U[:, -1] *= -1; dR = U @ Vt
    ds = sg.sum() / ((Q - mp) ** 2).sum()
    dt = mq - ds * (dR @ mp)
    R = dR @ R; s = s * ds; t = ds * (dR @ t) + dt
    Q2 = P0 @ R.T * s + t
    err = np.sqrt(np.mean(np.sum((Q2 - np.array([bvhB.find_nearest(Vector(q))[0][:] for q in Q2])) ** 2, 1)))
    if it % 10 == 9: print("맞춤", it, "배율", round(s, 4), "오차 mm", round(err * 1000, 2))
# 머리카락만 남긴 새 물체
keep = set(hair)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
# 작은 조각 지우기
bm.faces.ensure_lookup_table(); seen = set(); small = []
for f in bm.faces:
    if f in seen: continue
    comp = []; st = [f]; seen.add(f)
    while st:
        g = st.pop(); comp.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h not in seen: seen.add(h); st.append(h)
    if len(comp) < 40: small += comp
bmesh.ops.delete(bm, geom=small, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
for v in bm.verts:
    q = np.array(v.co[:]) @ R.T * s + t
    loc, nrm, idx, dist = bvhB.find_nearest(Vector(q))
    n = np.array(nrm[:]); d = float(np.dot(q - np.array(loc[:]), n))
    if d < GAP: q = q + n * (GAP - d)
    v.co = Vector(q)
# 시트처럼: 앞머리는 눈썹 위까지, 옆머리는 귀 뒤로(귀 앞·귀 위 덮는 면 지움), 두피에서 멀리 튄 조각 지움
MCX = -0.00175; BROW = EZ + BROWD
bvhB2 = bvhB
cut = []
for f in bm.faces:
    c = np.mean([v.co[:] for v in f.verts], 0)
    far = bvhB2.find_nearest(Vector(c))[3]
    ax = abs(c[0] - MCX)
    bz = BROW - 0.020 * (ax / 0.074) ** 2 + 0.004 * math.sin(ax * 260)
    if ax < 0.074 and c[1] < -0.03 and c[2] < bz: cut.append(f)
    elif ax > 0.068 and -0.025 < c[1] < EARY and EZ - 0.08 < c[2] < EZ + EART: cut.append(f)
    elif c[1] > 0.128 and abs(c[2] - (EZ - 0.013)) < 0.012: cut.append(f)
    elif far > 0.055 and c[2] > EZ - 0.06: cut.append(f)
bmesh.ops.delete(bm, geom=cut, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
bm.faces.ensure_lookup_table(); seen = set(); small = []
for f in bm.faces:
    if f in seen: continue
    comp = []; st = [f]; seen.add(f)
    while st:
        g = st.pop(); comp.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h not in seen: seen.add(h); st.append(h)
    if len(comp) < 60: small += comp
bmesh.ops.delete(bm, geom=small, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
print("지운 면", len(cut), len(small), "머리카락 남은 면", len(bm.faces))
hm = bpy.data.meshes.new("나도리 머리카락"); bm.to_mesh(hm); bm.free(); bm0.free()
ho = bpy.data.objects.new("나도리 머리카락", hm); bpy.context.scene.collection.objects.link(ho)
for o in new: bpy.data.objects.remove(o, do_unlink=True)
for p in hm.polygons: p.use_smooth = True
# 툰 재질(단색)
def lin(c): return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
m = bpy.data.materials.new("나도리 머리카락 툰"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
out = nt.nodes.new("ShaderNodeOutputMaterial"); dif = nt.nodes.new("ShaderNodeBsdfDiffuse"); s2r = nt.nodes.new("ShaderNodeShaderToRGB"); L(dif.outputs[0], s2r.inputs[0])
rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.interpolation = 'CONSTANT'
rp.color_ramp.elements[0].color = (0.70, 0.62, 0.72, 1); rp.color_ramp.elements[1].position = 0.005; rp.color_ramp.elements[1].color = (1, 1, 1, 1)
L(s2r.outputs["Color"], rp.inputs["Fac"])
mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[6].default_value = (*lin(HAIRCOL), 1)
L(rp.outputs["Color"], mx.inputs[7]); em = nt.nodes.new("ShaderNodeEmission"); L(mx.outputs[2], em.inputs["Color"]); L(em.outputs[0], out.inputs["Surface"])
hm.materials.append(m); hm.materials.append(olmat)
mod = ho.modifiers.new("외곽선", 'SOLIDIFY'); mod.thickness = 0.0016; mod.offset = 1; mod.use_flip_normals = True; mod.material_offset = 1; mod.use_rim = False
bm2 = bmesh.new(); bm2.from_mesh(hm); bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:]); bm2.to_mesh(hm); bm2.free()
# 머리 뼈에 붙이기
hb = next(b.name for b in arm.data.bones if b.name.lower() in ('head', 'mixamorig:head'))
mwk = ho.matrix_world.copy(); ho.parent = arm; ho.parent_type = 'BONE'; ho.parent_bone = hb
bpy.context.view_layer.update(); ho.matrix_world = mwk
# 머리카락 틈으로 보이는 두피는 머리카락 색으로
km = bpy.data.materials.get("나도리 두피")
if km:
    mixn = next(n for n in km.node_tree.nodes if n.type == 'MIX'); mixn.inputs[6].default_value = (*lin(HAIRCOL), 1)
    bmats = [mm.name for mm in bald.data.materials]; kI = bmats.index("나도리 두피"); sI = bmats.index("나도리 얼굴 옆")
    bw = np.array(bald.matrix_world); BV = np.array([v.co[:] for v in bald.data.vertices]) @ bw[:3, :3].T + bw[:3, 3]
    nch = 0
    for p in bald.data.polygons:
        if p.material_index != sI: continue
        c = BV[list(p.vertices)].mean(0)
        if c[2] > EZ - 0.03 and c[1] > 0.05: p.material_index = kI; nch += 1
    print("뒤 두피로 바꾼 면", nch)
bpy.ops.wm.save_as_mainfile(filepath=OUT)
sc = bpy.context.scene; co = sc.camera; cd = co.data; cd.type = 'ORTHO'
def shot(yaw, name, tz, scale, rx_, ry_):
    cd.ortho_scale = scale; sc.render.resolution_x = rx_; sc.render.resolution_y = ry_
    tt = Vector((0, 0, tz)); a_ = math.radians(yaw)
    co.location = tt + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (tt - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "/" + name; bpy.ops.render.render(write_still=True)
for yaw in (0, 30, 90, 180): shot(yaw, P + "_face_%03d.png" % yaw, EZ + 0.02, 0.36, 600, 600)
shot(0, P + "_body_000.png", 0.8, 1.7, 500, 900)
print("DONE")
