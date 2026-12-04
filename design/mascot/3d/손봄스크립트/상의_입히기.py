# 나도리 세일러 상의를 몸에 입힌다. (블렌더 안에서 실행: 텍스트 편집기 ▶ 또는 MCP)
# 원본 메시('나도리_세일러상의_원본')에서 다시 시작해 아래 순서로 손본다.
#  1) 잘게 나누기(큰 평면 면 가운데로 볼록한 몸이 뚫고 나오는 것을 막음)
#  2) 몸에서 4mm 띄우기(옷_밀어내기.py, 가까운 면 기준 밀기)
#  3) 8mm보다 긴 모서리를 한 번 더 나누고 다시 띄우기
#  4) 재질 층 정리: 남색 깃 > 빨강 스카프 > 흰 셔츠 (깃이 스카프를 덮음)
#     - 매듭 조각 속 흰 면은 빨강으로, 깃·스카프 가장자리와 이음선을 펴서 들쭉날쭉한 선을 없앰
#  5) 모디파이어: 몸 따라 움직이기 → 살 안 뚫게(몸가까이만) → 두께 → 애니 외곽선(가장자리 띠만)
# 재질 번호: 0 흰색, 1 남색, 2 빨강, 3 외곽선
import bpy, bmesh, numpy as np
from mathutils.bvhtree import BVHTree

SHIRT = globals().get("SHIRT_NAME", "나도리_세일러상의")   # 시험할 때는 SHIRT_NAME 으로 복사본 이름을 넘김
SRC = "나도리_세일러상의_원본"     # 손보기 전 메시 백업(가짜 사용자)
PROXY = "나도리_몸_옷기준"          # 대리 몸(옷 아래 숨김 없음)
import os
_here = os.path.dirname(globals().get("__file__", "")) or globals().get("SCRIPT_DIR", "")
PUSH = os.path.join(_here, "옷_밀어내기.py")   # 같은 폴더의 밀어내기 스크립트
GAP = 0.004
LONG = 0.008

o = bpy.data.objects[SHIRT]
body = bpy.data.objects.get(PROXY) or bpy.data.objects["나도리_몸_1번"]

def rebind():
    for m in o.modifiers:
        if m.type == 'SURFACE_DEFORM':
            with bpy.context.temp_override(object=o, active_object=o):
                if m.is_bound: bpy.ops.object.surfacedeform_bind(modifier=m.name)
                bpy.ops.object.surfacedeform_bind(modifier=m.name)

def push_out():
    # 옷_밀어내기.py 를 GAP 4mm로, 이 옷만 골라 실행(꼭짓점 수를 바꾸는 모디파이어는 잠깐 끔)
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    saved = {m.name: m.show_viewport for m in o.modifiers}
    for m in o.modifiers:
        if m.type != 'SURFACE_DEFORM': m.show_viewport = False
    src = open(PUSH, encoding="utf-8").read().replace("GAP = 0.0015", f"GAP = {GAP}")
    g = {}; exec(src, g)
    for m in o.modifiers: m.show_viewport = saved[m.name]
    return g["result"]

def edit(fn):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    r = fn(bm)
    bm.to_mesh(o.data); o.data.update(); bm.free()
    return r

def islands(bm):
    seen = set(); out = []
    for f0 in bm.faces:
        if f0.index in seen: continue
        st = [f0]; seen.add(f0.index); fs = []
        while st:
            f = st.pop(); fs.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); st.append(g)
        out.append(fs)
    return sorted(out, key=len)

