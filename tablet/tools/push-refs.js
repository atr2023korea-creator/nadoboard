// 레퍼런스 보관함(레퍼런스 수집기가 채우는 폴더)을 태블릿 앱으로 복사한다 → 그림체 고르기의 📚 [레퍼런스에서 고르기]
// 예) node tools/push-refs.js "C:/project-app/project-nado/refs"
// - 데스크톱판 lib/refs.js 처럼 library.json + 작은 그림(thumbs/<id>.jpg, 선 확대 lines/<id>.jpg)만 옮긴다(원본 그림 images/ 는 안 옮김).
// - 태블릿 문서/NadoBoard/.refs/ 에 쓴다(점 폴더라 작품 목록에는 안 보임). 다시 돌리면 새 내용으로 바꾼다.
// - 남의 그림이므로 앱 설치 파일에는 넣지 않는다. 팀 안의 기기에만 이 도구로 넣는다.
'use strict';
const fs = require('fs');
const path = require('path');
const { connect, writeFiles } = require('./device');

const src = process.argv[2] || process.env.NADO_REFS;
if (!src || !fs.existsSync(path.join(src, 'library.json'))) { console.error('레퍼런스 보관함 폴더(library.json 이 있는 곳)를 알려 주세요. 예) node tools/push-refs.js "C:/project-app/project-nado/refs"'); process.exit(1); }
const MAX_THUMB = 512 * 1024;
const items = [{ p: 'NadoBoard/.refs/library.json', d: fs.readFileSync(path.join(src, 'library.json')).toString('base64') }];
for (const sub of ['thumbs', 'lines']) {
  const d = path.join(src, sub);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d)) {
    if (!/^[A-Za-z0-9_-]{1,64}\.jpg$/.test(f)) continue;
    const full = path.join(d, f);
    if (fs.statSync(full).size <= MAX_THUMB) items.push({ p: `NadoBoard/.refs/${sub}/${f}`, d: fs.readFileSync(full).toString('base64') });
  }
}
(async () => {
  const { evaluate, close } = await connect();
  try {
    const out = await writeFiles(evaluate, items, { overwrite: true });
    const n = (await evaluate('nadoDesktop.refs().then(r=>r.items.length)')) || 0;
    console.log(`레퍼런스 보관함: 파일 ${out.length}개를 옮겼어요. 태블릿에서 읽히는 레퍼런스 ${n}개.`);
  } finally { close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
