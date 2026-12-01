// 클라우드 창: 오른쪽 위 [☁ 클라우드](글자) · 파일 > [클라우드 작품 열기] → 내 작품 목록·사용량, [이 컴퓨터로 받기](폴더 고르기 → 받기 → 열기),
// 지금 작품 [지금 동기화], [지난 판]·[이 판으로 되돌리기], [휴지통으로]·[되살리기], 내 기기. 태블릿판은 nadoCloudTarget 으로 폴더를 만들어 줌
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = ['---', 'format: ndc', 'version: 0.3', 'title: 거북이날다', 'episode: 1', '---', '', '## 씬 1', '', '### #1-1', '#### 장면', '거북이가 난다'].join('\n');
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength).toString() : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; },
  };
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
  run(`NadoCloud.createClient = () => ({
    overview: async () => ({ used: 3 * 1048576, quota: 1024 * 1048576, works: [{ id: 'w7', name: '거북이날다', rev: 3, rating: 'all', size: 20480, updatedAt: Date.UTC(2026, 11, 1, 5) }], trash: [{ id: 'w2', name: '지운 작품', size: 1024, deletedAt: Date.UTC(2026, 10, 28) }] }),
    history: async id => { __calls.push(['history', id]); return { items: [{ rev: 3, at: Date.UTC(2026, 11, 1, 5), device: '태블릿', changed: ['거북이날다_1화.ndc'] }, { rev: 2, at: Date.UTC(2026, 11, 1, 4), device: '태블릿', changed: ['작품설정.md'] }] }; },
    restore: async (id, rev) => { __calls.push(['restore', id, rev]); return { rev: 4 }; },
    removeWork: async id => { __calls.push(['remove', id]); return { ok: true }; },
    undelete: async id => { __calls.push(['undelete', id]); return { ok: true }; },
    devices: async () => ({ items: [{ id: 'd1', name: '작업실 PC', current: true, lastUsed: Date.now() }, { id: 'd2', name: '태블릿', lastUsed: Date.now() }] }),
  });
  NadoCloud.syncWork = async (c, wid, folder) => { __calls.push(['sync', wid]); if (wid === 'w7') await folder.write('거북이날다_1화.ndc', __NDCB); return { rev: 3, pushed: 0, pulled: 1, removed: 0, conflicts: [], waiting: [] }; };`);
  w.__NDC = NDC; w.__NDCB = new Uint8Array(Buffer.from(NDC));
  // 1. 늘 보이는 [☁ 클라우드], 로그인 전에도 누르면 창 (로그인 안내)
  const st = $('#cloud-st');
  ok(!st.hidden && st.textContent.replace(/\s+/g, ' ').trim() === '☁ 클라우드' && st.dataset.tip.startsWith('클라우드 · 로그인 전\n누르면 클라우드 창을 열어요'), '오른쪽 위 [☁ 클라우드]: 글자 "클라우드", 로그인 전에도 보임 (말풍선)');
  st.click(); await wait();
  ok($('#cloudw-dlg').open && $('#cloudw-body').textContent.includes('먼저 Google로 로그인') && [...$$('#cloudw-body button')].some(b => b.textContent === 'Google로 로그인'), '누르면 클라우드 창 (로그인 전: Google 로그인 버튼)');
  $('#cloudw-close').click();
  ok(!$('#b-cloudw').hidden && $('#b-cloudw').closest('#m-file') && $('#b-cloudw').dataset.tip.startsWith('클라우드 작품 열기\n'), '파일 메뉴에 [클라우드 작품 열기…] (말풍선)');
  // 2. 로그인 뒤: 사용량·작품 목록·휴지통
  run(`nado.token = 'tk'; nado.email = 'a@b.c'`);
  $('#b-cloudw').click(); await wait();
  const body = () => $('#cloudw-body').textContent;
  ok($('#cloudw-usage').textContent === '쓴 용량 3.0MB / 1GB · 작품 1개' && body().includes('거북이날다') && body().includes('20KB') && body().includes('열린 작품 폴더가 없어요') && !body().includes('null'), '사용량과 내 클라우드 작품 (크기·바꾼 때), 열린 작품 없음 안내');
  ok($$('#cloudw-dlg button, #cloudw-dlg input').every(b => b.dataset.tip || b.closest('[data-tip]')), '클라우드 창의 모든 버튼·칸 말풍선');
  // 3. [이 컴퓨터로 받기] → 폴더 고르기 → 받기 → 열기
  w.__d = memDir('거북이', {});
  const get = $$('#cloudw-body button').find(b => b.textContent === '이 컴퓨터로 받기');
  get.click(); await wait(300);
  ok(calls.some(c => c[0] === 'sync' && c[1] === 'w7') && w.__d.files['거북이날다_1화.ndc'] === NDC, '고른 폴더에 작품을 받음');
  ok(!$('#cloudw-dlg').open && run('dir?.name') === '거북이' && run('doc.title') === '거북이날다' && run(`cloudScope(cloudStore()).works['b:거북이']`) === 'w7' && run('cloudOn()'), '받은 작품을 바로 열고, 그 폴더를 작품에 이어 둠 (클라우드 켜짐)');
  // 4. 다시 열면: 지금 연 작품, [지금 동기화]
  st.click(); await wait();
  ok(body().includes('📂 거북이') && body().includes('거북이날다 · 지금 연 작품') && !$$('#cloudw-body button').some(b => b.textContent === '이 컴퓨터로 받기') && !$('#cloudw-sync').hidden && $('#cloudw-sync').textContent === '☁ 동기화' && $('.cloudw-foot').firstElementChild === $('#cloudw-sync') && $('#cloudw-sync').dataset.tip.startsWith('동기화 (저장 → 올리기 → 받기)'), '지금 연 작품, 창 아래 왼쪽 [☁ 동기화] (말풍선)');
  // 5. 지난 판 → 되돌리기
  $$('#cloudw-body button').find(b => b.textContent === '지난 판').click(); await wait();
  ok(body().includes('지난 판 · 거북이날다') && body().includes('3판') && body().includes('지금 판') && body().includes('2판'), '지난 판 목록 (판·때·기기·바뀐 파일)');
  $$('#cloudw-body button').find(b => b.textContent === '이 판으로 되돌리기').click(); await wait(100);
  ok(calls.some(c => c[0] === 'restore' && c[1] === 'w7' && c[2] === 2), '[이 판으로 되돌리기] → restore(2판)');
  // 6. 휴지통으로 · 되살리기
  $$('#cloudw-body button').find(b => b.textContent === '휴지통으로').click(); await wait();
  ok(calls.some(c => c[0] === 'remove' && c[1] === 'w7'), '[휴지통으로] (묻고 나서)');
  $$('#cloudw-body button').find(b => b.textContent === '되살리기').click(); await wait();
  ok(body().includes('지운 작품') && calls.some(c => c[0] === 'undelete' && c[1] === 'w2'), '휴지통 [되살리기]');
  // 7. 내 기기
  ok(($('#cloudw-body').textContent.match(/내 기기/g) || []).length === 1, '"내 기기" 제목은 한 번만');
  $$('#cloudw-body button').find(b => b.textContent === '기기 목록 보기').click(); await wait();
  ok($('#cloudw-devs').textContent.includes('작업실 PC · 이 기기') && $('#cloudw-devs').textContent.includes('태블릿'), '내 기기 목록 (창 안에서)');
  // 8. 태블릿판: nadoCloudTarget 이 받을 폴더를 만들어 줌 (폴더 고르기 없이)
  const made = []; w.__made = made;
  run(`window.nadoCloudTarget = async name => { __made.push(name); return window.__d2; }`); w.__d2 = memDir('거북이날다', {});
  run(`cloudScope(cloudStore()).works = {}`); run('cloudKeep(cloudStore())');
  await run(`cloudReceive({ id: 'w7', name: '거북이날다' })`); await wait(100);
  ok(made[0] === '거북이날다' && w.__d2.files['거북이날다_1화.ndc'] === NDC, '태블릿판: nadoCloudTarget(이름)으로 받을 폴더');
  // 8-1. 태블릿판 창구: nadoTablet.workDir(이름, {create}) · 데이터 아끼기(lazy) · 19세 알림 · window.nadoCloudWindow
  run(`delete window.nadoCloudTarget`);
  const lazyOf = []; w.__lazyOf = lazyOf; const rated = []; w.__rated = rated;
  run(`const __sw = NadoCloud.syncWork; NadoCloud.syncWork = async (c, wid, f, o) => { __lazyOf.push(o?.lazy ? o.lazy('assets/a.png') + ',' + o.lazy('a_1화.ndc') : 'none'); return __sw(c, wid, f, o); }`);
  w.__d3 = memDir('거북이날다', {}); Object.assign(w.__d3, { _root: 'tab' });
  run(`window.nadoTablet = { workDir: async (n, o) => { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); return window.__d3; }, cloudPrefetch: () => false, cloudRating: (n, r) => __rated.push(n + ':' + r) }`);
  run(`cloudScope(cloudStore()).works = {}`);
  await run(`cloudReceive({ id: 'w7', name: '거북이날다', rating: '19' })`); await wait(100);
  ok(w.__d3.files['거북이날다_1화.ndc'] === NDC && lazyOf[0] === 'true,false' && rated[0] === '거북이날다:19' && run(`cloudScope(cloudStore()).works['d:거북이날다']`) === 'w7', '태블릿판: workDir 로 폴더를 만들어 받음, 그림은 나중에(lazy), 19세 알림');
  run(`window.nadoCloudSyncOpts = () => ({ lazy: false })`); lazyOf.length = 0;
  run(`cloudScope(cloudStore()).works = {}`); await run(`cloudReceive({ id: 'w7', name: '거북이날다' })`); await wait(100);
  ok(lazyOf[0] === 'none', 'nadoCloudSyncOpts 가 lazy:false(그림 미리 받기)면 한 번에 받음');
  run(`window.nadoCloudSyncOpts = undefined`);
  run('dir = null'); await run('openCloudWindow()'); await wait();
  // 이미 이 기기 폴더(d:거북이날다)에 이어진 작품: [받기] 대신 '이 기기의 ○○ 폴더에 있어요' · [열기] (같은 작품을 두 번 받지 않게)
  ok($$('#cloudw-body button').some(b => b.textContent === '열기' && b.dataset.tip.startsWith('이 기기에서 열기')) && !$$('#cloudw-body button').some(b => /받기$/.test(b.textContent)) && $('#cloudw-body').textContent.includes('이 기기의 「거북이날다」 폴더에 있어요'), '이미 받은 작품은 [이 기기로 받기] 대신 [열기]');
  run(`window.nadoTablet.workDir = async (n, o) => { __made.push('open:' + n + ':' + !!o?.create); return window.__d3; }`);
  await run(`(async () => { const b = [...document.querySelectorAll('#cloudw-body button')].find(b => b.textContent === '열기'); b.click(); })()`); await wait(150);
  ok(!$('#cloudw-dlg').open && run('dir') === w.__d3 && made.includes('open:거북이날다:false'), '[열기] → 이어진 폴더(문서/NadoBoard/거북이날다)를 만들지 않고 바로 엶');
  run(`{ const o = cloudStore(); cloudScope(o).works = {}; cloudKeep(o); }`); run('dir = null'); await run('openCloudWindow()'); await wait();
  ok($$('#cloudw-body button').some(b => b.textContent === '이 기기로 받기') && !$$('#cloudw-body button').some(b => b.textContent === '이 컴퓨터로 받기'), '이어진 폴더가 없으면 태블릿에서는 [이 기기로 받기]');
  $('#cloudw-close').click();
  ok(typeof w.nadoCloudWindow === 'function', 'window.nadoCloudWindow (태블릿 고르기 창의 [☁ 클라우드]가 염)');
  run(`delete window.nadoTablet`);
  // 8-2. 같은 이름 작품 구분, 창을 열면 포커스는 제목
  run(`NadoCloud.createClient = (() => { const old = NadoCloud.createClient; return () => ({ ...old(), overview: async () => ({ used: 0, quota: 1, works: [{ id: 'a', name: '거북이날다', size: 1, updatedAt: 1 }, { id: 'b', name: '거북이날다', size: 2, updatedAt: 2 }], trash: [] }) }); })()`);
  run('dir = null'); await run('openCloudWindow()'); await wait();
  ok($('#cloudw-body').textContent.includes('거북이날다 (2)') && w.document.activeElement === $('#cloudw-h'), '같은 이름이면 (2)로 구분, 창을 열면 포커스는 제목 (✕ 말풍선이 안 뜸)');
  $('#cloudw-close').click();
  // 9. 영어판
  run(`prefs.lang = 'en'; applyStatic(); setCloud(cloud.status)`);
  ok($('#cloud-st').textContent.includes('Cloud') && $('#b-cloudw').textContent === 'Open cloud work…' && run(`t('btn.cloudGet')`) === 'Get on this computer', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
