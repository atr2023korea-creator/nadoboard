// 그림체 견본 그림 만들기: fal 의 Seedream 5 Lite (장당 약 $0.035)
//   node tools/ref-sort/make-style-samples.js [키...] [--force]
// - fal 키: 환경 변수 FAL_KEY, 없으면 홈 폴더의 .fal-key 파일 (저장소에 절대 넣지 않음)
// - 원본(1024px)은 <보관함>/style-samples/ 에(저장소 밖), 편집기용 작은 그림(256px webp)은 tools/ref-sort/style-samples/ 에
// - 그림마다 그림체 값·만든 도구·프롬프트를 style-samples/samples.json 에 적는다
// - 작게 줄이기는 파이썬 Pillow 를 쓴다 (개발자 도구라 의존성을 늘리지 않으려고)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { prompts } = require('./style-samples');
const lib = require('./lib');

const MODEL = 'fal-ai/bytedance/seedream/v5/lite/text-to-image';
const OUT = path.join(__dirname, 'style-samples');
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
function shrink(src, dst) {
  const py = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nim.thumbnail((%d,%d))\nim.save(sys.argv[2],"WEBP",quality=80,method=6)'.replace(/%d/g, SIZE);
  execFileSync('python', ['-c', py, src, dst]);
}

async function main(args) {
  const key = falKey();
  if (!key) throw new Error('fal 키가 없어요 (홈 폴더의 .fal-key 또는 FAL_KEY)');
  const force = args.includes('--force'), only = args.filter(a => !a.startsWith('--'));
  const src = path.join(lib.refsDir(), 'style-samples');
  fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
  const metaFile = path.join(OUT, 'samples.json');
  const meta = lib.readJson(metaFile, { about: '', items: [] });
  meta.about = '그림체 견본: 직접 만든 그림(AI 생성), 모두 같은 장면. 그림체 값은 tools/ref-sort/taxonomy.js 의 style';
  const todo = prompts().filter(p => (!only.length || only.includes(p.key)) && (force || !fs.existsSync(path.join(OUT, p.key + '.webp'))));
  let i = 0;
  const work = async () => {
    while (i < todo.length) {
      const p = todo[i++];
      try {
        const { buf, seed } = await generate(p.prompt, key);
        const big = path.join(src, p.key + '.jpg');
        fs.writeFileSync(big, buf);
        shrink(big, path.join(OUT, p.key + '.webp'));
        meta.items = meta.items.filter(x => x.key !== p.key);
        meta.items.push({ key: p.key, ko: p.ko, en: p.en, source: '직접 만든 것(AI 생성)', tool: 'fal Seedream 5 Lite', model: MODEL, seed, prompt: p.prompt, made: new Date().toISOString().slice(0, 10), file: p.key + '.webp' });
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
module.exports = { falKey, MODEL, SIZE };
