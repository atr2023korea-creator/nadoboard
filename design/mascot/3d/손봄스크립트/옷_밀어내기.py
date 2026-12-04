# 옷이 몸(참고인체)을 뚫은 곳을 찾아 몸 바깥으로 밀어낸다. (블렌더 안에서 실행: 텍스트 편집기 ▶ 또는 MCP)
# - 옷: 선택한 메시들. 선택이 없으면 대리 몸을 대상으로 둔 옷(Surface Deform·Shrinkwrap) 전부.
# - 몸: 대리 몸('나도리_몸_옷기준' 또는 '참고인체_옷기준', 옷 아래 숨김 마스크가 없고 메시 공유). 없으면 보이는 몸.
# - FIX=False 이면 세기만 한다. True 이면 옷 원본 메시를 고치고 '몸 따라 움직이기'(Surface Deform)를 다시 묶는다.
# - 옷 원본 꼭짓점 수와 계산 결과 꼭짓점 수가 다르면(모디파이어가 면을 바꾸면) 세기만 한다.
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GAP = 0.0015      # 몸에서 띄울 거리(m)
ITERS = 6         # 밀기-매끈 반복 횟수
SMOOTH = 0.35     # 매끈 세기(밀어낸 곳 주변만)
FIX = True

# 몸 이름 짝(보이는 몸, 대리 몸). 먼저 있는 짝을 쓴다: 애니 나도리 → 실사 참고인체
PAIRS = (("나도리_몸_1번", "나도리_몸_옷기준"), ("참고인체", "참고인체_옷기준"))
human, body = next((bpy.data.objects[h], bpy.data.objects.get(p) or bpy.data.objects[h])
                   for h, p in PAIRS if h in bpy.data.objects)
dg = bpy.context.evaluated_depsgraph_get()

def body_bvh():
    # 몸의 로컬 좌표 BVH (FromPolygons는 휜 사각면 법선이 틀려 잘못 셈 → FromObject)
    return BVHTree.FromObject(body, dg)

def garments():
    sel = [o for o in bpy.context.selected_objects if o.type == 'MESH' and o not in (human, body)]
    if sel: return sel
    # 선택이 없으면: 대리 몸에 붙인 옷(몸 따라 움직이기·살 안 뚫게 대상이 대리 몸) 전부
    def on_body(o):
        return any(getattr(m, "target", None) is body and m.show_viewport for m in o.modifiers)   # 꺼 둔 것(벗어 둔 신발 등) 제외
    return [o for o in bpy.data.objects if o.type == 'MESH' and o not in (human, body) and on_body(o)]

def eval_world(o):
    e = o.evaluated_get(dg); me = e.to_mesh(); M = np.array(e.matrix_world)
    P = np.array([v.co[:] for v in me.vertices]); P = P @ M[:3, :3].T + M[:3, 3]
    E = np.array([e_.vertices[:] for e_ in me.edges]) if len(me.edges) else np.zeros((0, 2), int)
    e.to_mesh_clear()
    Bi = np.array(body.matrix_world.inverted()); P = P @ Bi[:3, :3].T + Bi[:3, 3]   # 몸 로컬 좌표로
    return P, E

def inside(bvh, P, gap):
    bad = np.zeros(len(P), bool); tgt = P.copy()
    for i, p in enumerate(P):
        loc, nor, _, _ = bvh.find_nearest(Vector(p))
        if loc is None: continue
        if (Vector(p) - loc).dot(nor) < gap:
            bad[i] = True; tgt[i] = np.array(loc + nor * gap)
    return bad, tgt

bvh = body_bvh(); report = {}
for o in garments():
    P, E = eval_world(o)
    bad, _ = inside(bvh, P, GAP * 0.5)
    r = {"꼭짓점": len(P), "뚫음(전)": int(bad.sum())}
    if FIX and bad.any() and len(P) == len(o.data.vertices):
        nb = [[] for _ in P]
        for a, b in E: nb[a].append(b); nb[b].append(a)
        moved = np.zeros(len(P), bool)
        for _ in range(ITERS):
            bad, tgt = inside(bvh, P, GAP)
            if not bad.any(): break
            P[bad] = tgt[bad]; moved |= bad
            near = moved.copy()
            for i in np.where(moved)[0]: near[nb[i]] = True
            Q = P.copy()
            for i in np.where(near)[0]:
                if nb[i]: Q[i] = P[i] * (1 - SMOOTH) + P[nb[i]].mean(0) * SMOOTH
            P = Q
        bad, tgt = inside(bvh, P, GAP); P[bad] = tgt[bad]
        Bw = np.array(body.matrix_world); P = P @ Bw[:3, :3].T + Bw[:3, 3]
        Mi = np.array(o.matrix_world.inverted()); L = P @ Mi[:3, :3].T + Mi[:3, 3]
        o.data.vertices.foreach_set("co", L.ravel()); o.data.update()
        for m in o.modifiers:
            if m.type == 'SURFACE_DEFORM':
                with bpy.context.temp_override(object=o, active_object=o):
                    if m.is_bound: bpy.ops.object.surfacedeform_bind(modifier=m.name)   # 풀기
                    bpy.ops.object.surfacedeform_bind(modifier=m.name)                  # 다시 묶기
        bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
        bvh = body_bvh(); P2, _ = eval_world(o); r["뚫음(후)"] = int(inside(bvh, P2, GAP * 0.5)[0].sum()); r["밀어낸 꼭짓점"] = int(moved.sum())
    elif FIX and bad.any():
        r["안내"] = "모디파이어가 면을 바꿔서 세기만 함"
    report[o.name] = r
print(report)
result = report
