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
  let breakConfirm = false;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/points.html?api=http://localhost:8787',
    beforeParse(w) {
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, '');
        sent.push({ url, p, body: o.body ? JSON.parse(o.body) : null });
        if (breakConfirm && p === '/v1/points/confirm') return { ok: false, status: 402, json: async () => ({ error: 'pay_failed', message: '' }) };
        const r = await h(new Request('http://x' + p, { method: o.method || 'GET', headers: o.headers, body: o.body }));
        const j = await r.json();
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
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
