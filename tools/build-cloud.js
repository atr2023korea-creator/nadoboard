// 나도 클라우드 공용 모듈(cloud/client.js, window.NadoCloud)을 편집기 안에 넣는다 (편집기는 파일 하나로 돈다).
// '// ==cloud/client.js==' 와 '// ==cloud/client.js 끝==' 표시 사이만 원본으로 바꿔 쓴다. 원본이 없으면 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const src = path.join(ROOT, 'cloud', 'client.js'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(src)) { console.log('클라우드 모듈: 원본 없음, 그대로 둠'); process.exit(0); }
const code = fs.readFileSync(src, 'utf8').replace(/<\/script/gi, '<\\/script').trim();
const html = fs.readFileSync(file, 'utf8');
const re = /(\/\/ ==cloud\/client\.js==\r?\n)[\s\S]*?(\/\/ ==cloud\/client\.js 끝==)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 // ==cloud/client.js== 표시가 없음');
const next = html.replace(re, (_, a, b) => a + '// 원본: cloud/client.js (npm run build 가 tools/build-cloud.js 로 넣음. 여기를 고치지 말 것)\n' + code + '\n' + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`클라우드 모듈: ${code.length}자${next !== html ? ' (바꿈)' : ''}`);
