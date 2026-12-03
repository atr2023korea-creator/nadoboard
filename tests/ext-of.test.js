// 그림·영상 저장 확장자: mov·m4v 가 .png 로 저장되던 것 (클라우드 세션 알림 2026-12-03)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window;
setTimeout(() => {
  const ext = (type, name) => w.eval(`extOf(${JSON.stringify({ type, name })})`);
  ok(ext('video/quicktime') === 'mov' && ext('video/x-m4v') === 'm4v', 'mov·m4v 영상은 제 확장자로');
  ok(ext('', '나도리.MOV') === 'mov' && ext('', '나도리.jpeg') === 'jpg' && ext('', '나도리.ndx') === 'ndx', '종류를 모르면 파일 이름의 확장자로');
  ok(ext('image/png') === 'png' && ext('', 'x.exe') === 'png' && ext('') === 'png', '그 밖에는 예전처럼 png');
  w.close();
}, 300);
