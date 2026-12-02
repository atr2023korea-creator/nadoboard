// 공용 엔진(ndc-master.js = window.NadoMaster, ndc-memo.js = window.NadoMemo)을 편집기 안에 넣는다.
// 편집기는 파일 하나로 돌아야 하므로(웹·데스크톱·태블릿·아티팩트) 표시 두 줄 사이를 원본으로 바꿔 쓴다. 원본이 없으면 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const file = path.join(ROOT, 'nadoboard.html');
let html = fs.readFileSync(file, 'utf8');
const orig = html;
for (const [name, label] of [['ndc-master.js', '마스터 엔진'], ['ndc-memo.js', '메모 엔진']]) {
  const src = path.join(ROOT, name);
  if (!fs.existsSync(src)) { console.log(`${label}: 원본 없음, 그대로 둠`); continue; }
  const code = fs.readFileSync(src, 'utf8').replace(/<\/script/gi, '<\\/script').trim();
  const esc = name.replace(/\./g, '\\.');
  // 표시 두 줄 사이만 바꾼다 (다른 스크립트를 건드리지 않게)
  const re = new RegExp(`(// ==${esc}==\\r?\\n)[\\s\\S]*?(// ==${esc} 끝==)`);
  if (!re.test(html)) throw new Error(`nadoboard.html 에 // ==${name}== 표시가 없음`);
  html = html.replace(re, (_, a, b) => a + `// 원본: ${name} (npm run build 가 tools/build-master.js 로 넣음. 여기를 고치지 말 것)\n` + code + '\n' + b);
  console.log(`${label}: ${code.length}자`);
}
if (html !== orig) { fs.writeFileSync(file, html); console.log('nadoboard.html 바꿈'); }
