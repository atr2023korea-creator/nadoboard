// PC의 작품 폴더를 태블릿 앱(문서/NadoBoard/<작품>/)으로 복사한다. 태블릿에 이미 있는 파일은 건드리지 않는다.
// 예) node tools/push-works.js "C:/Users/pc/Documents/나도작품"
//   - 폴더 바로 아래에 .ndc 가 있으면 그 폴더 자체가 작품 하나(이름은 .ndc 머리말 title, 없으면 폴더 이름)
//   - 아래 폴더마다 .ndc 가 있으면 각각 작품 하나
//   - .nado-backup 같은 점(.) 폴더는 옮기지 않는다
'use strict';
const fs = require('fs');
const path = require('path');
const { connect, writeFiles } = require('./device');

const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error('작품 폴더를 알려 주세요. 예) node tools/push-works.js "C:/Users/pc/Documents/나도작품"'); process.exit(1); }
const safe = n => String(n).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/^\.+/, '').trim().slice(0, 80);
const hasNdc = d => fs.readdirSync(d).some(f => /\.ndc$/i.test(f));
const walk = (d, b = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name), b + e.name + '/') : [b + e.name]);
function titleOf(dir) {
  const f = fs.readdirSync(dir).find(x => /\.ndc$/i.test(x) && !/^_(마스터|master)\.ndc$/i.test(x)); // 마스터는 화가 아님
  const m = f && /^title:\s*(.+)$/m.exec(fs.readFileSync(path.join(dir, f), 'utf8').split(/\n---/)[0]);
  const t = m && m[1].trim();
  return safe(t && t !== '제목없음' ? t : path.basename(dir));
}

const works = [];
const subs = fs.readdirSync(src, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.') && hasNdc(path.join(src, e.name)));
for (const e of subs) works.push({ name: safe(e.name), dir: path.join(src, e.name), files: walk(path.join(src, e.name)) });
// 맨 위에 .ndc 가 있으면: 맨 위 파일들(아래 작품 폴더 빼고)이 작품 하나
if (hasNdc(src)) works.push({ name: titleOf(src), dir: src, files: fs.readdirSync(src, { withFileTypes: true }).filter(e => e.isFile() && !e.name.startsWith('.')).map(e => e.name) });

(async () => {
  const items = works.flatMap(w => w.files.map(f => ({ p: `NadoBoard/${w.name}/${f}`, d: fs.readFileSync(path.join(w.dir, f)).toString('base64') })));
  const { evaluate, close } = await connect();
  try { for (const l of await writeFiles(evaluate, items)) console.log(l); } finally { close(); }
  console.log(`작품 ${works.length}개 (${works.map(w => w.name).join(', ')})`);
})().catch(e => { console.error(e.message); process.exit(1); });
