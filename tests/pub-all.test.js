// 2026-12-05 대표님: "방금 소설 완결로 다 썼는데 소설 전체 올리기가 없네?" — [나도컷에 전체 올리기]: 범위·이미 올린 화(건너뛰기/새 판)·진행·실패 화 알림·완결 표시
// 가짜 서버(fetch)로 흐름을 본다 (pub-upload.test.js 와 같은 틀)
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), nodeCrypto = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const POLY = 'if (!Blob.prototype.text) Blob.prototype.text = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(this); }); };' +
  'if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsArrayBuffer(this); }); };';
// 가짜 웹툰뷰어: 조각 3개(첫째와 셋째는 같은 그림 → 해시 같음)
const VIEWER = `<!doctype html><html><head><script>${POLY}
window.readDir = async () => new Map();
window.nadoViewerOpen = async (map, dir, name) => { parent.__vOpen = { keys: [...map.keys()], name }; return true; };
window.nadoViewerBake = async name => ({ slices: [{ blob: new Blob(['A1'], { type: 'image/webp' }), ext: 'webp', h: 900 }, { blob: new Blob(['B2'], { type: 'image/webp' }), ext: 'webp', h: 900 }, { blob: new Blob(['A1'], { type: 'image/webp' }), ext: 'webp', h: 900 }],
  warn: { empty: parent.__empty || 0, video: 0 }, label: '1화', text: '안녕하세요' });
</script></head><body></body></html>`;
class Loader extends ResourceLoader { fetch(url) { if (/viewer\.html/.test(url)) return Promise.resolve(Buffer.from(VIEWER)); return null; } }
const sha = s => nodeCrypto.createHash('sha256').update(s).digest('hex');
const HA = sha('A1'), HB = sha('B2');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://nadotool.com/app/nadoboard.html',
  beforeParse(w) {
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); }; // 진짜 브라우저처럼 close 알림
    w.eval(POLY);
    const subtle = { digest: async (a, buf) => { const h = nodeCrypto.createHash('sha256').update(Buffer.from(new Uint8Array(buf))).digest(); return new Uint8Array(h).buffer; } };
    try { Object.defineProperty(w, 'crypto', { configurable: true, value: { subtle, getRandomValues: a => nodeCrypto.getRandomValues(a), randomUUID: () => nodeCrypto.randomUUID() } }); } catch { }
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(30); } return false; };
// 가짜 서버: 경로마다 차례로 줄 답 (없으면 기본)
let calls = [], plan = {};
const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
w.fetch = async (url, o = {}) => {
  const p = url.replace(/^https?:\/\/[^/]+/, ''), m = o.method || 'GET';
  const body = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
  calls.push({ m, p, body, auth: o.headers?.authorization });
  const key = m + ' ' + p.replace(/[0-9a-f]{64}/, '<h>');
  const q = plan[key];
  if (q && q.length) { const x = q.shift(); if (x === 'net') throw new TypeError('Failed to fetch'); return res(x[0], x[1]); }
  if (key === 'PUT /v1/pub/blobs/<h>') return res(200, { ok: true, path: `assets/${p.split('/').pop()}.webp` });
  return res(404, { error: 'not_found', message: '없어요' });
};
const seq = () => calls.map(c => c.m + ' ' + c.p.replace(/[0-9a-f]{64}/, '<h>'));
const probClose = () => { $('#prob-close').click(); };
(async () => {
  await wait(300);
  w.__nadoRetryMs = 1;
  const NOV = n => `---\ntitle: 거북이날다\nepisode: ${n}\nmedium: novel\n---\n\n${n}화 글입니다.\n`;
  const FILES = { '거북이날다_1화.ndc': NOV(1), '거북이날다_2화.ndc': NOV(2), '거북이날다_3화.ndc': NOV(3) };
  w.__fdir = { kind: 'directory', name: '거북이날다', getDirectoryHandle: async () => { throw new w.DOMException('x', 'NotFoundError'); },
    getFileHandle: async n => { const v = FILES[n]; if (v == null) throw new w.DOMException('x', 'NotFoundError'); return { kind: 'file', name: n, getFile: async () => new w.File([v], n, { type: 'text/plain' }) }; } };
  run(`doc.title = '거북이날다'; doc.episode = '1'; setting.medium = 'novel'; setting.synopsis = '거북이가 날아요'; nado.token = 'tok'; nado.email = 'a@b.c';
    dir = __fdir; fileName = '거북이날다_1화.ndc'; folderFiles = Object.keys(${JSON.stringify(FILES)}); viewFiles = []; dirty = false;
    dirEps = () => [1, 2, 3].map(n => ({ order: n, file: '거북이날다_' + n + '화.ndc', title: n + '번째' })); 1`);
  const b = $('#b-pub-all');
  ok(b && !b.hidden && (run('pubAllLabel()'), b.textContent.trim() === '나도컷에 소설 전체 올리기') && !/AI/.test(b.textContent) && b.dataset.tipKey === 'tip.pubAll' && b.previousElementSibling.id === 'b-pub', '파일 메뉴 [나도컷에 올리기] 옆에 [나도컷에 전체 올리기] (말풍선, 크레딧 없어 AI 없음)');
  // A. 기존 작품에 1화가 이미 있음 → [건너뛰기] → 2·3화 + 완결
  const mine = [[200, { works: [{ id: 'w-n', title: '거북이날다', pen: '바다작가', status: 'live', medium: 'novel', episodes: [{ n: 1, status: 'live' }] }] }]];
  calls = []; plan = { 'GET /v1/pub/mine': mine.slice() };
  w.__p = run('pubOpen(true)'); ok(await until(() => $('#pub-dlg').open), '전체 올리기 창이 열림');
  ok($('#pub-h').textContent === '나도컷에 소설 전체 올리기' && $('#pub-ep-row').hidden && !$('#pub-range-row').hidden && !$('#pub-done-row').hidden && $('#pub-go').textContent === '소설 전체 올리기', '창: 제목·범위(처음~끝 화)·완결 표시, 화 하나 고르기는 숨김');
  ok($('#pub-from').value === '0' && $('#pub-to').value === '2' && $('#pub-from').options.length === 3 && $('#pub-med').value === 'novel' && $('#pub-work').value === 'w-n', '기본: 모든 화, 소설 판, 같은 제목 작품');
  ok([...$('#pub-dlg').querySelectorAll('select, #pub-done')].every(x => x.dataset.tipKey || x.closest('[data-tip-key]')), '새 칸에 말풍선');
  $('#pub-done').checked = true; $('#pub-go').click();
  ok(await until(() => $('#prob-dlg').open && /이미 올린 화가 있어요/.test($('#prob-h').textContent)), '이미 올린 화가 있으면 한 번 묻기');
  const acts = [...$('#prob-acts').querySelectorAll('button')];
  ok(acts.map(x => x.textContent).join('|') === '건너뛰기|새 판으로 모두' && acts.every(x => x.dataset.tip) && /1화\(1개 화\)/.test($('#prob-why').textContent), '[건너뛰기]/[새 판으로 모두] (말풍선): ' + $('#prob-why').textContent);
  acts[0].click();
  await w.__p;
  ok(seq().join(' | ') === 'GET /v1/pub/mine | PUT /v1/pub/works/w-n/episodes/2 | PUT /v1/pub/works/w-n/episodes/3 | PUT /v1/pub/works/w-n', '건너뛰기: 2·3화만 차례로, 끝에 완결 표시 (' + seq().join(' | ') + ')');
  ok(calls[1].body.ndc.includes('2화 글입니다.') && calls[1].body.title === '2번째' && calls[3].body.done === true, '화마다 그 화 글·제목, 완결은 done: true');
  ok($('#prob-dlg').open && $('#prob-h').textContent === '「거북이날다」 2개 화를 올렸어요' && /올린 화: 2~3화/.test($('#prob-why').textContent) && /건너뛴 화: 1개/.test($('#prob-why').textContent) && /완결/.test($('#prob-why').textContent), '끝: 가운데 창에 올린 화·건너뛴 화·완결 (' + $('#prob-why').textContent.replace(/\n/g, ' / ') + ')');
  probClose(); await wait();
  // B. [새 판으로 모두] + 2화 실패 → 나머지는 계속, 끝에 실패 화 알림
  calls = []; plan = { 'GET /v1/pub/mine': mine.slice(), 'PUT /v1/pub/works/w-n/episodes/2': [[400, { error: 'bad_request', message: '금지어가 있어요' }]] };
  w.__p = run('pubOpen(true)'); await until(() => $('#pub-dlg').open);
  $('#pub-go').click(); await until(() => $('#prob-dlg').open);
  [...$('#prob-acts').querySelectorAll('button')][1].click();
  await w.__p;
  ok(seq().filter(x => /^PUT/.test(x)).join() === 'PUT /v1/pub/works/w-n/episodes/1,PUT /v1/pub/works/w-n/episodes/2,PUT /v1/pub/works/w-n/episodes/3', '새 판으로 모두: 1~3화 모두, 2화가 안 돼도 3화까지 계속');
  ok(/안 된 화가 있어요/.test($('#prob-h').textContent) && /2화: 금지어가 있어요/.test($('#prob-why').textContent) && /올린 화: 1화, 3화/.test($('#prob-why').textContent), '실패한 화는 끝에 가운데 창으로 (' + $('#prob-why').textContent.replace(/\n/g, ' / ') + ')');
  probClose(); await wait();
  // C. 처음 올리는 작품: 범위 2~3화, 완결 → 작품 만들 때 done, 첫 화 뒤로는 그 작품에
  calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [] }]], 'POST /v1/pub/works': [[201, { id: 'w-new' }]] };
  w.__p = run('pubOpen(true)'); await until(() => $('#pub-dlg').open);
  $('#pub-from').value = '1'; $('#pub-from').dispatchEvent(new w.Event('change'));
  $('#pub-pen').value = '바다작가'; $('#pub-rights').checked = true; $('#pub-done').checked = true; $('#pub-go').click();
  await w.__p;
  ok(seq().join(' | ') === 'GET /v1/pub/mine | POST /v1/pub/works | PUT /v1/pub/works/w-new/episodes/2 | PUT /v1/pub/works/w-new/episodes/3 | PUT /v1/pub/works/w-new', '새 작품: 작품 한 번 만들고 고른 범위(2~3화)를 그 작품에 (' + seq().join(' | ') + ')');
  ok(calls[1].body.done === true && calls[1].body.medium === 'novel', '새 작품 만들 때 완결·소설');
  ok(run(`t('pub.all.st', { ep: '3화', i: 2, n: 4, p: 25 })`) === '3화 올리는 중 (2/4화 · 25%)' && run(`t('pub.all.left', { t: '1분' })`) === '남은 시간 약 1분', '진행 글: 몇 번째 화·%·남은 시간');
  probClose(); await wait();
  // D. 웹툰: 화마다 웹툰뷰어로 구운 세로 그림 → 그림 올리기 → 화 (기존 게시와 같은 길)
  run(`setting.medium = ''; folderFiles = Object.keys(${JSON.stringify(FILES)}); 1`);
  calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [{ id: 'w-t', title: '거북이날다', pen: '바다작가', status: 'live', medium: 'webtoon', episodes: [] }] }]], 'POST /v1/pub/blobs/missing': [[200, { missing: [] }], [200, { missing: [] }]] };
  w.__p = run('pubOpen(true)'); await until(() => $('#pub-dlg').open);
  ok($('#pub-med').value === 'webtoon' && $('#pub-h').textContent === '나도컷에 웹툰 전체 올리기' && $('#pub-go').textContent === '웹툰 전체 올리기', '웹툰 작품: [나도컷에 웹툰 전체 올리기]');
  $('#pub-to').value = '1'; $('#pub-to').dispatchEvent(new w.Event('change'));
  $('#pub-go').click(); await w.__p;
  const puts = calls.filter(c => /^\/v1\/pub\/works\/w-t\/episodes\//.test(c.p));
  ok(puts.map(c => c.p.split('/').pop()).join() === '1,2' && puts.every(c => Array.isArray(c.body.images) && c.body.images.length === 3), '웹툰: 고른 1~2화를 화마다 구운 그림 조각으로 (' + seq().join(' | ') + ')');
  ok(/2개 화를 올렸어요/.test($('#prob-h').textContent), '웹툰 끝 알림: ' + $('#prob-h').textContent);
  probClose(); await wait();
  // E. 2026-12-05 대표님: 미성년·실존 인물 + 성적 묘사는 거절 대신 경고 → [그래도 올리기]면 공개 + 운영자 검토. 전체 올리기는 끝에 한 번에 묻기
  run(`setting.medium = 'novel'; 1`);
  const WARN = (n, txt) => [409, { error: 'needs_ack', message: '검토가 필요한 내용이 있어요.', warning: { reason: 'minor', at: 3, text: txt } }];
  const freshMine = () => [[200, { works: [{ id: 'w-n', title: '거북이날다', pen: '바다작가', status: 'live', medium: 'novel', episodes: [] }] }]];
  calls = []; plan = { 'GET /v1/pub/mine': freshMine(), 'PUT /v1/pub/works/w-n/episodes/1': [WARN(1, '여고생 사건 기록')], 'PUT /v1/pub/works/w-n/episodes/3': [WARN(3, '중학생 피해자 진술'), [200, { n: 3, status: 'live', warning: { reason: 'minor' } }]] };
  plan['PUT /v1/pub/works/w-n/episodes/1'].push([200, { n: 1, status: 'live', warning: { reason: 'minor' } }]);
  plan['PUT /v1/pub/works/w-n/episodes/2'] = [[200, { n: 2, status: 'live' }]];
  w.__p = run('pubOpen(true)'); await until(() => $('#pub-dlg').open);
  $('#pub-go').click();
  ok(await until(() => $('#prob-dlg').open && /검토가 필요한 내용이 있어요/.test($('#prob-h').textContent)), '경고 화가 있으면 다 올린 뒤 한 번만 가운데 창으로 묻기');
  const wacts = [...$('#prob-acts').querySelectorAll('button')], why = $('#prob-why').textContent;
  ok(wacts.map(x => x.textContent).join() === '그래도 올리기' && wacts[0].dataset.tip && $('#prob-close').textContent === '취소' && $('#prob-close').dataset.tip && /1화: 미성년자와 성적인 묘사가 함께 있어요 — "여고생 사건 기록"/.test(why) && /3화: .*"중학생 피해자 진술"/.test(why), '[그래도 올리기]/[취소] (말풍선), 화마다 사유·걸린 문장 (' + why.replace(/\n/g, ' / ') + ')');
  ok(seq().filter(x => /^PUT/.test(x)).length === 3, '묻는 동안 다시 보내지 않음 (2화는 이미 올라감)');
  wacts[0].click(); await w.__p;
  const ackPuts = calls.filter(c => c.m === 'PUT' && c.body?.ack === true).map(c => c.p.split('/').pop());
  ok(ackPuts.join() === '1,3', '[그래도 올리기] → 경고 화만 ack로 다시 (' + ackPuts.join() + ')');
  ok(/3개 화를 올렸어요/.test($('#prob-h').textContent) && /운영자에게 확인을 요청/.test($('#prob-why').textContent) && /올린 화: 1~3화/.test($('#prob-why').textContent), '끝 알림: 올린 화·운영자 검토 요청 (' + $('#prob-why').textContent.replace(/\n/g, ' / ') + ')');
  probClose(); await wait();
  // E2. [취소] → 경고 화는 안 올리고 끝 알림에 적기
  calls = []; plan = { 'GET /v1/pub/mine': freshMine(), 'PUT /v1/pub/works/w-n/episodes/2': [WARN(2, '여고생 사건')], 'PUT /v1/pub/works/w-n/episodes/1': [[200, { n: 1, status: 'live' }]], 'PUT /v1/pub/works/w-n/episodes/3': [[200, { n: 3, status: 'live' }]] };
  w.__autoWarn = false;
  w.__p = run('pubOpen(true)'); await until(() => $('#pub-dlg').open);
  $('#pub-go').click(); await w.__p;
  ok(!calls.some(c => c.body?.ack) && /2화는 올리지 않았어요/.test($('#prob-why').textContent) && run('__pubAllLast.warnSkip.join()') === '2', '[취소] → 경고 화는 올리지 않고 끝 알림에 (' + $('#prob-why').textContent.replace(/\n/g, ' / ') + ')');
  delete w.__autoWarn; probClose(); await wait();
  // E3. 한 화 올리기 도우미: 경고 → 묻고 ack로 다시 / 취소면 cancelled
  calls = []; plan = { 'PUT /x': [WARN(5, '실존 인물 이야기'), [200, { ok: 1, warning: { reason: 'real_person' } }]] };
  w.__autoWarn = true;
  const one = await run(`pubAckFetch('/x', 'PUT', { a: 1 }, 5, false)`);
  ok(one.ok === 1 && calls.length === 2 && calls[1].body.ack === true && calls[1].body.a === 1, '한 화: 경고 → [그래도 올리기] → 같은 내용 + ack로 다시');
  w.__autoWarn = false; plan = { 'PUT /x': [WARN(5, 'x')] };
  const c2 = await run(`pubAckFetch('/x', 'PUT', {}, 5, false).then(() => 'sent', e => e.code)`);
  ok(c2 === 'cancelled', '한 화: [취소] → 올리지 않음');
  delete w.__autoWarn;
  const wk = Object.keys(run('I18N.ko')).filter(k => /^(pub\.warn|btn\.pubAck|tip\.pubAck|tip\.pubWarnCancel|pub\.all\.warnSkip)/.test(k));
  ok(wk.length === 9 && wk.every(k => run(`!!I18N.en['${k}']`)), '경고 문구 한국어·영어 짝 (' + wk.length + ')');
  // 번역 짝
  const keys = Object.keys(run('I18N.ko')).filter(k => /^(btn\.pubAll|tip\.pubAll|pub\.all|pub\.allH|pub\.range|tip\.pub\.(range|from|to|done)|pub\.done)/.test(k));
  ok(keys.length >= 20 && keys.every(k => run(`!!I18N.en['${k}']`)), '새 문구 한국어·영어 짝 (' + keys.length + ')');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
