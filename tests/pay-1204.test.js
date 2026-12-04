// 출시 전 서버 고침 (2026-12-04): 요금제 0원 환불 막기·환불 금액 미리보기, 카드 바꾸기, 포인트 알림 영어 링크, 내려받기 HEAD
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const { createPortOne } = require('../server/payments/portone');
const seal = require('../server/payments/seal');
const notice = require('../server/payments/notice');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;

async function setup({ provider, live = false, downloads } = {}) {
  let clock = Date.UTC(2027, 0, 15, 1, 0);
  const base = provider || createMockPay({ now: () => clock });
  const pg = live ? Object.assign(Object.create(base), base, { test: false }) : base; // 실결제 서버 흉내 (시험 채널 카드는 받지 않음)
  const store = createStore(), sent = [];
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, paySealer: seal.createSealer(crypto.randomBytes(32)), payNotify: n => sent.push(n), adminKey: 'admin-test-key', ...(downloads ? { downloads } : {}) });
  const call = async (method, p, { body, token, headers = {} } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...headers, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    let j = null; try { j = await r.json(); } catch { }
    return { status: r.status, j, r };
  };
  const login = async (email, scopes) => {
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode, ...(scopes ? { scopes } : {}) } })).j.token;
  };
  const subscribe = async (tok, key = base.issueBillingKey(), product = 'plan:basic') => {
    const c = await call('POST', '/v1/pay/checkout', { token: tok, body: { product } });
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: c.j.orderId, billingKey: key } });
    return { orderId: c.j.orderId, key };
  };
  const buyOnce = async (tok, product, b = '/v1/pay') => {
    const c = await call('POST', b + '/checkout', { token: tok, body: { product } });
    base.pay(c.j.orderId, c.j.amount);
    await call('POST', b + '/confirm', { token: tok, body: { orderId: c.j.orderId } });
    return c.j.orderId;
  };
  // AI에 크레딧을 쓴 것처럼 장부에 확정 줄을 남긴다 (돈 드는 AI 호출 없이)
  const spend = (email, n) => store.addLedger({ at: clock, email, kind: 'settle', amount: -n, task: 'text', ref: 'spend-' + crypto.randomUUID() });
  return { h, pg: base, store, call, login, subscribe, buyOnce, spend, sent, tick: ms => { clock += ms; } };
}

