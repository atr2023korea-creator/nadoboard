// 나도보드 요금제 웹 결제 쪽(site/pay.html): 실제 서버 코드(core.js) + 시험 모드 결제 대행사로 끝까지 —
// 로그인 전 요금표 → 로그인(권한 pay만) → 고른 요금제(?product=) → 결제창(모의) → 완료 창(나도보드로 돌아가기 안내),
// 바꾸기·추가 크레딧·해지·해지 취소·환불, 실패는 가운데 창, 앱 안에서는 안 팖, pay 권한으로 AI는 못 씀, 말풍선, 영어판
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const mock = require('../server/providers/mock');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'site', 'pay.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));

(async () => {
  const store = createStore(), pg = createMockPay();
  const h = createApp({ store, providers: { text: mock, image: { mock } }, dev: true, payProvider: pg });
  const sent = [];
  let breakConfirm = false, payClosed = false, netDown = false, seedMe = '', onPayTest = null, holdConfirm = null, dropConfirm = 0;
  const open = (q = '') => new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/pay.html?api=http://localhost:8787' + q,
    beforeParse(w) {
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, '');
        sent.push({ url, p, body: o.body ? JSON.parse(o.body) : null, auth: (o.headers || {}).authorization });
        if (netDown) throw new TypeError('Failed to fetch');
        if (onPayTest && p === '/v1/dev/pay-test') { const f = onPayTest; onPayTest = null; await f(); }
        if (holdConfirm && p === '/v1/pay/confirm') await holdConfirm;
        if (breakConfirm && p === '/v1/pay/confirm') return { ok: false, status: 402, json: async () => ({ error: 'pay_failed', message: '' }) };
        const r = await h(new Request('http://x' + p, { method: o.method || 'GET', headers: o.headers, body: o.body }));
        const j = await r.json();
        if (dropConfirm && p === '/v1/pay/confirm') { dropConfirm--; throw new TypeError('Failed to fetch'); } // 서버는 처리했는데 답이 끊김
        if (payClosed && p === '/v1/pricing') j.payClosed = true;
        return { ok: r.ok, status: r.status, json: async () => j };
      };
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.__autoAsk = true;
      if (seedMe) w.localStorage.setItem('nadotool-pay', seedMe);
    },
  });
  const dom = open('&from=app&product=plan:webtoon_w1');
  const w = dom.window, $ = q => w.document.querySelector(q), run = x => w.eval(x);
  await wait(150);
  const rows = () => [...w.document.querySelectorAll('#list .row')];
  const rowOf = id => rows().find(r => r.dataset.id === id);
  const stepOn = () => $('#steps li.on')?.dataset.step;
  ok(!$('#from-app').hidden && $('#from-app').textContent.includes('나도보드로 돌아가'), '나도보드에서 열면(?from=app) 돌아가기 안내');
  ok(stepOn() === '1' && !$('#login-btns').hidden && !$('#dev-login').hidden, '로그인 전: 1단계(로그인), 구글 + (개발 서버라서) 이메일 코드 로그인');
  ok(rows().length >= 11 && rowOf('plan:basic') && rowOf('pack:pack100') && !rowOf('plan:creator') && !rowOf('plan:pass'), '로그인 전에도 요금표: 파는 요금제·추가 크레딧만 (판매 중지·이용권 없음)');
  ok([...w.document.querySelectorAll('#list .grp')].map(g => g.textContent).join('|').startsWith('기본|웹툰 헤비 업로더|영상 헤비 업로더|추가 크레딧'), '묶음: 기본 → 웹툰 → 영상 → 추가 크레딧');
  ok(rowOf('plan:webtoon_w1').classList.contains('pick') && rowOf('plan:webtoon_w1').textContent.startsWith('나도보드에서 고른 것') && rowOf('plan:webtoon_w1').querySelector('button').classList.contains('primary'), '?product= 로 고른 요금제를 표시하고 그 버튼을 강조');
  ok(rowOf('plan:basic').querySelector('button').textContent === '로그인하고 결제', '로그인 전 버튼: 로그인하고 결제');
  ok(!sent.some(x => x.p === '/v1/pay/status'), '로그인 전에는 결제 정보를 묻지 않음 (요금표만)');
  // 개발 서버 이메일 로그인 (실제 서버는 구글만)
  $('#dev-email').value = 'writer@example.com'; $('#b-code').click(); await wait();
  $('#b-verify').click(); await wait(200);
  const v = sent.find(x => x.p === '/v1/auth/verify');
  ok(v && v.body.scopes.join() === 'pay' && v.url.startsWith('http://localhost:8787'), '웹 결제 기기는 pay 권한만 받음 (?api= 는 localhost만)');
  ok(stepOn() === '2' && !$('#now-box').hidden && $('#now').textContent.includes('지금 요금제: 무료') && !$('#test-note').hidden, '로그인 뒤: 2단계(고르기), 지금 요금제 무료, 시험 모드 알림');
  ok(rowOf('pack:pack100').querySelector('button').disabled && rowOf('pack:pack100').querySelector('button').dataset.tip.startsWith('추가 크레딧 사기\n유료 요금제'), '무료일 때 추가 크레딧은 잠김 (이유는 말풍선)');
  // pay 권한으로는 AI·클라우드를 못 씀
  const tok = JSON.parse(w.localStorage.getItem('nadotool-pay')).token;
  const ai = await h(new Request('http://x/v1/ai/text', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' }));
  ok(ai.status === 403, 'pay 권한 토큰으로 나도 AI 요청 → 거절(403)');
  const ps = await h(new Request('http://x/v1/points/status', { headers: { authorization: 'Bearer ' + tok } }));
  ok(ps.status === 403, 'pay 권한 토큰으로 독자 포인트 → 거절(403)');
  // 결제: 고른 요금제
  rowOf('plan:webtoon_w1').querySelector('button').click(); await wait(300);
  const co = sent.find(x => x.p === '/v1/pay/checkout');
  ok(co && co.body.product === 'plan:webtoon_w1' && !('amount' in co.body), '주문에 금액을 보내지 않음 (서버 값만)');
  ok(sent.some(x => x.p === '/v1/dev/pay-test') && sent.some(x => x.p === '/v1/pay/confirm'), '결제창(시험 흉내) → 확인');
  ok($('#done-dlg').open && $('#done-p').textContent.includes('웹툰 주 1편') && $('#done-p').textContent.includes('69,000원') && $('#done-back').textContent.includes('나도보드로 돌아가'), '완료 창: 무엇을 얼마에 + 나도보드로 돌아가기 안내');
  ok(stepOn() === '4' && w.document.querySelector('#steps li[data-step="3"]').classList.contains('done'), '4단계(돌아가기)로');
  ok(store.getUser('writer@example.com').plan === 'webtoon_w1', '같은 계정(나도 AI)에 요금제 반영');
  w.close = () => { }; // 브라우저가 닫기를 막은 경우 흉내
  $('#done-close').click(); await wait(400);
  ok(!$('#done-closeHint').hidden, '창을 닫을 수 없으면(스크립트가 연 창 아님) 직접 닫기 안내');
  $('#done-stay').click();
  ok(!$('#done-dlg').open && rowOf('plan:webtoon_w1').querySelector('button').textContent === '지금 요금제' && rowOf('plan:basic').querySelector('button').textContent === '다음 결제일부터', '지금 요금제 표시, 더 싼 요금제는 다음 결제일부터');
  // 추가 크레딧
  rowOf('pack:pack100').querySelector('button').click(); await wait(300);
  ok($('#done-p').textContent.includes('추가 크레딧 100개') && $('#now').textContent.includes('추가 크레딧 100개 ·'), '추가 크레딧 결제 → 묶음과 기한 표시');
  $('#done-stay').click();
  // 해지 → 해지 취소
  $('#b-cancel').click(); await wait(200);
  ok($('#done-h').textContent === '바꿨어요' && $('#done-p').textContent.startsWith('해지했어요') && $('#now').textContent.includes('해지 예정') && !$('#b-resume').hidden && $('#b-cancel').hidden, '해지 → 해지 예정, [해지 취소] 보임');
  $('#done-stay').click();
  $('#b-resume').click(); await wait(200);
  ok($('#done-p').textContent.startsWith('해지를 취소') && $('#now').textContent.includes('다음 결제일'), '해지 취소 → 다음 결제일');
  $('#done-stay').click();
  // 해지 중에 더 싼 요금제 고르기 → 해지가 풀려야 다음 결제일에 실제로 바뀐다 (안 풀면 그냥 끝나 버림)
  $('#b-cancel').click(); await wait(200); $('#done-stay').click();
  const asked = [], realAsk = w.ask; w.ask = m => { asked.push(m); return Promise.resolve(true); };
  rowOf('plan:basic').querySelector('button').click(); await wait(300);
  ok(asked[0] && asked[0].includes('해지를 취소하고') && sent.some(x => x.p === '/v1/pay/resume'), '해지 중 더 싼 요금제: 해지 취소를 묻고 해지를 풂');
  ok(!store.getUser('writer@example.com').sub?.cancelAt && !$('#now').textContent.includes('해지 예정'), '해지 예정이 사라지고 다음 결제일부터 바뀜');
  w.ask = realAsk; $('#done-stay').click();
  // 되돌리기: 지금 요금제로 다시 (예약 취소)
  if (rowOf('plan:webtoon_w1').querySelector('button:not([disabled])')) { rowOf('plan:webtoon_w1').querySelector('button').click(); await wait(300); $('#done-stay').click(); }
  // 올린 요금 안내와 동의 (관리자가 값을 올림 → 예약 실행이 안내)
  store.setMeta('pr', { plans: { webtoon_w1: { krw: 79000 } }, packs: {} });
  await h.renew(); run('load()'); await wait(200);
  ok($('#now').textContent.includes('79,000원으로 바뀌어요') && !$('#b-price-ok').hidden && $('#now').textContent.includes('69,000원'), '올린 요금: 안내 줄 + [새 요금에 동의], 다음 결제는 아직 예전 값');
  $('#b-price-ok').click(); await wait(200);
  ok($('#done-p').textContent.startsWith('새 요금에 동의') && $('#b-price-ok').hidden && $('#now').textContent.includes('동의했어요'), '동의 → 완료 창, 버튼 사라짐');
  $('#done-stay').click();
  store.setMeta('pr', { plans: {}, packs: {} }); await h.renew(); run('load()'); await wait(150);
  // 결제 기록·환불
  ok(!$('#note-box').hidden && $('#notes').textContent.includes('결제 완료: 추가 크레딧 100개') && $('#notes .row').textContent.includes('요금이 바뀌어요'), '최근 알림: 결제 완료·요금 변경 등이 새것부터 결제 페이지에 보임 (메일 대신 앱 알림)');
  const hist = () => [...w.document.querySelectorAll('#hist .row')];
  ok(hist().length === 2 && hist().every(r => [...r.querySelectorAll('button')].some(b => b.textContent === '환불 요청')), '결제 기록 2개, 7일 안이라 환불 요청 가능');
  [...hist().find(r => r.textContent.includes('웹툰 주 1편')).querySelectorAll('button')].find(b => b.textContent === '환불 요청').click(); await wait(250);
  ok($('#ask-p').textContent.includes('요금제는 바로 무료로') && $('#ask-p').textContent.includes('0원') && $('#ask-p').textContent.includes('[해지하기]') && $('#done-h').textContent === '환불했어요', '요금제 환불 확인 문구: 무료로 돌아감·0원일 수 있음·해지 권유, 완료 제목 "환불했어요"');
  ok($('#done-p').textContent.includes('돌려드렸어요') && $('#hist').textContent.includes('환불'), '환불 → 완료 창, 기록에 환불');
  $('#done-stay').click();
  [...hist().find(r => r.textContent.includes('추가 크레딧 100개')).querySelectorAll('button')].find(b => b.textContent === '환불 요청').click(); await wait(250);
  ok($('#ask-p').textContent.includes('남은 크레딧은 사라져요') && !$('#ask-p').textContent.includes('무료로') && $('#done-p').textContent.includes('돌려드렸어요'), '추가 크레딧 환불 확인 문구: 요금제는 그대로 (무료로 돌아간다고 하지 않음)');
  $('#done-stay').click();
  // 실패는 가운데 창
  breakConfirm = true;
  rowOf('plan:basic').querySelector('button').click(); await wait(300);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '결제가 되지 않았어요' && $('#prob-why').textContent.includes('돈은 빠지지 않았어요') && stepOn() === '2', '결제 실패 → 가운데 창 (무엇이·왜), 2단계로 돌아감');
  $('#prob-close').click(); breakConfirm = false;
  ok([...w.document.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')) && [...w.document.querySelectorAll('footer a, header a')].every(a => (a.dataset.tip || '').includes('\n')), '모든 버튼·링크에 말풍선 (이름 + 사용법)');
  // 앱 안에서는 팔지 않음
  w.nadoTablet = {}; run('render()');
  ok(!$('#app-note').hidden && rows().every(r => r.querySelector('button').disabled) && $('#b-cancel').hidden, '앱 안: 결제·해지 버튼 잠김 + 웹 결제 안내');
  delete w.nadoTablet; run('render()');
  // 사업자 정보: 자리표시만 있으면 숨김
  ok($('#biz').hidden && /ceo: '\{대표자\}'/.test(html), '사업자 정보: 자리표시만 있으면 숨김 (실제 이름은 코드에 없음)');
  // 말풍선 끄기·영어판 (홈페이지와 같은 설정)
  $('#s-tips').checked = false; $('#s-tips').dispatchEvent(new w.Event('change'));
  ok(w.localStorage.getItem('nado.tips') === '0', '말풍선 끄기 (홈페이지와 같은 설정 nado.tips)');
  $('#s-lang').value = 'en'; $('#s-lang').dispatchEvent(new w.Event('change'));
  ok($('h1').textContent === 'Pay for a plan' && rowOf('plan:basic').textContent.includes('₩9,900 a month') && w.localStorage.getItem('nado.lang') === 'en', '영어판 (홈페이지와 같은 언어 설정)');
  ok(rowOf('plan:webtoon_w1').textContent.includes('(1 webtoon episode)') && rowOf('plan:webtoon_d5').textContent.includes('(5 webtoon episodes)'), '영어판: 1편은 episode, 여러 편은 episodes');
  // 로그아웃
  $('#b-logout').click(); await wait(150);
  ok($('#now-box').hidden && !JSON.parse(w.localStorage.getItem('nadotool-pay')).token && stepOn() === '1', '로그아웃: 토큰 지움, 1단계로');
  ok(run("S.lang='ko'; t('n.pack_expired', { n: '100' })").includes('안 쓴 100개') && run("S.lang='en'; t('n.pack_expired', { n: '100' })").startsWith('100 unused'), '추가 크레딧 기한 알림에 사라진 개수');
  ok(run("S.lang='ko'; t('askOnce', { name: '추가 크레딧 100개', won: '3,900원' })").startsWith('추가 크레딧 100개를 3,900원에') && run("t('askNext', { name: '기본', date: '1월 2일' })").includes('기본으로 바꿀까요'), '한국어 조사: 받침에 맞춰 을/를·으로/로');
  // 번역 짝
  const ko = Object.keys(run('I18N.ko')).sort().join(), en = Object.keys(run('I18N.en')).sort().join();
  ok(ko === en, '번역 짝 (ko/en 같은 칸)');
  // 나도보드(ai 권한)는 그대로 결제 창을 씀
  const s2 = await h(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'board@example.com' }) })).then(r => r.json());
  const v2 = await h(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'board@example.com', code: s2.devCode, scopes: ['ai', 'cloud'] }) })).then(r => r.json());
  ok((await h(new Request('http://x/v1/pay/status', { headers: { authorization: 'Bearer ' + v2.token } }))).status === 200, '나도보드 토큰(ai 권한)은 결제 상태도 볼 수 있음');
  // 다른 주소의 ?api= 는 무시, 이상한 ?product= 도 무시
  const d2 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://nadotool.com/pay.html?api=https://evil.example&product=<x>', beforeParse(w2) { w2.fetch = async () => ({ ok: true, json: async () => ({}) }); } });
  await wait(50);
  ok(d2.window.eval('api()') === 'https://nado-api.atr2023korea.workers.dev' && d2.window.eval('PICK') === '', '?api= 로 다른 서버를 가리켜도 무시 (토큰 보호), 이상한 ?product= 무시');
  // 실결제 심사 전(관리자가 아님): 결제 준비 중 — 둘러보기만, 버튼은 모두 꺼짐
  payClosed = true;
  const d3 = open(); await wait(150);
  const b3 = [...d3.window.document.querySelectorAll('#list button')];
  ok(!d3.window.document.querySelector('#closed-note').hidden && d3.window.document.querySelector('#closed-note').textContent.includes('결제를 준비하고') && b3.length >= 11 && b3.every(b => b.disabled && b.dataset.tip.startsWith('결제 준비 중')), '실결제 심사 전: 결제 준비 중 안내, 모든 결제 버튼 꺼짐(말풍선 있음)');
  payClosed = false;
  // 서버에 못 닿으면: 가운데 창 + 요금표 자리에 [다시 시도] (계속 '불러오는 중'으로 남지 않게, 2026-12-04 크롬 시험)
  netDown = true; const d5 = open(); await wait(150);
  const q5 = x => d5.window.document.querySelector(x), r5 = q5('#list button');
  ok(q5('#prob-dlg').open && q5('#list').textContent.includes('불러오지 못했어요') && r5 && r5.textContent === '다시 시도' && r5.dataset.tip.startsWith('다시 시도\n'), '서버 연결 실패: 가운데 창 + [다시 시도] 버튼(말풍선)');
  netDown = false; r5.click(); await wait(200);
  ok(d5.window.document.querySelectorAll('#list .row').length >= 11, '[다시 시도] → 요금표가 뜸');
  // 자동결제가 끝났어도(실패·해지) 기간 끝까지는 그 요금제: '아직 결제한 요금제가 없어요'가 아니라 끝난 안내
  const d6 = open(); await wait(100); const w6 = d6.window;
  w6.eval("st = { me: { plan: 'basic', periodEnd: Date.now() + 3 * 86400000 }, sub: null, products: [], history: [] }; me.token = 'x'; render()");
  // 이용권 사용 중: 끝나는 날, 잠긴 요금제 버튼에 왜 잠겼는지 말풍선 (2026-12-04 크롬 시험)
  const d8 = open(); await wait(100); const w8 = d8.window;
  w8.eval("st = { me: { plan: 'pass', pass: { type: 'days', until: Date.now() + 3 * 86400000 } }, sub: null, products: [{ id: 'plan:basic', kind: 'plan', krw: 9900, recurring: true }, { id: 'pack:pack100', kind: 'pack', krw: 3900, credits: 100 }], history: [] }; me.token = 'x'; render()");
  const pb = w8.document.querySelector('#list .row button');
  ok(w8.document.querySelector('#now').textContent.includes('이용권은 ') && pb.disabled && pb.dataset.tip.startsWith('이용권 사용 중'), '이용권: 끝나는 날 + 요금제 버튼 잠김 이유 말풍선');
  ok(w6.document.querySelector('#now').textContent.includes('자동결제가 끝났어요') && !w6.document.querySelector('#now').textContent.includes('아직 결제한'), '구독 끝남(기간 남음): 끝난 안내와 남은 날짜');
  // 휴대폰: 포트원이 결제사 페이지로 갔다가 redirectUrl(?pay_order=)로 돌아온다 → 그 주소에서 이어서 확인 (2026-12-04)
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const M = 'mobile@example.com', code9 = (await J('/v1/auth/start', { email: M })).devCode;
    const tok9 = (await J('/v1/auth/verify', { email: M, code: code9, device: 't', scopes: ['pay'] })).token, H = { authorization: 'Bearer ' + tok9 };
    // 자동결제(카드 등록): 돌아온 주소에 billingKey가 붙어 온다
    const co2 = await J('/v1/pay/checkout', { product: 'plan:basic' }, H);
    const key = (await J('/v1/dev/pay-test', { orderId: co2.orderId }, H)).billingKey;
    seedMe = JSON.stringify({ token: tok9, email: M }); sent.length = 0;
    const d9 = open('&from=app&pay_order=' + co2.orderId + '&billingKey=' + encodeURIComponent(key)); await wait(300); const w9 = d9.window;
    ok(sent.some(x => x.p === '/v1/pay/confirm' && x.body.orderId === co2.orderId && x.body.billingKey === key) && store.getOrder(co2.orderId).status === 'paid' && store.getUser(M).plan === 'basic', '휴대폰 돌아오기: 주소의 주문·카드 등록으로 확인 → 요금제 반영');
    ok(w9.document.querySelector('#done-dlg').open && w9.document.querySelector('#done-p').textContent.startsWith('결제가 끝났어요') && !w9.location.search.includes('pay_order') && !w9.location.search.includes('billingKey') && w9.location.search.includes('from=app'), '완료 창, 돌아온 주소 표시는 지움 (나도보드 표시는 남김)');
    // 한 번 결제: 결제사 창에서 닫고 돌아옴
    const co3 = await J('/v1/pay/checkout', { product: 'pack:pack100' }, H); sent.length = 0;
    const d10 = open('&pay_order=' + co3.orderId + '&paymentId=' + co3.orderId + '&code=FAILURE_TYPE_PG&pgCode=PAY_PROCESS_CANCELED&message=x'); await wait(300);
    ok(co3.orderId && !sent.some(x => x.p === '/v1/pay/confirm') && !d10.window.document.querySelector('#prob-dlg').open && store.getOrder(co3.orderId).status === 'ready', '결제사 창에서 닫고 돌아오면: 확인 안 함, 오류 창 없음');
    seedMe = ''; }
  ok((html.match(/redirectUrl: backUrl\(c\.orderId\)/g) || []).length === 2, '포트원 카드 등록창·결제창 둘 다 돌아올 주소(redirectUrl)를 넘김');
  { const d11 = open('&product=plan:basic'); await wait(150); const r11 = d11.window.document.querySelector('#list .row.pick');
    ok(r11 && r11.textContent.startsWith('고른 요금제 · ') && d11.window.document.querySelector('#from-app').hidden, '나도보드가 아닌 곳에서 ?product= 로 열면 "고른 요금제" (나도보드 문구 없음)'); }
  // 탭 두 개: 웹툰 주1편 결제창을 연 사이 다른 탭에서 기본을 결제 → 이 탭은 카드 결제 직전에 멈춤 (69,000원 그대로 결제되지 않게, 2026-12-04)
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const R = 'race@example.com', c12 = (await J('/v1/auth/start', { email: R })).devCode;
    const t12 = (await J('/v1/auth/verify', { email: R, code: c12, device: 't', scopes: ['pay'] })).token, H = { authorization: 'Bearer ' + t12 };
    seedMe = JSON.stringify({ token: t12, email: R }); const d12 = open(); await wait(200); seedMe = '';
    onPayTest = async () => { const o = await J('/v1/pay/checkout', { product: 'plan:basic' }, H); const k = (await J('/v1/dev/pay-test', { orderId: o.orderId }, H)).billingKey; await J('/v1/pay/confirm', { orderId: o.orderId, billingKey: k }, H); };
    sent.length = 0;
    d12.window.document.querySelector('#list .row[data-id="plan:webtoon_w1"] button').click(); await wait(400);
    const wo = store.ordersOf(R).find(o => o.product === 'plan:webtoon_w1');
    ok(wo && wo.status === 'ready' && !sent.some(x => x.p === '/v1/pay/confirm') && store.getUser(R).plan === 'basic', '다른 탭에서 요금제가 바뀌면: 카드 결제(확인) 전에 멈춤, 69,000원 안 나감');
    ok(d12.window.document.querySelector('#prob-dlg').open && d12.window.document.querySelector('#prob-why').textContent.startsWith('다른 창에서 요금제가 바뀌어') && d12.window.document.querySelector('#now').textContent.includes('기본'), '가운데 창 안내 + 요금표·지금 요금제 새로 읽음');
    // 다른 탭에서 바꾸고 이 탭으로 돌아오면 지금 요금제를 다시 읽는다
    d12.window.document.querySelector('#prob-dlg').open = false; await J('/v1/pay/cancel', {}, H); sent.length = 0;
    d12.window.document.dispatchEvent(new d12.window.Event('visibilitychange')); await wait(200);
    ok(sent.some(x => x.p === '/v1/pay/status') && d12.window.document.querySelector('#now').textContent.includes('해지 예정'), '탭으로 돌아오면 지금 요금제를 새로 읽음 (다른 탭에서 해지한 것이 보임)'); }
  { const d13 = open(); await wait(150); const w13 = d13.window;
    w13.eval("problem('x', { code: 'new_thing', message: '서버가 준 설명이에요.' })"); const a13 = w13.document.querySelector('#prob-why').textContent;
    w13.eval("S.lang = 'en'; problem('x', { code: 'new_thing', message: '서버가 준 설명이에요.' })");
    ok(a13 === '서버가 준 설명이에요.' && w13.document.querySelector('#prob-why').textContent.startsWith('Something went wrong'), '모르는 오류: 한국어면 서버 설명, 영어면 일반 문구'); }
  { const d14 = open(); await wait(150); const w14 = d14.window, u14 = Date.now() + 300 * 86400000;
    w14.eval(`st = { me: { plan: 'basic' }, sub: null, products: [], history: [], packs: [{ left: 100, until: ${u14} }, { left: 60, until: ${u14 + 3600000} }, { left: 500, until: ${u14 + 40 * 86400000} }] }; me.token = 'x'; render()`);
    const lines14 = w14.document.querySelector('#now').textContent;
    ok(lines14.includes('추가 크레딧 160개 ·') && lines14.includes('추가 크레딧 500개 ·') && !lines14.includes('추가 크레딧 100개'), '같은 날 끝나는 추가 크레딧은 한 줄로 합침'); }
  { const d15 = open(); await wait(200); const bs = [...d15.window.document.querySelectorAll('#list button')];
    ok(bs.length && bs.every(b => (b.getAttribute('aria-description') || '').length > 5) && !bs[0].getAttribute('aria-description').startsWith(bs[0].dataset.tip.split('\n')[0] + ' '), '스크린 리더용 설명(aria-description) = 말풍선 설명 (이름 줄 뺌)'); }
  // 확인(카드 결제)이 늦게 오는 동안: 모든 결제 버튼 잠김, 또 눌러도 주문 하나, 끝나면 풀림
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const E = 'slow@example.com', c16 = (await J('/v1/auth/start', { email: E })).devCode, t16 = (await J('/v1/auth/verify', { email: E, code: c16, device: 't', scopes: ['pay'] })).token;
    seedMe = JSON.stringify({ token: t16, email: E }); const d16 = open(); await wait(200); seedMe = ''; const D = d16.window.document;
    let go; holdConfirm = new Promise(r => { go = r; }); sent.length = 0;
    D.querySelector('#list .row[data-id="plan:basic"] button').click(); await wait(250);
    const locked = [...D.querySelectorAll('#list button')].every(b => b.disabled) && D.querySelector('#b-cancel').disabled;
    d16.window.eval("buy('plan:video_w1')"); await wait(150);
    const outs = sent.filter(x => x.p === '/v1/pay/checkout').length;
    go(); holdConfirm = null; await wait(300);
    ok(locked && outs === 1, '확인을 기다리는 동안 결제 버튼 모두 잠김, 또 눌러도 주문 하나');
    ok(store.getUser(E).plan === 'basic' && D.querySelector('#done-dlg').open && [...D.querySelectorAll('#list button')].some(b => !b.disabled) && !D.querySelector('#b-cancel').disabled, '끝나면 완료 창, 버튼 다시 풀림'); }
  // 휴대폰: 결제사에서 돌아왔는데 로그인이 끝나 있었으면 → 결과를 버리지 않고, 다시 로그인하면 이어서 확인
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const E = 'expired@example.com', c17 = (await J('/v1/auth/start', { email: E })).devCode, t17 = (await J('/v1/auth/verify', { email: E, code: c17, device: 't', scopes: ['pay'] })).token, H = { authorization: 'Bearer ' + t17 };
    const co = await J('/v1/pay/checkout', { product: 'plan:basic' }, H), key = (await J('/v1/dev/pay-test', { orderId: co.orderId }, H)).billingKey;
    sent.length = 0; const d17 = open('&pay_order=' + co.orderId + '&billingKey=' + encodeURIComponent(key)); await wait(300); const D = d17.window.document;
    ok(!sent.some(x => x.p === '/v1/pay/confirm') && D.querySelector('#prob-dlg').open && D.querySelector('#prob-h').textContent === '다시 로그인해 주세요' && D.querySelector('#prob-why').textContent.includes('다시 결제하지 말고 로그인만') && !d17.window.location.search.includes('pay_order'), '돌아왔는데 로그인 끝남: 확인 안 하고 \'다시 결제하지 말고 로그인만\' 안내');
    D.querySelector('#prob-dlg').open = false; D.querySelector('#dev-email').value = E; D.querySelector('#b-code').click(); await wait(150); D.querySelector('#b-verify').click(); await wait(400);
    ok(sent.some(x => x.p === '/v1/pay/confirm' && x.body.orderId === co.orderId && x.body.billingKey === key) && store.getUser(E).plan === 'basic' && D.querySelector('#done-dlg').open && !d17.window.sessionStorage.getItem('nadotool-pay-pending'), '다시 로그인하면 같은 결제를 이어서 확인 → 요금제 반영, 완료 창'); }
  // 확인 답이 끊김(서버는 카드 결제까지 함): '결제가 안 됐다'가 아니라 '다시 결제하지 마세요' → 탭으로 돌아오면 이어서 확인 (같은 요금제라고 막지 않음)
  { const J = async (p, b, hd = {}) => (await h(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hd }, body: JSON.stringify(b) }))).json();
    const E = 'unsure@example.com', c18 = (await J('/v1/auth/start', { email: E })).devCode, t18 = (await J('/v1/auth/verify', { email: E, code: c18, device: 't', scopes: ['pay'] })).token;
    seedMe = JSON.stringify({ token: t18, email: E }); const d18 = open(); await wait(200); seedMe = ''; const D = d18.window.document;
    dropConfirm = 2; D.querySelector('#list .row[data-id="plan:basic"] button').click(); await wait(2200); // 한 번 더 해도 끊김
    ok(store.getUser(E).plan === 'basic' && D.querySelector('#prob-dlg').open && D.querySelector('#prob-h').textContent === '결제 확인이 끝나지 않았어요' && D.querySelector('#prob-why').textContent.includes('다시 결제하지 마세요') && d18.window.sessionStorage.getItem('nadotool-pay-pending'), '확인 답이 끊김: \'결제 확인이 끝나지 않았어요 · 다시 결제하지 마세요\', 이 탭에 맡김');
    D.querySelector('#prob-dlg').open = false; sent.length = 0; D.dispatchEvent(new d18.window.Event('visibilitychange')); await wait(400);
    ok(sent.some(x => x.p === '/v1/pay/confirm') && D.querySelector('#done-dlg').open && !D.querySelector('#prob-dlg').open && !d18.window.sessionStorage.getItem('nadotool-pay-pending') && store.ordersOf(E).filter(o => o.status === 'paid').length === 1, '탭으로 돌아오면 이어서 확인 → 완료 창, 결제는 한 번');
    // 한 번만 끊기면: 1.5초 뒤 저절로 한 번 더 확인 → 오류 창 없이 완료
    { D.querySelector('#prob-dlg').open = false; d18.window.sessionStorage.removeItem('nadotool-pay-pending'); D.querySelector('#done-dlg').open = false; d18.window.eval('stage = 0; render()');
      dropConfirm = 1; sent.length = 0; D.querySelector('#list .row[data-id="pack:pack100"] button').click(); await wait(2200);
      ok(sent.filter(x => x.p === '/v1/pay/confirm').length === 2 && !D.querySelector('#prob-dlg').open && D.querySelector('#done-dlg').open && D.querySelector('#done-p').textContent.includes('추가 크레딧') && !d18.window.sessionStorage.getItem('nadotool-pay-pending'), '확인 답이 한 번 끊기면 1.5초 뒤 저절로 다시 확인 → 오류 창 없이 완료'); }
    d18.window.sessionStorage.setItem('nadotool-pay-pending', JSON.stringify({ id: 'x', r: {}, info: {}, who: 'other@example.com' })); sent.length = 0; D.querySelector('#done-dlg').open = false; await d18.window.eval('payBack()');
    ok(!sent.some(x => x.p === '/v1/pay/confirm') && d18.window.sessionStorage.getItem('nadotool-pay-pending') && D.querySelector('#prob-dlg').open && D.querySelector('#prob-why').textContent.includes('그 계정으로 로그인하면') && D.querySelector('#prob-why').textContent.includes('other@example.com'), '다른 계정이 맡긴 확인은 하지 않고 남겨 둠 + 그 계정으로 로그인하라는 안내'); }
  // 가운데 창 안 버튼의 말풍선은 창 안에 (창 뒤 어두운 막 아래에 깔리지 않게), 저절로 잡힌 포커스(손가락)에는 안 띄움
  { const d19 = open(); await wait(150); const W = d19.window, D = W.document;
    W.eval("problem('x', { code: 'network' })"); D.querySelector('#prob-close').focus(); await wait(30);
    const touch = !D.querySelector('#tip').classList.contains('show');
    D.querySelector('#prob-close').blur(); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Tab' })); D.querySelector('#prob-close').focus(); await wait(30);
    ok(touch && D.querySelector('#tip').classList.contains('show') && D.querySelector('#tip').parentElement === D.querySelector('#prob-dlg'), '창 안 버튼 말풍선: 키보드로 옮길 때만, 창 안에 띄움'); }
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
