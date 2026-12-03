// 나도 대표 캐릭터로 그림 만들기: 기준 그림(design/mascot/시안1_기본전신.png, git 밖)을 참조로 넣어 같은 얼굴·옷을 유지한다
//   node tools/ref-sort/mascot.js sheet [키...] [--force]   캐릭터 시트 → design/mascot/sheet/<키>.jpg
// - fal Seedream 5 Lite 편집(참조 그림 + 글). 장당 약 $0.035. 키는 홈 폴더 .fal-key (저장소에 넣지 않음)
// - 모든 연령용. 살아 있는 작가 이름으로 흉내 내지 않는다
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const falKey = (...a) => require('./make-style-samples').falKey(...a); // 늦게 불러 순환 참조를 피한다

const EDIT_MODEL = 'fal-ai/bytedance/seedream/v5/lite/edit';
const ROOT_MAIN = process.env.NADO_MAIN_DIR || 'C:/project-app/project-nado';
const MASCOT_DIR = path.join(ROOT_MAIN, 'design', 'mascot');
const REF = path.join(MASCOT_DIR, '시안1_기본전신.png');

// 캐릭터 설명 (모든 그림에 같은 글: 얼굴·옷이 흔들리지 않게)
const CHARACTER = 'The same woman as in the reference image: an adult woman in her mid-twenties (a rookie drama writer just out of college), cheerful, with a light-brown short bob just above the shoulders, bright green eyes, a black ink dip pen tucked behind her right ear, wearing her favorite sailor-style cosplay outfit: a short-sleeved white sailor top with a navy collar with white stripes and a red scarf, a navy pleated skirt just above the knees, white knee socks and brown loafers. Keep her face, hair, eye color, pen and outfit exactly the same as the reference.';
const SAFE = 'Adult woman in a modest cosplay outfit, all-ages content, no text, no watermark, no signature.';

const SHEET = {
  front: 'Full-body character turnaround view: standing straight facing the viewer, arms relaxed at her sides, gentle hopeful smile. Plain white background, clean anime illustration like the reference.',
  side: 'Full-body character turnaround view: standing in exact side profile facing left, arms relaxed, the ink pen behind her right ear not visible from this side is fine. Plain white background, clean anime illustration like the reference.',
  back: 'Full-body character turnaround view: seen from directly behind, standing straight, the back of the sailor collar and the bob haircut clearly visible. Plain white background, clean anime illustration like the reference.',
  joy: 'Head-and-shoulders portrait, facing the viewer: bright joyful laugh, eyes smiling. Plain white background.',
  hope: 'Head-and-shoulders portrait, facing the viewer: hopeful dreamy look, eyes shining, looking slightly upward. Plain white background.',
  focus: 'Head-and-shoulders portrait, facing the viewer: focused serious expression, slight frown of concentration, as if drawing. Plain white background.',
  surprise: 'Head-and-shoulders portrait, facing the viewer: surprised, eyes wide, mouth open in a small "oh". Plain white background.',
  sad: 'Head-and-shoulders portrait, facing the viewer: sad, eyes lowered, a small tear, lips pressed. Plain white background.',
  angry: 'Head-and-shoulders portrait, facing the viewer: puffed-cheek pouting anger, cute and comedic, eyebrows down. Plain white background.',
  tied: 'Upper-body portrait, three-quarter view: her hair is tied up in a small bun at the back, held in place with her black ink dip pen stuck through the bun, a few loose strands, rolling up her mood to work, confident smile. Plain white background.',
};

function refDataUri() {
  // 참조 그림을 긴 변 1024 JPEG 로 줄여 data URI 로 (보내는 양 줄이기)
  const py = 'import sys,io,base64\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nim.thumbnail((1024,1024))\nb=io.BytesIO()\nim.save(b,"JPEG",quality=90)\nprint(base64.b64encode(b.getvalue()).decode())';
  return 'data:image/jpeg;base64,' + execFileSync('python', ['-c', py, REF], { maxBuffer: 1 << 26 }).toString().trim();
}

async function editWithRef(prompt, key, ref = refDataUri(), size = { width: 1024, height: 1024 }) {
  const r = await fetch('https://fal.run/' + EDIT_MODEL, {
    method: 'POST', headers: { Authorization: 'Key ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, image_urls: [ref], image_size: size, num_images: 1, enable_safety_checker: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.images || !j.images[0]) throw new Error(`fal 오류 ${r.status}: ${JSON.stringify(j).slice(0, 200)}`);
  const img = await fetch(j.images[0].url);
  if (!img.ok) throw new Error('그림 받기 실패 ' + img.status);
  return { buf: Buffer.from(await img.arrayBuffer()), seed: j.seed };
}

async function sheet(args) {
  const key = falKey();
  if (!key) throw new Error('fal 키가 없어요 (홈 폴더의 .fal-key 또는 FAL_KEY)');
  const out = path.join(MASCOT_DIR, 'sheet');
  fs.mkdirSync(out, { recursive: true });
  const force = args.includes('--force'), only = args.filter(a => !a.startsWith('--'));
  const ref = refDataUri();
  const todo = Object.keys(SHEET).filter(k => (!only.length || only.includes(k)) && (force || !fs.existsSync(path.join(out, k + '.jpg'))));
  const metaFile = path.join(out, 'sheet.json');
  const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  let i = 0;
  const work = async () => {
    while (i < todo.length) {
      const k = todo[i++];
      const full = ['front', 'side', 'back'].includes(k);
      const prompt = `${SHEET[k]} ${CHARACTER} ${SAFE}`;
      try {
        const { buf, seed } = await editWithRef(prompt, key, ref, full ? { width: 768, height: 1365 } : { width: 1024, height: 1024 });
        fs.writeFileSync(path.join(out, k + '.jpg'), buf);
        meta[k] = { tool: 'fal Seedream 5 Lite 편집', model: EDIT_MODEL, ref: path.basename(REF), seed, prompt, made: new Date().toISOString().slice(0, 10) };
        console.log('✓ ' + k);
      } catch (e) { console.log(`✗ ${k}: ${e.message}`); }
    }
  };
  await Promise.all([work(), work(), work()]);
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1) + '\n');
}

if (require.main === module) {
  const [cmd, ...args] = process.argv.slice(2);
  (cmd === 'sheet' ? sheet(args) : Promise.reject(new Error('명령: sheet'))).catch(e => { console.error(e.message); process.exitCode = 1; });
}
module.exports = { CHARACTER, SAFE, SHEET, EDIT_MODEL, MASCOT_DIR, REF, refDataUri, editWithRef };
