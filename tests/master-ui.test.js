// 편집기의 마스터 콘티(_마스터.ndc): 먼저 읽기·화 목록에서 빼기, 목차 나무에서 화 순서 바꾸기(백업 이름), 이전 목차로 되돌리기, 예전 구성.md → 마스터, 새 화 파일 번호
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = n => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', `${n}화 장면`].join('\n');
const MASTER = ['---', 'format: ndc-master', 'version: 0.3', 'title: 나도', 'lang: ko', '---', '', '## 1부 · 시작', '흐름', '',
  '### 1화 · 아침', '- 요약: 일어난다', '', '### 2화 · 점심', '- 요약: 먹는다', '', '### 3화 · 저녁', '- 요약: 잔다', '', '## 복선', '- 1화: 시계 → 거둘 곳: 3화', ''].join('\n');

// 메모리 폴더 (File System Access 흉내: 하위 폴더·지우기 포함)
function memDir(name, files, root) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, _root: root,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); subs[n].files = {}; } return subs[n]; },
    removeEntry: async n => { delete files[n]; },
    subs,
  };
}
function page(desktop) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { if (desktop) w.nadoDesktop = desktop; w.showDirectoryPicker = async () => w.__d; w.File = File; w.Blob = Blob; } });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, $: s => w.document.querySelector(s), $$: s => [...w.document.querySelectorAll(s)], run: s => w.eval(s) };
}
const backupFiles = d => { const b = d.subs['.nado-backup']; if (!b) return {}; const out = {}; return (async () => { for await (const [n, h] of b.entries()) out[n] = await (await h.getFile()).text(); return out; })(); };

