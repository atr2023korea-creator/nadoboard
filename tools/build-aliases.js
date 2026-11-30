// 레퍼런스 추천의 같은 뜻 낱말 표를 편집기에 넣는다.
// 원본: tools/ref-sort/aliases.json (레퍼런스 분류 세션이 taxonomy.js 에서 만듦). 없으면 편집기에 있는 표를 그대로 둔다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const src = path.join(ROOT, 'tools', 'ref-sort', 'aliases.json'), file = path.join(ROOT, 'nadoboard.html');
if (!fs.existsSync(src)) { console.log('같은 뜻 낱말 표: 원본 없음, 그대로 둠'); process.exit(0); }
const table = JSON.parse(fs.readFileSync(src, 'utf8'));
const html = fs.readFileSync(file, 'utf8');
const re = /(const REF_ALIASES = )\{[^\n]*\}(;)/;
if (!re.test(html)) throw new Error('nadoboard.html 에 REF_ALIASES 줄이 없음');
const next = html.replace(re, (_, a, b) => a + JSON.stringify(table) + b);
if (next !== html) fs.writeFileSync(file, next);
console.log(`같은 뜻 낱말 표: ${Object.keys(table).length}개 이름${next !== html ? ' (바꿈)' : ''}`);
