// 나도컷 독자 포인트 충전 창(nadocut/points.html): 실제 서버 코드(core.js) + 시험 모드 결제 대행사로 끝까지 —
// 로그인(독자 권한 points) → 충전 묶음 → 결제창(모의) → 잔액, 기록·영수증·환불, 최근 알림, 오류는 가운데 창, 앱 안에서는 안 팖, 말풍선, 영어판
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const mock = require('../server/providers/mock');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadocut', 'points.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));

(async () => {
  const store = createStore(), pg = createMockPay();
  const h = createApp({ store, providers: { text: mock, image: { mock } }, dev: true, payProvider: pg });
  const sent = [];
  let breakConfirm = false, authDrop = false, holdConfirm = null, dropConfirm = false;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/points.html?api=http://localhost:8787',
    beforeParse(w) {
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, '');
        sent.push({ url, p, body: o.body ? JSON.parse(o.body) : null });
        if (holdConfirm && p === '/v1/points/confirm') await holdConfirm;
        if (authDrop && p === '/v1/points/confirm') return { ok: false, status: 401, json: async () => ({ error: 'no_auth', message: '' }) };
        if (breakConfirm && p === '/v1/points/confirm') return { ok: false, status: 402, json: async () => ({ error: 'pay_failed', message: '' }) };
        const r = await h(new Request('http://x' + p, { method: o.method || 'GET', headers: o.headers, body: o.body }));
        const j = await r.json();
        if (dropConfirm && p === '/v1/points/confirm') { dropConfirm = false; throw new TypeError('Failed to fetch'); } // 서버는 처리했는데 답이 끊김
        return { ok: r.ok, status: r.status, json: async () => j };
      };
    },
  });
  const w = dom.window, $ = q => w.document.querySelector(q), run = x => w.eval(x);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.__autoAsk = true;
  await wait(150);
  ok(!$('#login-btns').hidden && !$('#dev-login').hidden && $('#signed').hidden && $('#who').textContent.includes('구글 계정으로 로그인'), '로그인 전: 구글 로그인 + (개발 서버라서) 이메일 코드 로그인, 충전 칸 숨김');
  // 개발 서버 이메일 로그인 (실제 서버는 구글만)
  $('#dev-email').value = 'reader@example.com'; $('#b-code').click(); await wait();
  $('#b-verify').click(); await wait(200);
  const v = sent.find(x => x.p === '/v1/auth/verify');
  ok(v && v.body.scopes.join() === 'points' && v.url.startsWith('http://localhost:8787'), '독자 기기는 points 권한만 받음 (?api= 는 localhost만)');
  ok(!$('#signed').hidden && $('#bal').textContent === '0P' && !$('#test-note').hidden, '로그인 뒤: 내 포인트 0P, 시험 모드 알림');
  const packs = () => [...w.document.querySelectorAll('#packs .row')];
  ok(packs().length === 4 && packs()[3].querySelector('span').textContent === '100P · 10,000원', '충전 묶음 4개 (100P · 10,000원)');
  // 충전
  packs()[3].querySelector('button').click(); await wait(250);
  const co = sent.find(x => x.p === '/v1/points/checkout');
  ok(co && co.body.product === 'points:p100' && !('amount' in co.body), '주문에 금액을 보내지 않음 (서버 값만)');
  ok(sent.some(x => x.p === '/v1/dev/pay-test') && sent.some(x => x.p === '/v1/points/confirm'), '결제창(시험 흉내) → 확인');
  ok($('#bal').textContent === '100P', '충전 → 100P');
  const hist = [...w.document.querySelectorAll('#hist .row')];
  ok(hist.length === 1 && hist[0].textContent.includes('100P') && [...hist[0].querySelectorAll('button')].map(b => b.textContent).join() === '영수증,환불 요청', '충전 기록: 영수증·환불 요청');
  ok($('#notes').textContent.includes('충전 완료: 100P'), '최근 알림: 충전 완료');
  ok([...w.document.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')), '모든 버튼에 말풍선 (이름 + 사용법)');
  // 환불
  [...hist[0].querySelectorAll('button')].find(b => b.textContent === '환불 요청').click(); await wait(200);
  ok($('#bal').textContent === '0P' && $('#hist').textContent.includes('환불함') && $('#notes').textContent.includes('환불 완료'), '환불 → 0P, 기록·알림에 환불');
  // 오류는 가운데 창
  breakConfirm = true;
  packs()[0].querySelector('button').click(); await wait(250);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '충전이 되지 않았어요' && $('#prob-why').textContent.includes('카드 한도'), '결제 실패 → 가운데 창 (무엇이·왜)');
  $('#prob-close').click(); breakConfirm = false;
  // 앱 안에서는 팔지 않음
  w.nadoTablet = {}; run('render()');
  ok(!$('#app-note').hidden && packs().every(r => r.querySelector('button').disabled) && packs()[0].querySelector('button').dataset.tip.startsWith('앱에서는 충전 안 함\n'), '앱 안: 충전 버튼 잠김 + 웹 충전 안내');
  delete w.nadoTablet; run('render()');
  // 사업자 정보: 자리표시만 있으면 숨김
  ok($('#biz').hidden && /ceo: '\{대표자\}'/.test(html), '사업자 정보: 자리표시만 있으면 숨김 (실제 이름은 코드에 없음)');
  // 말풍선 끄기·영어판
  $('#s-tips').checked = false; $('#s-tips').dispatchEvent(new w.Event('change'));
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.tips === false, '말풍선 끄기 (웹툰관과 같은 설정)');
  $('#s-lang').value = 'en'; $('#s-lang').dispatchEvent(new w.Event('change'));
  ok($('h1').textContent === 'Charge points' && packs()[3].querySelector('span').textContent === '100P · KRW 10,000' && packs()[3].querySelector('button').textContent === 'Charge', '영어판');
  // 로그아웃
  $('#b-logout').click(); await wait(150);
  ok($('#signed').hidden && !JSON.parse(w.localStorage.getItem('nadocut-reader')).token, '로그아웃: 토큰 지움');
  // 번역 짝
  const ko = Object.keys(run('I18N.ko')).sort().join(), en = Object.keys(run('I18N.en')).sort().join();
  ok(ko === en, '번역 짝 (ko/en 같은 칸)');
  // 다른 주소의 ?api= 는 무시
  const d2 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://nadocut.com/points.html?api=https://evil.example', beforeParse(w2) { w2.fetch = async () => ({ ok: true, json: async () => ({}) }); } });
  await wait(50);
  const d7 = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost:8080/points.html?lang=en', beforeParse(w7) { w7.fetch = async () => ({ ok: true, json: async () => ({}) }); } });
  await wait(50);
  ok(d7.window.document.querySelector('h1').textContent === 'Charge points' && d7.window.document.documentElement.lang === 'en', '?lang=en 으로 열면 영어판 (pay.html과 같게)');
  ok(d2.window.eval('api()') === 'https://nado-api.atr2023korea.workers.dev', '?api= 로 다른 서버를 가리켜도 무시 (토큰 보호)');
  // 실결제 심사 전(시험 채널 + 실제 서버): 관리자가 아니면 충전 준비 중 — 버튼 잠김, '알 수 없는 문제' 창 아님 (2026-12-04 크롬 시험에서 찾음)
  const s3 = createStore(), h3 = createApp({ store: s3, providers: { text: mock, image: { mock } }, dev: true, payProvider: createMockPay(), payGate: true, admins: 'boss@example.com|owner|JBSWY3DPEHPK3PXP' });
  const d3 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/points.html?api=http://localhost:8787', beforeParse(w3) {
    w3.fetch = async (url, o = {}) => { const r = await h3(new Request('http://x' + url.replace(/^https?:\/\/[^/]+/, ''), { method: o.method || 'GET', headers: o.headers, body: o.body })); const j = await r.json(); return { ok: r.ok, status: r.status, json: async () => j }; };
  } });
  const w3 = d3.window, q3 = x => w3.document.querySelector(x);
  w3.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w3.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(100);
  q3('#dev-email').value = 'reader2@example.com'; q3('#b-code').click(); await wait(); q3('#b-verify').click(); await wait(200);
  const p3 = [...w3.document.querySelectorAll('#packs .row button')];
  ok(!q3('#closed-note').hidden && q3('#closed-note').textContent.includes('충전을 준비하고') && q3('#test-note').hidden && p3.length === 4 && p3.every(b => b.disabled && b.dataset.tip.startsWith('충전 준비 중\n')), '심사 전 비관리자: 충전 준비 중 안내, 충전 버튼 모두 잠김(말풍선 있음)');
  // 로그인이 끝난 채로 열면: 창 제목이 '불러오지 못했어요'가 아니라 '다시 로그인해 주세요'
  w3.localStorage.setItem('nadocut-reader', JSON.stringify({ token: 'old-token', email: 'reader2@example.com', api: 'http://localhost:8787' }));
  const d4 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/points.html?api=http://localhost:8787', beforeParse(w4) {
    w4.localStorage.setItem('nadocut-reader', JSON.stringify({ token: 'old-token', email: 'reader2@example.com' }));
    w4.fetch = async (url, o = {}) => { const r = await h3(new Request('http://x' + url.replace(/^https?:\/\/[^/]+/, ''), { method: o.method || 'GET', headers: o.headers, body: o.body })); const j = await r.json(); return { ok: r.ok, status: r.status, json: async () => j }; };
    w4.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  } });
  await wait(150);
  const q4 = x => d4.window.document.querySelector(x);
  ok(q4('#prob-dlg').open && q4('#prob-h').textContent === '다시 로그인해 주세요' && !q4('#login-btns').hidden, '로그인 끝난 채로 열기: 가운데 창 제목 "다시 로그인해 주세요", 로그인 단추 보임');
  // 휴대폰: 포트원이 결제사 페이지로 갔다가 redirectUrl(?pay_order=)로 돌아온다 → 그 주소에서 이어서 확인 (2026-12-04)
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const R = 'phone@example.com', c9 = (await J('/v1/auth/start', { email: R })).devCode;
    const t9 = (await J('/v1/auth/verify', { email: R, code: c9, device: 't', scopes: ['points'] })).token, H = { authorization: 'Bearer ' + t9 };
    const mk = async (q, noTok) => { const sent9 = []; const d = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/points.html?api=http://localhost:8787' + q, beforeParse(w9) {
      if (!noTok) w9.localStorage.setItem('nadocut-reader', JSON.stringify({ token: t9, email: R, api: 'http://localhost:8787' }));
      w9.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w9.fetch = async (url, o = {}) => { const p = url.replace(/^https?:\/\/[^/]+/, ''); sent9.push({ p, body: o.body ? JSON.parse(o.body) : null }); const r = await h(new Request('http://x' + p, { method: o.method || 'GET', headers: o.headers, body: o.body })); const j = await r.json(); return { ok: r.ok, status: r.status, json: async () => j }; };
    } }); await wait(300); return { d, sent9 }; };
    const o1 = await J('/v1/points/checkout', { product: 'points:p100' }, H); await J('/v1/dev/pay-test', { orderId: o1.orderId }, H);
    const a = await mk('&pay_order=' + o1.orderId + '&paymentId=' + o1.orderId);
    ok(a.sent9.some(x => x.p === '/v1/points/confirm' && x.body.orderId === o1.orderId) && a.d.window.document.querySelector('#bal').textContent === '100P' && !a.d.window.location.search.includes('pay_order'), '휴대폰 돌아오기: 주소의 주문으로 확인 → 100P, 돌아온 주소 표시는 지움');
    const o2 = await J('/v1/points/checkout', { product: 'points:p100' }, H);
    const b = await mk('&pay_order=' + o2.orderId + '&code=FAILURE_TYPE_PG&pgCode=PAY_PROCESS_CANCELED');
    ok(!b.sent9.some(x => x.p === '/v1/points/confirm') && !b.d.window.document.querySelector('#prob-dlg').open && b.d.window.document.querySelector('#bal').textContent === '100P', '결제사 창에서 닫고 돌아오면: 확인 안 함, 오류 창 없음');
    // 돌아왔는데 로그인이 끝나 있었으면: 확인 안 하고 안내 → 다시 로그인하면 이어서 확인
    const o3 = await J('/v1/points/checkout', { product: 'points:p100' }, H); await J('/v1/dev/pay-test', { orderId: o3.orderId }, H);
    const e = await mk('&pay_order=' + o3.orderId + '&paymentId=' + o3.orderId, true), ED = e.d.window.document;
    ok(!e.sent9.some(x => x.p === '/v1/points/confirm') && ED.querySelector('#prob-dlg').open && ED.querySelector('#prob-why').textContent.includes('다시 충전하지 말고 로그인만'), '돌아왔는데 로그인 끝남: 확인 안 하고 \'다시 충전하지 말고 로그인만\' 안내');
    ED.querySelector('#prob-dlg').open = false; ED.querySelector('#dev-email').value = R; ED.querySelector('#b-code').click(); await wait(150); ED.querySelector('#b-verify').click(); await wait(400);
    ok(e.sent9.some(x => x.p === '/v1/points/confirm' && x.body.orderId === o3.orderId) && ED.querySelector('#bal').textContent === '200P', '다시 로그인하면 같은 충전을 이어서 확인 → 200P');
    ok((html.match(/redirectUrl: backUrl\(c\.orderId\)/g) || []).length === 1, '포트원 결제창에 돌아올 주소(redirectUrl)를 넘김');
    // 조금 쓴 충전은 환불 버튼을 눌러도 서버가 거절 → 가운데 창에 이유 (2026-12-04)
    const { createPoints } = require('../server/points');
    createPoints({ store }).spend(store.getUser(R), { work: 'w', episode: 1, points: 1, author: 'a@example.com' });
    const c = await mk(''); const rb = [...c.d.window.document.querySelectorAll('#hist button')].filter(b => b.textContent === '환불 요청').pop(); // 맨 아래 = 처음 충전(먼저 쓰임)
    c.d.window.__autoAsk = true; rb && rb.click(); await wait(300);
    ok(rb && c.d.window.document.querySelector('#prob-dlg').open && c.d.window.document.querySelector('#prob-why').textContent.startsWith('이미 쓴 포인트가 있는 충전은'), '조금 쓴 충전 환불 → 거절 이유를 가운데 창에');
    // 화면이 모르는 오류는 서버의 한국어 설명을 보여 줌 (영어 화면은 일반 문구)
    c.d.window.eval("problem('x', { code: 'new_thing', message: '서버가 준 설명이에요.' })");
    const why1 = c.d.window.document.querySelector('#prob-why').textContent;
    c.d.window.eval("S.lang = 'en'; problem('x', { code: 'new_thing', message: '서버가 준 설명이에요.' })");
    ok(why1 === '서버가 준 설명이에요.' && c.d.window.document.querySelector('#prob-why').textContent.startsWith('Something went wrong'), '모르는 오류: 한국어면 서버 설명, 영어면 일반 문구');
    ok(c.d.window.eval("S.lang='ko'; t('err.origin')").includes('nadocut.com'), '구글 로그인 주소 오류 문구'); }
  // 결제창에서 돈이 나간 뒤 확인에서 로그인이 끝났다고 하면: '다시 충전하지 마세요'
  { $('#prob-dlg').open = false; w.__autoAsk = true;
    run("S.lang = 'ko'; me.token = ''; render()"); $('#dev-email').value = 'reader3@example.com'; $('#dev-code').value = ''; $('#b-code').click(); await wait(150); $('#b-verify').click(); await wait(300);
    authDrop = true; const pb = w.document.querySelector('#packs .row button');
    if (pb) { pb.click(); await wait(300); }
    ok(pb && $('#prob-dlg').open && $('#prob-h').textContent === '다시 로그인해 주세요' && $('#prob-why').textContent.includes('다시 충전하지 마세요'), '결제 뒤 로그인 끝남: 다시 로그인 + 다시 충전하지 말라는 안내');
    authDrop = false; }
  { const ds = [...w.document.querySelectorAll('[data-tip]')].filter(e => e.dataset.tip.includes('\n'));
    ok(ds.length && ds.every(e => e.getAttribute('aria-description') === e.dataset.tip.split('\n').slice(1).join(' ')), '스크린 리더용 설명(aria-description) = 말풍선 설명'); }
  // 결제 확인이 늦게 오는 동안: 충전·환불 버튼이 잠겨 또 사지 못함
  { $('#prob-dlg').open = false; w.__autoAsk = true;
    run("me.token = ''; render()"); $('#dev-email').value = 'reader4@example.com'; $('#dev-code').value = ''; $('#b-code').click(); await wait(150); $('#b-verify').click(); await wait(300);
    ok($('#prob-dlg').open && $('#prob-why').textContent.includes('reader3@example.com') && w.sessionStorage.getItem('nadocut-pay-pending'), '다른 계정(reader3)이 맡긴 충전 확인: 하지 않고 남겨 둠 + 안내'); $('#prob-dlg').open = false; w.sessionStorage.removeItem('nadocut-pay-pending');
    let go; holdConfirm = new Promise(r => { go = r; }); sent.length = 0;
    const pbs = [...w.document.querySelectorAll('#packs .row button')]; pbs[0]?.click(); await wait(200);
    const locked = [...w.document.querySelectorAll('#packs button')].every(b => b.disabled);
    run('buy(st.products[1])'); await wait(150);
    const outs = sent.filter(x => x.p === '/v1/points/checkout').length;
    go(); holdConfirm = null; await wait(300);
    ok(pbs.length > 1 && locked && outs === 1, '결제 확인을 기다리는 동안 충전 버튼 잠김, 또 눌러도 주문 하나');
    ok(!$('#prob-dlg').open && [...w.document.querySelectorAll('#packs button')].every(b => !b.disabled) && $('#hist').textContent.includes('충전됨'), '확인이 끝나면 버튼이 다시 풀림'); }
  // 확인 답이 끊김: '다시 충전하지 마세요' → 새로 고침(payBack)하면 이어서 확인
  { $('#prob-dlg').open = false; const bal0 = $('#bal').textContent; dropConfirm = true; w.document.querySelector('#packs .row button').click(); await wait(400);
    ok($('#prob-dlg').open && $('#prob-h').textContent === '충전 확인이 끝나지 않았어요' && $('#prob-why').textContent.includes('다시 충전하지 마세요') && w.sessionStorage.getItem('nadocut-pay-pending'), '충전 확인 답이 끊김: \'다시 충전하지 마세요\', 이 탭에 맡김');
    $('#prob-dlg').open = false; await run('load().then(payBack)'); await wait(200);
    ok(!$('#prob-dlg').open && $('#bal').textContent !== bal0 && !w.sessionStorage.getItem('nadocut-pay-pending'), '새로 고치면 이어서 확인 → 잔액 반영'); }
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
