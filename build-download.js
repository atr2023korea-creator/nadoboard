// 홈페이지 내려받기 정리 (12-09 대표님 "웹에는 공개하지 말자" → 총괄10 "잠가"):
// 나도보드 웹판(nadoboard.html과 옆 파일)과 전체 묶음 zip은 더 이상 홈페이지에 두지 않는다.
// 예전 빌드가 남긴 파일이 다시 배포에 섞이지 않게 site/download/ 에서 지운다.
// 남기는 것: nadoconti-skill.zip(무료 '내 AI 연결'용 Claude 스킬, 총괄 결정 전까지 유지)과 설치 파일 안내에 쓰는 것.
// 쓰는 법: npm run build 의 마지막 단계 (node site/build-download.js)
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'download');

// 홈페이지에 두지 않는 것 (웹판과 그 옆 파일, 전체 묶음)
const BLOCKED = [
  'nadoboard.html', 'viewer.html', 'draw.html', 'pen.html', 'balloon.html', 'ndx-core.js', 'ndc-master.js', 'ndc-memo.js',
  'video', 'vendor', 'connector', 'skills', 'samples', 'nadoboard-0.2.0.zip',
];
const KEEP = ['nadoconti-skill.zip'];

function clean() {
  const gone = [];
  for (const rel of BLOCKED) {
    const abs = path.join(OUT, rel);
    if (fs.existsSync(abs)) { fs.rmSync(abs, { recursive: true, force: true }); gone.push(rel); }
  }
  return gone;
}

if (require.main === module) {
  const gone = clean();
  console.log(gone.length ? '홈페이지에 두지 않는 웹판·묶음 지움: ' + gone.join(', ') : '홈페이지 내려받기에 웹판·묶음 없음');
}
module.exports = { BLOCKED, KEEP, clean };
