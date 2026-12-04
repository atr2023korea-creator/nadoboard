# 시트(웃음 캐릭터시트) 위 줄 3명(정면·옆·뒤)과 3D 렌더 실루엣 겹치기 + 나란히
import sys, numpy as np
from PIL import Image
P = sys.argv[1]; R = "C:/project-app/project-nado/design/mascot/3d/다듬기1204/렌더/"
sheet = np.array(Image.open("C:/Users/pc/Documents/Codex/2026-12-03/new-chat/outputs/나도리-웃음_캐릭터시트.png").convert("RGB")).astype(np.int32)
H, Wd = sheet.shape[:2]; top = sheet[: int(H * 0.50)]
wh = top.min(2) >= 235
ws = np.array(Image.fromarray(wh.astype(np.uint8) * 255).resize((wh.shape[1] // 3, wh.shape[0] // 3), Image.NEAREST)) > 127
bg = np.zeros_like(ws); bg[0] = ws[0]; bg[-1] = ws[-1]; bg[:, 0] = ws[:, 0]; bg[:, -1] = ws[:, -1]
while True:
    d = bg.copy(); d[1:] |= bg[:-1]; d[:-1] |= bg[1:]; d[:, 1:] |= bg[:, :-1]; d[:, :-1] |= bg[:, 1:]; d &= ws
    if (d == bg).all(): break
    bg = d
fg = ~(np.array(Image.fromarray(bg.astype(np.uint8) * 255).resize((wh.shape[1], wh.shape[0]), Image.NEAREST)) > 127)
cols = np.where(fg.any(0))[0]
# 세 사람 가로 구간 나누기
gaps = np.where(np.diff(cols) > 40)[0]; segs = np.split(cols, gaps + 1)
segs = [s for s in segs if len(s) > 150][:3]
HT = 1000; out = []; ov = []; stats = []
for (s, yaw) in zip(segs, (0, 270, 180)):
    x0, x1 = s[0], s[-1]; sub = fg[:, x0:x1 + 1]; rows = np.where(sub.any(1))[0]; y0, y1 = rows[0], rows[-1]
    refc = top[y0:y1 + 1, x0:x1 + 1].astype(np.uint8); refm = sub[y0:y1 + 1]
    sc = HT / (y1 - y0 + 1)
    rI = Image.fromarray(refc).resize((int(refc.shape[1] * sc), HT)); rM = Image.fromarray(refm.astype(np.uint8) * 255).resize(rI.size)
    m = Image.open(R + "%s_full_%03d.png" % (P, yaw)).convert("RGBA"); A = np.array(m)[..., 3] > 20
    ys, xs = np.where(A); m = m.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); s2 = HT / m.size[1]
    m = m.resize((int(m.size[0] * s2), HT))
    CW = max(rI.size[0], m.size[0]) + 80
    def place(img, mode):
        c = Image.new(mode, (CW, HT), (255, 255, 255) if mode == "RGB" else 0); c.paste(img, (int(CW / 2 - cxm), 0), img if img.mode == "RGBA" else None); return c
    cxm = np.where(np.array(rM) > 127)[1].mean(); ri = place(rI, "RGB"); rMp = place(rM.convert('L'), 'L')
    cxm = np.where(np.array(m)[..., 3] > 20)[1].mean(); mm = place(m, "RGBA"); bg = Image.new("RGB", (CW, HT), (255, 255, 255)); bg.paste(mm, (0, 0), mm)
    out += [ri, bg]
    a = np.array(rMp) > 127; b = np.array(mm)[..., 3] > 20
    o = np.full((HT, CW, 3), 255, np.uint8); o[a & b] = (190, 190, 190); o[a & ~b] = (230, 60, 60); o[~a & b] = (60, 90, 230)
    ov.append(Image.fromarray(o)); stats.append((yaw, int((a & ~b).sum()), int((~a & b).sum()), int((a & b).sum())))
def row(ims):
    Wt = sum(i.size[0] for i in ims); c = Image.new("RGB", (Wt, HT), (255, 255, 255)); x = 0
    for i in ims: c.paste(i, (x, 0)); x += i.size[0]
    return c
row(out).save(R + P + "_나란히.png"); row(ov).save(R + P + "_겹침.png")
for y, ra, mb, both in stats: print("방향", y, "시트에만(빨강)", ra, "3D에만(파랑)", mb, "겹침률 %.3f" % (both / (both + ra + mb)))
