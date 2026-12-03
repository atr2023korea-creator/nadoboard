# 나도리 3면 시트(앞·옆·뒤)로 TRELLIS 모양 만들기 (메시만, 무늬는 블렌더에서 입힘)
import os, sys
os.environ['ATTN_BACKEND'] = 'xformers'
os.environ['SPARSE_ATTN_BACKEND'] = 'xformers'
os.environ['SPCONV_ALGO'] = 'native'
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'TRELLIS'))
import numpy as np
from PIL import Image
from scipy import ndimage
import types
from unittest.mock import MagicMock
sys.modules['open3d'] = MagicMock()
import torch, trimesh
from trellis.pipelines import TrellisImageTo3DPipeline

SH = r"C:\project-app\project-nado\design\mascot\sheet"
OUT = os.path.dirname(__file__)
seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1

def cutout(fn):
    im = Image.open(os.path.join(SH, fn)).convert('RGB')
    im = im.resize((im.width * 1400 // im.height, 1400), Image.Resampling.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    white = a.min(2) > 0.92
    lab, _ = ndimage.label(white)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    bg = ndimage.binary_opening(bg, iterations=1)
    alpha = (~bg).astype(np.uint8) * 255
    rgba = np.dstack([np.asarray(im), alpha])
    o = Image.fromarray(rgba, 'RGBA'); o.save(os.path.join(OUT, 'in_' + fn.replace('.jpg', '.png')))
    return o

imgs = [cutout(f) for f in ('front.jpg', 'side.jpg', 'back.jpg')]
pipe = TrellisImageTo3DPipeline.from_pretrained("microsoft/TRELLIS-image-large")
for k in ('slat_decoder_gs', 'slat_decoder_rf'):
    pipe.models.pop(k, None)
pipe.cuda()
out = pipe.run_multi_image(imgs, seed=seed, formats=['mesh'],
    sparse_structure_sampler_params={"steps": 25, "cfg_strength": 7.5},
    slat_sampler_params={"steps": 25, "cfg_strength": 3})
m = out['mesh'][0]
v = m.vertices.detach().cpu().numpy(); f = m.faces.detach().cpu().numpy()
trimesh.Trimesh(v, f, process=False).export(os.path.join(OUT, f'나도리_trellis_s{seed}.obj'))
print("DONE", v.shape, f.shape, "VRAM peak GB", round(torch.cuda.max_memory_allocated() / 1e9, 2))
