import sys, os, json
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from fal import run, save, data_uri

REF = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
BASE = ("The same girl as in the reference image, keep her face, hair and outfit identical: "
        "17-year-old Korean girl, slim, shoulder-length brown bob, dark brown tired wary eyes, "
        "grey short-sleeve t-shirt, worn jeans, black backpack, red hair tie on her wrist. "
        "Korean webtoon color illustration, desaturated colors. ")
SHOTS = {
 '01_front': ('full body, front view, standing, plain light grey background', 'full body, front view, standing, plain background'),
 '02_34': ('full body, three-quarter view, standing, plain light grey background', 'full body, three-quarter view, plain background'),
 '03_side': ('full body, side profile, walking, plain light grey background', 'full body, side profile, walking, plain background'),
 '04_back': ('full body, back view showing the black backpack, plain light grey background', 'full body, back view, plain background'),
 '05_face': ('close-up of her face, front view, neutral wary expression, plain background', 'face close-up, front, neutral wary expression'),
 '06_angry': ('close-up of her face, angry glaring expression, plain background', 'face close-up, angry glaring'),
 '07_cry': ('close-up of her face, crying silently with tears, plain background', 'face close-up, crying silently with tears'),
 '08_smile': ('close-up of her face, three-quarter view, small faint smile, plain background', 'face close-up, three-quarter, faint smile'),
 '09_surprise': ('close-up of her face, three-quarter view, surprised and scared, plain background', 'face close-up, surprised and scared'),
 '10_sit': ('sitting on a bus stop bench at night, holding her backpack on her lap, streetlight', 'sitting on a bus stop bench at night, backpack on lap'),
 '11_wrist': ('upper body, looking down at the red hair tie on her wrist, soft morning light, simple room', 'upper body, looking down at the red hair tie on her wrist, room'),
 '12_window': ('upper body, side profile, looking out of a car window, daylight', 'upper body, side profile, looking out a car window, daylight'),
}
ref = data_uri(REF)
log = {}
def one(k):
    p, cap = SHOTS[k]
    r, sec = run('fal-ai/bytedance/seedream/v5/lite/edit',
                 {'prompt': BASE + p, 'image_urls': [ref], 'image_size': {'width': 1024, 'height': 1360}})
    save(r['images'][0]['url'], os.path.join(OUT, k + '.jpg'))
    open(os.path.join(OUT, k + '.txt'), 'w', encoding='utf-8').write('haru_nado girl, ' + cap)
    log[k] = sec
    print(k, sec, flush=True)
with ThreadPoolExecutor(6) as ex:
    list(ex.map(one, SHOTS))
json.dump(log, open(os.path.join(OUT, 'log.json'), 'w'), indent=1)
