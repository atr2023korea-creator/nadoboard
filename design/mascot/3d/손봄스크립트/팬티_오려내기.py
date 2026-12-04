# 나도리 애니 몸 위에 흰 삼각팬티를 오려 낸다 (블렌더 안에서 실행: MCP 또는 텍스트 편집기 ▶)
# - 대리 몸('나도리_몸_옷기준')을 잘게(Subsurf 3) 나눈 표면에서, 팬티 모양 함수 F>0 인 곳만 남긴다.
# - 면 단위로 지우지 않고 F=0 곡선을 따라 삼각형을 정확히 잘라서 가장자리가 계단·찌꺼기 없이 매끈하다.
# - 가랑이는 몸의 홈을 건너가게 펴고, 몸 안에 들어간 점은 자기 법선 방향 레이로 밖으로 민다.
# - 이미 '흰삼각팬티_나도리'가 있으면 메시만 바꾸고 모디파이어(몸 따라 움직이기 등)를 다시 묶는다.
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PROXY = "나도리_몸_옷기준"
NAME = "흰삼각팬티_나도리"
CX, CY = 1.6, 0.02            # 몸 가운데 x, 앞뒤 나누는 y
TOP, BOTTOM = 0.878, 0.740    # 허리선 높이, 가랑이 아래 끝
# 다리 구멍 = 몸의 접힘선(코너)을 따라간다. 가운데에서 떨어진 거리(dx)별 가장자리 높이.
# 앞: 골반-다리 사이 사타구니 접힘선(가랑이 → 엉덩뼈 쪽으로 비스듬히 올라감), 곡률로 찾은 값
FRONT = ([0.0, 0.009, 0.013, 0.026, 0.040, 0.059, 0.075, 0.30], [BOTTOM, BOTTOM, 0.779, 0.797, 0.824, 0.856, 0.860, 0.860])
# 뒤: 엉덩이 아래 접힘선(볼기 주름)을 따라 엉덩이를 다 덮고, 바깥쪽 끝에서 옆구리로 올라감
BACK = ([0.0, 0.010, 0.020, 0.030, 0.042, 0.050, 0.090, 0.105, 0.128, 0.30], [BOTTOM, BOTTOM, 0.766, 0.763, 0.750, 0.747, 0.747, 0.765, 0.860, 0.860])
GAP = 0.0012                  # 가랑이에서 몸 위로 띄울 거리

def F(P):
    z = P[..., 2]; dx = np.abs(P[..., 0] - CX); t = np.clip((P[..., 1] - (CY - 0.03)) / 0.06, 0, 1)
    edge = np.interp(dx, *FRONT) * (1 - t) + np.interp(dx, *BACK) * t
    return np.minimum(np.minimum(z - edge, TOP - z), z - BOTTOM)

