// 결제 2단계 (server/PAYMENT.md 7장 2~4번): 빌링키 잠금 저장, 추가 크레딧 묶음별 1년 기한·차감 순서,
// 결제 알림(메일은 보내지 않고 틀만), 영수증 링크, 나도컷 독자 포인트 충전(포트원 → kr_pg 묶음)·환불, SDK 버전 고정
'use strict';
const crypto = require('crypto');
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const { createPortOne } = require('../server/payments/portone');
const seal = require('../server/payments/seal');
const notice = require('../server/payments/notice');
const { packLots, expireRows } = require('../server/credit-lots');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;
const ROOT = path.join(__dirname, '..');

async function setup({ sealer = seal.createSealer(crypto.randomBytes(32)), provider, notify } = {}) {
  let clock = Date.UTC(2027, 0, 15, 1, 0);
  const pg = provider || createMockPay({ now: () => clock });
  const store = createStore(), sent = [];
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, payProvider: pg, paySealer: sealer, payNotify: notify || (n => sent.push(n)), adminKey: 'admin-test-key' });
  const call = async (method, p, { body, token } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const login = async (email, scopes) => {
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode, ...(scopes ? { scopes } : {}) } })).j.token;
  };
  const subscribe = async (tok, product = 'plan:basic') => {
    const c = await call('POST', '/v1/pay/checkout', { token: tok, body: { product } });
    return call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: c.j.orderId, billingKey: pg.issueBillingKey() } });
  };
  const buyOnce = async (tok, product, base = '/v1/pay') => {
    const c = await call('POST', base + '/checkout', { token: tok, body: { product } });
    pg.pay(c.j.orderId, c.j.amount);
    return { c, r: await call('POST', base + '/confirm', { token: tok, body: { orderId: c.j.orderId } }) };
  };
  return { h, pg, store, call, login, subscribe, buyOnce, sent, tick: ms => { clock += ms; }, now: () => clock };
}

