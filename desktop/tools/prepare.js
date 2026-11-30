// 설치 파일을 만들기 전에 편집기(../nadoboard.html)를 그대로 desktop/editor/ 로 복사한다. 편집기는 고치지 않는다.
'use strict';
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', '..', 'nadoboard.html');
const dst = path.join(__dirname, '..', 'editor', 'nadoboard.html');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.copyFileSync(src, dst);
console.log(`편집기 복사: ${path.relative(process.cwd(), dst)} (${fs.statSync(dst).size} 바이트)`);
