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
// 그림 도구(가운데 [그림판]·컷 [그리기]·[펜]·말풍선 만들기): pen.html(+ndx-core.js, vendor/jszip)·draw.html(+vendor/klecks)·balloon.html
const ROOT = path.join(__dirname, '..', '..'), ED = path.dirname(dst);
for (const f of ['pen.html', 'draw.html', 'balloon.html', 'ndx-core.js']) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(ED, f));
const copyDir = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) { const x = path.join(a, e.name), y = path.join(b, e.name); if (e.isDirectory()) copyDir(x, y); else fs.copyFileSync(x, y); } };
for (const d of ['jszip', 'klecks']) if (fs.existsSync(path.join(ROOT, 'vendor', d))) copyDir(path.join(ROOT, 'vendor', d), path.join(ED, 'vendor', d));
console.log('그림 도구 복사: editor/pen.html·draw.html·balloon.html·ndx-core.js·vendor/');
// 영상편집기(가운데 [영상 편집]): video/editor.html·editor-core.js·animatic-core.js (../ndc-master.js 는 위에서 복사)
fs.mkdirSync(path.join(ED, 'video'), { recursive: true });
for (const f of ['editor.html', 'editor-core.js', 'animatic-core.js']) if (fs.existsSync(path.join(ROOT, 'video', f))) fs.copyFileSync(path.join(ROOT, 'video', f), path.join(ED, 'video', f));
console.log('영상편집기 복사: editor/video/');