(async () => {
  /* 1. 빌링키 잠금: 계정 칸에는 잠근 값만, 갱신은 풀어서 결제, 다른 계정 칸으로 옮기면 안 풀림 */
  {
    const key = crypto.randomBytes(32), s = seal.createSealer(key);
    const box = s.seal('a@x.com', 'billing-key-123');
    ok(box.startsWith('enc1:') && !box.includes('billing-key-123') && s.open('a@x.com', box) === 'billing-key-123', '잠금: enc1: 로 시작, 원문이 안 보이고 같은 계정으로 풀림');
    let bad = false; try { s.open('b@x.com', box); } catch { bad = true; }
    ok(bad, '다른 계정 칸으로 옮긴 빌링키는 풀리지 않음(AAD)');
    ok(s.open('a@x.com', 'billing-key-old') === 'billing-key-old', '잠그기 전 저장된 예전 값은 그대로 읽힘 (다음 저장 때 잠김)');
    const ck = crypto.randomBytes(32).toString('base64'), k1 = seal.keyFrom({ cloudKey: ck });
    ok(k1.length === 32 && !k1.equals(Buffer.from(ck, 'base64')) && k1.equals(seal.keyFrom({ cloudKey: ck })), 'NADO_PAY_KEY가 없으면 클라우드 키에서 결제 전용 키를 따로 뽑음(같은 키를 그대로 쓰지 않음)');
    ok(seal.keyFrom({}) === null, '키가 둘 다 없으면 없음');

    const { call, login, subscribe, store, tick } = await setup();
    const tok = await login('seal@example.com');
    await subscribe(tok);
    const u = store.getUser('seal@example.com');
    ok(u.sub.billingKey.startsWith('enc1:') && !/billing-key-test/.test(JSON.stringify(u)), '결제 뒤 계정 칸의 빌링키는 잠긴 값');
    tick(31 * DAY);
    const r = await call('POST', '/v1/admin/pay/renew', { body: {}, token: undefined });
    ok(r.status === 401 || r.status === 403, '갱신 주소는 관리자 키 없이 안 됨');
    const app = await setup(); // 같은 흐름, 갱신까지
    const t2 = await app.login('renew@example.com'); await app.subscribe(t2);
    app.tick(31 * DAY);
    const rr = await app.h.renew();
    ok(rr.charged === 1, '잠긴 빌링키를 풀어 자동결제 갱신 성공');
    // 실제 대행사인데 잠글 키가 없으면 결제를 켜지 않음
    const pg = createPortOne({ apiSecret: 'test-secret', storeId: 's', channelKey: 'c', webhookSecret: 'whsec_' + Buffer.from('x').toString('base64'), fetch: async () => ({ ok: true, json: async () => ({}) }) });
    const off = await setup({ provider: pg, sealer: null });
    const to = await off.login('off@example.com');
    ok((await off.call('GET', '/v1/pay/status', { token: to })).status === 404, '포트원인데 잠금 키가 없으면 결제 주소가 꺼짐');
  }

  /* 2. 추가 크레딧: 묶음마다 1년, 요금제 크레딧 먼저 쓰고 묶음은 나중, 기한이 지나면 안 쓴 것만 거둠 */
  {
    const rows = [
      { at: 1, kind: 'grant', amount: 250 },
      { at: 2, kind: 'pack', amount: 100, ref: 'A', until: 1000 },
      { at: 3, kind: 'pack', amount: 500, ref: 'B', until: 2000 },
      { at: 4, kind: 'hold', amount: -300, ref: 'r1' },       // 250(요금제) + 50(A)
      { at: 5, kind: 'settle', amount: 20, ref: 'r1' },       // 20 돌려받음 → A로
    ];
    const L = packLots(rows, 10);
    ok(L.other === 0 && L.packs[0].left === 70 && L.packs[1].left === 500, '차감 순서: 요금제 크레딧 250 먼저 → 기한 빠른 묶음 A, 돌려받은 20은 가져간 묶음 A로');
    const ex = expireRows(rows, 1500);
    ok(ex.length === 1 && ex[0].ref === 'A' && ex[0].amount === -70, '기한이 지난 묶음 A에서 안 쓴 70만 거둠');
    const L2 = packLots([...rows, { at: 1500, kind: 'pack_expire', ...ex[0] }, { at: 1600, kind: 'hold', amount: -100, ref: 'r2' }], 1700);
    ok(L2.packs[0].left === 0 && L2.packs[1].left === 400, '지난 묶음은 더 쓰지 않고 다음 묶음 B에서 씀');

    const { call, login, subscribe, buyOnce, store, tick, sent } = await setup();
    const tok = await login('lot@example.com');
    await subscribe(tok);
    const { c } = await buyOnce(tok, 'pack:pack100');
    let st = (await call('GET', '/v1/pay/status', { token: tok })).j;
    ok(st.packs.length === 1 && st.packs[0].left === 100 && st.packs[0].until === store.getOrder(c.j.orderId).paidAt + 365 * DAY, '결제 창 상태: 추가 크레딧 100개, 기한 = 결제일 + 1년');
    ok(store.getUser('lot@example.com').packUntil === st.packs[0].until, '계정 칸에 가장 빠른 기한(요청마다 장부를 다 읽지 않게)');
    for (let i = 0; i < 3; i++) await call('POST', '/v1/ai/text', { token: tok, body: { requestId: 'lot-req-' + i, input: '가'.repeat(2000) } });
    const used = 50 + 250 + 100 - (await call('GET', '/v1/me', { token: tok })).j.credits;
    st = (await call('GET', '/v1/pay/status', { token: tok })).j;
    ok(used > 0 && used < 300 && st.packs[0].left === 100, `AI에 ${used}개 써도 추가 크레딧 묶음은 그대로(요금제·체험 크레딧 먼저)`);
    tick(366 * DAY);
    const before = store.balance('lot@example.com');
    const tok2 = await login('lot@example.com'); // 기기 토큰은 30일이면 끝남 → 다시 로그인
    const me = (await call('GET', '/v1/me', { token: tok2 })).j;
    ok(me.credits === before - 100 && store.ledgerOf('lot@example.com', 5).some(r => r.kind === 'pack_expire' && r.amount === -100), '1년 지나면 그 묶음의 안 쓴 100개만 거둠 (다른 크레딧은 그대로)');
    ok(sent.some(n => n.type === 'pack_expired' && n.credits === 100), '기한 지남 알림');
    await call('GET', '/v1/me', { token: tok2 });
    ok(store.ledgerOf('lot@example.com', 50).filter(r => r.kind === 'pack_expire').length === 1 && store.getUser('lot@example.com').packUntil === 0, '두 번 거두지 않음');
  }

  /* 3. 추가 크레딧 환불: 그 묶음에서 안 쓴 만큼 비례 */
  {
    const { call, login, subscribe, buyOnce } = await setup();
    const tok = await login('lotref@example.com');
    await subscribe(tok);
    const { c } = await buyOnce(tok, 'pack:pack100');
    await call('POST', '/v1/ai/text', { token: tok, body: { requestId: 'lotref-req-1', input: '가'.repeat(500) } });
    const r = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: c.j.orderId } });
    ok(r.status === 200 && r.j.refund === 3900 && r.j.used === 0, '요금제 크레딧만 썼으면 추가 크레딧은 전액 환불 3,900원');
  }

  /* 4. 결제 알림: 완료·실패·해지·해지 취소·구독 끝·환불, 영수증 링크. 메일은 보내지 않고 틀만 */
  {
    const { call, login, subscribe, pg, store, tick, sent, h } = await setup();
    const tok = await login('note@example.com');
    await subscribe(tok);
    ok(sent.some(n => n.type === 'paid' && n.product === 'plan:basic' && n.amount === 9900 && /^https:\/\//.test(n.receiptUrl) && n.nextAt), '결제 완료 알림: 상품·금액·영수증·다음 결제일');
    await call('POST', '/v1/pay/cancel', { token: tok, body: {} });
    await call('POST', '/v1/pay/resume', { token: tok, body: {} });
    ok(sent.some(n => n.type === 'canceled' && n.until) && sent.some(n => n.type === 'resumed'), '해지·해지 취소 알림');
    ok(store.getUser('note@example.com').sub.billingKey.startsWith('enc1:'), '알림 시험 계정도 빌링키는 잠김');
    tick(31 * DAY);
    // 실패를 흉내: 모의 대행사 자동결제가 모두 거절
    const origCharge = pg.chargeBilling;
    pg.chargeBilling = async a => { throw Object.assign(new Error('declined'), { code: 'pay_failed' }); };
    await h.renew();
    const f = sent.find(n => n.type === 'pay_failed');
    ok(f && f.fails === 1 && f.retryAt > 0 && f.graceUntil > 0, '자동결제 실패 알림: 몇 번째·다시 시도할 날·유예 끝');
    for (const d of [1, 2, 3]) { tick(d * DAY + 60000); await h.renew(); }
    ok(sent.some(n => n.type === 'sub_ended' && n.why === 'pay_failed'), '네 번 실패 → 구독 끝 알림');
    pg.chargeBilling = origCharge;
    const st = (await call('GET', '/v1/pay/status', { token: await login('note@example.com') })).j;
    ok(Array.isArray(st.notices) && st.notices[0].type === 'sub_ended' && st.notices.length <= 10, '결제 창 상태에 최근 알림(새것 먼저, 10개까지)');
    ok(store.payLogOf('note@example.com').filter(r => r.kind === 'notice').every(r => !JSON.stringify(r).includes('billing')), '알림 줄에는 빌링키가 없음');
    // 틀(제목·본문): 한국어 원본 + 영어 번역, 보내는 이름 나도컷, 영수증 줄
    const k = notice.render({ type: 'paid', product: 'plan:basic', amount: 9900, receiptUrl: 'https://r.example/1', nextAt: Date.UTC(2027, 1, 14) }, 'ko');
    const e = notice.render({ type: 'paid', product: 'plan:basic', amount: 9900, receiptUrl: 'https://r.example/1', nextAt: Date.UTC(2027, 1, 14) }, 'en');
    ok(k.from === '나도컷' && k.subject === '[나도컷] 결제 완료: 기본' && k.text.includes('9,900원') && k.text.includes('영수증: https://r.example/1') && k.text.includes('다음 자동결제'), '알림 틀(한국어): 제목·금액·다음 결제일·영수증');
    ok(e.from === 'NadoCut' && e.subject === '[NadoCut] Payment complete: Basic' && e.text.includes('Receipt: https://r.example/1'), '알림 틀(영어 번역)');
    ok(notice.TYPES.every(t => notice.render({ type: t, product: 'plan:basic', amount: 1, until: 1, retryAt: 1, fails: 1, why: 'canceled', credits: 1, points: 10 }).subject.startsWith('[나도컷]')), '알림 종류마다 한국어 제목');
    ok(!notice.render({ type: 'paid', product: 'plan:basic', receiptUrl: 'javascript:alert(1)' }).text.includes('javascript'), 'https 가 아닌 영수증 주소는 넣지 않음');
    // '관리:' 줄은 웹 결제 페이지(포인트는 나도컷 포인트 화면)
    ok(k.text.split('\n').pop() === '관리: https://nadotool.com/pay.html' && e.text.split('\n').pop() === 'Manage: https://nadotool.com/pay.html?lang=en', '관리 줄 = 웹 결제 페이지 주소(영어판은 ?lang=en)');
    ok(notice.TYPES.filter(t => t !== 'points_paid').every(t => notice.render({ type: t, product: 'plan:basic' }).text.endsWith('관리: https://nadotool.com/pay.html')), '모든 결제 알림의 관리 줄이 pay.html');
    ok(notice.render({ type: 'points_paid', product: 'points:1000', amount: 1000 }).text.endsWith('관리: https://nadocut.com/points.html'), '포인트 알림의 관리 줄은 나도컷 포인트 화면');
  }

  /* 5. 나도컷 독자 포인트 충전: 권한 points, 포트원 결제 → kr_pg 묶음(수수료 어림값), 환불 */
  {
    const { call, login, buyOnce, store, sent, pg } = await setup();
    const rt = await login('reader@example.com', ['points']);
    ok((await call('GET', '/v1/pay/status', { token: rt })).status === 403 && (await call('POST', '/v1/ai/text', { token: rt, body: { requestId: 'x', input: 'a' } })).status === 403, '독자 기기(points 권한)는 나도 AI·요금제 결제 주소를 못 씀');
    let st = (await call('GET', '/v1/points/status', { token: rt })).j;
    ok(st.test && st.balance.general === 0 && st.products.map(p => p.id).join() === 'points:p10,points:p30,points:p50,points:p100' && st.products[3].krw === 10000, '포인트 상태: 시험 모드, 잔액 0, 충전 묶음 4개(100P = 10,000원)');
    ok((await call('POST', '/v1/points/checkout', { token: rt, body: { product: 'plan:basic' } })).status === 400, '포인트 주소로 요금제는 못 삼');
    const c = await call('POST', '/v1/points/checkout', { token: rt, body: { product: 'points:p100', amount: 1 } });
    ok(c.j.amount === 10000 && c.j.orderName === '나도컷 포인트 100P' && !c.j.recurring && c.j.client.paymentId === c.j.orderId, '충전 주문: 금액은 서버 값 10,000원(화면이 보낸 1원 무시), 한 번 결제');
    ok((await call('POST', '/v1/points/confirm', { token: rt, body: { orderId: c.j.orderId } })).status === 409, '결제창을 마치기 전 확인 → 아직');
    pg.pay(c.j.orderId, 10000);
    st = (await call('POST', '/v1/points/confirm', { token: rt, body: { orderId: c.j.orderId } })).j;
    const lot = store.pointRows('reader@example.com').find(r => r.kind === 'charge');
    ok(st.balance.general === 100 && lot.source === 'kr_pg' && lot.krw === 10000 && lot.fee === 340 && lot.ref === c.j.orderId, '충전 → 일반 지갑 100P, 국내 PG(kr_pg) 묶음, 수수료 어림 340원(3.4%)');
    await call('POST', '/v1/points/confirm', { token: rt, body: { orderId: c.j.orderId } });
    ok(store.pointRows('reader@example.com').filter(r => r.kind === 'charge').length === 1, '확인을 또 눌러도 한 번만 충전');
    ok(st.history.length === 1 && /^https:\/\//.test(st.history[0].receiptUrl) && st.history[0].refundable && st.notices[0].type === 'points_paid', '충전 기록: 영수증 링크·환불 가능, 충전 알림');
    ok(sent.some(n => n.type === 'points_paid' && n.points === 100), '충전 알림 틀로 넘어감');
    const r = await call('POST', '/v1/points/refund', { token: rt, body: { orderId: c.j.orderId } });
    ok(r.status === 200 && r.j.refund === 10000 && r.j.balance.general === 0 && pg.payment(c.j.orderId).status === 'cancelled', '안 쓴 충전은 7일 안 전액 환불 (대행사 취소)');
    // 일부라도 쓴 충전은 환불 안 됨
    const b = await buyOnce(rt, 'points:p10', '/v1/points');
    const pts = require('../server/points').createPoints({ store });
    pts.spend({ email: 'reader@example.com' }, { work: 'w', episode: 1, points: 1, author: 'a' });
    const r2 = await call('POST', '/v1/points/refund', { token: rt, body: { orderId: b.c.j.orderId } });
    ok(r2.status === 409 && r2.j.error === 'points_used', '쓴 포인트가 있는 충전은 환불 안 됨 (가운데 창 안내 문구)');
    // 나도보드 결제 창 상태에는 포인트 상품·기록이 섞이지 않음
    const at = await login('reader2@example.com');
    const ps = (await call('GET', '/v1/pay/status', { token: at })).j;
    ok(!ps.products.some(p => /^points:/.test(p.id)) && ps.sdk === pricing.PAY.sdk, '나도 AI 결제 상태에는 포인트 상품 없음, SDK 버전 알려 줌');
  }

  /* 6. 포트원 브라우저 SDK 버전 고정: 나도보드·나도컷 충전 창이 같은 버전을 씀 */
  {
    const v = pricing.PAY.sdk;
    ok(/^@portone\/browser-sdk@\d+\.\d+\.\d+$/.test(v), 'SDK 버전은 정확한 번호로 고정 (' + v + ')');
    const nb = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8'), pt = fs.readFileSync(path.join(ROOT, 'nadocut', 'points.html'), 'utf8');
    ok(nb.includes(`https://cdn.jsdelivr.net/npm/${v}/dist/v2.js`) && pt.includes(`https://cdn.jsdelivr.net/npm/${v}/dist/v2.js`), '나도보드·나도컷 충전 창이 같은 고정 버전 SDK를 씀');
    ok(!/cdn\.portone\.io\/v2\/browser-sdk\.js/.test(nb), '나도보드는 버전 없는 주소를 직접 부르지 않음');
  }
})();
