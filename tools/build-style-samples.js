// 그림체 견본 그림(직접 만든 것, AI 생성)을 편집기의 그림체 고르기에 넣는다.
// 원본: tools/ref-sort/style-samples/samples.json 과 <키>.webp (레퍼런스 분류 세션이 만듦). 사용자가 "use" 로 고른 것만.
// 편집기는 파일 하나로 돌아야 하므로(데스크톱판·아티팩트) 그림은 data:image 로 한 줄에 넣는다. 원본이 없으면 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const dir = path.join(ROOT, 'tools', 'ref-sort', 'style-samples'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(path.join(dir, 'samples.json'))) { console.log('그림체 견본: 원본 없음, 그대로 둠'); process.exit(0); }
const { items } = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
const out = [];
for (const x of items || []) {
  if (x.pick !== 'use' || !/^[\w-]+$/.test(x.key || '') || !/^[\w-]+\.webp$/.test(x.file || '')) continue;
  const f = path.join(dir, x.file); if (!fs.existsSync(f)) continue;
  // 그림체 칸에 넣을 설명 = 프롬프트의 그림체 부분 (장면·인물 설명 앞까지)
  // 나도리 견본처럼 '이 캐릭터를 다음 그림체로 다시 그려라: ' 머리말이 붙은 것은 떼어 낸다
  const desc = String(x.prompt || '').replace(/^Redraw this character[^:]*:\s*/i, '').split(/ (?:Upper-body|Full-body|Half-body)/)[0].trim();
  out.push({ k: x.key, ko: x.ko, en: x.en, d: desc, img: 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64') });
}
const html = fs.readFileSync(file, 'utf8');
const re = /(const STYLE_SAMPLES = )\[[^\n]*\](;)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 STYLE_SAMPLES 줄이 없음');
const next = html.replace(re, (_, a, b) => a + JSON.stringify(out) + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`그림체 견본: ${out.length}장${next !== html ? ' (바꿈)' : ''}`);