def taubin_lines(bm, nbr, iters):
    # 선(경계·이음선)을 따라서만 매끈하게(줄어들지 않게 Taubin) + 안쪽 4줄은 이동을 줄여서 따라감
    idx = [i for i, n in nbr.items() if len(n) == 2]
    if not idx: return 0
    P = np.array([v.co[:] for v in bm.verts]); P0 = P.copy()
    a = np.array(idx); n0 = np.array([nbr[i][0] for i in idx]); n1 = np.array([nbr[i][1] for i in idx])
    for _ in range(iters):
        for lam in (0.5, -0.53):
            P[a] += lam * ((P[n0] + P[n1]) * 0.5 - P[a])
    D = P - P0
    ring = {i: 0 for i in idx}; front = list(idx)
    for r in (1, 2, 3, 4):
        nxt = []
        for i in front:
            for e in bm.verts[i].link_edges:
                j = e.other_vert(bm.verts[i]).index
                if j not in ring: ring[j] = r; nxt.append(j)
        front = nxt
        for i in nxt:
            ns = [e.other_vert(bm.verts[i]).index for e in bm.verts[i].link_edges if ring.get(e.other_vert(bm.verts[i]).index) == r - 1]
            if ns: D[i] = D[ns].mean(0) * (1 - r / 5)
    for v in bm.verts: v.co = P0[v.index] + D[v.index]
    return len(idx)

# ── 0) 원본에서 시작 ──
o.data = bpy.data.meshes[SRC].copy(); o.data.name = SHIRT
rep = {}

# ── 1) 잘게 나누기 ──
def subdiv(bm):
    for _ in range(2):
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    return len(bm.verts)
rep["나누기"] = edit(subdiv)
rebind()
# ── 2) 띄우기 ──
rep["띄우기1"] = push_out()

# ── 3) 긴 모서리 더 나누고 다시 띄우기 ──
def split_long(bm):
    long = [e for e in bm.edges if e.calc_length() > LONG]
    if long:
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return len(long)
rep["긴모서리"] = edit(split_long)
rebind()
rep["띄우기2"] = push_out()

# ── 4) 재질 층 정리 ──
def fix_layers(bm):
    r = {}
    # 매듭 조각(작은 섬)에 섞인 흰 면 → 빨강
    n = 0
    for fs in islands(bm)[:-1]:
        if any(f.material_index == 2 for f in fs):
            for f in fs:
                if f.material_index != 2: f.material_index = 2; n += 1
    r["매듭흰면"] = n
    # 깃·스카프 가장자리 선 펴기
    B = {v.index for v in bm.verts if v.is_boundary and any(f.material_index in (1, 2) for f in v.link_faces)}
    nbr = {i: [e.other_vert(bm.verts[i]).index for e in bm.verts[i].link_edges
               if e.is_boundary and e.other_vert(bm.verts[i]).index in B] for i in B}
    r["가장자리"] = taubin_lines(bm, nbr, 40)
    # 재질 이음선 펴기(깃이 셔츠에 붙은 어깨 쪽 등)
    nbr = {}
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index:
            a, b = e.verts[0].index, e.verts[1].index
            nbr.setdefault(a, []).append(b); nbr.setdefault(b, []).append(a)
    r["이음선"] = taubin_lines(bm, nbr, 60)
    return r
rep["층정리"] = edit(fix_layers)
rebind()
rep["띄우기3"] = push_out()

def stack(bm):
    # 몸 법선 방향 높이로 층을 맞춤: 남색·빨강은 흰색보다 2mm 위, 빨강은 깃 아래(깃 높이 -1mm)
    dg = bpy.context.evaluated_depsgraph_get(); bb = BVHTree.FromObject(body, dg)
    T = body.matrix_world.inverted() @ o.matrix_world; Ti = T.inverted()
    vs = [T @ v.co for v in bm.verts]
    def h(p):
        loc, nor, _, _ = bb.find_nearest(p); return (p - loc).dot(nor), nor
    def tree(mi):
        fs = [f for f in bm.faces if f.material_index == mi]
        return BVHTree.FromPolygons(vs, [[v.index for v in f.verts] for f in fs]), {v for f in fs for v in f.verts}
    def other(p, nor, t):
        best = []
        for s in (1, -1):
            hit, _, _, _ = t.ray_cast(p, nor * s, 0.015)
            if hit is not None: best.append(h(hit)[0])
        return best
    r = {}
    wt, wv = tree(0); n = 0
    for v in {v for f in bm.faces if f.material_index in (1, 2) for v in f.verts} - wv:
        p = vs[v.index]; hv, nor = h(p); hs = other(p, nor, wt)
        if hs and hv < max(hs) + 0.002:
            vs[v.index] = p + nor * (max(hs) + 0.002 - hv); n += 1
    r["흰색위로"] = n
    nt, _ = tree(1); n = 0
    for v in [v for v in bm.verts if all(f.material_index == 2 for f in v.link_faces)]:
        p = vs[v.index]; hv, nor = h(p); hs = other(p, nor, nt)
        if hs and hv > min(hs) - 0.001:
            vs[v.index] = p + nor * (min(hs) - 0.001 - hv); n += 1
    r["깃아래로"] = n
    for v in bm.verts: v.co = Ti @ vs[v.index]
    return r
