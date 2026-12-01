// 설치 파일을 만들기 전에 편집기(../nadoboard.html)를 그대로 desktop/editor/ 로 복사한다. 편집기는 고치지 않는다.
'use strict';
const fs = require('fs');
const path = require('path');
// NADO_EDITOR: 아직 main에 안 합친 다른 브랜치 편집기로 시험판을 만들 때
const src = process.env.NADO_EDITOR || path.join(__dirname, '..', '..', 'nadoboard.html');
const dst = path.join(__dirname, '..', 'editor', 'nadoboard.html');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.copyFileSync(src, dst);
console.log(`편집기 복사: ${path.relative(process.cwd(), dst)} (${fs.statSync(dst).size} 바이트)`);
// 마스터·백업 규칙(ndc-master.js): lib/fsguard.js 와 편집기가 함께 쓴다
fs.copyFileSync(path.join(__dirname, '..', '..', 'ndc-master.js'), path.join(path.dirname(dst), 'ndc-master.js'));
console.log('마스터 엔진 복사: editor/ndc-master.js');
// 웹툰뷰어(viewer.html): 편집기의 [웹툰뷰어로 보기]가 앱 안에서 연다
fs.copyFileSync(path.join(__dirname, '..', '..', 'viewer.html'), path.join(path.dirname(dst), 'viewer.html'));
console.log('웹툰뷰어 복사: editor/viewer.html');
