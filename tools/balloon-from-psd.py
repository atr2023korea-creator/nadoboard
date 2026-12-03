# 산 말풍선 모음(PSD, 말풍선 하나 = 레이어 하나)을 나도 "말풍선 붓"(SVG, NDC-SPEC '말풍선 붓')으로 바꾼다.
#   python -I tools/balloon-from-psd.py 출력폴더 이름앞 파일1.psd [파일2.psd ...]
#   → 출력폴더/assets/말풍선_<이름>.svg  +  출력폴더/말풍선목록.md (작품설정.md의 ## 말풍선에 붙일 줄)  +  출력폴더/미리보기.png
# 하는 일: 레이어의 칠해진 자리(투명도)를 따서 → 가는 꼬리(가장 큰 가는 돌기 하나)를 떼고 → 테두리를 선으로 따라 0~100 좌표의 SVG로.
# 꼬리는 나도 웹툰뷰어가 따로 그린다 (자리·휨·길이 조절). 검은 바탕 말풍선은 data-dark="1".
# 주의: 산 소재로 만든 붓은 산 사람(회사) 작품에만 쓴다. 저장소·앱 기본 목록에 넣지 않는다 (재배포).
# 필요한 것: Pillow (PSD 레이어 읽기)
import sys, os
from collections import deque
from PIL import Image, ImageFilter, ImageDraw

WORK = 300   # 따라 그리기 크기(긴 변 px)

def layers(path):
    # Pillow는 레이어 픽셀을 제대로 못 푸는 PSD가 있어서, 레이어의 자리(상자)만 읽고
    # 합쳐진 그림에서 그 자리를 잘라 바탕색(회색 용지)과 다른 곳을 칠해진 곳으로 본다
    im = Image.open(path)
    comp = im.convert('RGB')
    bg = comp.getpixel((3, 3))
    out = []
    for i, L in enumerate(im.layers):
        name = L[0].encode('latin1').decode('cp949', 'replace')
        x0, y0, x1, y1 = L[2]
        if i == 0 and (name in ('용지', '배경', 'Paper', 'Background') or (x1 - x0) * (y1 - y0) > comp.width * comp.height * .5): continue
        crop = comp.crop((x0, y0, x1, y1))
        a = crop.point(lambda v: v).convert('RGB')
        alpha = Image.new('L', crop.size, 0)
        px, ap = crop.load(), alpha.load()
        for y in range(crop.height):
            for x in range(crop.width):
                r, g, b = px[x, y]
                if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > 45: ap[x, y] = 255
        lay = crop.convert('RGBA'); lay.putalpha(alpha)
        out.append((name, lay))
    return out

def components(mask, W, H):
    seen = bytearray(W * H); comps = []
    for s in range(W * H):
        if not mask[s] or seen[s]: continue
        q = deque([s]); seen[s] = 1; c = []
        while q:
            p = q.popleft(); c.append(p); x, y = p % W, p // W
            for n in ((p - 1) if x else -1, (p + 1) if x < W - 1 else -1, (p - W) if y else -1, (p + W) if y < H - 1 else -1):
                if n >= 0 and mask[n] and not seen[n]: seen[n] = 1; q.append(n)
        comps.append(c)
    return comps

def trace(mask, W, H):
    # 칠해진 덩어리 중 가장 큰 것의 바깥 테두리 (Moore 이웃 따라가기)
    big = max(components(mask, W, H), key=len)
    keep = bytearray(W * H)
    for p in big: keep[p] = 1
    start = min(big)   # 맨 위 줄의 맨 왼쪽 점
    sx, sy = start % W, start // W
    # 시계 방향 이웃: 위, 오른쪽 위, 오른쪽, 오른쪽 아래, 아래, 왼쪽 아래, 왼쪽, 왼쪽 위
    N8 = [(0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)]
    inside = lambda x, y: 0 <= x < W and 0 <= y < H and keep[y * W + x]
    pts = [(sx, sy)]; p = (sx, sy); b = (sx - 1, sy)   # b: 바로 전에 본 바깥 점
    for _ in range(W * H * 4):
        i0 = N8.index((b[0] - p[0], b[1] - p[1]))
        prev = b; nxt = None
        for k in range(1, 9):
            dx, dy = N8[(i0 + k) % 8]
            c = (p[0] + dx, p[1] + dy)
            if inside(*c): nxt = c; break
            prev = c
        if nxt is None: break
        b, p = prev, nxt
        if p == (sx, sy) and len(pts) > 2: break
        pts.append(p)
    return pts, keep

