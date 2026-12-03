# 웃음 시트 4방향으로 Meshy v7.1 멀티 이미지 → 3D (대표님 직접 허락 2026-12-03, 1회)
import sys, json, os
sys.path.insert(0, r'C:\project-app\project-nado\.claude\worktrees\desktop-d54009\ikhim\tools')
from fal import run, save, data_uri
O = r'C:\Users\pc\Documents\Codex\2026-12-03\new-chat\outputs'
imgs = [data_uri(os.path.join(O, '나도리-웃음_%s.jpg' % k)) for k in ('front', 'left', 'back', 'right')]
payload = {'image_urls': imgs, 'should_texture': True, 'enable_pbr': False, 'enable_rigging': True,
           'pose_mode': 'a-pose', 'topology': 'triangle', 'target_polycount': 50000}
r, sec = run('fal-ai/meshy/v7.1/multi-image-to-3d', payload, poll=10)
json.dump(r, open(os.path.join(O, '나도리-웃음_meshy_응답.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('SEC', sec, 'KEYS', list(r.keys()))
def walk(x, path=''):
    if isinstance(x, dict):
        for k, v in x.items(): walk(v, path + '/' + k)
    elif isinstance(x, list):
        for i, v in enumerate(x): walk(v, path + '/%d' % i)
    elif isinstance(x, str) and x.startswith('http'):
        print('URL', path, x[:120])
walk(r)
