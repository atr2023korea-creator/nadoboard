// 카메라 견본(나도리 한 명, 같은 장면에서 카메라만 바꿈, 직접 만든 그림·AI 생성)을 편집기의 '카메라 고르기'에 넣는다.
// 원본: tools/ref-sort/camera-samples/samples.json 과 <키>.webp. tip.ko/tip.en = 그 샷·앵글의 연출 뜻 (말풍선)
// 편집기는 파일 하나로 돌아야 하므로 그림은 data:image 로 한 줄에 넣는다. 원본이 없으면 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const dir = path.join(ROOT, 'tools', 'ref-sort', 'camera-samples'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(path.join(dir, 'samples.json'))) { console.log('카메라 견본: 원본 없음, 그대로 둠'); process.exit(0); }
const { items } = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
const out = [];
for (const x of items || []) {
  if (!/^[\w-]+$/.test(x.key || '') || !x.ko || !x.en) continue;
  const f = path.join(dir, /^[\w-]+\.webp$/.test(x.file || '') ? x.file : x.key + '.webp'); if (!fs.existsSync(f)) continue;
  out.push({ k: x.key, ko: x.ko, en: x.en, tip: { ko: x.tip?.ko || '', en: x.tip?.en || '' }, img: 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64') });
}
const html = fs.readFileSync(file, 'utf8');
const re = /(const CAMERA_SAMPLES = )\[[^\n]*\](;)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 CAMERA_SAMPLES 줄이 없음');
const next = html.replace(re, (_, a, b) => a + JSON.stringify(out) + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`카메라 견본: ${out.length}장${next !== html ? ' (바꿈)' : ''}`);
