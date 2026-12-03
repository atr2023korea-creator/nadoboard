// 결제 (server/payment.js, 시험 모드 대행사): 금액은 서버 값만, 결제 확인은 대행사에 다시 물음, 같은 결제는 한 번만,
// 웹훅 서명, 정기결제 갱신·실패·유예·해지, 7일 환불(쓴 크레딧 공제), 업그레이드 일할·다운그레이드, 추가 크레딧, 포트원 어댑터
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const { createMockPay } = require('../server/payments/mock');
const { createPortOne } = require('../server/payments/portone');
const webhook = require('../server/payments/webhook');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;

async function setup(store = createStore()) {
  let clock = Date.UTC(2027, 0, 15, 1, 0);
  const pg = createMockPay({ now: () => clock });
  const alerts = [];
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, adminKey: 'admin-test-key', alert: e => alerts.push(e) });
  const call = async (method, p, { body, token, headers = {}, raw } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: raw !== undefined ? raw : body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const login = async email => {
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token;
  };
  return { h, pg, call, login, store, alerts, tick: ms => { clock += ms; }, now: () => clock };
}

(async () => {
  /* 1. 상품: 판매 중 요금제·추가 크레딧, 값은 서버 표에서 */
  {
    const { products } = require('../server/payment');
    const ps = products();
    ok(Object.keys(ps).filter(k => k.startsWith('plan:')).join() === 'plan:basic,plan:webtoon_w1,plan:webtoon_d1,plan:webtoon_d5,plan:webtoon_d10,plan:video_w1,plan:video_d1,plan:video_d5,plan:video_d10', '상품: 판매 중 요금제(기본 + 헤비 업로더 8개), 무료·이용권·판매 중지 없음');
    const P = pricing.PAY;
    ok(P.passSale === null && P.graceDays === 3 && P.retryDays.join() === '1,2,3' && P.refundDays === 7 && !Object.keys(ps).some(k => /annual|year/.test(k)), '대표님 확정(2026-12-01): 3일권 안 팖·유예 3일·1·2·3일 뒤 재시도·7일 환불·연간 할인 없음');
    ok(ps['plan:webtoon_d1'].krw === 330000 && ps['pack:pack500'].krw === 17900 && !ps['pass:days'], '값은 pricing.js 그대로, 기간 이용권 판매는 대표 결정 전이라 없음');
  }

  /* 2. 첫 구독: 화면이 보낸 금액은 무시, 카드 등록(빌링키) → 서버가 결제 → 대행사에 다시 물어 반영 */
  {
    const { call, login, pg, store, tick } = await setup();
    const tok = await login('pay@example.com');
    let r = await call('GET', '/v1/pay/status', { token: tok });
    ok(r.status === 200 && r.j.test === true && r.j.sub === null && r.j.products.length >= 9, '결제 상태: 시험 모드, 구독 없음, 상품 목록');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic', amount: 10 } });
    ok(r.status === 200 && r.j.amount === 9900 && r.j.recurring && r.j.client.paymentId === r.j.orderId, '주문: 금액은 서버 값 9,900원 (화면이 보낸 10원 무시)');
    const orderId = r.j.orderId;
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId } });
    ok(r.status === 400, '빌링키 없이 확인하면 거절');
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId, billingKey: 'billing-key-forged' } });
    ok(r.status === 402 && r.j.error === 'pay_failed' && store.getUser('pay@example.com').plan === 'free', '등록되지 않은 카드(빌링키) → 결제 실패, 요금제 그대로');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    const o2 = r.j.orderId, key = pg.issueBillingKey();
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: o2, billingKey: key } });
    ok(r.status === 200 && r.j.me.plan === 'basic' && r.j.me.credits === 50 + 250, '결제 → 기본 요금제, 체험 50 + 매달 250 크레딧');
    const u = store.getUser('pay@example.com');
    ok(u.periodEnd === u.sub.nextAt && u.sub.status === 'active' && u.sub.billingKey === key, '다음 결제일 = 기간 끝(30일), 빌링키는 서버에만');
    // 같은 결제가 웹훅으로 또 와도, 확인을 또 눌러도 한 번만
    const hk = pg.hook('Transaction.Paid', o2);
    r = await call('POST', '/v1/pay/webhook', { raw: hk.raw, headers: hk.headers });
    ok(r.status === 200, '웹훅(서명 맞음) 200');
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: o2, billingKey: key } });
    ok((await call('GET', '/v1/me', { token: tok })).j.credits === 300, '같은 결제는 한 번만 반영 (웹훅 + 확인 두 번 → 크레딧 그대로)');
    ok(store.payLogOf('pay@example.com').filter(x => x.kind === 'paid').length === 1, '돈 기록: 결제 한 줄');
    // 서명이 틀린 웹훅
    const bad = pg.hook('Transaction.Paid', o2);
    r = await call('POST', '/v1/pay/webhook', { raw: bad.raw.replace('store-test', 'store-evil'), headers: bad.headers });
    ok(r.status === 401 && r.j.error === 'bad_sig', '본문을 바꾼 웹훅 → 401');
    tick(10 * 60000);
    const old = pg.hook('Transaction.Paid', o2); tick(10 * 60000);
    r = await call('POST', '/v1/pay/webhook', { raw: old.raw, headers: old.headers });
    ok(r.status === 401, '오래된(5분 넘은) 웹훅 다시 보내기 → 401');
    r = await call('POST', '/v1/pay/webhook', { raw: '{}', headers: {} });
    ok(r.status === 401, '서명 없는 웹훅 → 401');
  }

  /* 3. 일회 결제(추가 크레딧): 결제창 → 웹훅만 와도 반영, 금액이 다르면 반영하지 않고 알림 */
  {
    const { call, login, pg, alerts } = await setup();
    const tok = await login('pack@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
    ok(r.status === 402 && r.j.error === 'no_plan', '추가 크레딧은 유료 요금제가 있을 때만');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
    ok(r.j.amount === 3900 && !r.j.recurring && r.j.client.paymentId === r.j.orderId, '추가 크레딧 100 주문 3,900원 (한 번 결제)');
    const p1 = r.j.orderId;
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: p1 } });
    ok(r.status === 409 && r.j.error === 'pay_pending', '결제창을 마치기 전 확인 → 아직');
    pg.pay(p1, 3900);
    const hk = pg.hook('Transaction.Paid', p1);
    await call('POST', '/v1/pay/webhook', { raw: hk.raw, headers: hk.headers });
    r = await call('POST', '/v1/pay/webhook', { raw: hk.raw, headers: hk.headers });
    ok(r.j.dup === true && (await call('GET', '/v1/me', { token: tok })).j.credits === 50 + 250 + 100, '웹훅만으로 반영(화면이 닫혀도), 같은 웹훅 ID는 한 번만');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack500' } });
    pg.pay(r.j.orderId, 100); // 대행사에서 금액을 바꿔 결제됨
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId } });
    ok(r.status === 409 && r.j.error === 'pay_mismatch' && alerts.some(a => a.reason === 'amount_mismatch') && (await call('GET', '/v1/me', { token: tok })).j.credits === 400, '금액이 다르면 반영하지 않고 운영자 알림');
  }

  /* 3-1. 화면 확인과 웹훅이 동시에 와도 한 번만 지급 (2026-12-03 시험 결제에서 이중 지급) */
  {
    const { call, login, pg, store } = await setup();
    const tok = await login('race@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
    const id = r.j.orderId; pg.pay(id, 3900);
    const hk = pg.hook('Transaction.Paid', id);
    const [a, b] = await Promise.all([call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: id } }), call('POST', '/v1/pay/webhook', { raw: hk.raw, headers: hk.headers })]);
    const lots = store.ledgerOf('race@example.com', 1e9).filter(l => l.kind === 'pack' && l.ref === id);
    ok(a.status === 200 && b.status === 200 && lots.length === 1 && (await call('GET', '/v1/me', { token: tok })).j.credits === 50 + 250 + 100, '화면 확인·웹훅이 동시에 와도 추가 크레딧은 한 번만');
  }

  /* 3-2. 환불을 두 번 눌러도 한 번만 (돈이 두 번 나가지 않게) */
  {
    const { call, login, pg } = await setup();
    const tok = await login('twice@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
    const id = r.j.orderId; pg.pay(id, 3900); await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: id } });
    const [a, b] = await Promise.all([call('POST', '/v1/pay/refund', { token: tok, body: { orderId: id } }), call('POST', '/v1/pay/refund', { token: tok, body: { orderId: id } })]);
    ok(a.status === 200 && b.status === 409 && b.j.error === 'pay_pending' && (pg.payment(id).cancelled || 0) === 3900, '환불을 동시에 두 번 눌러도 대행사에는 한 번만 (부분 환불이 두 번 나가지 않게)');
  }

  /* 3-3. 실결제 심사 전(시험 채널 + 실제 서버): 관리자만 결제, 다른 사람에게는 '결제 준비 중' (공짜 크레딧 막기) */
  {
    const pg = createMockPay();
    const h = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true, payProvider: pg, payGate: true, admins: 'Boss@Example.com|owner|JBSWY3DPEHPK3PXPJBSWY3DP' });
    const call = async (method, p, { body, token } = {}) => { const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
    const login = async (email, scopes) => { const s = await call('POST', '/v1/auth/start', { body: { email } }); return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode, ...(scopes ? { scopes } : {}) } })).j.token; };
    const guest = await login('maker@example.com'), reader = await login('reader@example.com', ['points']), boss = await login('boss@example.com');
    ok((await call('GET', '/v1/pricing')).j.payClosed === true, '요금표에 결제 닫힘 표시 (로그인 전 화면용)');
    let r = await call('POST', '/v1/pay/checkout', { token: guest, body: { product: 'plan:basic' } });
    const r2 = await call('POST', '/v1/points/checkout', { token: reader, body: { product: 'points:p10' } });
    ok(r.status === 503 && r.j.error === 'pay_closed' && r2.j.error === 'pay_closed' && (await call('GET', '/v1/pay/status', { token: guest })).j.closed === true, '관리자가 아니면 요금제·포인트 결제 모두 막힘');
    r = await call('POST', '/v1/pay/checkout', { token: boss, body: { product: 'plan:basic' } });
    ok(r.status === 200 && r.j.amount === 9900 && (await call('GET', '/v1/pay/status', { token: boss })).j.closed === false, '관리자(NADO_ADMINS, 대소문자 무시)는 시험 결제 가능');
    // 실제 서버의 구글 로그인: 계정 키는 'g:<sub>', 관리자 명단은 구글 이메일 → shownEmail로 알아봄 (2026-12-03 실서버에서 관리자가 막혔던 버그)
    const google = { verifyIdToken: async t => ({ sub: t === 'gid-boss' ? '111' : '222', email: t === 'gid-boss' ? 'boss@example.com' : 'other@example.com' }) };
    const hg = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true, payProvider: createMockPay(), payGate: true, google, admins: 'Boss@Example.com|owner|JBSWY3DPEHPK3PXPJBSWY3DP' });
    const gcall = async (method, p, { body, token } = {}) => { const x = await hg(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: x.status, j: await x.json() }; };
    const gBoss = (await gcall('POST', '/v1/auth/google', { body: { idToken: 'gid-boss' } })).j.token, gOther = (await gcall('POST', '/v1/auth/google', { body: { idToken: 'gid-other' } })).j.token;
    ok(gBoss && (await gcall('GET', '/v1/pay/status', { token: gBoss })).j.closed === false && (await gcall('POST', '/v1/pay/checkout', { token: gBoss, body: { product: 'plan:basic' } })).status === 200 && (await gcall('GET', '/v1/pay/status', { token: gOther })).j.closed === true, '구글 로그인 관리자(계정 키 g:sub)도 결제 가능, 다른 구글 계정은 닫힘');
    const open = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true, payProvider: createMockPay() });
    ok((await (await open(new Request('http://x/v1/pricing'))).json()).payClosed === false, '실결제(또는 내 PC 시험)에서는 열림');
  }

  /* 3-4. 실결제 서버(PORTONE_LIVE=1)에 시험 채널 결제가 오면 반영하지 않음 (채널 키를 덜 바꾼 경우의 공짜 크레딧 막기) */
  {
    const base = createMockPay(), alerts = [];
    const live = { ...base, test: false, getPayment: async id => ({ ...(await base.getPayment(id)), channelType: 'TEST' }) };
    const h = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true, payProvider: live, alert: e => alerts.push(e) });
    const call = async (method, p, { body, token } = {}) => { const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
    const s = await call('POST', '/v1/auth/start', { body: { email: 'live@example.com' } });
    const tok = (await call('POST', '/v1/auth/verify', { body: { email: 'live@example.com', code: s.j.devCode } })).j.token;
    const r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    const c = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: base.issueBillingKey() } });
    ok(c.status === 409 && c.j.error === 'pay_mismatch' && alerts.some(a => a.reason === 'test_channel_on_live') && (await call('GET', '/v1/me', { token: tok })).j.plan === 'free', '실결제 서버에 시험 채널 결제 → 요금제·크레딧 안 줌, 운영자 알림');
  }

  /* 4. 정기결제 갱신·실패·유예·해지 */
  {
    const { call, login, pg, store, tick, h } = await setup();
    let tok = await login('sub@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    const key = pg.issueBillingKey();
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: key } });
    const end1 = store.getUser('sub@example.com').periodEnd;
    tick(29 * DAY); ok((await h.renew()).charged === 0, '다음 결제일 전에는 갱신 안 함');
    tick(1 * DAY + 1000);
    r = await call('POST', '/v1/admin/pay/renew', { headers: { authorization: 'Admin admin-test-key' }, body: {} });
    let u = store.getUser('sub@example.com');
    ok(r.j.charged === 1 && u.periodEnd === end1 + 30 * DAY && u.sub.fails === 0, '갱신: 관리자 예약 실행 → 결제, 기간이 끝나는 날부터 30일 이어짐');
    ok((await call('POST', '/v1/admin/pay/renew', { headers: { authorization: 'Admin wrong' }, body: {} })).status === 403, '갱신 주소는 관리자 키로만');
    // 카드 실패: 유예 3일, 1·2·3일 뒤 다시, 그래도 안 되면 구독 끝
    pg.failKey(key);
    tick(30 * DAY);
    r = await h.renew(); u = store.getUser('sub@example.com');
    ok(r.failed === 1 && u.sub.status === 'past_due' && u.periodEnd >= u.sub.retryAt, '갱신 실패 → 결제 밀림, 유예 기간 동안 계속 씀');
    tok = await login('sub@example.com'); // 오래 안 쓰면 기기 로그인이 끝나므로 다시 로그인
    r = await call('GET', '/v1/pay/status', { token: tok });
    ok(r.j.sub.status === 'past_due' && r.j.sub.fails === 1 && r.j.sub.nextAt === u.sub.retryAt, '상태: 다음 시도 날짜');
    tick(1 * DAY + 1); await h.renew(); tick(2 * DAY + 1); await h.renew();
    ok(store.getUser('sub@example.com').sub.fails === 3, '1일·2일 뒤 다시 시도');
    pg.failKey(key, false); tick(3 * DAY + 1); r = await h.renew(); u = store.getUser('sub@example.com');
    ok(r.charged === 1 && u.sub.status === 'active' && u.sub.fails === 0, '카드가 다시 되면 갱신되고 정상으로');
    // 해지: 기간 끝까지 쓰고 다음 결제 없음, 그 전에는 되돌리기
    r = await call('POST', '/v1/pay/cancel', { token: tok });
    ok(r.j.sub.cancelAt === u.periodEnd && r.j.sub.nextAt === 0, '해지: 기간 끝 날짜, 다음 결제 없음');
    r = await call('POST', '/v1/pay/resume', { token: tok });
    ok(r.j.sub.cancelAt === 0 && r.j.sub.nextAt === u.periodEnd, '해지 되돌리기');
    await call('POST', '/v1/pay/cancel', { token: tok });
    tick(30 * DAY + 1); r = await h.renew();
    ok(r.ended === 1 && r.charged === 0 && store.getUser('sub@example.com').sub.status === 'ended', '해지한 구독은 기간이 끝나면 결제 없이 끝');
    tok = await login('sub@example.com');
    ok((await call('POST', '/v1/ai/text', { token: tok, body: { requestId: 'req-after-end-1', input: '안녕' } })).j.error === 'no_plan', '기간이 끝나면 회사 AI는 멈춤(내 AI 안내)');
    // 끝까지 실패
    const t2 = await login('sub2@example.com');
    r = await call('POST', '/v1/pay/checkout', { token: t2, body: { product: 'plan:basic' } });
    const k2 = pg.issueBillingKey();
    await call('POST', '/v1/pay/confirm', { token: t2, body: { orderId: r.j.orderId, billingKey: k2 } });
    pg.failKey(k2); tick(30 * DAY + 1);
    for (let i = 0; i < 5; i++) { await h.renew(); tick(3 * DAY + 1); }
    ok(store.getUser('sub2@example.com').sub.status === 'ended', '네 번 실패하면 구독 끝');
  }

  /* 5. 환불: 7일 안, 쓴 크레딧 값을 빼고. 7일이 지나면 해지만 */
  {
    const { call, login, pg, store, tick } = await setup();
    const tok = await login('ref@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    const o = r.j.orderId;
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: o, billingKey: pg.issueBillingKey() } });
    for (let i = 0; i < 3; i++) await call('POST', '/v1/ai/text', { token: tok, body: { requestId: 'req-refund-' + i, input: '가'.repeat(2000) } });
    const used = 300 - (await call('GET', '/v1/me', { token: tok })).j.credits;
    tick(3 * DAY);
    r = await call('GET', '/v1/pay/status', { token: tok });
    ok(r.j.history[0].refundable === true, '7일 안: 환불 가능 표시');
    r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: o } });
    const want = 9900 - Math.ceil(9900 * used / 250 / 10) * 10;
    ok(r.status === 200 && r.j.used === used && r.j.refund === want && pg.payment(o).cancelled === want, `환불: 9,900원 − 쓴 ${used} 크레딧 값 = ${want}원 (대행사 부분 취소)`);
    const u = store.getUser('ref@example.com');
    ok(u.plan === 'free' && u.sub.status === 'ended' && r.j.me.credits === 50, '환불 뒤 무료로, 남은 구독 크레딧은 거둠 (가입 체험 50은 남음)');
    ok((await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: o } })).status === 402, '두 번 환불 안 됨');
    const t2 = await login('late@example.com');
    r = await call('POST', '/v1/pay/checkout', { token: t2, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: t2, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    tick(7 * DAY + 1000);
    r = await call('POST', '/v1/pay/refund', { token: t2, body: { orderId: r.j.orderId } });
    ok(r.status === 410 && r.j.error === 'refund_late' && /7일/.test(r.j.message), '7일이 지나면 환불 대신 해지 안내');
    // 추가 크레딧 환불: 안 쓴 만큼
    const t3 = await login('pk@example.com');
    r = await call('POST', '/v1/pay/checkout', { token: t3, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: t3, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    r = await call('POST', '/v1/pay/checkout', { token: t3, body: { product: 'pack:pack100' } });
    pg.pay(r.j.orderId, 3900); await call('POST', '/v1/pay/confirm', { token: t3, body: { orderId: r.j.orderId } });
    r = await call('POST', '/v1/pay/refund', { token: t3, body: { orderId: r.j.orderId } });
    ok(r.j.refund === 3900 && r.j.me.plan === 'basic' && r.j.me.credits === 300, '안 쓴 추가 크레딧은 전액 환불, 요금제는 그대로');
  }

  /* 6. 업그레이드(남은 기간 값 빼고 바로) · 다운그레이드(다음 결제일부터) */
  {
    const { call, login, pg, store, tick, h } = await setup();
    const tok = await login('up@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_w1' } });
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    ok(store.getUser('up@example.com').plan === 'webtoon_w1', '웹툰 주 1편 가입');
    ok((await call('POST', '/v1/pay/quote', { token: tok, body: { product: 'plan:webtoon_w1' } })).j.error === 'same_plan', '같은 요금제는 다시 못 삼');
    tick(15 * DAY);
    r = await call('POST', '/v1/pay/quote', { token: tok, body: { product: 'plan:webtoon_d1' } });
    ok(r.j.mode === 'now' && r.j.credit === 34500 && r.j.amount === 330000 - 34500, '업그레이드 견적: 남은 15일 값 34,500원을 빼고 295,500원');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_d1' } });
    ok(r.j.reuseKey === true && r.j.amount === 295500, '업그레이드는 등록된 카드로 바로');
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId } });
    let u = store.getUser('up@example.com');
    ok(r.status === 200 && u.plan === 'webtoon_d1' && u.periodEnd === u.sub.nextAt && u.sub.amount === 330000, '업그레이드 → 바로 하루 1편, 새 기간 30일');
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    u = store.getUser('up@example.com');
    ok(r.j.mode === 'next' && u.plan === 'webtoon_d1' && u.sub.nextProduct === 'plan:basic', '다운그레이드: 지금은 그대로, 다음 결제일에 기본으로');
    tick(30 * DAY + 1); await h.renew(); u = store.getUser('up@example.com');
    ok(u.plan === 'basic' && u.sub.amount === 9900 && u.sub.nextProduct === '', '다음 결제일에 기본 9,900원으로 갱신');
  }

  /* 6-1. 요금제를 올린 뒤 환불: 마지막 요금제 결제부터 (예전 기본 결제만 환불해 지금 요금제가 끊기지 않게) */
  {
    const { call, login, pg, store, tick } = await setup();
    const tok = await login('upref@example.com');
    let r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } });
    const basic = r.j.orderId;
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: basic, billingKey: pg.issueBillingKey() } });
    tick(60 * 1000);
    r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_w1' } });
    const up = r.j.orderId;
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: up } });
    let st = (await call('GET', '/v1/pay/status', { token: tok })).j.history;
    ok(st.find(o => o.id === basic).refundable === false && st.find(o => o.id === up).refundable === true, '올린 뒤: 예전 기본 결제는 환불 버튼 없음, 마지막 결제만 환불 가능');
    r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: basic } });
    ok(r.status === 409 && r.j.error === 'refund_order' && store.getUser('upref@example.com').plan === 'webtoon_w1', '예전 기본 결제만 환불 → 거절, 지금 요금제 그대로');
    r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: up } });
    st = (await call('GET', '/v1/pay/status', { token: tok })).j.history;
    ok(r.status === 200 && store.getUser('upref@example.com').plan === 'free' && st.find(o => o.id === basic).refundable === true, '마지막 결제 환불 → 무료, 이제 기본 결제도 환불 가능');
    r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: basic } });
    ok(r.status === 200 && pg.payment(basic).cancelled > 0, '기본 결제도 환불');
  }

  /* 7. 실제 서버 저장소(kv)도 같은 모양 */
  {
    const { call, login, pg } = await setup(createKvStore(memKv()));
    const tok = await login('kv@example.com');
    const r = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:video_w1' } });
    const c = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: r.j.orderId, billingKey: pg.issueBillingKey() } });
    const st = await call('GET', '/v1/pay/status', { token: tok });
    ok(c.j.me.plan === 'video_w1' && st.j.history.length === 1 && st.j.history[0].status === 'paid', 'kv 저장소: 결제·기록');
  }

  /* 8. 결제 대행사가 없으면 결제 주소가 꺼짐 */
  {
    const h = createApp({ store: createStore(), providers: { text: mock }, dev: true });
    const r = await h(new Request('http://x/v1/pay/status'));
    ok(r.status === 404, '대행사 설정이 없으면 결제 주소 없음');
  }

  /* 9. 웹훅 서명 (Standard Webhooks) */
  {
    const secret = 'whsec_' + Buffer.from('k').toString('base64'), t = 1800000000;
    const sig = webhook.sign(secret, 'msg_1', String(t), '{"a":1}');
    ok(webhook.verify(secret, '{"a":1}', { 'webhook-id': 'msg_1', 'webhook-timestamp': String(t), 'webhook-signature': 'v1,AAAA ' + sig }, { now: t * 1000 }).body.a === 1, '서명 여러 개 중 하나가 맞으면 통과 (키 교체 중)');
    let threw = false; try { webhook.verify('', '{}', {}, {}); } catch { threw = true; }
    ok(threw, '웹훅 비밀값이 없으면 거절');
  }

  /* 10. 포트원 어댑터: 주소·머리·금액 모양 (가짜 fetch, 네트워크 없음) */
  {
    const calls = [];
    const fake = async (url, o) => {
      calls.push({ url, ...o, body: o.body ? JSON.parse(o.body) : null });
      if (o.method === 'GET') return { ok: true, json: async () => ({ id: 'nado_1', status: 'PAID', amount: { total: 9900 }, currency: 'KRW', method: { type: 'PaymentMethodCard' }, receiptUrl: 'https://r' }) };
      return { ok: true, json: async () => ({}) };
    };
    const po = createPortOne({ apiSecret: 'test-secret', storeId: 'store-x', channelKey: 'ch-x', webhookSecret: 'whsec_' + Buffer.from('w').toString('base64'), fetch: fake });
    const p = await po.getPayment('nado_1');
    ok(p.status === 'paid' && p.amount === 9900 && p.currency === 'KRW' && calls[0].url === 'https://api.portone.io/payments/nado_1?storeId=store-x' && calls[0].headers.authorization === 'PortOne test-secret', '결제 조회: GET /payments/{id}, PortOne 머리, 상태·금액 바꾸기');
    await po.chargeBilling({ paymentId: 'nado_2', billingKey: 'bk', amount: 9900, orderName: '나도 AI basic', customerId: 'g:1' });
    ok(calls[1].url.endsWith('/payments/nado_2/billing-key') && calls[1].body.amount.total === 9900 && calls[1].body.currency === 'KRW' && calls[1].body.billingKey === 'bk', '빌링키 결제: POST /payments/{id}/billing-key');
    await po.cancel({ paymentId: 'nado_2', amount: 5000, reason: '청약철회' });
    ok(calls[2].url.endsWith('/payments/nado_2/cancel') && calls[2].body.amount === 5000, '부분 취소: POST /payments/{id}/cancel');
    ok(po.clientConfig({ order: { id: 'nado_3', amount: 3900 }, recurring: false }).totalAmount === 3900 && po.clientConfig({ order: { id: 'nado_4' }, recurring: true }).billingKeyMethod === 'CARD', '결제창 값: 일회 결제·카드 등록');
    const po2 = createPortOne({ apiSecret: 'x', storeId: 's', channelKey: 'ch-pay', billingChannelKey: 'ch-bill' });
    ok(po2.clientConfig({ order: { id: 'a', amount: 1 }, recurring: true }).channelKey === 'ch-bill' && po2.clientConfig({ order: { id: 'b', amount: 1 }, recurring: false }).channelKey === 'ch-pay' && po.clientConfig({ order: { id: 'c' }, recurring: true }).channelKey === 'ch-x', '카드 등록은 정기결제 채널 키, 일회 결제는 일반결제 채널 키 (정기 키가 없으면 일반 키)');
    let threw = false; try { createPortOne({}); } catch { threw = true; }
    ok(threw, '비밀값이 없으면 포트원 어댑터를 만들지 않음');
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'server', 'payments', 'portone.js'), 'utf8');
    ok(!/sk_live|sk_test_|secret\s*[:=]\s*'[A-Za-z0-9]{16,}/.test(src), '코드에 실제 키 없음');
  }
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
