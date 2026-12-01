// 내 AI 그림 다시 받기 (파일 > 내 AI 그림 다시 받기…): 저장 전에 앱이 꺼지거나 다시 깔려 잃은 그림을 서버(180일 보관)에서 다시 받기
// 2026-12-01 대표님: 거북이날다 1화 [전체 만들기] 중 설치판이 다시 깔려 그림이 모두 사라짐
// ① 날짜·시각순 미리보기 목록 ② 고른 것을 assets/ 에 받기(덮어쓰지 않음) ③ 그림 없는 컷에 만든 순서대로 붙이기 ④ AI 그림이 나오면 바로 파일 + 작품 저장
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = ['---', 'format: ndc', 'version: 0.3', 'title: 거북이날다', 'episode: 1', '---', '', '## 씬 1', '', '### #1-1', '#### 장면', '골목', '', '### #1-2', '#### 장면', '하루의 얼굴', '', '### #1-3', '#### 장면', '달리기'].join('\n');
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { const parts = []; return { write: async d => { parts.push(typeof d === 'string' ? Buffer.from(d) : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength) : Buffer.from(await d.arrayBuffer())); }, close: async () => { const b = Buffer.concat(parts); files[n] = /\.(md|ndc)$/.test(n) ? b.toString() : new Uint8Array(b); } }; } });
  return {
    kind: 'directory', name, files, subs,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; },
  };
}
(async () => {
  const T0 = new Date(2026, 11, 1, 21, 3, 0).getTime();
  const items = [0, 1, 2, 3].map(k => ({ id: `a${k}aaaaaaaa-0000`, at: T0 + k * 60000, type: 'image/png', size: 3, model: 'seedream-5-lite', url: `/v1/assets/a${k}` })).reverse(); // 서버는 최신순
  const asked = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) {
    w.showDirectoryPicker = async () => w.__d; w.File = File; w.Blob = Blob;
    w.fetch = async (u, o) => {
      asked.push(String(u));
      if (/\/v1\/assets\?/.test(u)) return { ok: true, status: 200, json: async () => ({ items, keepDays: 180 }), headers: { get: () => 'application/json' } };
      const m = /\/v1\/assets\/(a\d)/.exec(u);
      if (m) return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array([7, +m[1][1]])], { type: 'image/png' }), headers: { get: () => 'image/png' } };
      return { ok: false, status: 404, json: async () => ({ error: 'not_found' }), headers: { get: () => 'application/json' } };
    };
  } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  w.__autoAsk = true;

  // 0. 메뉴: 파일 > [내 AI 그림 다시 받기…] (로그인 전에는 안내)
  const mb = $('#b-aiget');
  ok(mb && mb.closest('#m-file') && mb.textContent.includes('내 AI 그림 다시 받기') && mb.dataset.tip.startsWith('내 AI 그림 다시 받기\n') && mb.dataset.tip.includes('크레딧은 들지 않아요'), '파일 메뉴에 [내 AI 그림 다시 받기…] (말풍선: 무엇·언제·크레딧 안 듦)');
  mb.click(); await wait();
  ok($('#aiget-dlg').open && $('#aiget-list').textContent.includes('로그인하면'), '로그인 전: 로그인 안내');
  $('#aiget-close').click();

  // 1. 목록: 날짜별, 시각순 미리보기
  const files = { '거북이날다_1화.ndc': NDC };
  w.__d = memDir('거북이날다', files);
  await run(`openDirHandle(window.__d, '거북이날다_1화.ndc')`); await wait(100);
  run(`nado.token = 'tk'; nado.email = 'a@b.c'`);
  mb.click(); await wait(200);
  const its = $$('#aiget-list .aiget-it');
  ok(its.length === 4 && $('#aiget-list .aiget-day').textContent.includes('4개') && its.every(x => x.querySelector('img')) && asked.some(u => /\/v1\/assets\?limit=300/.test(u)), '날짜별 목록과 미리보기 (내 결과물 목록 API)');
  ok($$('#aiget-dlg button, #aiget-dlg input').every(b => b.dataset.tip || b.closest('[data-tip]')), '창의 모든 버튼·칸 말풍선');
  ok($('#aiget-save').disabled && $('#aiget-cuts').disabled, '고르기 전에는 [받기]·[붙이기] 꺼짐');

  // 2. 모두 고르기 → 작품 폴더에 받기 (AI_날짜_시각_id, 덮어쓰지 않음)
  $('#aiget-all').click(); await wait();
  ok(!$('#aiget-save').disabled && $('#aiget-msg').textContent === '4개 골랐어요' && $('#aiget-all').textContent === '모두 풀기', '모두 고르기');
  $('#aiget-save').click(); await wait(200);
  const as = run('dir.getDirectoryHandle("assets")');
  const names = Object.keys((await as).files);
  ok(names.length === 4 && names.every(n => /^AI_20261201_210[3-6]00_a\daaaaaa\.png$/.test(n)) && $('#aiget-msg').textContent === '4개를 assets 폴더에 받았어요', 'assets/ 에 AI_날짜_시각_id.png 로 받음');
  $('#aiget-save').click(); await wait(200);
  ok(Object.keys((await as).files).length === 4 && $('#aiget-msg').textContent.includes('이미 있던 4개는 건너뜀'), '다시 받으면 덮어쓰지 않고 건너뜀');

  // 3. 컷에 붙이기: 그림 없는 컷(#1-1·#1-2·#1-3)에 만든 순서대로 (4개 중 앞 3개)
  $('#aiget-cuts').click(); await wait(300);
  const res = run('doc.scenes[0].cuts.map(c => c.results.length).join()');
  ok(res === '1,1,1' && run('doc.scenes[0].cuts[0].results[0].note') === '다시 받은 AI 그림', '그림 없는 컷에 만든 순서대로 붙임 (#1-1 ← 가장 먼저 만든 그림)');
  ok(/assets\//.test(files['거북이날다_1화.ndc']) && !run('dirty'), '붙인 그림은 바로 파일로, 작품도 바로 저장 (앱이 꺼져도 남음)');
  $('#aiget-cuts').click(); await wait(100);
  ok($('#aiget-msg').textContent === '그림이 없는 컷이 없어요', '빈 컷이 없으면 붙이지 않음');
  $('#aiget-close').click();

  // 4. AI 그림이 나오면 바로 파일 + 작품 저장 (keepNewImgs)
  run(`doc.scenes[0].cuts[1].results.push({ img: imgFromBlob(new Blob([new Uint8Array([5])], { type: 'image/png' })), role: '', note: '새 그림' })`);
  await run('keepNewImgs()'); await wait(50);
  ok(run('doc.scenes[0].cuts[1].results[1].img.saved') && files['거북이날다_1화.ndc'].includes(run('doc.scenes[0].cuts[1].results[1].img.path')) && !run('dirty'), 'AI 그림이 나오면 바로 assets 에 쓰고 작품 파일도 저장 (클라우드가 꺼져 있어도)');

  // 5. 영어판·번역 짝
  run(`prefs.lang = 'en'; applyStatic()`);
  ok(mb.textContent.includes('Get my AI images again') && $('#aiget-save').textContent === 'Save to work folder', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
