#!/usr/bin/env node
// 나도웹툰 한 파일판: index.html + works/(목록·화·그림)를 HTML 파일 하나로 묶는다.
// 서버 없이 휴대폰에 파일로 보내 열어 보기용. 실행: node webtoon/build-single.js [출력 경로]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const HERE = __dirname, WORKS = path.join(HERE, 'works');
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm' };

function build() {
  const pre = { catalog: null, eps: {}, assets: {} };
  const ctx = { NADO_CATALOG: c => { pre.catalog = c; }, NADO_EP: (id, n, t) => { pre.eps[id + '/' + n] = t; } };
  vm.runInNewContext(fs.readFileSync(path.join(WORKS, 'catalog.js'), 'utf8'), ctx);
  for (const w of pre.catalog.works) {
    for (const e of w.episodes) vm.runInNewContext(fs.readFileSync(path.join(WORKS, w.id, e.n + '.js'), 'utf8'), ctx);
    const dir = path.join(WORKS, w.id, 'assets');
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
      const m = MIME[path.extname(f).toLowerCase()]; if (!m) continue;
      pre.assets[w.id + '/assets/' + f] = `data:${m};base64,` + fs.readFileSync(path.join(dir, f)).toString('base64');
    }
  }
  let html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
  // 한 파일판에는 설치형 웹앱 연결이 필요 없다
  html = html.replace(/<link rel="manifest"[^>]*>\n?/, '').replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>\n?/g, '');
  const data = `<script>window.NADO_PRE=${JSON.stringify(pre).replace(/</g, '\u003c')};</script>\n`;
  // 윈도우에서 받은 저장소는 줄바꿈이 CRLF일 수 있다
  return html.replace(/<script>(\r?\n)'use strict';/, (m) => data + m);
}

module.exports = { build };
if (require.main === module) {
  const out = process.argv[2] || path.join(HERE, '나도웹툰.html');
  fs.writeFileSync(out, build());
  console.log('만듦: ' + out);
}
