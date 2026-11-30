// 선 견본(직접 만든 그림, AI 생성)을 편집기의 그림체 고르기에 '선 느낌'으로 넣는다.
// 원본: tools/ref-sort/line-samples/samples.json 과 <키>.zoom.webp (얼굴·손 확대 — 확대가 아니면 선 질감이 안 보임).
// 편집기는 파일 하나로 돌아야 하므로(데스크톱판·아티팩트) 그림은 data:image 로 한 줄에 넣는다. 원본이 없으면 그대로 둔다.
// words = 그림 AI 프롬프트에 붙일 낱말 (고르면 그림체 칸에 '선: words' 로 들어간다)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const dir = path.join(ROOT, 'tools', 'ref-sort', 'line-samples'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(path.join(dir, 'samples.json'))) { console.log('선 견본: 원본 없음, 그대로 둠'); process.exit(0); }
const { items } = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
const out = [];
for (const x of items || []) {
  if (!/^[\w-]+$/.test(x.key || '') || !x.words) continue;
  const f = path.join(dir, x.key + '.zoom.webp'); if (!fs.existsSync(f)) continue;
  out.push({ k: x.key, ko: x.ko, en: x.en, w: String(x.words).trim(), img: 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64') });
}
const html = fs.readFileSync(file, 'utf8');
const re = /(const LINE_SAMPLES = )\[[^\n]*\](;)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 LINE_SAMPLES 줄이 없음');
const next = html.replace(re, (_, a, b) => a + JSON.stringify(out) + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`선 견본: ${out.length}장${next !== html ? ' (바꿈)' : ''}`);
