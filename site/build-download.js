// 홈페이지 내려받기 만들기: 웹판 나도보드(site/download/nadoboard.html)가 옆에서 여는 파일을 같은 상대 경로로 넣고,
// 전체 묶음 zip(nadoboard-0.2.0.zip, 이름은 서버 /v1/dl/board-zip 과 같음)을 새로 만든다.
// 쓰는 법: npm run build 뒤에  node site/build-download.js
// 넣는 것은 아래 목록뿐이다. 내부 문서·서버·도구·디자인 폴더는 넣지 않는다(CLAUDE.md 철칙 5).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'download');

// 나도보드가 여는 옆 파일 (웹판에서 404가 나면 웹툰뷰어·그림 도구·영상 도구가 안 열림)
const WEB = [
  'nadoboard.html', 'viewer.html', 'draw.html', 'pen.html', 'balloon.html', 'ndx-core.js', 'ndc-master.js',
  'video/animatic.html', 'video/animatic-core.js', 'video/editor.html', 'video/editor-core.js',
  'vendor/jszip', 'vendor/klecks',
];
// 전체 묶음에만 더 넣는 것: 커넥터, 스킬 원본, 예시 작품, 규격
const PACK = [...WEB, 'ndc-memo.js', 'connector', 'skills/nadoconti', 'samples/나도웹툰', 'README.md', 'LICENSE', 'NDC-SPEC.md', 'NDX-SPEC.md', 'GENRE-GUIDE.md'];

function files(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) throw new Error('없는 파일: ' + rel);
  if (!fs.statSync(abs).isDirectory()) return [rel];
  return fs.readdirSync(abs).flatMap(n => (n.startsWith('.') ? [] : files(path.join(rel, n))));
}

function copyWeb() {
  let n = 0;
  for (const rel of WEB.flatMap(files)) {
    const to = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), to);
    n++;
  }
  return n;
}

async function buildZip() {
  const JSZip = require('jszip');
  const zip = new JSZip();
  const list = [...new Set(PACK.flatMap(files))];
  for (const rel of list) zip.file('nadoboard/' + rel.split(path.sep).join('/'), fs.readFileSync(path.join(ROOT, rel)), { date: new Date('2026-12-07T00:00:00+09:00') });
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  fs.writeFileSync(path.join(OUT, 'nadoboard-0.2.0.zip'), buf);
  return { files: list.length, bytes: buf.length };
}

if (require.main === module) {
  (async () => {
    console.log('웹판 옆 파일', copyWeb(), '개를 site/download/ 에 넣었어요');
    const z = await buildZip();
    console.log('전체 묶음 zip: 파일', z.files, '개,', (z.bytes / 1048576).toFixed(1) + 'MB');
  })().catch(e => { console.error(e.message); process.exit(1); });
}
module.exports = { WEB, PACK, files };
