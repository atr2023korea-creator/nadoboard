// 견본 그림 만들기: 나도 대표 캐릭터 「나도리」 기준 그림을 참조로 넣어 fal Seedream 5 Lite 편집 (장당 약 $0.035)
//   node tools/ref-sort/make-style-samples.js [키...] [--force] [--set line|camera]
// - --set line: 선 견본(line-samples.js → line-samples/). 없으면 그림체 견본(style-samples.js → style-samples/)
// - fal 키: 환경 변수 FAL_KEY, 없으면 홈 폴더의 .fal-key 파일 (저장소에 절대 넣지 않음)
// - 원본(1024px)은 <보관함>/style-samples/ 에(저장소 밖), 편집기용 작은 그림(256px webp)은 tools/ref-sort/style-samples/ 에
// - 그림마다 그림체 값·만든 도구·프롬프트를 style-samples/samples.json 에 적는다
// - 작게 줄이기는 파이썬 Pillow 를 쓴다 (개발자 도구라 의존성을 늘리지 않으려고)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const lib = require('./lib');

// 그림 만들기는 mascot.js 의 editWithRef (나도리 기준 그림을 참조로). 순환 참조를 피해 함수 안에서 부른다
const refDataUri = (...a) => require('./mascot').refDataUri(...a), editWithRef = (...a) => require('./mascot').editWithRef(...a);
const EDIT_MODEL = 'fal-ai/bytedance/seedream/v5/lite/edit';
const MODEL = 'fal-ai/bytedance/seedream/v5/lite/text-to-image';
// 견본 묶음: 그림체(style)·선(line)
const SETS = {
  style: { mod: './style-samples', dir: 'style-samples', about: '그림체 견본: 직접 만든 그림(AI 생성), 모두 같은 장면. 그림체 값은 tools/ref-sort/taxonomy.js 의 style' },
  // zoom: 원본에서 얼굴·머리카락 부분을 잘라 같은 256px 로 (선의 질감은 확대해야 보여서) → <키>.zoom.webp
  camera: { mod: './camera-samples', dir: 'camera-samples', about: '카메라 견본: 나도리 한 명, 같은 장면에서 카메라만 바꿈. 값은 tools/ref-sort/taxonomy.js 의 camera, tip 은 그 샷·앵글의 연출 뜻(한·영)' },
  line: { mod: './line-samples', dir: 'line-samples', zoom: [0.30, 0.18, 0.70, 0.58], about: '선 견본: 직접 만든 그림(AI 생성), 모두 같은 얼굴·손 확대. 선 값은 tools/ref-sort/taxonomy.js 의 line, words 는 그림 AI 프롬프트에 붙일 낱말' },
};
const SIZE = 256;

function falKey(env = process.env) {
  if (env.FAL_KEY) return env.FAL_KEY.trim();
  try { return fs.readFileSync(path.join(os.homedir(), '.fal-key'), 'utf8').trim(); } catch { return ''; }
}
async function generate(prompt, key) {
  const r = await fetch('https://fal.run/' + MODEL, {
    method: 'POST', headers: { Authorization: 'Key ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, image_size: { width: 1024, height: 1024 }, num_images: 1, enable_safety_checker: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.images || !j.images[0]) throw new Error(`fal 오류 ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
  const img = await fetch(j.images[0].url);
  if (!img.ok) throw new Error('그림 받기 실패 ' + img.status);
  return { buf: Buffer.from(await img.arrayBuffer()), seed: j.seed };
}
// box: [왼, 위, 오른, 아래] 비율이 있으면 그 부분을 잘라 SIZE 정사각형으로 (확대)
function shrink(src, dst, box) {
  const py = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nb=[float(v) for v in sys.argv[3:]]\nif b:\n w,h=im.size\n im=im.crop((int(w*b[0]),int(h*b[1]),int(w*b[2]),int(h*b[3]))).resize((%d,%d),Image.LANCZOS)\nelse:\n im.thumbnail((%d,%d))\nim.save(sys.argv[2],"WEBP",quality=82,method=6)'.replace(/%d/g, SIZE);
  execFileSync('python', ['-c', py, src, dst, ...(box || []).map(String)]);
}

async function main(args) {
  const key = falKey();
  if (!key) throw new Error('fal 키가 없어요 (홈 폴더의 .fal-key 또는 FAL_KEY)');
  const si = args.indexOf('--set'), setName = si >= 0 ? args[si + 1] : 'style', set = SETS[setName];
  if (!set) throw new Error('모르는 견본 묶음: ' + setName);
  const { prompts } = require(set.mod), OUT = path.join(__dirname, set.dir);
  const force = args.includes('--force'), only = args.filter((a, i) => !a.startsWith('--') && !(si >= 0 && i === si + 1));
  const src = path.join(lib.refsDir(), set.dir);
  fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
  const metaFile = path.join(OUT, 'samples.json');
  const meta = lib.readJson(metaFile, { about: '', items: [] });
  meta.about = set.about;
  const ref = refDataUri(); // 나도 대표 캐릭터 기준 그림 (모든 견본을 같은 인물로)
  const todo = prompts().filter(p => (!only.length || only.includes(p.key)) && (force || !fs.existsSync(path.join(OUT, p.key + '.webp'))));
  let i = 0;
  const work = async () => {
    while (i < todo.length) {
      const p = todo[i++];
      try {
        const { buf, seed } = p.mode === 'text' ? await generate(p.prompt, key) : await editWithRef(p.prompt, key, ref);
        const big = path.join(src, p.key + '.jpg');
        fs.writeFileSync(big, buf);
        shrink(big, path.join(OUT, p.key + '.webp'));
        if (set.zoom) shrink(big, path.join(OUT, p.key + '.zoom.webp'), set.zoom);
        const old = meta.items.find(x => x.key === p.key); // 사용자가 고른 결과(pick)는 이어 둔다 (편집기 빌드가 use 만 넣으므로)
        meta.items = meta.items.filter(x => x.key !== p.key);
        meta.items.push({ key: p.key, ko: p.ko, en: p.en, ...(p.words ? { words: p.words } : {}), ...(p.tip ? { tip: p.tip } : {}), source: '직접 만든 것(AI 생성)', tool: p.mode === 'text' ? 'fal Seedream 5 Lite (나도리 생김새를 글로)' : 'fal Seedream 5 Lite 편집 (나도리 참조)', model: p.mode === 'text' ? MODEL : EDIT_MODEL, seed, prompt: p.prompt, made: new Date().toISOString().slice(0, 10), file: p.key + '.webp', ...(set.zoom ? { zoom: p.key + '.zoom.webp' } : {}), ...(old && old.pick ? { pick: old.pick } : {}) });
        console.log(`✓ ${p.key} ${p.ko}`);
      } catch (e) { console.log(`✗ ${p.key}: ${e.message}`); }
    }
  };
  await Promise.all([work(), work(), work()]);
  const order = prompts().map(p => p.key);
  meta.items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1) + '\n');
  console.log(`견본 ${meta.items.length}/${order.length}장 → ${OUT}`);
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { falKey, MODEL, SIZE, SETS };