(async () => {
  /* 1. 요금제 0원 환불 막기 + 환불 금액 미리보기 */
  {
    const { call, login, subscribe, buyOnce, spend, store, pg, tick } = await setup();
    const tok = await login('zero@example.com');
    const { orderId } = await subscribe(tok);
    tick(DAY);
    spend('zero@example.com', 260); // 기본 한 기간 크레딧(250) 넘게 씀 → 돌려줄 돈 0원
    let q = await call('POST', '/v1/pay/refund-quote', { token: tok, body: { orderId } });
    ok(q.status === 200 && q.j.refund === 0 && q.j.nothing === true && q.j.used === 260 && q.j.endsPlan === true && q.j.amount === 9900, '미리보기: 기간 몫 넘게 쓰면 0원·nothing 표시');
    const st = await call('GET', '/v1/pay/status', { token: tok });
    ok(st.j.history[0].refundable === true && st.j.history[0].refundAmount === 0, '결제 기록 줄에도 지금 환불액(0원)');
    const r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId } });
    const u = store.getUser('zero@example.com');
    ok(r.status === 409 && r.j.error === 'refund_nothing' && /해지하기/.test(r.j.message), '0원 환불은 refund_nothing으로 거절, [해지하기] 안내');
    ok(u.plan === 'basic' && u.sub.status === 'active' && store.getOrder(orderId).status === 'paid' && !pg.payment(orderId).cancelled, '거절 뒤 요금제·주문 그대로, 대행사 취소 없음');
    ok((await call('POST', '/v1/pay/cancel', { token: tok })).status === 200, '대신 해지는 됨 (기간 끝까지 씀)');

    // 조금만 쓴 경우: 미리보기 금액 = 실제 환불 금액
    const t2 = await login('part@example.com');
    const o2 = (await subscribe(t2)).orderId;
    spend('part@example.com', 100);
    q = await call('POST', '/v1/pay/refund-quote', { token: t2, body: { orderId: o2 } });
    const want = 9900 - Math.ceil(9900 * 100 / 250 / 10) * 10;
    ok(q.j.refund === want && q.j.nothing === false, `미리보기: 100 크레딧 쓰면 ${want}원`);
    ok(store.getUser('part@example.com').plan === 'basic', '미리보기는 아무것도 바꾸지 않음');
    const r2 = await call('POST', '/v1/pay/refund', { token: t2, body: { orderId: o2 } });
    ok(r2.status === 200 && r2.j.refund === q.j.refund && pg.payment(o2).cancelled === want, '실제 환불 = 미리보기 금액');

    // 추가 크레딧·포인트 미리보기, 남의 주문·7일 지남
    const t3 = await login('pack@example.com');
    await subscribe(t3);
    const op = await buyOnce(t3, 'pack:pack100');
    q = await call('POST', '/v1/pay/refund-quote', { token: t3, body: { orderId: op } });
    ok(q.j.refund === q.j.amount && q.j.endsPlan === false, '추가 크레딧(안 씀) 미리보기 = 전액');
    const rt = await login('pack@example.com', ['points']), opts = await buyOnce(rt, 'points:p100', '/v1/points');
    q = await call('POST', '/v1/pay/refund-quote', { token: t3, body: { orderId: opts } });
    ok(q.status === 200 && q.j.refund === 10000, '포인트 충전 미리보기 = 전액');
    ok((await call('POST', '/v1/pay/refund-quote', { token: tok, body: { orderId: op } })).status === 404, '남의 주문은 못 봄');
    tick(8 * DAY);
    ok((await call('POST', '/v1/pay/refund-quote', { token: t3, body: { orderId: op } })).j.error === 'refund_late', '7일 지나면 미리보기도 refund_late');
  }

  /* 2. 카드 바꾸기 */
  {
    const { call, login, subscribe, store, pg, sent, tick, h } = await setup();
    let tok = await login('card@example.com');
    ok((await call('POST', '/v1/pay/card/start', { token: tok })).status === 404, '구독이 없으면 카드 바꾸기 없음');
    const { key: old } = await subscribe(tok);
    const sealedOld = store.getUser('card@example.com').sub.billingKey;
    let st = await call('GET', '/v1/pay/status', { token: tok });
    ok(st.j.sub.card === true && st.j.sub.cardChange === true, '결제 상태에 카드 있음·바꾸기 가능 표시');
    let s = await call('POST', '/v1/pay/card/start', { token: tok });
    ok(s.status === 200 && /^nado_card_/.test(s.j.issueId) && s.j.client.recurring === true && s.j.client.paymentId === s.j.issueId, '①: 발급 번호와 카드 등록창 값 (돈 안 나감)');
    ok(!store.ordersOf('card@example.com').some(o => o.id === s.j.issueId), '카드 등록은 주문(결제)을 만들지 않음');
    const nk = (await call('POST', '/v1/dev/pay-test', { token: tok, body: { issueId: s.j.issueId } })).j.billingKey;
    let r = await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: nk } });
    const u = store.getUser('card@example.com');
    ok(r.status === 200 && r.j.ok && r.j.charged === null && r.j.sub.cardAt > 0, '②: 새 카드 저장 (밀린 결제 없음 → charged null)');
    ok(u.sub.billingKey !== sealedOld && u.sub.billingKey.startsWith('enc1:') && !JSON.stringify(u).includes(nk), '새 빌링키도 잠가서 저장');
    await new Promise(res => setTimeout(res, 0));
    ok(!pg.hasKey(old) && pg.hasKey(nk), '예전 빌링키는 대행사에서 지움');
    ok(sent.some(n => n.type === 'card_changed') && r.j.notices.some(n => n.type === 'card_changed'), '알림: 카드를 바꿨어요');
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: nk } })).status === 404, '같은 발급 번호는 한 번만');
    tick(30 * DAY + 1);
    ok((await h.renew()).charged === 1 && store.ordersOf('card@example.com').some(o => o.kind === 'renew' && o.status === 'paid'), '다음 갱신은 새 카드로 결제됨');
    tok = await login('card@example.com'); // 30일 안 쓰면 로그인이 끝남

    // 확인 실패들
    s = await call('POST', '/v1/pay/card/start', { token: tok });
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: pg.issueBillingKey('other@example.com') } })).j.error === 'card_bad', '다른 고객 이름으로 발급된 키는 거절');
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: 'billing-key-none' } })).j.error === 'card_bad', '대행사가 모르는 키는 거절');
    const dk = pg.issueBillingKey('card@example.com'); await pg.deleteBillingKey(dk);
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: dk } })).j.error === 'card_bad', '지워진 키는 거절');
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: 'NEEDS_CONFIRMATION' } })).status === 400, '수동 승인 표시값은 거절');
    const t2 = await login('thief@example.com'); await subscribe(t2);
    ok((await call('POST', '/v1/pay/card', { token: t2, body: { issueId: s.j.issueId, billingKey: pg.issueBillingKey('thief@example.com') } })).status === 404, '남의 발급 번호는 못 씀');
    tick(3600001);
    ok((await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: pg.issueBillingKey('card@example.com') } })).status === 404, '발급 번호는 1시간 지나면 끝');
    ok(store.getUser('card@example.com').sub.billingKey === u.sub.billingKey, '실패한 시도들 뒤에도 지금 카드 그대로');
  }

  /* 3. 결제가 밀린 사람: 카드를 바꾸면 밀린 결제를 바로 다시 */
  {
    const { call, login, subscribe, store, pg, tick, h } = await setup();
    let tok = await login('late@example.com');
    const { key } = await subscribe(tok);
    pg.failKey(key); tick(30 * DAY + 1);
    await h.renew();
    ok(store.getUser('late@example.com').sub.status === 'past_due', '자동결제 실패 → 밀림(past_due)');
    tok = await login('late@example.com');
    let s = await call('POST', '/v1/pay/card/start', { token: tok });
    const bad = pg.issueBillingKey('late@example.com'); pg.failKey(bad);
    let r = await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: bad } });
    let u = store.getUser('late@example.com');
    ok(r.status === 200 && r.j.charged === false && u.sub.status === 'past_due' && u.sub.fails === 2, '새 카드도 안 되면 charged false, 그대로 밀림(실패 2번째)');
    s = await call('POST', '/v1/pay/card/start', { token: tok });
    const good = pg.issueBillingKey('late@example.com');
    r = await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: good } });
    u = store.getUser('late@example.com');
    ok(r.status === 200 && r.j.charged === true && u.sub.status === 'active' && u.sub.fails === 0 && r.j.sub.status === 'active', '되는 카드로 바꾸면 밀린 결제를 바로 해서 다시 정상');
    ok(store.ordersOf('late@example.com').filter(o => o.kind === 'renew' && o.status === 'paid').length === 1, '밀린 결제는 한 번만');
  }

  /* 4. 실결제 서버: 시험 채널에서 등록한 카드는 받지 않음 + 포트원 빌링키 조회 */
  {
    const { call, login, subscribe, store } = await setup({ live: true });
    const tok = await login('live@example.com');
    await subscribe(tok);
    const s = await call('POST', '/v1/pay/card/start', { token: tok });
    const before = store.getUser('live@example.com').sub.billingKey;
    const r = await call('POST', '/v1/pay/card', { token: tok, body: { issueId: s.j.issueId, billingKey: (await call('POST', '/v1/dev/pay-test', { token: tok, body: { issueId: s.j.issueId } })).j.billingKey } });
    ok(r.j.error === 'card_bad' && store.getUser('live@example.com').sub.billingKey === before, '실결제 서버는 시험 채널 카드를 거절하고 지금 카드 유지');

    let asked = null;
    const fetch = async (u, o) => { asked = { u, o }; return { ok: true, json: async () => ({ status: 'ISSUED', billingKey: 'bk', customer: { id: 'a@x.com' }, channels: [{ type: 'LIVE', id: 'c', key: 'k' }] }) }; };
    const po = createPortOne({ apiSecret: 'test-secret', storeId: 'store-1', channelKey: 'c', webhookSecret: 'whsec_' + Buffer.from('x').toString('base64'), fetch, test: false });
    const b = await po.getBillingKey('bk/1');
    ok(asked.o.method === 'GET' && asked.u === 'https://api.portone.io/billing-keys/bk%2F1?storeId=store-1' && b.status === 'ISSUED' && b.customerId === 'a@x.com' && b.channelType === 'LIVE', '포트원 빌링키 조회: GET /billing-keys/{키}, 상태·고객·채널');
    const po2 = createPortOne({ apiSecret: 's', storeId: 'x', channelKey: 'c', webhookSecret: 'whsec_' + Buffer.from('x').toString('base64'), fetch: async () => ({ ok: true, json: async () => ({ status: 'ISSUED', channels: [{ type: 'TEST' }] }) }) });
    ok((await po2.getBillingKey('k')).channelType === 'TEST', '시험 채널 키는 TEST로 읽음');
    const c = po.clientConfig({ order: { id: 'nado_card_1', amount: 0 }, recurring: true, customerId: 'a@x.com' });
    ok(c.issueId === 'nado_card_1' && c.billingKeyMethod === 'CARD' && !('totalAmount' in c), '카드 등록창 값: 빌링키 발급(금액 없음)');
  }

  /* 5. 알림 링크: 영어면 ?lang=en (포인트 화면 포함), 카드 바꿈 알림 */
  {
    const en = notice.render({ type: 'points_paid', product: 'points:1000', amount: 1000, points: 100 }, 'en').text;
    ok(en.endsWith('Manage: https://nadocut.com/points.html?lang=en'), '포인트 알림 영어판 링크에 ?lang=en');
    ok(notice.render({ type: 'points_paid', product: 'points:1000', amount: 1000 }).text.endsWith('관리: https://nadocut.com/points.html'), '한국어판은 그대로');
    ok(notice.render({ type: 'refunded', product: 'points:1000', amount: 1000 }, 'en').text.endsWith('https://nadocut.com/points.html?lang=en'), '포인트 환불 알림도 포인트 화면으로');
    ok(notice.render({ type: 'paid', product: 'plan:basic', amount: 9900 }, 'en').text.endsWith('https://nadotool.com/pay.html?lang=en'), '요금제 알림 영어 링크 그대로');
    const ko = notice.render({ type: 'card_changed', product: 'plan:basic' }), e2 = notice.render({ type: 'card_changed', product: 'plan:basic' }, 'en');
    ok(/카드를 바꿨어요/.test(ko.subject) && /card changed/i.test(e2.subject) && !/[가-힣]/.test(e2.subject + e2.text) && notice.TYPES.includes('card_changed'), '카드 바꿈 알림 한/영');
  }

  /* 6. 내려받기 HEAD: GET처럼 302, 나라는 세지 않음 */
  {
    const { call, store } = await setup({ downloads: { pc: 'https://github.com/x/releases/download/v1/NadoBoard-Setup.exe' } });
    let r = await call('HEAD', '/v1/dl/skill', { headers: { 'cf-ipcountry': 'KR' } });
    ok(r.status === 302 && r.r.headers.get('location') === 'https://nadotool.com/download/nadoconti-skill.zip', 'HEAD도 302로 같은 파일 주소');
    ok(!store.getMeta('dl'), 'HEAD는 내려받기 수를 세지 않음');
    r = await call('HEAD', '/v1/dl/pc');
    ok(r.status === 302 && /NadoBoard-Setup\.exe$/.test(r.r.headers.get('location')), 'NADO_DOWNLOADS로 켠 제품도 HEAD 302');
    ok((await call('HEAD', '/v1/dl/tablet')).status === 404 && (await call('HEAD', '/v1/dl/nothing')).status === 404, '꺼진 제품·없는 제품은 HEAD도 404');
    r = await call('GET', '/v1/dl/skill', { headers: { 'cf-ipcountry': 'KR' } });
    ok(r.status === 302 && store.getMeta('dl').total.skill.KR === 1, 'GET은 그대로 셈');
  }
  /* 7. 탭 두 개: 결제창을 연 사이 다른 탭에서 요금제가 바뀌면 예전 견적으로 결제하지 않음 (stale_order) */
  {
    const { call, login, store, pg, tick } = await setup();
    const tok = await login('tabs@example.com');
    const a = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_w1' } }); // A탭: 무료일 때 견적 69,000원
    const ka = pg.issueBillingKey();
    const b = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:basic' } }); // B탭: 기본 9,900원
    await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: b.j.orderId, billingKey: pg.issueBillingKey() } });
    ok(store.getUser('tabs@example.com').plan === 'basic' && a.j.amount === 69000, 'B탭에서 기본 결제됨 (A탭 견적은 69,000원 그대로)');
    let r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: a.j.orderId, billingKey: ka } });
    ok(r.status === 409 && r.j.error === 'stale_order' && /돈은 나가지 않았/.test(r.j.message), 'A탭 마무리 → stale_order로 거절, 돈 안 나감 안내');
    ok(!pg.payment(a.j.orderId) && store.getOrder(a.j.orderId).status === 'stale' && store.getUser('tabs@example.com').plan === 'basic', '대행사 결제 없음, 주문은 stale, 요금제는 기본 그대로');
    ok(!(await call('GET', '/v1/pay/status', { token: tok })).j.history.some(h => h.id === a.j.orderId), '멈춘 주문은 결제 기록에 안 보임');
    await new Promise(res => setTimeout(res, 0));
    ok(!pg.hasKey(ka), 'A탭에서 새로 등록한 카드는 지움');
    ok((await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: a.j.orderId, billingKey: ka } })).status === 402, '멈춘 주문은 다시 확인해도 결제 안 됨');
    const a2 = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'plan:webtoon_w1' } });
    r = await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: a2.j.orderId } });
    ok(r.status === 200 && a2.j.amount < 69000 && pg.payment(a2.j.orderId).amount === a2.j.amount && store.getUser('tabs@example.com').plan === 'webtoon_w1', `새로 고른 업그레이드는 남은 값을 뺀 ${a2.j.amount}원으로 정상 결제`);

    // 같은 요금제를 두 탭에서: 뒤에 마친 쪽은 same_plan → stale_order
    const t2 = await login('same@example.com');
    const x = await call('POST', '/v1/pay/checkout', { token: t2, body: { product: 'plan:basic' } });
    const y = await call('POST', '/v1/pay/checkout', { token: t2, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: t2, body: { orderId: y.j.orderId, billingKey: pg.issueBillingKey() } });
    ok((await call('POST', '/v1/pay/confirm', { token: t2, body: { orderId: x.j.orderId, billingKey: pg.issueBillingKey() } })).j.error === 'stale_order' && store.ordersOf('same@example.com').filter(o => o.status === 'paid').length === 1, '같은 요금제 두 탭: 한 번만 결제');

    // 보통 업그레이드: 결제창에서 1시간 머물러도 그대로 결제 (남은 값이 조금 줄어든 정도는 같은 견적)
    const t3 = await login('slow@example.com');
    let c = await call('POST', '/v1/pay/checkout', { token: t3, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: t3, body: { orderId: c.j.orderId, billingKey: pg.issueBillingKey() } });
    tick(5 * DAY);
    c = await call('POST', '/v1/pay/checkout', { token: t3, body: { product: 'plan:webtoon_w1' } });
    tick(3600000);
    r = await call('POST', '/v1/pay/confirm', { token: t3, body: { orderId: c.j.orderId } });
    ok(r.status === 200 && store.getUser('slow@example.com').plan === 'webtoon_w1', '보통 업그레이드는 1시간 뒤 마쳐도 결제됨');

    // 배포 전 만든 예전 주문(base 없음)도 금액으로 막음
    const t4 = await login('old@example.com');
    const o1 = await call('POST', '/v1/pay/checkout', { token: t4, body: { product: 'plan:webtoon_w1' } });
    const { base, ...legacy } = store.getOrder(o1.j.orderId); store.putOrder(o1.j.orderId, legacy);
    const o2 = await call('POST', '/v1/pay/checkout', { token: t4, body: { product: 'plan:basic' } });
    await call('POST', '/v1/pay/confirm', { token: t4, body: { orderId: o2.j.orderId, billingKey: pg.issueBillingKey() } });
    ok((await call('POST', '/v1/pay/confirm', { token: t4, body: { orderId: o1.j.orderId, billingKey: pg.issueBillingKey() } })).j.error === 'stale_order' && !pg.payment(o1.j.orderId), '예전 주문(base 없음)도 다시 견적한 금액이 다르면 막음');
  }
})();
