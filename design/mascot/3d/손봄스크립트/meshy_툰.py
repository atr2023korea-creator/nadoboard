# Meshy 웃음 모델 손보기: 펜 얼룩 지우기 → 열린 웃는 입 그리기 → 잉크펜 물체 → 툰 재질·외곽선 → 나도리-메시웃음-툰.blend
import bpy, math, sys, numpy as np
from mathutils import Vector, Matrix
D = r"C:\Users\pc\AppData\Local\Temp\claude\afd8f9a7db390011\ae9841ef-12c9-45a1-8147-a2f26d37f487\scratchpad\sheet2"
M = r"C:\Users\pc\Documents\Codex\2026-12-03\new-chat\outputs\meshy웃음"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=M + r"\나도리웃음_리깅.glb")
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
ob = bpy.data.objects['char1']; me = ob.data
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
print("BONES", [b.name for b in arm.data.bones][:40])
mat0 = me.materials[0]
bc = next(l.from_node for l in mat0.node_tree.links if l.to_socket.name == 'Base Color')
img = bc.image; W, H = img.size
tex = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
# 질감 칸 → 3D 위치(쉬는 자세, 월드 좌표)
me.calc_loop_triangles()
mw = np.array(ob.matrix_world)
V = np.array([v.co[:] for v in me.vertices]); V = V @ mw[:3, :3].T + mw[:3, 3]
uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
T = np.array([lt.vertices[:] for lt in me.loop_triangles]); TL = np.array([lt.loops[:] for lt in me.loop_triangles])
pos = np.full((H, W, 3), np.nan, np.float32); nrm = np.zeros((H, W, 3), np.float32)
for t, l in zip(T, TL):
    P = V[t]; pts = uv[l] * [W, H]
    x0 = max(int(pts[:, 0].min()) - 1, 0); x1 = min(int(pts[:, 0].max()) + 2, W)
    y0 = max(int(pts[:, 1].min()) - 1, 0); y1 = min(int(pts[:, 1].max()) + 2, H)
    if x1 <= x0 or y1 <= y0: continue
    (ax, ay), (bx, by), (cx, cy) = pts; den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-12: continue
    X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
    l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den; l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den; l3 = 1 - l1 - l2
    ok = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
    if not ok.any(): continue
    p = l1[..., None] * P[0] + l2[..., None] * P[1] + l3[..., None] * P[2]
    sub = pos[y0:y1, x0:x1]; sub[ok] = p[ok]
    nn = np.cross(P[1] - P[0], P[2] - P[0]); nn = nn / (np.linalg.norm(nn) + 1e-12); nrm[y0:y1, x0:x1][ok] = nn