(async () => {
  // 1. 브라우저 폴더: 마스터 먼저 읽기, 화 목록에서 빼기, 목차 나무
  const A = page(null), { w, $, $$, run } = A;
  await wait(200);
  w.__autoAsk = true;
  const files = { '_마스터.ndc': MASTER, '나도_1화.ndc': NDC(1), '나도_2화.ndc': NDC(2), '나도_3화.ndc': NDC(3) };
  w.__d = memDir('나도', files);
  ok($('#b-restore').disabled && $('#b-restore').classList.contains('hm'), '폴더를 열기 전에는 [이전 목차로 되돌리기] 꺼짐 (휴대폰 메뉴에도 있음)');
  await run(`openDirHandle(__d, '나도_2화.ndc')`); await wait();
  ok(run('fileName') === '나도_2화.ndc' && JSON.stringify(run('folderFiles')) === JSON.stringify(['나도_1화.ndc', '나도_2화.ndc', '나도_3화.ndc']) && run('outlineFile') === '_마스터.ndc', '_마스터.ndc 를 먼저 읽고, 화 목록에서는 뺌');
  run(`setPane('rail', true)`);
  const rows = $$('#rail-list .tr-epi, #rail-list .tr-ep.cur');
  ok(rows.length === 3 && $('#rail-list .tr-ep.cur').textContent.includes('2화 · 점심') && $$('#rail-list .tr-epi').every(b => b.draggable && b.dataset.tip) && $('#rail-list .tr-part').textContent === '▾1부 · 시작', '목차 나무: 부 → 화(마스터 차례), 지금 화는 펼쳐짐, 다른 화는 끌 수 있음');
  // 2. 화 순서 바꾸기 (3화를 1화 앞으로) → 마스터 저장 + 백업 이름
  await run(`moveEp(3, 1)`); await wait();
  const m1 = files['_마스터.ndc'];
  ok(/### 1화 · 저녁\n- 요약: 잔다\n- 파일: 나도_3화\.ndc/.test(m1) && /### 2화 · 아침/.test(m1) && m1.includes('- 2화: 시계 → 거둘 곳: 1화'), '3화를 1화 앞으로: 차례·- 파일:·복선 번호가 따라감');
  let bk = await backupFiles(w.__d);
  ok(Object.keys(bk).some(n => /^\d{4}-\d{2}-\d{2}_\d{4}_3화를-1화-앞으로_마스터\.ndc$/.test(n)) && Object.values(bk).includes(MASTER), '저장 전 예전 마스터를 백업 (시각_3화를-1화-앞으로_마스터.ndc)');
  ok($$('#rail-list .tr-epi, #rail-list .tr-ep.cur')[0].textContent.includes('저녁') && $('#rail-list .tr-ep.cur').textContent.includes('3화 · 점심'), '목차 나무도 새 차례 (지금 화 번호 = 차례)');
  // 3. 이전 목차로 되돌리기
  ok($('#m-file #b-restore').dataset.tip.startsWith('이전 목차로 되돌리기\n'), '파일 메뉴 [이전 목차로 되돌리기] (말풍선)');
  ok(!$('#b-restore').disabled, '폴더를 열면 [이전 목차로 되돌리기] 켜짐');
  const asked = []; w.__asked = asked;
  run(`choose = async (names, label) => { __asked.push(names.map(label)); return names[0]; }; ask = async m => { __asked.push(m); return true; };`);
  await run(`restoreMaster()`); await wait();
  ok(asked.length === 2 && asked[1].includes('다른 점') && asked[1].includes('1화를 2화 뒤로') === false && /3화를|1화|화 순서/.test(asked[1]), '고르면 지금과 다른 점을 먼저 보여 줌: ' + String(asked[1]).split('\n').slice(1, 3).join(' '));
  ok(files['_마스터.ndc'].includes('### 1화 · 아침') && !files['_마스터.ndc'].includes('- 파일:'), '되돌리기: 예전 차례로');
  bk = await backupFiles(w.__d);
  ok(Object.keys(bk).some(n => /_되돌리기_마스터\.ndc$/.test(n)), '되돌리기 전 지금 목차도 백업 (_되돌리기_마스터.ndc)');
  // 4. 마스터 하나만 열면: 작품 폴더째 열어 달라고
  await run(`openPickedZip(new File(['x'], '_마스터.ndc'))`); await wait();
  ok($('#toast').textContent.startsWith('프로젝트 파일(_마스터.ndc)은 작품 폴더째'), '_마스터.ndc 하나만 열면 작품 폴더를 열라고 안내');

  // 5. 예전 구성.md → 저장할 때 _마스터.ndc 로, 구성.md 는 백업 후 지움. 새 화 파일 번호는 겹치지 않게
  const B = page(null);
  await wait(200);
  B.w.__autoAsk = true;
  const old = MASTER.replace('format: ndc-master', 'format: ndc-outline');
  const f2 = { '구성.md': old, 'x_1화.ndc': NDC(1), 'x_2화.ndc': NDC(2) };
  B.w.__d = memDir('x', f2);
  await B.run(`openDirHandle(__d, 'x_1화.ndc')`); await wait();
  ok(B.run('outlineFile') === '구성.md' && B.run('outlineName()') === '_마스터.ndc', '예전 구성.md 를 읽고, 저장 이름은 _마스터.ndc');
  await B.run('save(false)'); await wait();
  const bk2 = await backupFiles(B.w.__d);
  ok('_마스터.ndc' in f2 && f2['_마스터.ndc'].startsWith('---\nformat: ndc-master') && !('구성.md' in f2) && Object.entries(bk2).some(([n, v]) => n.endsWith('_구성.md') && v === old), '저장하면 _마스터.ndc 로 쓰고 구성.md 는 백업한 뒤 지움');
  B.run(`fileName = ''; doc.episode = '2';`);
  ok(B.run('suggestName()') === '나도_3화.ndc', '새 화 파일 이름: 폴더에 없는 번호 (2화 파일이 있으면 3)');

  // 6. 데스크톱판: 백업 목록·읽기·쓰기는 앱 창구로 (되돌리기 표시 note)
  const writes = [];
  const enc = s => new TextEncoder().encode(s);
  const desk = {
    version: '0.1.0', platform: 'win32',
    backups: async (root, file) => ({ value: [{ name: '2026-12-01_1000_3화를-1화-앞으로_마스터.ndc', time: Date.now(), note: '3화를-1화-앞으로' }] }),
    readBackup: async (root, name) => ({ value: { data: enc(MASTER.replace('1화 · 아침', '1화 · 새벽')), type: 'text/markdown' } }),
    write: async (root, rel, data, note) => { writes.push({ root, rel, note }); return { value: {} }; },
  };
  const C = page(desk);
  await wait(200);
  C.w.__autoAsk = true;
  C.w.__d = memDir('나도', { '_마스터.ndc': MASTER, '나도_1화.ndc': NDC(1) }, 'r1');
  await C.run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  C.run(`choose = async names => names[0];`);
  await C.run(`restoreMaster()`); await wait();
  ok(writes.length === 1 && writes[0].root === 'r1' && writes[0].rel === '_마스터.ndc' && writes[0].note === '되돌리기' && C.run('outlineText').includes('1화 · 새벽'), '데스크톱판 되돌리기: backups → readBackup → write(root, _마스터.ndc, 내용, 되돌리기)');

  // 7. 영어판 이름
  run(`prefs.lang = 'en'; outlineFile = ''; render();`);
  ok(run('outlineName()') === '_master.ndc' && $('#b-restore').textContent === 'Restore an earlier outline', '영어판: _master.ndc, 메뉴 번역');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
