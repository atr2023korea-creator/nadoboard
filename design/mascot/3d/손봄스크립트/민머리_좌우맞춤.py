# 민머리 머리 좌우 맞추기: 보는 쪽 왼쪽(-x) 절반을 거울로 오른쪽(+x)에 덮어씌움(점 개수·연결 그대로, 목에서 부드럽게 이음)
import bpy, bmesh, sys, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; SRC = a[0]; OUT = a[1]
EZ = 1.3971; Z1, Z0 = 1.312, 1.285   # Z1 위는 완전히 거울, Z0 아래는 그대로
bpy.ops.wm.open_mainfile(filepath=SRC)
ob = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 1000); me = ob.data
mw = ob.matrix_world; mwi = mw.inverted()
V = np.array([(mw @ v.co)[:] for v in me.vertices])
row = V[np.abs(V[:, 2] - EZ) < 0.0015]; MCX = (row[:, 0].min() + row[:, 0].max()) / 2
print("가운데 x", round(MCX, 5))
# 왼쪽 절반 면(머리 쪽)만 거울로 뒤집어 BVH 만들기
polys = []
for p in me.polygons:
    c = V[list(p.vertices)].mean(0)
    if c[2] > Z0 - 0.03 and c[0] <= MCX + 0.002: polys.append(list(p.vertices))
MV = V.copy(); MV[:, 0] = 2 * MCX - MV[:, 0]
bvh = BVHTree.FromPolygons([Vector(x) for x in MV], polys)
moved = 0; dmax = 0
for i, v in enumerate(me.vertices):
    w = V[i]
    if w[0] <= MCX or w[2] < Z0: continue
    t = min(1.0, (w[2] - Z0) / (Z1 - Z0)); t = t * t * (3 - 2 * t)
    hit = bvh.find_nearest(Vector(w))
    if hit[0] is None: continue
    nw = np.array(hit[0][:]); nw = w + (nw - w) * t
    # 가운데 줄 근처는 정확히 가운데로
    if w[0] - MCX < 0.0015: nw[0] = MCX + (nw[0] - MCX) * ((w[0] - MCX) / 0.0015)
    dmax = max(dmax, float(np.linalg.norm(nw - w))); v.co = mwi @ Vector(nw); moved += 1
print("옮긴 점", moved, "가장 크게 옮긴 거리", round(dmax, 4))
# 거울 면에 붙어 겹친 점들 살짝 펴기(오른쪽 머리만)
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
sel = [bm.verts[i] for i in range(len(V)) if V[i][0] > MCX + 0.004 and V[i][2] > Z1]
bmesh.ops.smooth_vert(bm, verts=sel, factor=0.15, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.to_mesh(me); bm.free(); me.update()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("DONE")
