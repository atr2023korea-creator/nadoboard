// 공용 마스터 엔진(ndc-master.js, window.NadoMaster)을 편집기 안에 넣는다.
// 편집기는 파일 하나로 돌아야 하므로(웹·데스크톱·태블릿·아티팩트) <script id="ndc-master"> 안을 원본으로 바꿔 쓴다. 원본이 없으면 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const src = path.join(ROOT, 'ndc-master.js'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(src)) { console.log('마스터 엔진: 원본 없음, 그대로 둠'); process.exit(0); }
const code = fs.readFileSync(src, 'utf8').replace(/<\/script/gi, '<\\/script').trim();
const html = fs.readFileSync(file, 'utf8');
// 표시 두 줄 사이만 바꾼다 (다른 스크립트를 건드리지 않게)
const re = /(\/\/ ==ndc-master\.js==\r?\n)[\s\S]*?(\/\/ ==ndc-master\.js 끝==)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 // ==ndc-master.js== 표시가 없음');
const next = html.replace(re, (_, a, b) => a + '// 원본: ndc-master.js (npm run build 가 tools/build-master.js 로 넣음. 여기를 고치지 말 것)\n' + code + '\n' + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`마스터 엔진: ${code.length}자${next !== html ? ' (바꿈)' : ''}`);
