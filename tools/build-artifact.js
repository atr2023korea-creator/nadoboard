// 나도보드를 Claude 아티팩트용 파일로 만든다.
// - 원본은 nadoboard.html 하나뿐이다. 이 스크립트는 아티팩트가 감싸 주는 문서 뼈대(doctype, html, head, body)와
//   charset·viewport 태그만 떼어 내고, 아티팩트 규칙에 필요한 태그를 붙인다.
// - 결과: dist/artifact/nadoboard.html (이 파일을 Artifact 도구로 공개한다)
// 실행: node tools/build-artifact.js
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let s = fs.readFileSync(path.join(root, 'nadoboard.html'), 'utf8');

const drop = [
  /^<!doctype html>\s*/i,
  /<html[^>]*>\s*/i,
  /<\/html>\s*/i,
  /<head>\s*/i,
  /<\/head>\s*/i,
  /<body>\s*/i,
  /<\/body>\s*/i,
  /<meta charset="utf-8">\s*/i,
  /<meta name="viewport"[^>]*>\s*/i,
];
for (const re of drop) {
  if (!re.test(s)) throw new Error('nadoboard.html 에서 찾지 못했어요: ' + re);
  s = s.replace(re, '');
}
// 제목 바로 옆에: 옆 여백을 max(16px, 안전 영역)으로 쓴다는 약속 (header·main 에 이미 있음)
s = s.replace(/(<title>[^<]*<\/title>)/, '$1\n<meta name="claude:viewport-fit-sides" content="cover">');
if (!/<title>/.test(s.slice(0, 8192))) throw new Error('<title> 이 앞 8KB 안에 없어요');

const out = path.join(root, 'dist', 'artifact', 'nadoboard.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, s.trim() + '\n');
console.log(`만들었어요: ${path.relative(root, out)} (${Math.round(s.length / 1024)}KB)`);
