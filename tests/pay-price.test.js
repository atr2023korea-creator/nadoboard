// 관리자가 요금표를 고친 뒤 결제 (server/payment.js prices(), PAYMENT.md 12장):
// 새 가입·추가 크레딧은 바로 새 값, 구독자는 다음 결제일부터 — 내린 값은 바로, 올린 값은 30일 전 안내 + 동의가 있어야(없으면 예전 값)
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const { render } = require('../server/payments/notice');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;

async function setup() {
  let clock = Date.UTC(2027, 0, 15, 1, 0);
  const store = createStore(), pg = createMockPay({ now: () => clock });
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, adminKey: 'admin-test-key' });
  const call = async (method, p, { body, token } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const login = async email => {
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token;
  };
  const subscribe = async (tok, product) => {
    const c = await call('POST', '/v1/pay/checkout', { token: tok, body: { product } });
    return call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: c.j.orderId, billingKey: pg.issueBillingKey() } });
  };
  // 관리자가 요금표를 고친 것과 같음 (price-book.js가 읽는 저장 값)
  const setPrices = ov => store.setMeta('pr', { plans: {}, packs: {}, ...ov, at: clock });
  return { h, store, call, login, subscribe, setPrices, tick: ms => { clock += ms; }, now: () => clock };
}
const lastPaid = (store, email) => store.ordersOf(email).filter(o => o.status === 'paid').sort((a, b) => b.paidAt - a.paidAt)[0];

