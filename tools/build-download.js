// 홈페이지 웹판(site/download/)에 나도보드와 함께 쓰는 파일을 main 판으로 복사한다.
// 웹판 nadoboard.html은 같은 폴더의 viewer.html·그림 도구·cloud/client.js·vendor 등을 상대 경로로 부른다.
// 하나라도 빠지면 웹판에서 [나도컷에 올리기]·그림 도구·클라우드가 멈춘다 (2026-12-03 실서버 시험에서 찾음).
// 설치판 목록(desktop/tools/prepare.js)과 같은 파일을 넣는다. npm run build 가 부른다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'site', 'download');
const FILES = ['nadoboard.html', 'viewer.html', 'ndc-master.js', 'pen.html', 'draw.html', 'balloon.html', 'ndx-core.js',
  'cloud/client.js', 'video/editor.html', 'video/editor-core.js', 'video/animatic-core.js'];
const DIRS = ['vendor/jszip', 'vendor/klecks'];
const copy = (a, b) => {
  fs.mkdirSync(path.dirname(b), { recursive: true });
  const s = fs.readFileSync(a);
  if (fs.existsSync(b) && Buffer.compare(s, fs.readFileSync(b)) === 0) return 0;
  fs.writeFileSync(b, s); return 1;
};
const copyDir = (a, b) => {
  let n = 0;
  for (const e of fs.readdirSync(a, { withFileTypes: true })) {
    const x = path.join(a, e.name), y = path.join(b, e.name);
    n += e.isDirectory() ? copyDir(x, y) : copy(x, y);
  }
  return n;
};
let n = 0;
for (const f of FILES) {
  const a = path.join(ROOT, f);
  if (!fs.existsSync(a)) throw new Error('웹판에 넣을 파일이 없어요: ' + f);
  n += copy(a, path.join(OUT, f));
}
for (const d of DIRS) n += copyDir(path.join(ROOT, d), path.join(OUT, d));
console.log(`웹판 파일 복사: site/download/ (바뀐 파일 ${n}개)`);
