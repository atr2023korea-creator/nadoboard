// 클라우드를 '흔히 쓰는 클라우드'처럼 (2026-12-01 대표님: "사람들은 폴더에 저장해야 클라우드에 올라간다는 로직을 모를거잖아",
// "동기화 할 때 동기화의 클라우드 폴더가 떠서 흔히 쓰는 클라우드 처럼 보여져야")
// ① 작품 = 폴더, 펼치면 파일마다 상태(✓·↓·●·)·바뀐 때·기기, assets 하위 폴더 ② [동기화]는 창 아래 왼쪽, 누르면 저장 → 올리기 → 받기
// ③ 바뀐 것이 없으면 "이미 동기화되어 있어요 · 마지막으로 올린 때" ④ AI 그림은 만들자마자 폴더에 ⑤ 클라우드가 켜져 있으면 자동 저장
// ⑥ 다른 기기에서 바뀐 파일을 옛 화면 내용으로 덮지 않음 (자동 저장은 멈추고, 저장 때 묻기)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = ['---', 'format: ndc', 'version: 0.3', 'title: 거북이날다', 'episode: 1', '---', '', '## 씬 1', '', '### #1-1', '#### 장면', '거북이가 난다'].join('\n');
const SET = ['---', 'format: ndc-setting', 'title: 거북이날다', '---', '', '## 캐릭터', '', '### 강하루', '- 외모: 단발', ''].join('\n');
const str = d => typeof d === 'string' ? d : Buffer.from(d.buffer || d, d.byteOffset || 0, d.byteLength).toString();
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let parts = []; return { write: async d => { parts.push(typeof d === 'string' ? Buffer.from(d) : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength) : Buffer.from(await d.arrayBuffer())); }, close: async () => { const b = Buffer.concat(parts); files[n] = /\.(md|ndc)$/.test(n) ? b.toString() : new Uint8Array(b); } }; } });
  const d = {
    kind: 'directory', name, files, subs,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; },
  };
  return d;
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) {
    w.showDirectoryPicker = async () => w.__d; w.File = File; w.Blob = Blob;
    w.fetch = async () => ({ ok: false, status: 404, json: async () => ({ error: 'not_found' }), headers: { get: () => 'application/json' } });
  } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  w.__autoAsk = true;
  const calls = []; w.__calls = calls;
  // 클라우드 흉내: 서버 파일 목록(매니페스트) — 작품설정은 맞춰짐, 1화는 다른 기기가 새로 고침(받을 차례), 충돌 사본, 그림 2장
  w.__man = { id: 'w7', rev: 5, files: {
    '작품설정.md': { h: 'h-set', n: 10, d: '태블릿', t: Date.UTC(2026, 11, 1, 12, 19) },
    '거북이날다_1화.ndc': { h: 'h-ep-new', n: 10, d: '나도보드 데스크톱', t: Date.UTC(2026, 11, 1, 12, 20) },
    '작품설정 (충돌 태블릿 12-01 19시42분).md': { h: 'h-c', n: 10, d: '태블릿', t: Date.UTC(2026, 11, 1, 10, 42) },
    'assets/캐릭터_강하루_시트.jpg': { h: 'h-a', n: 100, d: '나도보드 데스크톱', t: Date.UTC(2026, 11, 1, 7, 54) },
    'assets/캐릭터_강하루_시트_3.jpg': { h: 'h-b', n: 100, d: '나도보드 데스크톱', t: Date.UTC(2026, 11, 1, 12, 19) },
  } };
  w.__sync = { rev: 5, pushed: 0, pulled: 0, removed: 0, conflicts: [], waiting: [] };
  run(`NadoCloud.createClient = () => ({
    overview: async () => ({ used: 3 * 1048576, quota: 1024 ** 3, works: [{ id: 'w7', name: '거북이날다', rev: 5, rating: 'all', size: 20480, updatedAt: Date.UTC(2026, 11, 1, 12, 20) }, { id: 'w9', name: '하루의길', rev: 1, size: 2048, updatedAt: 1 }], trash: [] }),
    manifest: async id => { __calls.push(['manifest', id]); return id === 'w7' ? __man : { id, rev: 1, files: { '하루의길_1화.ndc': { h: 'x', n: 1, d: '태블릿', t: 1 } } }; },
  });
  NadoCloud.syncWork = async (c, wid, folder, o) => { __calls.push(['sync', wid, JSON.stringify(folder ? await folder.list() : [])]); o?.onProgress?.({ step: 'up', path: '작품설정.md' }); return { ...__sync }; };`);
  // 작품 폴더 열기 (클라우드 켜짐, w7에 이어짐, 맞춘 상태: 작품설정은 같고 1화는 예전 판)
  const d = memDir('거북이', { '거북이날다_1화.ndc': NDC, '작품설정.md': SET, '새메모.md': '# 메모' });
  const a = await d.getDirectoryHandle('assets', { create: true }); a.files['캐릭터_강하루_시트.jpg'] = new Uint8Array([1, 2, 3]);
  w.__d = d;
  run(`nado.token = 'tk'; nado.email = 'a@b.c'`);
  run(`{ const o = cloudStore(); o.on = true; const sc = cloudScope(o); sc.works = { 'b:거북이': 'w7' }; sc.state = { w7: { work: 'w7', rev: 4, files: { '작품설정.md': 'h-set', '거북이날다_1화.ndc': 'h-ep-old', 'assets/캐릭터_강하루_시트.jpg': 'h-a' }, remote: { 'assets/캐릭터_강하루_시트_3.jpg': true } } }; cloudKeep(o); }`);
  await run(`openDirHandle(window.__d, '거북이날다_1화.ndc')`); await wait(100);
  calls.length = 0;

  /* ① 작품 = 폴더, 파일마다 상태 */
  await run('openCloudWindow()'); await wait(150);
  const body = () => $('#cloudw-body').textContent;
  const row = p => $$('#cloudw-body .cloudw-file').find(r => r.dataset.path === p);
  const stOf = p => row(p)?.querySelector('.cloudw-st').textContent;
  const tog = $$('#cloudw-body .cloudw-name .cloudw-tog'), arr = $$('#cloudw-body .cloudw-name .cloudw-arrow');
  ok(tog.length === 2 && arr.length === 2 && tog[0].textContent.startsWith('거북이날다') && arr[0].textContent === '▾' && arr[0].getAttribute('aria-expanded') === 'true' && tog[1].textContent.startsWith('하루의길') && arr[1].textContent === '▸' && tog.every(b => b.dataset.tip.startsWith('작업공간으로 불러오기')) && arr.every(b => b.dataset.tip.startsWith('펼치기·접기')), '작품 = 폴더: 화살표(펼치기)와 이름(작업공간으로 불러오기)을 나눔, 지금 연 작품은 펼침 (말풍선)');
  ok(stOf('작품설정.md') === '✓ 동기화됨' && stOf('거북이날다_1화.ndc') === '↓ 받을 차례' && stOf('새메모.md') === '● 아직 안 올라감' && stOf('작품설정 (충돌 태블릿 12-01 19시42분).md') === '충돌', '파일마다 상태: ✓ 동기화됨 · ↓ 받을 차례 · ● 아직 안 올라감 · 충돌');
  ok(row('작품설정.md').textContent.includes('태블릿') && row('거북이날다_1화.ndc').textContent.includes('나도보드 데스크톱') && body().includes('✓ 동기화됨 · ↑ 올리는 중'), '파일마다 바뀐 때·기기, 상태 뜻 풀이 한 줄');
  const sub = $$('#cloudw-body .cloudw-sub')[0];
  ok(sub && sub.textContent.includes('assets (그림·영상 2개)') && stOf('assets/캐릭터_강하루_시트.jpg') === '✓ 동기화됨' && stOf('assets/캐릭터_강하루_시트_3.jpg') === '열 때 받기' && row('assets/캐릭터_강하루_시트.jpg').querySelector('img'), 'assets 하위 폴더: 그림 수·상태, 이 기기에 있는 그림은 미리보기');
  sub.click(); await wait(80);
  ok(!row('assets/캐릭터_강하루_시트.jpg') && $$('#cloudw-body .cloudw-sub')[0].getAttribute('aria-expanded') === 'false', 'assets 폴더 접기');
  $$('#cloudw-body .cloudw-name .cloudw-arrow')[1].click(); await wait(80);
  ok(row('하루의길_1화.ndc') && stOf('하루의길_1화.ndc') === '클라우드', '다른 작품 폴더를 펼치면 클라우드 파일 목록 ()');
  ok($$('#cloudw-dlg button, #cloudw-dlg input').every(b => b.dataset.tip || b.closest('[data-tip]')), '클라우드 창의 모든 버튼 말풍선');
  const epGo = row('거북이날다_1화.ndc').querySelector('.cloudw-go'), epArr = row('거북이날다_1화.ndc').querySelector('.cloudw-arrow');
  ok(epGo && epGo.dataset.tip.startsWith('이 화 열기') && epArr && !epArr.disabled && row('하루의길_1화.ndc').querySelector('.cloudw-arrow').disabled, '화 파일: 이름 = 그 화 열기, 화살표 = 씬 보기 (이 기기에 없는 작품은 꺼짐)');
  epArr.click(); await wait(120);
  const sc = $$('#cloudw-body .cloudw-scene');
  ok(sc.length >= 1 && sc.every(b => b.dataset.tip.startsWith('이 씬부터 보기')), '화살표로 이 화의 씬 펼치기');
  sc[0].click(); await wait(120);
  ok(!$('#cloudw-dlg').open && run('curTab') === 'conti' && run('fileName') === '거북이날다_1화.ndc' && run('selCut[0]') === 0, '씬을 누르면 창을 닫고 그 화의 그 씬부터');
  await run('openCloudWindow()'); await wait(150);

 /* ② [ 동기화] 창 아래 왼쪽 · 저장 → 올리기 → 받기 · ③ 이미 동기화되어 있으면 그렇게 */
 ok(!$('#cloudw-sync').hidden && $('.cloudw-foot').firstElementChild === $('#cloudw-sync') && $('.cloudw-foot').lastElementChild === $('#cloudw-close'), '[ 동기화]는 창 아래 왼쪽, [닫기]는 오른쪽 (겹치지 않음)');
  run(`setting.characters[0].look = '갈색 긴 단발'; touch()`);
  ok(run('dirty') && body().includes('저장 안 한 고침이 있어요') === false, '(고침 전 창은 그대로)');
  $('#cloudw-sync').click(); await wait(250);
  ok(!run('dirty') && d.files['작품설정.md'].includes('갈색 긴 단발') && calls.some(c => c[0] === 'sync' && c[1] === 'w7'), '동기화를 누르면 저장 안 한 고침을 먼저 저장하고 올림 (폴더에 저장되어야 올라가는 것을 몰라도 됨)');
  ok($('#cloudw-msg').textContent === '이미 클라우드와 동기화되어 있어요', '바뀐 것이 없으면 "올림 0" 대신 "이미 클라우드와 동기화되어 있어요"');
  run(`{ const o = cloudStore(), sc = cloudScope(o); sc.lastUp = { w7: Date.UTC(2026, 11, 1, 12, 19) }; cloudKeep(o); }`);
  ok(run(`cloudResult({ pushed: 0, pulled: 0, removed: 0 }, 'w7')`).startsWith('이미 클라우드와 동기화되어 있어요 · 마지막으로 올린 때 ') && run(`cloudResult({ pushed: 2, pulled: 1 }, 'w7')`) === '클라우드와 동기화했어요 (올림 2, 받음 1)', '마지막으로 올린 때를 함께, 바뀐 것이 있으면 올림·받음 수');
  $('#cloudw-close').click();

  /* ④ AI 그림은 만들자마자 폴더에 */
  run(`setting.characters[0].sheets = setting.characters[0].sheets || []; setting.characters[0].sheets.push({ img: imgFromBlob(new Blob([new Uint8Array([9, 9, 9])], { type: 'image/png' })), role: '', note: '만든 그림' })`);
  await run('keepNewImgs()');
  ok(Object.keys(a.files).some(n => /강하루.*\.png$/.test(n)) && run('setting.characters[0].sheets.at(-1).img.saved'), 'AI가 만든 그림은 저장을 누르지 않아도 바로 assets/에 (크레딧을 쓴 결과물을 잃지 않게)');

  /* ⑤ 클라우드가 켜져 있어도 저절로 저장하지 않음 (2026-12-03 대표님 결정: 동기화는 작가가 눌러서 한 번만) */
  run(`setting.characters[0].voice = '반말'; touch(); scheduleAutoSave(50)`); await wait(250);
  ok(run('dirty') && !d.files['작품설정.md'].includes('반말'), '클라우드가 켜져 있어도 고친 뒤 저절로 저장하지 않음 (저장 버튼·[지금 동기화])');
  run(`{ const o = cloudStore(); o.on = false; cloudKeep(o); } setting.characters[0].voice = '존댓말'; touch(); scheduleAutoSave(50)`); await wait(200);
  ok(run('dirty') && !d.files['작품설정.md'].includes('존댓말'), '클라우드를 꺼도 자동 저장 안 함 (지금처럼 저장 버튼)');
  run(`{ const o = cloudStore(); o.on = true; cloudKeep(o); }`); await run('save(false, { quiet: true })');

  /* ⑥ 다른 기기에서 바뀐 파일을 옛 화면 내용으로 덮지 않음 */
  const theirs = d.files['작품설정.md'].replace(/(- 외모: [^\n]*\n)/, '$1- 시트: ![고쳐서 다시 만듦](assets/캐릭터_강하루_시트.jpg)\n');
  ok(theirs !== d.files['작품설정.md'], '(다른 기기 판 만들기)');
  d.files['작품설정.md'] = theirs; // 클라우드가 받은 새 판 (화면은 옛 판)
  run(`setting.characters[0].voice = '반말2'; touch()`);
  await run('save(false, { quiet: true })');
  ok(d.files['작품설정.md'] === theirs && run('dirty'), '자동 저장: 폴더의 파일이 그사이 바뀌었으면 덮지 않고 멈춤 (시트 줄이 지워지지 않음)');
  w.__autoAsk = false; // [취소] = 받은 내용을 열기
  await run('save(false)'); await wait(100);
  ok(d.files['작품설정.md'] === theirs && !run('dirty') && run('serializeSetting()').includes('고쳐서 다시 만듦'), '저장: 물어서 [받은 내용 열기]를 고르면 받은 판을 화면에 (덮지 않음)');
  w.__autoAsk = true;
  d.files['작품설정.md'] = theirs.replace('단발', '단발 (태블릿)');
  run(`setting.characters[0].voice = '반말3'; touch()`);
  await run('save(false)'); await wait(50);
  ok(d.files['작품설정.md'].includes('반말3') && !run('dirty'), '저장: [내 것으로 저장]을 고르면 내 화면 내용으로 저장');

  /* 영어판·번역 짝 */
  run(`prefs.lang = 'en'; applyStatic()`);
  ok($('#cloudw-sync').textContent === 'Sync' && run(`t('cloudw.fst.pending')`) === '↓ To download', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