def rdp(pts, eps):
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1; L = (dx * dx + dy * dy) ** .5 or 1
    far, idx = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L
        if d > far: far, idx = d, i
    if far <= eps: return [pts[0], pts[-1]]
    return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)

def convert(lay):
    a = lay.getchannel('A')
    k = WORK / max(lay.size)
    w, h = max(8, round(lay.width * k)), max(8, round(lay.height * k))
    small = a.resize((w, h), Image.LANCZOS).point(lambda v: 255 if v > 110 else 0)
    pad = 12
    m = Image.new('L', (w + pad * 2, h + pad * 2), 0); m.paste(small, (pad, pad))
    W, H = m.size
    mb = m.tobytes()
    area = sum(1 for v in mb if v)
    mask = bytearray(1 if v else 0 for v in mb)
    # 옆 말풍선이 상자에 조금 걸쳐 들어온 조각은 먼저 지운다 (가장 큰 덩어리만)
    big = max(components(mask, W, H), key=len)
    mask = bytearray(W * H)
    for p in big: mask[p] = 1
    area = len(big)
    def opened(src, size):
        img = Image.frombytes('L', (W, H), bytes(255 if v else 0 for v in src))
        return img.filter(ImageFilter.MinFilter(size)).filter(ImageFilter.MaxFilter(size))
    def opened_diff(src, size):
        ob = opened(src, size).tobytes()
        return bytearray(1 if src[i] and not ob[i] else 0 for i in range(W * H))
    def depths(ob, comps, most):
        # 돌기마다 몸통(열린 모양)에서 가장 멀리 나간 거리 (한 칸씩 불려 가며 잼)
        dist = bytearray(W * H); cur = ob; obb = ob.tobytes()
        for i in range(W * H): dist[i] = 0 if obb[i] else 255
        for step in range(1, most + 1):
            cur = cur.filter(ImageFilter.MaxFilter(3)); cb = cur.tobytes()
            for c in comps:
                for p in c:
                    if dist[p] == 255 and cb[p]: dist[p] = step
        return [max(dist[p] for p in c) for c in comps]
    # 가는 돌기 찾기: 네모 열기(깎았다가 다시 불림)로 사라지는 부분. 가는 꼬리부터, 없으면 더 굵은 꼬리(손그림)까지
    # 손그림 다각형은 모서리도 조금씩 깎이므로 크기 대신 "몸통에서 얼마나 멀리 나갔나"(깊이)로 꼬리를 고른다:
    # 가장 깊은 돌기가 충분히 깊고 둘째보다 확실히 깊으면 꼬리 (가시 많은 말풍선은 가시 깊이가 비슷해서 남김)
    tail, size = None, 7
    for frac in (.085, .13, .18, .24):
        size = max(7, int(min(w, h) * frac) | 1)
        comps = [c for c in components(opened_diff(mask, size), W, H) if len(c) > area * .002]
        if not comps: continue
        dp = depths(opened(mask, size), comps, max(w, h) // 2)
        order = sorted(range(len(comps)), key=lambda i: dp[i], reverse=True)
        d1 = dp[order[0]]; d2 = dp[order[1]] if len(order) > 1 else 0
        by_size = sorted(comps, key=len, reverse=True)
        if d1 >= max(6, min(w, h) * .06) and d1 >= d2 * 1.5:
            tail = comps[order[0]]; break
        if len(by_size[0]) > area * .004 and (len(by_size) < 2 or len(by_size[0]) > len(by_size[1]) * 2.5):
            tail = by_size[0]; break
    if tail:
        for p in tail: mask[p] = 0
        # 꼬리 뿌리에 남은 혹: 꼬리 둘레에서만 한 번 더 크게 깎는다
        tx = [p % W for p in tail]; ty = [p // W for p in tail]
        r = size * 2
        bx0, bx1, by0, by1 = min(tx) - r, max(tx) + r, min(ty) - r, max(ty) + r
        d2 = opened_diff(mask, size * 2 + 1)
        for p in range(W * H):
            if d2[p] and bx0 <= p % W <= bx1 and by0 <= p // W <= by1: mask[p] = 0
    pts, keep = trace(mask, W, H)
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    # 닫힌 선은 시작점에서 가장 먼 점으로 둘로 나눠 줄인다 (시작=끝이면 줄이기 기준선이 없어짐)
    fi = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    simp = rdp(pts[:fi + 1], .7)[:-1] + rdp(pts[fi:] + [pts[0]], .7)[:-1]
    nx = lambda v: (v - x0) / ((x1 - x0) or 1) * 100
    ny = lambda v: (v - y0) / ((y1 - y0) or 1) * 100
    d = 'M' + 'L'.join(f'{nx(x):.1f} {ny(y):.1f}' for x, y in simp) + 'Z'
    # 검은 바탕인지: 안쪽 색의 밝기
    rgb = lay.convert('RGB').resize((w, h))
    inner = small.filter(ImageFilter.MinFilter(max(3, size // 2 | 1)))
    vals = [sum(rgb.getpixel((x, y))) / 3 for y in range(0, h, 3) for x in range(0, w, 3) if inner.getpixel((x, y))]
    dark = bool(vals) and sum(vals) / len(vals) < 90
    return d, dark, tail is not None, (simp, x0, y0, x1, y1)

def svg(d, dark):
    fill, stroke = ('#141414', '#141414') if dark else ('#fff', '#111')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" data-nado-balloon="0.1" data-pad="16 24" data-tail="tri"{" data-dark=\"1\"" if dark else ""}>'
            f'<path vector-effect="non-scaling-stroke" d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="2"/></svg>\n')

def main():
    out, prefix, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(os.path.join(out, 'assets'), exist_ok=True)
    lines, sheet = ['## 말풍선'], []
    for fi, f in enumerate(files, 1):
        for li, (name, lay) in enumerate(layers(f), 1):
            try:
                d, dark, cut, geo = convert(lay)
            except Exception as e:
                print('건너뜀', f, name, e); continue
            nm = f'{prefix}{fi}-{li:02d}'
            fn = f'말풍선_{nm}.svg'
            with open(os.path.join(out, 'assets', fn), 'w', encoding='utf-8') as fp: fp.write(svg(d, dark))
            lines.append(f'- {nm}: ![](assets/{fn})')
            sheet.append((nm, lay, geo, dark, cut))
    with open(os.path.join(out, '말풍선목록.md'), 'w', encoding='utf-8') as fp: fp.write('\n'.join(lines) + '\n')
    # 미리보기: 칸마다 왼쪽 = 원본, 오른쪽 = 따낸 붓 모양(꼬리 뗀 몸통). 꼬리를 뗀 것은 이름 옆에 *
    cell, cols = 130, 6
    rows = (len(sheet) + cols - 1) // cols
    pv = Image.new('RGB', (cols * cell * 2, rows * (cell + 16)), (90, 90, 90)); dr = ImageDraw.Draw(pv)
    for i, (nm, lay, (simp, x0, y0, x1, y1), dark, cut) in enumerate(sheet):
        cx, cy = i % cols * cell * 2, i // cols * (cell + 16)
        th = lay.copy(); th.thumbnail((cell - 16, cell - 16)); pv.paste(th, (cx + 8, cy + 8), th)
        bw, bh = (x1 - x0) or 1, (y1 - y0) or 1
        k = (cell - 16) / max(bw, bh)
        poly = [(cx + cell + 8 + (x - x0) * k, cy + 8 + (y - y0) * k) for x, y in simp]
        if len(poly) > 2: dr.polygon(poly, fill=(20, 20, 20) if dark else (255, 255, 255), outline=(255, 60, 60))
        dr.text((cx + 6, cy + cell + 1), nm + (' *' if cut else '') + (' D' if dark else ''), fill=(255, 255, 255))
    pv.save(os.path.join(out, '미리보기.png'))
    print('만듦', len(sheet), '개 →', out)

if __name__ == '__main__':
    main()
