import sys, os, json
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from fal import run, save, data_uri
S = os.path.dirname(os.path.abspath(__file__))
METHOD, OUT = sys.argv[1], sys.argv[2]
REF = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(OUT, exist_ok=True)
DESC = ("17-year-old Korean girl Kang Haru, slim, shoulder-length brown bob, dark brown tired wary eyes, "
        "grey short-sleeve t-shirt, worn jeans, black backpack, red hair tie on her wrist")
STYLE = "Korean webtoon color illustration, realistic proportions, cinematic composition, desaturated colors."
CUTS = {
 'cut1_골목': "Night back alley of a Korean nightlife district, blue darkness and orange streetlight, neon signs. Medium shot: she glances back over her shoulder in fear while walking away.",
 'cut2_차안': "Night, inside a grey SUV, passenger seat. Close-up: she leans her head on the window, orange streetlights passing outside, exhausted eyes.",
 'cut3_휴게소': "Highway rest area at dawn. Half body, three-quarter view: she sits on a curb eating a triangle kimbap, wary glance to the side.",
 'cut4_바다': "West Sea beach in Chungnam at sunset, warmer brighter colors. Medium shot: wind in her hair, she turns toward the viewer with a faint, uncertain smile.",
}
LORA = None
if METHOD.startswith('lora'):
    LORA = json.load(open(os.path.join(S, 'train_result.json')))['lora_file']['url']
SIZE = {'width': 1024, 'height': 1360}
SAME = "The same girl as in the reference images, keep her face, hair and outfit identical: "
def payload(cut):
    if METHOD == 'ref1':      # (가) 기준 그림 1장
        return 'fal-ai/bytedance/seedream/v5/lite/edit', {
            'prompt': SAME + DESC + '. ' + CUTS[cut] + ' ' + STYLE, 'image_urls': [data_uri(REF)], 'image_size': SIZE}
    if METHOD == 'sheet4':    # (다) 캐릭터 시트 4장
        refs = [REF] + [os.path.join(S, 'set', n) for n in ('05_face.jpg', '02_34.jpg', '04_back.jpg')]
        return 'fal-ai/bytedance/seedream/v5/lite/edit', {
            'prompt': SAME + DESC + '. ' + CUTS[cut] + ' ' + STYLE, 'image_urls': [data_uri(r) for r in refs], 'image_size': SIZE}
    if METHOD == 'lora':      # (나) LoRA만
        return 'blackforestlabs/flux-3/klein/text-to-image/lora', {
            'prompt': 'haru_nado girl, ' + DESC + '. ' + CUTS[cut] + ' ' + STYLE, 'loras': [{'path': LORA, 'scale': 1}],
            'image_size': SIZE, 'output_format': 'jpeg'}
    if METHOD == 'lora_ref':  # (나)+(가) LoRA + 기준 그림
        return 'blackforestlabs/flux-3/klein/edit-image/lora', {
            'prompt': 'haru_nado girl, the girl from the first image: ' + DESC + '. ' + CUTS[cut] + ' ' + STYLE,
            'image_urls': [data_uri(REF)], 'loras': [{'path': LORA, 'scale': 1}], 'image_size': SIZE, 'output_format': 'jpeg'}
log = {}
def one(cut):
    ep, p = payload(cut)
    try:
        r, sec = run(ep, p)
        save(r['images'][0]['url'], os.path.join(OUT, cut + '.jpg'))
        log[cut] = sec
    except Exception as e:
        log[cut] = 'ERR ' + str(e)[:200]
    print(cut, log[cut], flush=True)
with ThreadPoolExecutor(4) as ex:
    list(ex.map(one, CUTS))
json.dump(log, open(os.path.join(OUT, 'log.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
