// 사업자 정보 채우기 (배포 단계에서만). 실제 값은 공개 저장소에 넣지 않는다(CLAUDE.md 철칙 5 예외, 2026-12-02 사고 뒤 결정).
// 값은 이 컴퓨터의 %USERPROFILE%\.nado\biz.json 에만 둔다: { "ceo", "reg", "mail"(통신판매업 신고번호), "addr", "cs"(고객센터. 대표님 휴대폰 번호는 절대 넣지 않는다 — 2026-12-03 지시. 지금은 메일) }
// 쓰는 법: 배포할 사본 폴더(gh-pages 작업 폴더, nadocut 만든 폴더)에 대고  node site/fill-biz.js <폴더> [<폴더>…]
// 저장소의 site/·nadocut/ 원본 폴더에는 절대 돌리지 않는다(값이 커밋된다).
const fs = require('fs'), path = require('path'), os = require('os');
const KEY = { ceo: '{대표자}', reg: '{사업자등록번호}', mail: '{통신판매업신고번호}', addr: '{사업장주소}', cs: '{고객센터}' };
function load(file = path.join(os.homedir(), '.nado', 'biz.json')) {
  const v = JSON.parse(fs.readFileSync(file, 'utf8'));
  const miss = Object.keys(KEY).filter(k => !String(v[k] || '').trim());
  if (miss.length) throw new Error('biz.json에 빈 칸이 있어요: ' + miss.join(', '));
  return v;
}
function fill(dir, v) {
  const repo = path.resolve(__dirname, '..');
  const abs = path.resolve(dir);
  if (abs === path.join(repo, 'site') || abs === path.join(repo, 'nadocut')) throw new Error('저장소 원본 폴더에는 돌리지 않아요: ' + abs);
  let n = 0;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(html|js)$/.test(e.name) || e.name === 'fill-biz.js') continue;
      const s = fs.readFileSync(p, 'utf8');
      if (!s.includes('const NADO_BIZ')) continue;
      let t = s;
      for (const [k, ph] of Object.entries(KEY)) t = t.split(`'${ph}'`).join(JSON.stringify(String(v[k]).trim()).replace(/^"|"$/g, "'"));
      if (t !== s) { fs.writeFileSync(p, t); n++; }
    }
  })(abs);
  return n;
}
if (require.main === module) {
  const dirs = process.argv.slice(2);
  if (!dirs.length) { console.error('쓰는 법: node site/fill-biz.js <배포 사본 폴더>…'); process.exit(1); }
  const v = load();
  for (const d of dirs) console.log(d + ': 파일 ' + fill(d, v) + '개에 사업자 정보를 채웠어요');
}
module.exports = { load, fill, KEY };
