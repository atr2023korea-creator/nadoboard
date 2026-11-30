import sys, os, json, zipfile, glob, io, time
sys.path.insert(0, os.path.dirname(__file__))
from fal import run, upload
from PIL import Image
S = os.path.dirname(os.path.abspath(__file__))
zp = os.path.join(S, 'haru_set.zip')
with zipfile.ZipFile(zp, 'w') as z:
    for f in sorted(glob.glob(os.path.join(S, 'set', '*.jpg'))):
        im = Image.open(f).convert('RGB'); im.thumbnail((1024, 1024))
        b = io.BytesIO(); im.save(b, 'JPEG', quality=92)
        z.writestr(os.path.basename(f), b.getvalue())
        z.write(f[:-4] + '.txt', os.path.basename(f)[:-4] + '.txt')
url = upload(zp, 'application/zip')
print('zip', url, flush=True)
r, sec = run('blackforestlabs/flux-3/klein/base/trainer',
             {'images_data_url': url, 'trigger_phrase': 'haru_nado girl', 'steps': 1000}, poll=15)
r['_sec'] = sec
json.dump(r, open(os.path.join(S, 'train_result.json'), 'w'), indent=1)
print('done', sec, json.dumps(r)[:600])