def sm(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

px = bpy.data.objects[PROXY]
sub = px.modifiers.get("매끈하게"); lv = sub.levels if sub else None
if sub: sub.levels = 3
# 오려 낼 때만: 몸 가랑이 홈을 잠깐 메운 표면에서 자른다(홈 때문에 팬티에 틈·주름이 생김). 끝나면 지움.
W0 = np.array(px.matrix_world); B = np.array([v.co[:] for v in px.data.vertices]) @ W0[:3, :3].T + W0[:3, 3]
wg = (1 - sm(B[:, 2], 0.80, 0.84)) * sm(B[:, 2], 0.70, 0.74) * (1 - sm(np.abs(B[:, 0] - CX), 0.03, 0.065))
gtmp = px.vertex_groups.new(name="_가랑이메움")
for i in np.where(wg > 0.01)[0]: gtmp.add([int(i)], float(wg[i]), 'REPLACE')
smt = px.modifiers.new("_가랑이메움", 'SMOOTH'); smt.vertex_group = gtmp.name; smt.factor = 1.0; smt.iterations = 60
# 몸 가운데 세로 이음매(엉덩이 골)가 꿰매져 있지 않아 Subsurf에서 벌어진다 → 잠깐 붙여서 자른다(틈·검은 줄 방지)
wld = px.modifiers.new("_가운데붙임", 'WELD'); wld.merge_threshold = 0.0005
with bpy.context.temp_override(object=px):
    bpy.ops.object.modifier_move_to_index(modifier=wld.name, index=0)
    bpy.ops.object.modifier_move_to_index(modifier=smt.name, index=2)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get(); e = px.evaluated_get(dg); me = e.to_mesh()
V = np.array([(e.matrix_world @ v.co)[:] for v in me.vertices]); me.calc_loop_triangles()
T = np.array([t.vertices[:] for t in me.loop_triangles]); e.to_mesh_clear()
px.modifiers.remove(smt); px.modifiers.remove(wld); px.vertex_groups.remove(gtmp)
if sub: sub.levels = lv
f = F(V)

# 1) F=0 곡선을 따라 삼각형 자르기
newv, key, faces = [], {}, []
def vo(i):
    k = ('v', i)
    if k not in key: key[k] = len(newv); newv.append(V[i])
    return key[k]
def ve(a, b):
    k = ('e', min(a, b), max(a, b))
    if k not in key:
        lo, hi = (V[a], V[b]) if f[a] > 0 else (V[b], V[a])
        for _ in range(14):
            m = (lo + hi) / 2
            if F(m[None])[0] > 0: lo = m
            else: hi = m
        key[k] = len(newv); newv.append((lo + hi) / 2)
    return key[k]
for tri in T:
    fi = f[tri]
    if (fi <= 0).all(): continue
    if (fi > 0).all(): faces.append([vo(i) for i in tri]); continue
    poly = []
    for j in range(3):
        a, b = tri[j], tri[(j + 1) % 3]
        if f[a] > 0: poly.append(vo(a))
        if (f[a] > 0) != (f[b] > 0): poly.append(ve(a, b))
    if len(poly) >= 3: faces.append(poly)
bm = bmesh.new(); bv = [bm.verts.new(p) for p in newv]
for fc in faces:
    try: bm.faces.new([bv[i] for i in fc])
    except ValueError: pass
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
seen, comps = set(), []
for fa in bm.faces:          # 가장 큰 덩어리만
    if fa in seen: continue
    st, c = [fa], []; seen.add(fa)
    while st:
        g = st.pop(); c.append(g)
        for ed in g.edges:
            for h in ed.link_faces:
                if h not in seen: seen.add(h); st.append(h)
    comps.append(c)
comps.sort(key=len, reverse=True)
bmesh.ops.delete(bm, geom=[x for c in comps[1:] for x in c], context='FACES')
bnd = None

o = bpy.data.objects.get(NAME)
m = bpy.data.meshes.new("흰삼각팬티"); bm.to_mesh(m); bm.free()
if o:
    for mt in o.data.materials: m.materials.append(mt)
    o.data = m
else:
    o = bpy.data.objects.new(NAME, m); px.users_collection[0].objects.link(o)
for p in m.polygons: p.use_smooth = True

# 2) 가랑이 펴기(가장자리 고정) → 몸 안 점 밖으로
P = np.array([v.co[:] for v in m.vertices])
E = np.array([ed.vertices[:] for ed in m.edges]); nb = [[] for _ in P]
for a, b in E: nb[a].append(b); nb[b].append(a)
bm = bmesh.new(); bm.from_mesh(m); bnd = np.array([v.is_boundary for v in bm.verts]); bm.free()
wz = (1 - sm(P[:, 2], 0.785, 0.81)) * (1 - sm(np.abs(P[:, 0] - CX), 0.035, 0.06))
act = np.where((wz > 0.01) & (~bnd))[0]
for _ in range(80):
    Q = P.copy()
    for i in act: Q[i] = P[i] * (1 - 0.5 * wz[i]) + P[nb[i]].mean(0) * 0.5 * wz[i]
    P = Q
m.vertices.foreach_set("co", P.ravel()); m.update()
dg = bpy.context.evaluated_depsgraph_get(); bvh = BVHTree.FromObject(px, dg)
Pi = px.matrix_world.inverted(); Pw = px.matrix_world
moved = 0
for _ in range(2):
    Q = np.array([v.co[:] for v in m.vertices])
    for v in m.vertices:
        if wz[v.index] < 0.01: continue
        p = Pi @ v.co; d = (Pi.to_3x3() @ v.normal).normalized()
        hit, n, _, _ = bvh.ray_cast(p + d * 0.0001, d, 0.05)
        if hit is not None and n.dot(d) > 0:       # 몸 안에서 바깥 면을 만남 = 안에 있음
            Q[v.index] = np.array(Pw @ (hit + d * GAP)); moved += 1
    for _ in range(5):
        R = Q.copy()
        for i in act: R[i] = Q[i] * 0.7 + Q[nb[i]].mean(0) * 0.3
        Q = R
    m.vertices.foreach_set("co", Q.ravel()); m.update()

# 2-1) 다리 구멍 가장자리(허리선 제외) 7줄 띠를 매끈하게 → 가장 가까운 몸 면 기준으로 밖으로(레이는 비스듬하면 엉뚱한 데 맞음)
bm = bmesh.new(); bm.from_mesh(m)
P = np.array([v.co[:] for v in bm.verts]); n = len(P)
nb = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
bnd = np.array([v.is_boundary for v in bm.verts])
bn = [[e.other_vert(v).index for e in v.link_edges if e.is_boundary] for v in bm.verts]; bm.free()
ring = np.full(n, 99); cur = [i for i in range(n) if bnd[i] and P[i, 2] < TOP - 0.006]
for i in cur: ring[i] = 0
for r in range(1, 7):
    nxt = []
    for i in cur:
        for j in nb[i]:
            if ring[j] > r: ring[j] = r; nxt.append(j)
    cur = nxt
wb = np.clip(1 - ring / 7, 0, 1); band = np.where(wb > 0)[0]
Pi3 = np.array(Pi); Pw3 = np.array(Pw)
for _ in range(8):
    for _ in range(5):
        Q = P.copy()
        for i in band:
            nn = bn[i] if bnd[i] else nb[i]
            if bnd[i] and len(nn) != 2: continue
            Q[i] = P[i] * (1 - 0.5 * wb[i]) + P[nn].mean(0) * 0.5 * wb[i]
        P = Q
    for i in band:
        q = Vector(Pi3[:3, :3] @ P[i] + Pi3[:3, 3]); loc, nr, _, _ = bvh.find_nearest(q)
        if loc is not None and (q - loc).dot(nr) < GAP:
            P[i] = Pw3[:3, :3] @ np.array(loc + nr * GAP) + Pw3[:3, 3]
m.vertices.foreach_set("co", P.ravel()); m.update()

# 2-2) 엉덩이 골: 팬티가 골 속으로 들어가면 몸 외곽선이 점선처럼 비친다 → 골 위를 건너가게 편다(허리선 포함)
dxa = np.abs(P[:, 0] - CX)
wc = (1 - sm(dxa, 0.012, 0.035)) * sm(P[:, 1], 0.025, 0.045) * sm(P[:, 2], 0.785, 0.805)
cl = np.where(wc > 0.01)[0]
for _ in range(60):
    Q = P.copy()
    for i in cl:
        nn = bn[i] if bnd[i] else nb[i]
        if bnd[i] and len(nn) != 2: continue
        Q[i] = P[i] * (1 - 0.5 * wc[i]) + P[nn].mean(0) * 0.5 * wc[i]
    P = Q
for i in cl:
    q = Vector(Pi3[:3, :3] @ P[i] + Pi3[:3, 3]); loc, nr, _, _ = bvh.find_nearest(q)
    if loc is not None and (q - loc).dot(nr) < GAP:
        P[i] = Pw3[:3, :3] @ np.array(loc + nr * GAP) + Pw3[:3, 3]
m.vertices.foreach_set("co", P.ravel()); m.update()

# 3) 가랑이·엉덩이 골은 '몸에 붙이기'·'살 안 뚫게'에서 빼는 그룹(딱붙임 0, 붙이면 다시 홈 속으로 끌려감)
vg = o.vertex_groups.get("딱붙임") or o.vertex_groups.new(name="딱붙임")
for i, w in enumerate(np.minimum(1 - wz, 1 - wc)): vg.add([i], float(w), 'REPLACE')
# 4) 선화: 가장자리 3줄 띠에만 뒤집은 두께(외곽선). 전체에 걸면 표면 잔주름으로 검은 찌꺼기가 생김. 실루엣은 몸 외곽선이 그려 줌
ring = np.full(n, 99); cur = [i for i in range(n) if bnd[i]]
for i in cur: ring[i] = 0
for r in range(1, 4):
    nxt = []
    for i in cur:
        for j in nb[i]:
            if ring[j] > r: ring[j] = r; nxt.append(j)
    cur = nxt
gl = o.vertex_groups.get("외곽선띠") or o.vertex_groups.new(name="외곽선띠")
for i in range(n): gl.add([i], float(max(0.0, 1 - ring[i] / 3)), 'REPLACE')
ol = o.modifiers.get("애니 외곽선") or o.modifiers.new("애니 외곽선", 'SOLIDIFY')
ol.thickness = 0.002; ol.offset = 1.0; ol.use_flip_normals = True; ol.use_rim = False; ol.use_even_offset = False
ol.material_offset = 1; ol.vertex_group = gl.name; ol.thickness_vertex_group = 0.0
if "나도리 애니 외곽선" in bpy.data.materials and "나도리 애니 외곽선" not in [s.material.name for s in o.material_slots if s.material]:
    m.materials.append(bpy.data.materials["나도리 애니 외곽선"])
sd = o.modifiers.get("몸 따라 움직이기")
if sd:
    with bpy.context.temp_override(object=o, active_object=o):
        if sd.is_bound: bpy.ops.object.surfacedeform_bind(modifier=sd.name)
        bpy.ops.object.surfacedeform_bind(modifier=sd.name)
result = {"면": len(m.polygons), "가랑이 민 점": moved, "묶음": bool(sd and sd.is_bound)}
print(result)
