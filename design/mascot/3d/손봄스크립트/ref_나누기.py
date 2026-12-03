import numpy as np, sys
from PIL import Image
from scipy import ndimage
src, out = sys.argv[1], sys.argv[2]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
lum = a.mean(2); mx = a.max(2); mn = a.min(2); sat = (mx - mn) / np.maximum(mx, 1e-4)
white = (lum > 0.90) & (sat < 0.10)
lab, n = ndimage.label(white)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(border))
bg = ndimage.binary_opening(bg, iterations=1)
cls = np.full(lum.shape, 2, np.uint8)                       # 2 = 얼굴·피부 쪽
hair = (a[..., 0] - a[..., 2] > 0.28) & (lum < 0.78)
cls[hair] = 1                                               # 1 = 머리
cls[lum < 0.25] = 3                                         # 3 = 선(어디에나)
yy, xx = np.mgrid[0:lum.shape[0], 0:lum.shape[1]]
inner = (np.abs(xx - 958) < 118) & (yy > 340) & (yy < 565)
cls[white & ~inner] = 0
cls[bg] = 0                                                 # 0 = 배경
np.savez_compressed(out, rgb=a, cls=cls)
print("저장", a.shape, {k: int((cls == k).sum()) for k in range(4)})
