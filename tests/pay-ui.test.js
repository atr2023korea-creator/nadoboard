// 나도보드 [요금제·결제] 창: 실제 서버 코드(core.js) + 시험 모드 결제 대행사로 끝까지 —
// 결제하기 → 다음 결제일, 업그레이드(바로)·다운그레이드(다음 결제일), 해지·해지 취소, 환불, 오류는 가운데 창, 말풍선, 영어판
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const mock = require('../server/providers/mock');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));

(async () => {
  const store = createStore(), pg = createMockPay();
  const h = createApp({ store, providers: { text: mock, image: { mock } }, dev: true, payProvider: pg });
  const s = await (await h(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ui@example.com' }) }))).json();
  const v = await (await h(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ui@example.com', code: s.devCode }) }))).json();
  const sent = [];
  let breakConfirm = false;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
    beforeParse(w) {
      w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost:8787', token: v.token, email: 'ui@example.com' }));
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, '');
        sent.push({ p, body: o.body ? JSON.parse(o.body) : null });
        if (breakConfirm && p === '/v1/pay/confirm') return { ok: false, status: 402, json: async () => ({ error: 'pay_failed', message: '' }) };
        const r = await h(new Request('http://x' + p, { method: o.method || 'GET', headers: o.headers, body: o.body }));
        const j = await r.json();
        return { ok: r.ok, status: r.status, json: async () => j };
      };
    },
  });
  const w = dom.window, $ = q => w.document.querySelector(q), run = x => w.eval(x);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.__autoAsk = true; // 확인 창은 자동으로 [확인]
  await wait(200);
  await run('nadoRefresh()'); await wait();
  ok(!$('#nado-in').hidden && $('#nado-pay').dataset.tip.startsWith('요금제·결제\n') && $('#nado-pay').textContent === '요금제·결제', '설정 > 나도 AI: [요금제·결제] 버튼 (말풍선)');
  await run('payOpen()'); await wait();
  ok($('#pay-dlg').open && $('#pay-now').textContent === '지금 요금제: 무료\n아직 결제한 요금제가 없어요.', '창: 지금 요금제 무료, 결제 없음');
  ok(!$('#pay-test').hidden && $('#pay-test').textContent.includes('실제 돈은 나가지 않아요'), '시험 모드 알림');
  const rows = () => [...w.document.querySelectorAll('#pay-list .pay-row')];
  const rowOf = txt => rows().find(r => r.querySelector('span').textContent.startsWith(txt));
  ok(rows().length === 11 && rowOf('기본 · 월 9,900원') && rowOf('추가 크레딧 100개 · 3,900원 · 1년').querySelector('button').disabled, '상품 11개 (요금제 9 + 추가 크레딧 2), 무료일 때 추가 크레딧은 못 삼');
  ok($('#pay-cancel').hidden && $('#pay-resume').hidden, '구독이 없으면 해지 버튼 없음');
  ok($('#pay-biz').hidden && !$('#pay-biz').textContent && /ceo: '\{대표자\}'/.test(html), '사업자 정보: 자리표시만 있으면 숨김 (실제 이름은 코드에 없음)');
  run(`Object.assign(NADO_BIZ, { ceo: '김시험', reg: '000-00-00000', mail: '제0000-서울-0000호', addr: '서울', cs: '02-000-0000' })`); await run('renderPay()'); await wait();
  ok(!$('#pay-biz').hidden && $('#pay-biz').textContent.startsWith('상호 Atrnova · 대표자 김시험 · 사업자등록번호 000-00-00000'), '값을 넣으면 결제 창 아래 사업자 정보 한 줄');
  run(`Object.assign(NADO_BIZ, { ceo: '{대표자}' })`);
  // 결제하기
  rowOf('기본 ·').querySelector('button').click(); await wait(150);
  const co = sent.find(x => x.p === '/v1/pay/checkout');
  ok(co && co.body.product === 'plan:basic' && !('amount' in co.body), '주문에 금액을 보내지 않음 (서버 값만)');
  ok(sent.some(x => x.p === '/v1/dev/pay-test') && sent.some(x => x.p === '/v1/pay/confirm' && /^billing-key-test-/.test(x.body.billingKey)), '시험 결제 창 흉내 → 카드 등록 → 확인');
  ok(/^지금 요금제: 기본\n다음 결제일: .+ · 9,900원$/.test($('#pay-now').textContent) && run('nado.plan') === 'basic', '결제 후: 지금 요금제 기본, 다음 결제일·금액');
  ok(!$('#pay-cancel').hidden && rowOf('기본 ·').classList.contains('cur') && rowOf('기본 ·').querySelector('button').disabled, '해지 버튼, 지금 요금제 표시');
  ok(!rowOf('추가 크레딧 100개').querySelector('button').disabled, '유료가 되면 추가 크레딧을 살 수 있음');
  ok([...w.document.querySelectorAll('#pay-dlg button')].every(b => (b.dataset.tip || '').includes('\n')), '창 안 모든 버튼에 말풍선 (이름 + 사용법)');
  // 업그레이드: 바로
  const up = rowOf('웹툰 주 1편').querySelector('button');
  ok(up.textContent === '바꾸기', '비싼 요금제: [바꾸기]');
  up.click(); await wait(150);
  ok(run('nado.plan') === 'webtoon_w1' && $('#pay-now').textContent.includes('69,000원'), '업그레이드 → 웹툰 주 1편');
  // 다운그레이드: 다음 결제일부터
  const down = rowOf('기본 ·').querySelector('button');
  ok(down.textContent === '다음 결제일부터', '싼 요금제: [다음 결제일부터]');
  down.click(); await wait(150);
  ok(run('nado.plan') === 'webtoon_w1' && $('#pay-now').textContent.includes('다음 결제일부터: 기본'), '다운그레이드 예약: 지금은 그대로');
  // 해지·해지 취소
  $('#pay-cancel').click(); await wait(150);
  ok($('#pay-now').textContent.includes('해지 예정') && !$('#pay-resume').hidden && $('#pay-cancel').hidden, '해지: 기간 끝 날짜, [해지 취소]');
  $('#pay-resume').click(); await wait(150);
  ok($('#pay-now').textContent.includes('다음 결제일:') && !$('#pay-cancel').hidden, '해지 취소');
  // 결제 기록·환불
  const hist = [...w.document.querySelectorAll('#pay-hist .pay-row')];
  ok(hist.length === 2 && hist[0].textContent.includes('웹툰 주 1편') && hist.every(r => [...r.querySelectorAll('button')].some(b => b.textContent === '영수증')), '결제 기록 2줄 + 영수증');
  [...hist[0].querySelectorAll('button')].find(b => b.textContent === '환불 요청').click(); await wait(150);
  ok(run('nado.plan') === 'free' && $('#pay-now').textContent.includes('아직 결제한 요금제가 없어요') && $('#pay-hist').textContent.includes('환불'), '환불 → 무료로, 기록에 환불');
  // 오류는 가운데 창
  breakConfirm = true;
  rowOf('기본 ·').querySelector('button').click(); await wait(150);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '결제가 되지 않았어요' && $('#prob-why').textContent.includes('카드 한도'), '결제 실패 → 가운데 창 (무엇이·왜)');
  $('#prob-close').click(); breakConfirm = false;
  // 태블릿 앱: 결제 버튼은 잠기고 웹 결제 안내, 해지·기록은 그대로
  w.nadoTablet = {}; await run('renderPay()'); await wait();
  ok(!$('#pay-app').hidden && $('#pay-app').textContent.includes('nadocut.com') && rows().every(r => r.querySelector('button').disabled) && rowOf('기본 ·').querySelector('button').dataset.tip.startsWith('앱에서는 결제 안 함\n'), '태블릿 앱: 결제 버튼 잠김 + 웹 결제 안내');
  delete w.nadoTablet; await run('renderPay()'); await wait();
  ok($('#pay-app').hidden && !rowOf('기본 ·').querySelector('button').disabled, '웹·데스크톱: 결제 버튼 그대로');
  // 영어판
  run(`prefs.lang = 'en'; applyStatic();`); await run('renderPay()'); await wait();
  ok($('#pay-now').textContent.startsWith('Current plan: Free') && $('#pay-h').textContent === 'Plans & payment' && rowOf('Basic · ₩9,900 a month').querySelector('button').textContent === 'Pay', '영어판');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
