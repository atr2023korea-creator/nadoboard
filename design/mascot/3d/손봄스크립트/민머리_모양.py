# 민머리 모델 모양 손보기(가볍게): 원본 모양 유지, 펜만 지우고 턱만 V자로 부드럽게
import bpy, bmesh, math, sys, numpy as np
from mathutils import Vector
D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
M = "C:/Users/pc/Documents/Codex/2026-12-03/new-chat/outputs/meshy민머리"
a = sys.argv[sys.argv.index('--') + 1:]; OUT = a[0]; JAW = float(a[1])
EZ = 1.3971; SF, EYF = 2197.0, 389.0
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=M + "/리깅.glb")
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
ob = next(o for o in bpy.data.objects if o.type == 'MESH'); me = ob.data
mat0 = me.materials[0]; img = next(l.from_node for l in mat0.node_tree.links if l.to_socket.name == 'Base Color').image
W, H = img.size; tex = np.array(img.pixels[:], np.float32).reshape(H, W, 4)[..., :3]
mw = ob.matrix_world; mwi = mw.inverted()
V = np.array([(mw @ v.co)[:] for v in me.vertices])
# 1) 펜 면 찾기: 면 질감이 검고, 머리 옆(-x)·귀 높이 위
bm = bmesh.new(); bm.from_mesh(me)
nv0 = len(bm.verts); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00002 / mw.to_scale().x)
print("이음매 점 합침", nv0, "->", len(bm.verts))
bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); uvb = bm.loops.layers.uv.active
V = np.array([(mw @ v.co)[:] for v in bm.verts])
pen = []
for f in bm.faces:
    c = np.mean([V[v.index] for v in f.verts], axis=0)
    if c[2] < EZ - 0.07 or abs(c[0]) < 0.05: continue
    cols = [tex[min(int(l[uvb].uv.y * H), H - 1), min(int(l[uvb].uv.x * W), W - 1)] for l in f.loops]
    if np.mean(cols) < 0.33: pen.append(f)
# 펜과 붙은 검은 조각까지 넓히기
penset = set(pen)
for _ in range(4):
    add = set()
    for f in penset:
        for e in f.edges:
            for g in e.link_faces:
                if g in penset: continue
                cols = [tex[min(int(l[uvb].uv.y * H), H - 1), min(int(l[uvb].uv.x * W), W - 1)] for l in g.loops]
                if np.mean(cols) < 0.55: add.add(g)
    penset |= add
print("펜 면", len(penset))
bmesh.ops.delete(bm, geom=list(penset), context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
# 떨어져 남은 작은 조각 지우기
bm.faces.ensure_lookup_table(); seen = set(); small = []
for f in bm.faces:
    if f in seen: continue
    comp = []; st = [f]; seen.add(f)
    while st:
        g = st.pop(); comp.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h not in seen: seen.add(h); st.append(h)
    if len(comp) < 300: small += comp
print("작은 조각 면", len(small)); bmesh.ops.delete(bm, geom=small, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
be = [e for e in bm.edges if e.is_boundary and (mw @ e.verts[0].co).z > EZ - 0.09]
r = bmesh.ops.holes_fill(bm, edges=be, sides=40); print("구멍 가장자리", len(be), "메운 면", len(r['faces']))
# 메운 곳 매끄럽게
fv = list({v for f in r['faces'] for v in f.verts})
if fv: bmesh.ops.smooth_vert(bm, verts=fv, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(me); bm.free(); me.update()
V = np.array([(mw @ v.co)[:] for v in me.vertices])
# 2) V자 턱(정면 턱선 폭을 시트에 맞춤, 부드러운 가중치)
if JAW > 0:
    JR = np.array([542, 548, 554, 560, 566, 572, 578, 584, 590, 596]); JWd = np.array([91, 82, 72, 63, 52, 41, 30, 17, 4, 0]) / SF
    JZ = EZ - (JR - EYF) / SF
    nk = V[(V[:, 2] > 1.265) & (V[:, 2] < 1.285) & (np.abs(V[:, 0]) < 0.02)]
    neck_front = float(np.percentile(nk[:, 1], 3))
    row = V[np.abs(V[:, 2] - EZ) < 0.0015]; MCX = (row[:, 0].min() + row[:, 0].max()) / 2
    jaw = (V[:, 1] < neck_front - 0.002) & (V[:, 2] < JZ.max() + 0.012) & (V[:, 2] > JZ.min() - 0.012)
    zs = np.arange(JZ.min() - 0.006, JZ.max() + 0.012, 0.002); ks = []
    for z in zs:
        m = jaw & (np.abs(V[:, 2] - z) < 0.0015)
        hm = np.percentile(np.abs(V[m, 0] - MCX), 98) if m.sum() > 5 else np.nan
        ht = np.interp(z, JZ[::-1], JWd[::-1], left=0, right=JWd[0] + (z - JZ.max()) * 0.8) + 0.005
        ks.append(np.clip(ht / hm, 0.6, 1.0) if np.isfinite(hm) else 1.0)
    ks = np.array(ks); ks = np.convolve(np.pad(ks, 3, mode='edge'), np.ones(7) / 7, 'valid')
    print("목 앞 y", round(neck_front, 4), "턱 배율", np.round(ks, 2))
    kz = np.interp(V[:, 2], zs, ks, left=1, right=1)
    wy = np.clip((neck_front - 0.002 - V[:, 1]) / 0.035, 0, 1); wy = wy * wy * (3 - 2 * wy)
    w = np.where(jaw, wy, 0) * JAW
    V[:, 0] = V[:, 0] + ((MCX + (V[:, 0] - MCX) * kz) - V[:, 0]) * w
    for i, v in enumerate(me.vertices):
        if w[i] > 0: v.co = mwi @ Vector(V[i])
    me.update()
sc = bpy.context.scene; cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'FLAT'; sh.color_type = 'TEXTURE'; sc.view_settings.view_transform = 'Standard'
img.pack()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("DONE")