(async () => {
  /* 1. 새 값은 새 가입·추가 크레딧·상태·요금표에 바로 */
  {
    const { call, login, subscribe, setPrices, store } = await setup();
    setPrices({ plans: { basic: { krw: 12000, monthlyCredits: 300 } }, packs: { pack100: { krw: 4500, credits: 120 } } });
    const tok = await login('new@example.com');
    let r = await call('GET', '/v1/pay/status', { token: tok });
    ok(r.j.products.find(p => p.id === 'plan:basic').krw === 12000 && r.j.products.find(p => p.id === 'pack:pack100').krw === 4500, '결제 상품 목록에 고친 값');
    ok((await call('GET', '/v1/pricing')).j.plans.basic.krw === 12000, '요금표 주소(홈페이지·웹 결제 페이지)에도 고친 값');
    r = await subscribe(tok, 'plan:basic');
    ok(r.status === 200 && lastPaid(store, 'new@example.com').amount === 12000 && r.j.me.credits === 50 + 300, '새 가입: 고친 값 12,000원·고친 크레딧 300');
    const c = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
    await call('POST', '/v1/dev/pay-test', { token: tok, body: { orderId: c.j.orderId } }); // 결제창(시험 흉내)
    const pk = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: c.j.orderId } });
    ok(c.j.amount === 4500 && pk.j.me.credits === 350 + 120, '추가 크레딧: 고친 값·고친 개수');
    setPrices({ plans: { webtoon_d10: { sale: false } } });
    r = await call('GET', '/v1/pay/status', { token: tok });
    ok(!r.j.products.some(p => p.id === 'plan:webtoon_d10') && (await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_d10' } })).status === 400, '판매 끔 → 목록에서 빠지고 주문 안 됨');
  }

  /* 2. 내린 값: 구독자는 다음 결제일부터 바로 내린 값 */
  {
    const { h, call, login, subscribe, setPrices, store, tick } = await setup();
    const tok = await login('down@example.com');
    await subscribe(tok, 'plan:basic');
    setPrices({ plans: { basic: { krw: 8900 } } });
    let r = await call('GET', '/v1/pay/status', { token: tok });
    ok(r.j.sub.amount === 8900 && !r.j.sub.priceUp, '내린 값: 다음 결제 금액 8,900원, 안내·동의 필요 없음');
    tick(30 * DAY + 1); await h.renew();
    ok(lastPaid(store, 'down@example.com').amount === 8900 && store.getUser('down@example.com').sub.amount === 8900, '갱신 때 내린 값으로 결제');
  }

  /* 3. 올린 값: 30일 전 안내 + 동의 없으면 예전 값, 동의하면 30일 지난 뒤 첫 결제부터 */
  {
    const { h, call, login, subscribe, setPrices, store, tick, now } = await setup();
    const tok = await login('up@example.com'), tok2 = await login('keep@example.com');
    await subscribe(tok, 'plan:basic'); await subscribe(tok2, 'plan:basic');
    tick(10 * DAY);
    setPrices({ plans: { basic: { krw: 12900 } } });
    let r = await h.renew(); // 예약 실행이 안내를 남김 (결제일 전)
    const u = store.getUser('up@example.com');
    ok(r.charged === 0 && u.sub.priceUp && u.sub.priceUp.krw === 12900 && u.sub.priceUp.from === 9900 && !u.sub.priceUp.ok, '올린 값: 예약 실행 때 안내 기록(언제 알렸는지)');
    r = await call('GET', '/v1/pay/status', { token: tok });
    const note = r.j.notices.find(n => n.type === 'price_up');
    ok(note && note.amount === 12900 && r.j.sub.amount === 9900 && r.j.sub.priceUp.krw === 12900 && !r.j.sub.priceUp.ok, '결제 화면: 최근 알림 + 다음 결제는 아직 9,900원');
    ok(r.j.sub.priceUp.at >= now() + 30 * DAY - 1, '새 값이 처음 적용될 수 있는 날 = 안내하고 30일 지난 뒤 첫 결제일');
    const mail = render({ type: 'price_up', product: 'plan:basic', amount: 12900, from: 9900, until: r.j.sub.priceUp.at });
    ok(mail.subject.includes('요금이 바뀌어요') && mail.text.includes('9,900원') && mail.text.includes('12,900원') && mail.text.includes('동의하지 않으면'), '알림 틀(메일로 보낼 내용): 예전 값·새 값·동의 안 하면 예전 값');
    await h.renew();
    ok((await call('POST', '/v1/pay/price-ok', { token: tok })).status === 200 && store.getUser('up@example.com').sub.priceUp.ok, '[새 값에 동의] → 동의 기록');
    ok((await call('POST', '/v1/pay/price-ok', { token: await login('none@example.com') })).status === 404, '안내받은 게 없으면 동의 주소는 404');
    // 첫 결제일(가입 30일 뒤): 안내한 지 20일뿐 → 둘 다 예전 값
    tick(20 * DAY + 1); await h.renew();
    ok(lastPaid(store, 'up@example.com').amount === 9900 && lastPaid(store, 'keep@example.com').amount === 9900, '안내 30일 전이면 동의했어도 예전 값 9,900원');
    // 다음 결제일(60일 뒤): 안내 50일 → 동의한 사람만 새 값
    tick(30 * DAY); await h.renew();
    ok(lastPaid(store, 'up@example.com').amount === 12900 && !store.getUser('up@example.com').sub.priceUp && store.getUser('up@example.com').sub.amount === 12900, '동의 + 30일 지남 → 12,900원, 안내 끝');
    ok(lastPaid(store, 'keep@example.com').amount === 9900 && store.getUser('keep@example.com').sub.priceUp, '동의 안 한 사람은 계속 예전 값 9,900원 (해지는 언제든)');
    const logs = store.ordersOf('keep@example.com').filter(o => o.status === 'paid');
    ok(logs.length === 3 && store.getUser('keep@example.com').sub.priceUp.krw === 12900, '안내는 한 번만 (값이 같으면 다시 안 남김)');
    // 값을 다시 내리면 안내를 지움
    setPrices({ plans: { basic: { krw: 9900 } } }); await h.renew();
    ok(!store.getUser('keep@example.com').sub.priceUp, '값을 되돌리면 안내를 지움');
  }

  /* 4. 업그레이드·환불도 고친 값으로 */
  {
    const { call, login, subscribe, setPrices, tick } = await setup();
    const tok = await login('upg@example.com');
    await subscribe(tok, 'plan:basic');
    setPrices({ plans: { webtoon_w1: { krw: 59000 } } });
    tick(15 * DAY);
    const q = await call('POST', '/v1/pay/quote', { token: tok, body: { product: 'plan:webtoon_w1' } });
    ok(q.j.mode === 'now' && q.j.amount === 59000 - q.j.credit && q.j.credit > 0, '업그레이드 견적: 고친 값 59,000원에서 남은 기간 값 뺌');
  }
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
