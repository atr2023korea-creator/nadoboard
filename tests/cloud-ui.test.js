// 편집기의 나도 클라우드 화면: 로그인 때 기기 이름, 설정 '나도 클라우드' 칸(켜기·용량·내 기기·해제·모든 기기 로그아웃·보안 기록),
// 작품 폴더 맞추기(처음엔 작품 만들기), 상태 표시 ☁✓/↑/⚠/✕, 충돌 알림과 [두 판 비교], 오류 안내, 폴더 어댑터
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = n => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', `${n}화 장면`].join('\n');
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength).toString() : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; },
    subs,
  };
}
(async () => {
  const fetched = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) {
    w.showDirectoryPicker = async () => w.__d; w.File = File; w.Blob = Blob;
    w.fetch = async (u, o) => { fetched.push({ u, body: o?.body ? JSON.parse(o.body) : null }); return { ok: true, json: async () => ({ token: 'tk', deviceId: 'dev-1', user: { email: 'a@b.c' } }), headers: { get: () => 'application/json' } }; };
  } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  w.__autoAsk = true;

  // 1. 설정: 로그인 전에는 안내만, 모든 버튼 말풍선
  $('#b-prefs').click(); await wait();
  ok(!$('#cloud-box').hidden && $('#cloud-status').textContent.startsWith('먼저 위의 나도 AI에 로그인') && $('#cloud-sync').disabled && $$('#cloud-box button, #cloud-box input').every(b => b.dataset.tip), '설정 [나도 클라우드] 칸: 로그인 전 안내, 버튼·칸 말풍선');
  ok(typeof run('NadoCloud.syncWork') === 'function' && typeof run('NadoMaster.parse') === 'function', '공용 모듈(NadoCloud·NadoMaster)이 편집기 안에 들어 있음');
  // 2. 로그인 때 기기 이름
  $('#cloud-device').value = '작업실 PC'; $('#cloud-device').dispatchEvent(new w.Event('change'));
  $('#nado-email').value = 'a@b.c'; $('#nado-code').value = '123456';
  await run('nadoVerify()'); await wait();
  const v = fetched.find(f => /\/v1\/auth\/verify$/.test(f.u));
  ok(v && v.body.device === '작업실 PC' && v.body.scopes.includes('cloud') && run('nado.deviceId') === 'dev-1', '나도 AI 로그인 때 기기 이름(작업실 PC)을 보내고 deviceId 를 받음');

  // 3. 가짜 클라우드 서버
  const calls = []; w.__calls = calls;
  run(`NadoCloud.createClient = () => ({
    createWork: async (name, rating) => { __calls.push(['createWork', name, rating]); return { id: 'w1', rev: 0 }; },
    overview: async () => ({ used: 3 * 1048576, quota: 1024 * 1048576, works: [{ id: 'w1' }] }),
    devices: async () => ({ items: [{ id: 'dev-1', name: '작업실 PC', lastUsed: Date.now(), current: true }, { id: 'dev-2', name: '태블릿', lastUsed: Date.now() }] }),
    revokeDevice: async id => { __calls.push(['revoke', id]); return {}; },
    logoutAll: async () => { __calls.push(['logoutAll']); return {}; },
    audit: async () => ({ items: [{ at: Date.now(), kind: 'login', device: '작업실 PC' }] }),
  });
  NadoCloud.syncWork = async (c, wid, folder) => { __calls.push(['sync', wid, (await folder.list()).sort().join(',')]); return __next(); };`);
  w.__next = () => ({ rev: 1, pushed: 2, pulled: 0, removed: 0, conflicts: [], waiting: [] });
  $('#cloud-on').checked = true; $('#cloud-on').dispatchEvent(new w.Event('change')); await wait(60);
  ok(JSON.parse(w.localStorage.getItem('nadoboard-cloud')).on === true && $('#cloud-status').textContent.includes('쓴 용량 3.0MB / 1024MB · 작품 1개'), '켜기 (기억), 용량 보이기');
  // 4. 작품 폴더 맞추기: 처음엔 클라우드 작품 만들기
  const files = { '나도_1화.ndc': NDC(1), '작품설정.md': '---\nformat: ndc-setting\ntitle: 나도\n---\n' };
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  run('clearTimeout(cloud.timer)');
  await run('cloudSync(true)'); await wait();
  ok(calls.some(c => c[0] === 'createWork' && c[1] === '나도' && c[2] === 'all') && calls.some(c => c[0] === 'sync' && c[1] === 'w1' && c[2] === '나도_1화.ndc,작품설정.md'), '처음 맞추기: 클라우드 작품을 만들고(이름·등급) 폴더를 맞춤');
  ok(run(`cloudScope(cloudStore()).works['b:나도']`) === 'w1' && Object.keys(JSON.parse(w.localStorage.getItem('nadoboard-cloud')).acct || {}).length === 1 && !$('#cloud-st').hidden && $('#cloud-st .cloud-ic').textContent === '☁✓' && $('#cloud-st').dataset.tip.startsWith('클라우드 · ☁✓ 동기화됨\n') && $('#cloud-st').textContent.endsWith('클라우드'), '폴더 ↔ 클라우드 작품 연결 기억, 상태 ☁✓ (말풍선)');
  // 5. 충돌: 둘 다 남김 → 알림과 [두 판 비교], 지운 파일 살림 알림
  files['나도_1화 (충돌 태블릿).ndc'] = NDC(1).replace('1화 장면', '태블릿에서 고친 장면');
  w.__next = () => ({ rev: 2, pushed: 1, pulled: 1, removed: 0, conflicts: [{ path: '나도_1화.ndc', savedAs: '나도_1화 (충돌 태블릿).ndc' }, { path: '작품설정.md', kept: 'server' }], waiting: [] });
  await run('cloudSync(false)'); await wait();
  ok($('#cloud-dlg').open && $('#cloud-conf').textContent.includes('나도_1화.ndc ↔ 나도_1화 (충돌 태블릿).ndc') && $('#cloud-st .cloud-ic').textContent === '☁⚠', '충돌 파일 알림 창, 상태 ☁⚠');
  $('#cloud-conf button').click(); await wait();
  ok(!$('#cloud-cmp').hidden && $('#cloud-a').textContent.includes('1화 장면') && $('#cloud-b').textContent.includes('태블릿에서 고친 장면') && $('#cloud-conf button').dataset.tip.startsWith('두 판 비교\n'), '[두 판 비교]: 두 파일을 나란히');
  // 6. 오류 안내
  w.__next = () => { throw Object.assign(new Error('x'), { code: 'no_space' }); };
  await run('cloudSync(true)'); await wait();
  ok($('#prob-dlg').open && $('#prob-h').textContent === '클라우드에 동기화하지 못했어요' && $('#prob-why').textContent.startsWith('클라우드 용량이 모자라요') && !$('#prob-retry').hidden && $('#cloud-st .cloud-ic').textContent === '☁✕', '[지금 동기화] 오류는 가운데 큰 창 (무엇·왜·[다시 하기]), 상태 ☁✕');
  $('#prob-close').click();
  w.__next = () => { throw Object.assign(new Error('x'), { code: 'other_work' }); };
  await run('cloudSync(false)'); await wait();
  ok(!$('#prob-dlg').open && $('#toast').textContent.length > 0, '저절로 맞추다 난 오류는 창을 띄우지 않고 작게 (☁✕)');
  // 6-0. 연결된 작품이 이 서버에 없음(not_found): '클라우드에 이 작품이 없어요' → [다시 올리기] 누르면 연결을 풀고 새로 만듦
  w.__next = () => { throw Object.assign(new Error('x'), { code: 'not_found' }); };
  const made = calls.filter(c => c[0] === 'createWork').length;
  const p0 = run('cloudSync(false)'); await wait();
  ok($('#prob-dlg').open && $('#prob-h').textContent === '클라우드에 이 작품이 없어요' && $('#prob-why').textContent.endsWith('다시 올릴까요?') && $('#prob-retry').textContent === '다시 올리기' && $('#prob-retry').dataset.tip.startsWith('다시 올리기\n') && $('#prob-set').hidden, '없는 작품: 가운데 창 "클라우드에 이 작품이 없어요" + [다시 올리기] (말풍선)');
  w.__next = () => ({ rev: 1, pushed: 2, pulled: 0, removed: 0, conflicts: [], waiting: [] });
  $('#prob-retry').click(); await p0; await wait(600);
  ok(calls.filter(c => c[0] === 'createWork').length === made + 1 && $('#cloud-st .cloud-ic').textContent === '☁✓', '[다시 올리기] → 연결을 풀고 새 작품으로 올림');
  // 서버·계정별로 따로
  run(`nado.email = 'other@b.c'`);
  ok(!run(`cloudScope(cloudStore()).works?.['b:나도']`), '다른 계정이면 연결이 섞이지 않음 (서버 주소·계정별 저장)');
  run(`nado.email = 'a@b.c'`);
  ok(run(`cloudScope(cloudStore()).works['b:나도']`) === 'w1', '원래 계정으로 돌아오면 연결 그대로');
  // 6-1. 다른 기기에서 지운 파일을 이 기기에서 못 지웠으면 안내 (모듈은 다시 올리지 않게 맞춘 목록에 남겨 둠)
  w.__next = () => ({ rev: 3, pushed: 0, pulled: 0, removed: 0, conflicts: [], waiting: [], keptLocal: ['나도_9화.ndc'] });
  await run('cloudSync(false)'); await wait();
  ok($('#toast').textContent === '다른 기기에서 지운 파일 1개가 이 기기에는 남아 있어요: 나도_9화.ndc', '못 지운 파일(keptLocal) 안내');
  // 7. 내 기기·해제·보안 기록·모든 기기 로그아웃
  $('#cloud-devs').click(); await wait();
  const rows = $$('#cloud-dev-list .issue-row');
  ok(rows.length === 2 && rows[0].textContent.includes('작업실 PC · 이 기기') && rows[1].querySelector('button').textContent === '기기 해제', '내 기기 목록 (이 기기 표시, [기기 해제])');
  rows[1].querySelector('button').click(); await wait();
  ok(calls.some(c => c[0] === 'revoke' && c[1] === 'dev-2'), '[기기 해제] → DELETE /v1/devices/<id>');
  const asked = []; w.__asked = asked; run(`ask = async m => { __asked.push(m); return true; }`);
  $('#cloud-audit').click(); await wait();
  ok(asked[0]?.startsWith('보안 기록') && asked[0].includes('로그인 · 작업실 PC'), '보안 기록 보기');
  $('#cloud-logout-all').click(); await wait();
  ok(calls.some(c => c[0] === 'logoutAll') && run('nado.token') === '', '모든 기기에서 로그아웃 → 이 기기도 로그아웃');
  // 8. 폴더 어댑터 (실제 NadoCloud.syncWork 가 쓰는 것)
  const d2 = memDir('x', { 'a_1화.ndc': 'A' }); w.__d2 = d2;
  const ad = 'folderAdapter(__d2, "w9")';
  await run(`${ad}.write('assets/p.png', new Uint8Array([104,105]))`);
  const list = await run(`${ad}.list()`);
  ok(JSON.stringify([...list].sort()) === JSON.stringify(['a_1화.ndc', 'assets/p.png']) && d2.subs.assets.files['p.png'] === 'hi', '폴더 어댑터: assets/ 까지 목록·쓰기');
  await run(`${ad}.backup('a_1화.ndc')`); await run(`${ad}.remove('a_1화.ndc')`);
  ok(!('a_1화.ndc' in d2.files) && Object.keys(d2.subs['.nado-backup'].files).some(n => n.endsWith('_a_1화.ndc')), '지우기 전 백업 (.nado-backup)');
  // 9. 아티팩트판(Claude 안)에서는 숨김
  run(`window.claude = {}; renderCloud();`);
  ok($('#cloud-box').hidden, 'Claude 아티팩트 안에서는 클라우드 칸 숨김');
  // 10. 영어판
  run(`delete window.claude; prefs.lang = 'en'; applyStatic(); renderCloud();`);
  ok($('#cloud-sync').textContent === '☁ Sync now', '영어판 번역');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