rep["층"] = edit(stack)
rebind()

# ── 5) 모디파이어 ──
def ensure_mod(name, kind):
    return o.modifiers.get(name) or o.modifiers.new(name, kind)
mats = o.data.materials
if "나도리 애니 외곽선" not in [m.name for m in mats if m]:
    while len(mats) < 3: mats.append(None)
    mats.append(bpy.data.materials["나도리 애니 외곽선"])
oi = [i for i, m in enumerate(mats) if m and m.name == "나도리 애니 외곽선"][0]
# 몸가까이: 몸에서 6mm 안은 1, 12mm 밖은 0 (살 안 뚫게가 이 곳만 잡음)
dg = bpy.context.evaluated_depsgraph_get(); bb = BVHTree.FromObject(body, dg)
T = body.matrix_world.inverted() @ o.matrix_world
vg = o.vertex_groups.get("몸가까이") or o.vertex_groups.new(name="몸가까이")
for v in o.data.vertices:
    d = bb.find_nearest(T @ v.co)[3]
    vg.add([v.index], float(np.clip(1 - (d - 0.006) / 0.006, 0, 1)), 'REPLACE')
# 외곽선띠: 메시 가장자리 3줄(1→0), 매듭 조각은 뺌(구겨진 곳 찌꺼기 방지)
def band(bm):
    ring = {v.index: 0 for v in bm.verts if v.is_boundary}; front = list(ring)
    for r in (1, 2, 3):
        nxt = []
        for i in front:
            for e in bm.verts[i].link_edges:
                j = e.other_vert(bm.verts[i]).index
                if j not in ring: ring[j] = r; nxt.append(j)
        front = nxt
    knot = {v.index for fs in islands(bm) if len(fs) < 1000 for f in fs for v in f.verts}
    return {i: 1 - r / 3 for i, r in ring.items() if r < 3 and i not in knot}
w = edit(band)
vb = o.vertex_groups.get("외곽선띠") or o.vertex_groups.new(name="외곽선띠")
vb.remove(list(range(len(o.data.vertices))))
for i, x in w.items(): vb.add([i], x, 'REPLACE')

sk = ensure_mod("살 안 뚫게", 'SHRINKWRAP')
sk.target = body; sk.wrap_method = 'NEAREST_SURFACEPOINT'; sk.wrap_mode = 'OUTSIDE'; sk.offset = 0.003; sk.vertex_group = "몸가까이"
so = ensure_mod("두께", 'SOLIDIFY')
so.thickness = 0.0012; so.offset = -1; so.use_rim = True; so.material_offset_rim = oi
ol = ensure_mod("애니 외곽선", 'SOLIDIFY')
ol.thickness = 0.0025; ol.offset = 1; ol.use_flip_normals = True; ol.material_offset = oi
ol.vertex_group = "외곽선띠"; ol.thickness_vertex_group = 0.0
for m in mats[:3]:
    if m: m.use_backface_culling = False   # 셔츠 안쪽도 보이게(외곽선 재질은 다른 옷과 함께 쓰므로 그대로)
rebind()
rep["꼭짓점"] = len(o.data.vertices)
print(rep)
result = rep