fin = np.isfinite(pos[..., 0])
px_, py_, pz_ = pos[..., 0], pos[..., 1], pos[..., 2]
Ht = V[:, 2].max()
rgb = tex[..., :3]
def srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)
S = srgb(rgb)  # 판단은 sRGB로 (Blender 이미지 픽셀은 바이트 이미지면 이미 sRGB 값)
S = rgb.copy() if img.is_float is False else S
lum = S.mean(2)
headz = 0.86 * Ht
head = fin & (pz_ > headz)
yfront = np.nanmin(np.where(head, py_, np.nan))
skin0 = head & (np.abs(px_) < 0.05) & (py_ < -0.03) & (S[..., 0] > 0.85) & (S[..., 1] > 0.7) & (S[..., 1] < 0.9)
yface = float(np.percentile(py_[skin0], 2))
print("키", round(Ht, 3), "머리 앞 y", round(float(yfront), 3), "얼굴 앞 y", round(yface, 3))
# 1) 펜 얼룩(검정) → 머리색
hairm = head & (S[..., 0] > S[..., 2] + 0.15) & (S[..., 0] > 0.35) & (lum > 0.3)
hairc = np.median(rgb[hairm], axis=0)
dark = head & (lum < 0.22)
onface = (np.abs(px_) < 0.07) & (py_ < yface + 0.06)
pen = dark & ~onface
rgb[pen] = hairc
print("펜 얼룩 칸", int(pen.sum()), "머리색", hairc.round(3))
mxc = S.max(2); mnc = S.min(2); sat = (mxc - mnc) / np.maximum(mxc, 1e-4)
greyh = head & ~onface & (sat < 0.30) & (lum < 0.62) & (lum > 0.08)
gl = np.clip(lum[greyh] / max(float(hairc.mean()), 1e-3), 0.55, 1.0)[:, None]
rgb[greyh] = hairc[None, :] * gl
print("회색 머리 줄 칸", int(greyh.sum()))
# 피부 얼룩 조각 고르게(볼 홍조는 살림)
skin = fin & (S[..., 0] > 0.80) & (S[..., 1] > 0.58) & (S[..., 1] < 0.92) & (S[..., 2] > 0.48) & (S[..., 2] < 0.88) & (S[..., 0] - S[..., 1] < 0.30) & (S[..., 0] > S[..., 2] + 0.06)
blush = skin & head & (S[..., 0] - S[..., 1] > 0.20) & (S[..., 1] - S[..., 2] < 0.045)
body_red = fin & ~head & (S[..., 0] > 0.75) & (S[..., 0] - S[..., 1] > 0.18) & (S[..., 0] - S[..., 1] < 0.45) & (S[..., 1] > 0.45) & (S[..., 2] > 0.40) & (np.abs(S[..., 1] - S[..., 2]) < 0.12)
sk = skin & ~blush
skc = np.median(rgb[sk], axis=0)
rgb[sk] = 0.12 * rgb[sk] + 0.88 * skc
rgb[body_red] = 0.15 * rgb[body_red] + 0.85 * skc
sock = fin & (pz_ < 0.30 * Ht) & (pz_ > 0.06 * Ht) & (lum > 0.45) & (sat < 0.18)
rgb[sock] = np.array([0.96, 0.96, 0.99])
print('몸 붉은 칸', int(body_red.sum()), '양말 칸', int(sock.sum()))
# 셔츠·양말 흰색 얼룩 고르게
wh = fin & (lum > 0.78) & (sat < 0.12) & ~head
rgb[wh] = 0.3 * rgb[wh] + 0.7 * np.array([0.96, 0.96, 0.99])[:rgb.shape[2]]
print("피부 칸", int(sk.sum()), "피부색", skc.round(3), "흰 칸", int(wh.sum()))
# 2) 입: 입술 칸 찾기
eye = fin & (np.abs(px_) < 0.07) & (py_ < yface + 0.05) & (pz_ > 0.84 * Ht) & (S[..., 1] > S[..., 0] + 0.02) & (S[..., 1] > S[..., 2] + 0.02)
eye_z = float(np.median(pz_[eye])); print("눈 z", round(eye_z, 4), "눈 칸", int(eye.sum()))
lip = fin & (np.abs(px_) < 0.04) & (py_ < yface + 0.03) & (pz_ > eye_z - 0.085) & (pz_ < eye_z - 0.03) & \
      (S[..., 0] - S[..., 1] > 0.17) & (S[..., 0] > 0.6)
if lip.sum() < 20: print("입술 칸이 적음", int(lip.sum()))
mz = float(np.median(pz_[lip])); mx = float(np.median(px_[lip]))
xs = px_[lip]; a = min(max(float(np.percentile(np.abs(xs - mx), 95)), 0.010) * 1.1, 0.022)
print("입 중심 z", round(mz, 4), "x", round(mx, 4), "반폭", round(a, 4), "입술 칸", int(lip.sum()))
skin = fin & (np.abs(px_) < 0.05) & (py_ < yface + 0.03) & (np.abs(pz_ - mz) < 0.03) & (S[..., 0] > 0.85) & (S[..., 1] > 0.7) & ~lip
skinc = np.median(rgb[skin], axis=0)
area = fin & (np.abs(px_ - mx) < a * 1.8) & (py_ < yface + 0.035) & (np.abs(pz_ - mz) < 0.02)
rgb[area & lip] = skinc  # 예전 닫힌 입 지우기
u = (px_ - mx) / a
top = mz + 0.0015 + 0.12 * a * u ** 2
depth = 0.85 * a
bot = mz + 0.0015 - depth * np.clip(1 - u ** 2, 0, 1) ** 0.8
inside = area & (np.abs(u) <= 1) & (pz_ <= top) & (pz_ >= bot)
edge = area & (np.abs(u) <= 1.06) & (pz_ <= top + 0.0007) & (pz_ >= bot - 0.0007) & ~inside
def lin(c): c = np.array(c); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
C = (lambda c: lin(c)) if img.is_float else (lambda c: np.array(c))
rgb[edge] = C((0.42, 0.16, 0.16))
rgb[inside] = C((0.55, 0.13, 0.16))
teeth = inside & (pz_ > top - 0.15 * a) & (np.abs(u) < 0.85)
rgb[teeth] = C((0.99, 0.98, 0.97))
tongue = inside & (pz_ < bot + 0.42 * depth * np.clip(1 - u ** 2, 0, 1)) & (np.abs(u) < 0.62)
rgb[tongue] = C((0.95, 0.50, 0.52))
print("입 칸", int(inside.sum()), "이", int(teeth.sum()), "혀", int(tongue.sum()))
# 5) 레퍼런스 정면 그림을 얼굴·앞머리에 입히기
R_ = np.load(D + r"\ref_front2.npz"); RR = R_['rgb']; RC = R_['cls']; RH, RW = RC.shape
eyeL = eye & (px_ > 0); eyeR = eye & (px_ < 0)
exL = float(np.median(px_[eyeL])); exR = float(np.median(px_[eyeR]))
chinm = fin & (np.abs(px_) < 0.012) & (py_ < yface + 0.04) & (pz_ < eye_z - 0.03) & (pz_ > eye_z - 0.16) & (S[..., 0] > 0.75) & (S[..., 1] > 0.5)
chin_z = float(np.percentile(pz_[chinm], 1))
REX, REY, RMY, RCY = 958.0, 389.0, 512.0, 595.0
fw = fin & (np.abs(pz_ - eye_z) < 0.006) & (py_ < yface + 0.05) & (S[..., 0] > 0.75) & (S[..., 1] > 0.5) & (S[..., 0] > S[..., 2] + 0.06)
halfw = float(np.percentile(np.abs(px_[fw]), 97)); print('얼굴 반폭', round(halfw, 4))
sxp = 147.0 / halfw; syp = (RCY - REY) / (eye_z - chin_z)
print("눈 x", round(exR, 4), round(exL, 4), "턱 z", round(chin_z, 4), "배율 x", round(sxp), "y", round(syp))
ok = fin & (pz_ > chin_z - 0.004)
rx = np.where(ok, REX + px_ * sxp, -1); ry = np.where(ok, REY + (eye_z - pz_) * syp, -1)
ok &= (rx >= 0) & (rx < RW - 1) & (ry >= 0) & (ry < RH - 1)
# 앞에서 보이는 칸만(깊이 격자)
gx = (rx / 3).astype(np.int32); gy = (ry / 3).astype(np.int32)
G = np.full((RH // 3 + 2, RW // 3 + 2), np.inf, np.float32)
ii = np.where(ok)
np.minimum.at(G, (gy[ii], gx[ii]), py_[ii])
vis = ok & (py_ <= G[gy, gx] + 0.004) & (py_ < 0.02)
ix = np.clip(rx.round().astype(np.int32), 0, RW - 1); iy = np.clip(ry.round().astype(np.int32), 0, RH - 1)
rc = RC[iy, ix]; rcol = RR[iy, ix]
hwid = np.where(ry < 470, 143.0, 143.0 * np.sqrt(np.clip(1 - ((ry - 470) / 128.0) ** 2, 0, 1)))
ell = (np.abs(rx - 958) < hwid) & (ry > 300) & (ry < 598)
mhair = (S[..., 0] - S[..., 2] > 0.15) & (lum < 0.62) & ~ell
refskin = np.median(RR[(RC == 2) & (np.abs(np.arange(RW)[None, :] - 958) < 60) & (np.abs(np.arange(RH)[:, None] - 450) < 20)], axis=0)
refhair = np.array([0.74, 0.40, 0.29])
print("레퍼런스 피부", refskin.round(3), "머리", refhair.round(3))
ghair = fin & (pz_ > chin_z) & (pz_ > 0.78 * Ht) & (np.abs(px_) > halfw * 1.03) & (pz_ < eye_z + 0.06)
facefront = ok & ell & (np.abs(nrm[..., 1]) > 0.35) & (py_ < -0.03) & ~ghair
mhair0 = (S[..., 0] - S[..., 2] > 0.15) & (lum < 0.62)
fa = (vis | facefront) & (np.abs(nrm[..., 1]) > 0.3) & ell & (rc != 0) & ~ghair & ~((ry < 352) & mhair0)
allhair = (((pz_ > 0.78 * Ht) & fin & (S[..., 0] - S[..., 2] > 0.15) & (lum < 0.62)) | ghair) & ~fa
hz = np.clip((pz_ - (chin_z - 0.03)) / (Ht - chin_z + 0.03), 0, 1)
rgb[allhair] = refhair[None, :] * (0.84 + 0.22 * hz[allhair])[:, None]
skinall = fin & (sk | (head & ~allhair & (S[..., 0] > 0.75) & (S[..., 1] > 0.5) & (S[..., 0] > S[..., 2] + 0.06))) & ~fa & ~allhair
rgb[skinall] = refskin
rgb[vis & ell & (rc == 0)] = refskin
rgb[fa] = rcol[fa]
upper_hair = fa & (ry < 352) & (rc == 1)
rgb[upper_hair] = refskin
hl = fin & (pz_ > eye_z + 0.085) & (S[..., 0] > 0.75) & (lum > 0.62) & (S[..., 0] - S[..., 2] > 0.08)
rgb[hl] = np.array([0.90, 0.58, 0.47])
rest = fin & (pz_ > chin_z - 0.01) & ~fa & ~allhair & ~skinall & ~hl & (lum > 0.55)
rgb[rest] = refskin
rest2 = fin & (pz_ > chin_z - 0.01) & ~fa & ~allhair & ~skinall & ~hl & (lum <= 0.55) & (np.abs(px_) > halfw * 0.9)
rgb[rest2] = refhair
hlref = vis & allhair & (ry < 268) & (ry > 160) & (rc == 2) & (rcol.mean(-1) > 0.72) & ~ell
pass
print("레퍼런스 윤기", int(hlref.sum()))
print("남은 칸 피부", int(rest.sum()), "머리", int(rest2.sum()))
print("윗머리 피부로", int(upper_hair.sum()), "윤기", int(hl.sum()))
eyebox = ((np.abs(rx - 878) < 50) | (np.abs(rx - 1040) < 50)) & (ry > 352) & (ry < 424)
mouthbox = (np.abs(rx - 958) < 62) & (np.abs(ry - 512) < 42)
rl = rcol.mean(-1)
sideflat = fa & (np.abs(rx - 958) > 112) & ~eyebox
lightjunk = fa & (rl > 0.9) & ~eyebox & ~mouthbox
rgb[sideflat | lightjunk] = refskin
nosebox = (np.abs(rx - 958) < 10) & (np.abs(ry - 455) < 10)
keep = eyebox | mouthbox | nosebox
far = np.linalg.norm(rcol - refskin, axis=-1) > 0.22
junk = fa & ~keep & (far | (rc == 3))
rgb[junk] = refskin
neck_sh = fin & (pz_ < chin_z + 0.006) & (pz_ > chin_z - 0.006 - 0.034 * np.sqrt(np.clip(1 - (px_ / 0.058) ** 2, 0, 1))) & (np.abs(px_) < 0.058) & ~allhair & ~fa & (py_ < yface + 0.12) & (py_ > yface + 0.004)
rgb[neck_sh] = np.array([0.90, 0.62, 0.55])
rgb[body_red & ~fa] = refskin
print("목 그늘", int(neck_sh.sum()))
print("점 찌꺼기", int(junk.sum()))
print("옆 피부 고르게", int(sideflat.sum()), "밝은 찌꺼기", int(lightjunk.sum()))
edge_line = fa & (((np.abs(rx - 958) > 112) & (ry > 340)) | (ry < 352)) & (rc == 3)
rgb[edge_line] = refskin
fore = vis & ~ell & ~allhair & (pz_ > eye_z - 0.02) & (pz_ < eye_z + 0.07) & (np.abs(px_) < halfw)
fore &= ~allhair
rgb[fore] = refskin
print("이마 칸", int(fore.sum()), "가장자리 선", int(edge_line.sum()))
hh = allhair; ss = skinall
print("입힌 칸: 얼굴", int(fa.sum()), "머리", int(hh.sum()), "피부", int(ss.sum()))
# 6) 옆 레퍼런스(얼굴 왼쪽을 향함)를 옆얼굴에 입히기 (양쪽 같은 그림)
RS = np.load(D + r"\ref_left2.npz"); SR = RS['rgb']; SC = RS['cls']; SH, SW = SC.shape
ks = 195.0 / (eye_z - chin_z)
sxr = np.where(fin, 757.0 + (py_ - yface) * ks, -1.0); syr = np.where(fin, 425.0 + (eye_z - pz_) * ks, -1.0)
sreg = fin & (sxr > 745) & (sxr < 1000) & (syr > 360) & (syr < 625) & ~allhair & ~fa & (np.abs(nrm[..., 0]) > 0.45) & (py_ < yface + 0.11)
sdone = np.zeros_like(sreg)
for sgn in (1, -1):
    m = sreg & (sgn * px_ > 0.02)
    gx2 = (np.clip(sxr, 0, SW - 1) / 3).astype(np.int32); gy2 = (np.clip(syr, 0, SH - 1) / 3).astype(np.int32)
    G2 = np.full((SH // 3 + 2, SW // 3 + 2), -np.inf, np.float32)
    jj = np.where(fin & (sgn * px_ > 0) & (sxr > 0) & (sxr < SW - 1) & (syr > 0) & (syr < SH - 1))
    np.maximum.at(G2, (gy2[jj], gx2[jj]), (sgn * px_)[jj])
    m &= (sgn * px_ >= G2[gy2, gx2] - 0.004)
    sdone |= m
ix2 = np.clip(sxr.round().astype(np.int32), 0, SW - 1); iy2 = np.clip(syr.round().astype(np.int32), 0, SH - 1)
sc2 = SC[iy2, ix2]; scol = SR[iy2, ix2]
seye = (np.abs(sxr - 843) < 48) & (np.abs(syr - 425) < 42)
smouth = (np.abs(sxr - 800) < 42) & (np.abs(syr - 540) < 30)
take = sdone & (seye & ((sc2 == 2) | (sc2 == 3)) | (smouth & (sc2 == 2) & (scol.mean(-1) < 0.88)) | ((sc2 == 2) & (np.linalg.norm(scol - refskin, axis=-1) < 0.12) & (scol.mean(-1) < 0.9)))
rgb[take] = scol[take]
rgb[sdone & ~take] = refskin
print("옆얼굴 입힌 칸", int(take.sum()), "피부로", int((sdone & ~take).sum()))
C3 = rgb[..., :3]; L3 = C3.mean(-1); S3 = (C3.max(-1) - C3.min(-1)) / np.maximum(C3.max(-1), 1e-4)
whiteface = fin & (pz_ > chin_z - 0.05) & (((L3 > 0.86) & (S3 < 0.17)) | (L3 > 0.9)) & ~(fa & (eyebox | mouthbox)) & ~(take & seye) & (np.abs(px_) < 0.11) & (py_ < 0.07)
rgb[whiteface] = refskin
greyface = fin & (pz_ > chin_z - 0.05) & (pz_ < eye_z + 0.08) & (S3 < 0.2) & (L3 > 0.3) & (L3 <= 0.86) & ~fa & ~take & ~allhair & (np.abs(px_) < 0.11) & (py_ < 0.07)
rgb[greyface] = refskin
print("얼굴 흰 점", int(whiteface.sum()), "회색 점", int(greyface.sum()))
# 질감 조각 경계 밖으로 고친 색 번지기(이음매 점 없애기)
filled = fin.copy(); acc = rgb.copy()
for _it in range(8):
    sm = np.zeros_like(acc); cn = np.zeros(filled.shape, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0: continue
            f2 = np.roll(np.roll(filled, dy, 0), dx, 1); c2 = np.roll(np.roll(acc, dy, 0), dx, 1)
            sm += c2 * f2[..., None]; cn += f2
    grow = ~filled & (cn > 0)
    acc[grow] = sm[grow] / cn[grow][:, None]; filled |= grow
rgb = acc
print("번진 칸", int((filled & ~fin).sum()))
tex[..., :3] = rgb
nimg = bpy.data.images.new("나도리웃음_고친질감", W, H, alpha=True, float_buffer=img.is_float)
nimg.pixels[:] = tex.ravel()
nimg.filepath_raw = M + r"\질감_고침.png"; nimg.file_format = 'PNG'; nimg.save()
if not img.is_float: nimg.colorspace_settings.name = 'sRGB'
# 3) 잉크펜: 오른쪽 귀 뒤(캐릭터 오른쪽 = -X), 비스듬히
hv = V[V[:, 2] > 0.86 * Ht]
ear_z = 0.905 * Ht; side_x = hv[:, 0].min()
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0042, depth=0.115)
pen_o = bpy.context.active_object; pen_o.name = "잉크펜"
bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.0042, radius2=0.0004, depth=0.022)
nib = bpy.context.active_object; nib.location = (0, 0, -0.0685)
bpy.ops.object.select_all(action='DESELECT'); nib.select_set(True); pen_o.select_set(True); bpy.context.view_layer.objects.active = pen_o
bpy.ops.object.join()
band = hv[(abs(hv[:, 2] - (eye_z + 0.01)) < 0.012) & (abs(hv[:, 1] - 0.0) < 0.02)]
lx = band[:, 0].min() if len(band) else side_x
print("귀 높이 머리 옆 x", round(float(lx), 3), "개수", len(band))
pen_o.location = (lx - 0.001, 0.0, eye_z + 0.015)
pen_o.rotation_euler = (math.radians(-22), math.radians(-6), 0)
pm = bpy.data.materials.new("잉크펜"); pm.use_nodes = True
pm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.02, 0.02, 0.025, 1)
pen_o.data.materials.append(pm)
hb = next((b.name for b in arm.data.bones if 'head' in b.name.lower() and 'top' not in b.name.lower()), None)
print("머리 뼈", hb)
if hb:
    bpy.ops.object.select_all(action='DESELECT'); pen_o.select_set(True); arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE'); arm.data.bones.active = arm.data.bones[hb]; bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.parent_set(type='BONE', keep_transform=True)
    bpy.context.view_layer.update()
    print("펜 부모 후 위치", tuple(round(v, 3) for v in pen_o.matrix_world.translation))
# 4) 툰 재질 + 외곽선
import bmesh
import bmesh as _bm
_b = _bm.new(); _b.from_mesh(me); _b.verts.ensure_lookup_table()
_mwm = ob.matrix_world
_W = [(_mwm @ v.co) for v in _b.verts]
_band = [w.y for w in _W if eye_z - 0.04 < w.z < eye_z + 0.03 and abs(w.x) < 0.05]
_yb = float(np.percentile(_band, 97)) if _band else 9
_kill = [v for v, w in zip(_b.verts, _W) if eye_z - 0.04 < w.z < eye_z + 0.03 and abs(w.x) < 0.05 and w.y > _yb + 0.006]
print("뒷머리 막대 기준 y", round(_yb, 4), "지울 점", len(_kill))
_bm.ops.delete(_b, geom=_kill, context='VERTS'); _b.to_mesh(me); _b.free(); me.update()
print("사용자 노멀", me.has_custom_normals)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
for p_ in me.polygons: p_.use_smooth = True
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); me.update()
def toon(src_img, name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = src_img
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse"); s2r = nt.nodes.new("ShaderNodeShaderToRGB"); L(dif.outputs[0], s2r.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.interpolation = 'CONSTANT'
    rp.color_ramp.elements[0].color = (0.86, 0.83, 0.90, 1); rp.color_ramp.elements[1].position = 0.005; rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    L(s2r.outputs["Color"], rp.inputs["Fac"])
    mx_ = nt.nodes.new("ShaderNodeMix"); mx_.data_type = 'RGBA'; mx_.blend_type = 'MULTIPLY'; mx_.inputs[0].default_value = 1
    L(t.outputs["Color"], mx_.inputs[6]); L(rp.outputs["Color"], mx_.inputs[7])
    em = nt.nodes.new("ShaderNodeEmission"); L(mx_.outputs[2], em.inputs["Color"]); L(em.outputs[0], out.inputs["Surface"])
    return m
me.materials[0] = toon(nimg, "나도리 툰")
ol = bpy.data.materials.new("나도리 외곽선"); ol.use_nodes = True; ol.use_backface_culling = True
on = ol.node_tree; on.nodes.clear(); oo = on.nodes.new("ShaderNodeOutputMaterial"); oe = on.nodes.new("ShaderNodeEmission")
ot = on.nodes.new("ShaderNodeTexImage"); ot.image = nimg
om = on.nodes.new("ShaderNodeMix"); om.data_type = 'RGBA'; om.blend_type = 'MULTIPLY'; om.inputs[0].default_value = 1
om.inputs[7].default_value = (0.22, 0.17, 0.17, 1); on.links.new(ot.outputs["Color"], om.inputs[6]); on.links.new(om.outputs[2], oe.inputs["Color"])
on.links.new(oe.outputs[0], oo.inputs["Surface"])
olp = bpy.data.materials.new("펜 외곽선"); olp.use_nodes = True; olp.use_backface_culling = True
pe_ = olp.node_tree.nodes.get("Principled BSDF"); olp.node_tree.nodes.remove(pe_); pem = olp.node_tree.nodes.new("ShaderNodeEmission"); pem.inputs["Color"].default_value = (0.02, 0.02, 0.03, 1)
olp.node_tree.links.new(pem.outputs[0], olp.node_tree.nodes["Material Output"].inputs["Surface"])
me.materials.append(ol)
bpy.context.view_layer.update(); sc_ = ob.matrix_world.to_scale(); det = ob.matrix_world.to_3x3().determinant(); print("배율", tuple(round(v, 5) for v in sc_), "행렬식", det, "펜 위치", tuple(round(v, 3) for v in pen_o.matrix_world.translation), "머리 x 최소", round(float(side_x), 3))
mod = ob.modifiers.new("외곽선", 'SOLIDIFY'); mod.thickness = 0.0028 / abs(sc_.x); mod.offset = 1; mod.use_flip_normals = True; mod.material_offset = 1; mod.use_rim = False
pen_o.data.materials.append(olp)
pmod = pen_o.modifiers.new("외곽선", 'SOLIDIFY'); pmod.thickness = 0.0015; pmod.offset = 1; pmod.use_flip_normals = True; pmod.material_offset = 1; pmod.use_rim = False
sc = bpy.context.scene
sun = bpy.data.lights.new("해", 'SUN'); sun.energy = 3; so = bpy.data.objects.new("해", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(40), 0, math.radians(15))
w_ = bpy.data.worlds.new('w'); sc.world = w_; w_.color = (1, 1, 1)
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = eng; break
    except Exception: pass
sc.view_settings.view_transform = 'Standard'
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; co = bpy.data.objects.new('카메라', cd); sc.collection.objects.link(co); sc.camera = co

# 4) 자연스러운 자세: 팔 내리기
from mathutils import Matrix
if arm.animation_data: arm.animation_data.action = None
for pb_ in arm.pose.bones: pb_.matrix_basis.identity()
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='POSE')
AW = arm.matrix_world.inverted().to_3x3()
def aim(bn, tw, child):
    pb = arm.pose.bones[bn]; bpy.context.view_layer.update()
    d = (arm.pose.bones[child].head - pb.head).normalized(); t = (AW @ Vector(tw)).normalized()
    ax = d.cross(t)
    if ax.length < 1e-6: return
    R = Matrix.Rotation(d.angle(t), 4, ax.normalized()); h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()
for sd, sx in (("Left", 1), ("Right", -1)):
    aim(sd + "Arm", (0.17 * sx, 0.06, -1), sd + "ForeArm"); aim(sd + "ForeArm", (0.10 * sx, -0.45, -1), sd + "Hand")
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
print("자세 완료", [tuple(round(v,2) for v in (arm.matrix_world @ arm.pose.bones[b].head)) for b in ("LeftHand","RightHand")])
img.pack() if not img.packed_file else None
nimg.pack()
bpy.ops.wm.save_as_mainfile(filepath=r"C:\Users\pc\Documents\Codex\2026-12-03\new-chat\outputs\나도리-메시웃음-툰.blend")
def shot(yaw, name, tz, scale, rx, ry):
    cd.ortho_scale = scale; sc.render.resolution_x = rx; sc.render.resolution_y = ry
    t = Vector((0, 0, tz)); a_ = math.radians(yaw)
    co.location = t + Vector((math.sin(a_) * 5, -math.cos(a_) * 5, 0)); co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + "\\" + name; bpy.ops.render.render(write_still=True)
for yaw in (0, 45, 90, 180, 270): shot(yaw, "mt40_%03d.png" % yaw, Ht / 2, Ht * 1.08, 500, 900)
sc.render.film_transparent = False
shot(25, "mt40_hero_full.png", Ht / 2, Ht * 1.06, 1000, 1800)
shot(25, "mt40_hero_bust.png", 0.86 * Ht, Ht * 0.34, 1200, 1200)
for yaw in (0, 30, 90, 270): shot(yaw, "mt40_face_%03d.png" % yaw, 0.90 * Ht, Ht * 0.22, 500, 500)
print("DONE")
