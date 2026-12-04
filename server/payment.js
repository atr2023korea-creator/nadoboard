// 나도 AI 결제: 구독(정기결제)·추가 크레딧·업그레이드·해지·환불. 설계는 server/PAYMENT.md.
// - 결제 대행사(PG)는 바꿔 끼우는 어댑터(payments/*.js): 시험 = mock, 실제 = portone(국내 토스페이먼츠 등).
// - 카드 번호는 받지 않는다. 화면은 대행사 결제창을 띄우고, 서버는 대행사에 직접 다시 물어 확인한다.
// - 금액은 서버 값만 믿는다(요금표 = prices(): pricing.js 기본값 위에 관리자가 고친 값, server/price-book.js). 같은 결제는 한 번만 반영한다(주문 상태 + 웹훅 ID).
// - 돈 기록(payLog)은 크레딧 장부처럼 더하기만 한다.
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');
const { createPoints } = require('./points');
const { expireRows, packLots } = require('./credit-lots');
const { plainSealer } = require('./payments/seal');

const DAY = 86400000;

// 팔 수 있는 상품 (값은 요금표 P에서만, 기본 pricing.js). plan:<요금제> = 매달 자동결제, pack:<묶음> = 한 번 결제
function products(P = pricing) {
  const out = {};
  for (const [k, p] of Object.entries(P.PLANS)) if (p.sale !== false && p.krw > 0) out['plan:' + k] = { kind: 'plan', plan: k, krw: p.krw, recurring: true };
  for (const [k, p] of Object.entries(P.PACKS)) out['pack:' + k] = { kind: 'pack', pack: k, krw: p.krw, credits: p.credits, recurring: false };
  const s = pricing.PAY.passSale; // 기간 이용권 판매 (대표 결정 전에는 null = 팔지 않음)
  if (s) out['pass:days'] = { kind: 'pass', days: s.days, credits: s.credits, krw: s.krw, recurring: false };
  // 나도컷 독자 포인트 충전 (국내 = 포트원 + 토스페이먼츠 → 출처 kr_pg). 나도 AI 요금제가 없어도 산다
  for (const [k, p] of Object.entries(pricing.POINTS.packs || {})) out['points:' + k] = { kind: 'points', pack: k, krw: p.krw, points: p.points, recurring: false };
  return out;
}

// 한 기간에 주는 크레딧 (환불 때 '쓴 크레딧 값' 계산용). 헤비 업로더는 30일 동안 받을 한도 합
function periodCredits(plan, P = pricing) {
  const p = P.PLANS[plan] || {};
  if (p.allowance) return p.allowance * (p.period === 'week' ? pricing.PAY.periodDays / 7 : pricing.PAY.periodDays);
  return p.monthlyCredits || 0;
}

// sealer: 빌링키 잠금(payments/seal.js). notify: 알림을 밖으로 보낼 곳(메일 등, 지금은 없음 — 알림 줄은 payLog에 남는다)
// prices: 관리자가 고친 요금표(price-book.js get). 부를 때마다 저장소를 읽으므로 담아 두지 않고 그때그때 부른다
// testers: 시험 채널(실결제 심사 전)인데 실제 서버일 때만 넘긴다 = 결제해 볼 수 있는 관리자 이메일 Set. 그 밖의 사람에게는 결제를 닫는다(공짜 크레딧 막기, 2026-12-03 대표님)
function createPayments({ store, now, fail, audit, alert = () => { }, provider, sealer = plainSealer, notify = () => { }, prices = () => pricing, testers = null }) {
  // 구글 계정은 u.email이 'g:<sub>'(계정 키)이고 실제 이메일은 u.shownEmail(구글이 확인한 이메일) → 둘 다 본다
  const closedFor = u => !!testers && ![u && u.email, u && u.shownEmail].some(e => e && testers.has(String(e).toLowerCase()));
  const PAY = pricing.PAY, PERIOD = PAY.periodDays * DAY;
  const prods = () => products(prices()), PLANS = () => prices().PLANS;
  const log = row => store.addPayLog({ at: now(), ...row });
  const points = createPoints({ store, now });
  // 알림: 돈 기록에 한 줄(결제 창 '최근 알림') + 밖으로 보낼 곳. 보내다 실패해도 결제는 그대로
  const note = (email, type, data = {}) => { const row = { email, kind: 'notice', type, ...data }; log(row); try { notify({ at: now(), ...row }); } catch { } };
  // 잠긴 빌링키 풀기. 풀리지 않으면(다른 계정 칸으로 옮겨짐·키가 바뀜) 빈 값 → 결제 실패로 처리되고 운영자 알림
  const keyOf = u => { try { return sealer.open(u.email, u.sub?.billingKey || ''); } catch { alert({ at: now(), email: u.email, task: 'payment', reason: 'billing_key_unreadable' }); return ''; } };
  const newId = () => 'nado_' + crypto.randomUUID().replace(/-/g, '');
  const paidPlan = u => u.plan !== 'free' && u.plan !== 'pass' && (PLANS()[u.plan]?.krw || 0) > 0 && u.periodEnd > now();

  // 업그레이드·다운그레이드 견적: 남은 기간 값만큼 빼 준다(일할). 낮은 요금제로는 다음 결제일부터
  function quote(u, code) {
    const prod = prods()[code];
    if (!prod) fail('bad_request');
    if (prod.kind !== 'plan') {
      if (prod.kind === 'pack' && !paidPlan(u) && !u.pass) fail('no_plan'); // 추가 크레딧은 유료 요금제·이용권이 있을 때만
      return { product: code, mode: 'now', amount: prod.krw, credit: 0 };
    }
    if (u.pass) fail('pass_active');
    const sub = u.sub;
    if (!sub || sub.status === 'ended' || !paidPlan(u)) return { product: code, mode: 'now', amount: prod.krw, credit: 0 };
    if (u.plan === prod.plan) fail('same_plan');
    const cur = PLANS()[u.plan].krw;
    if (prod.krw < cur) return { product: code, mode: 'next', amount: prod.krw, credit: 0, at: u.periodEnd };
    const left = Math.max(0, u.periodEnd - now()) / PERIOD;
    const credit = Math.floor((sub.amount || cur) * Math.min(1, left) / 10) * 10; // 10원 아래 버림
    const amount = Math.max(0, prod.krw - credit);
    return { product: code, mode: 'now', amount: amount && amount < PAY.minKrw ? PAY.minKrw : amount, credit };
  }

  // 결제 시작: 주문(금액은 서버 값)을 만들고 대행사 결제창에 넘길 값을 준다
  function checkout(u, code) {
    if (closedFor(u)) fail('pay_closed');
    const q = quote(u, code), prod = prods()[code];
    if (q.mode === 'next') { // 다운그레이드: 돈을 받지 않고 다음 결제일에 바꾼다
      store.upsertUser(u.email, { sub: { ...u.sub, nextProduct: code } });
      audit(u.email, { kind: 'pay_downgrade', product: code });
      return { mode: 'next', product: code, at: q.at };
    }
    const order = { id: newId(), email: u.email, product: code, amount: q.amount, credit: q.credit, kind: u.sub && paidPlan(u) && prod.kind === 'plan' ? 'upgrade' : prod.kind === 'plan' ? 'first' : prod.kind, status: 'ready', createdAt: now(),
      ...(prod.kind === 'plan' ? { base: planBase(u) } : {}) }; // 요금제 주문: 견적 때의 지금 요금제 (확인 때 바뀌었으면 stale_order)
    store.putOrder(order.id, order);
    log({ email: u.email, kind: 'order', order: order.id, product: code, amount: order.amount });
    const reuseKey = prod.recurring && !!u.sub?.billingKey && u.sub.status !== 'ended'; // 이미 등록된 카드로 바로 결제(업그레이드)
    return { mode: 'now', orderId: order.id, product: code, amount: order.amount, credit: order.credit, orderName: orderName(code), recurring: !!prod.recurring, reuseKey,
      client: provider.clientConfig({ order, recurring: !!prod.recurring, customerId: u.email }) };
  }
  const orderName = code => /^points:/.test(code) ? '나도컷 포인트 ' + (prods()[code]?.points || '') + 'P' : '나도 AI ' + code.replace(/^(plan|pack|pass):/, '');

  // 화면이 결제창을 마치고 부른다. 자동결제는 받은 빌링키(또는 저장된 것)로 서버가 직접 결제한다.
  // 일회 결제는 대행사에 다시 물어 확인만 한다 (화면이 '결제됨'이라고 해도 믿지 않는다)
  // 같은 주문을 동시에 두 번 처리하지 않는다 (두 번 누름·여러 탭). 한 서버(Durable Object) 안에서만 의미가 있다
  const busy = new Set();
  const once = async (id, fn) => { if (busy.has(id)) fail('pay_pending'); busy.add(id); try { return await fn(); } finally { busy.delete(id); } };
  const confirm = (u, b = {}) => once('c:' + String(b.orderId || ''), () => confirmNow(u, b));
  async function confirmNow(u, { orderId, billingKey }) {
    const order = store.getOrder(String(orderId || ''));
    if (!order || order.email !== u.email) fail('not_found');
    if (order.status === 'paid') return done(order);
    if (order.status !== 'ready') fail('pay_failed');
    const prod = prods()[order.product];
    if (prod.recurring) {
      const key = typeof billingKey === 'string' && billingKey ? billingKey : keyOf(u);
      if (!key) fail('bad_request');
      if (staleOrder(u, order)) { // 결제창을 연 사이 다른 창·기기에서 요금제가 바뀜 → 예전 견적으로 결제하지 않는다 (2026-12-04 탭 두 개 이중 과금)
        store.putOrder(order.id, { ...order, status: 'stale' });
        log({ email: u.email, kind: 'fail', order: order.id, reason: 'stale_order' });
        const saved = keyOf(u);
        if (key !== saved && provider.deleteBillingKey) provider.deleteBillingKey(key).catch(() => { }); // 이번 창에서 새로 등록한 카드는 쓰지 않으니 지운다
        fail('stale_order');
      }
      if (order.amount > 0) {
        try { await provider.chargeBilling({ paymentId: order.id, billingKey: key, amount: order.amount, orderName: orderName(order.product), customerId: u.email }); }
        catch (e) { store.putOrder(order.id, { ...order, status: 'failed' }); log({ email: u.email, kind: 'fail', order: order.id, reason: e.code || 'pay_failed' }); fail('pay_failed'); }
      }
      store.upsertUser(u.email, { sub: { ...(store.getUser(u.email).sub || {}), billingKey: sealer.seal(u.email, key) } }); // 잠가서 저장
    }
    return apply(order.id);
  }

  // 요금제 주문이 오래됐나: 견적 때의 요금제(base)와 지금이 다르거나, 지금 다시 견적하면 같은 요금제·다음 결제일 예약이거나 금액이 크게 다를 때
  // (base가 없는 예전 주문은 금액만 본다. 남은 날 값은 시간이 지나며 조금씩 줄어드므로 500원까지는 같은 견적으로 본다 — 화면 방어와 같은 값)
  const STALE_KRW = 500;
  function planBase(u) { return paidPlan(u) ? u.plan + ':' + (u.sub?.lastOrder || '') : 'none'; }
  function staleOrder(u, order) {
    if (order.kind !== 'first' && order.kind !== 'upgrade') return false;
    if (order.base !== undefined && order.base !== planBase(u)) return true;
    let q;
    try { q = quote(u, order.product); } catch { return true; } // same_plan·pass_active 등
    return q.mode !== 'now' || Math.abs(q.amount - order.amount) > STALE_KRW;
  }

  // 결제 반영 (확인·웹훅·갱신이 모두 여기로). 대행사에서 다시 읽어 상태·금액·통화를 맞춰 본다
  async function apply(orderId) {
    let order = store.getOrder(orderId);
    if (!order) return null;
    if (order.status === 'paid') return done(order); // 같은 결제는 한 번만
    let pay = { id: order.id, status: 'paid', amount: 0, currency: 'KRW' }; // 0원(남은 값으로 다 덮은 업그레이드)은 대행사를 거치지 않는다
    if (order.amount > 0) pay = await provider.getPayment(order.id);
    // 기다리는 사이 다른 요청(화면 확인·웹훅)이 먼저 반영했을 수 있다 → 다시 읽어 한 번만 지급 (2026-12-03 시험 결제에서 추가 크레딧 이중 지급)
    { const cur = store.getOrder(orderId); if (cur && cur.status === 'paid') return done(cur); if (cur && cur.status !== order.status) fail(cur.status === 'review' ? 'pay_mismatch' : 'pay_failed'); }
    if (pay.status !== 'paid') { if (pay.status === 'failed') store.putOrder(order.id, { ...order, status: 'failed' }); fail('pay_pending'); }
    // 실결제 서버(PORTONE_LIVE=1)인데 시험 채널에서 결제된 것 = 돈이 안 들어온 결제 → 반영하지 않고 운영자 알림 (실채널 전환 때 채널 키를 덜 바꾼 경우)
    if (!provider.test && pay.channelType === 'TEST') {
      store.putOrder(order.id, { ...order, status: 'review' });
      log({ email: order.email, kind: 'mismatch', order: order.id, reason: 'test_channel' });
      alert({ at: now(), email: order.email, task: 'payment', reason: 'test_channel_on_live', order: order.id });
      fail('pay_mismatch');
    }
    if (pay.amount !== order.amount || pay.currency !== 'KRW') {
      store.putOrder(order.id, { ...order, status: 'review' });
      log({ email: order.email, kind: 'mismatch', order: order.id, amount: pay.amount, expected: order.amount });
      alert({ at: now(), email: order.email, task: 'payment', reason: 'amount_mismatch', order: order.id, amount: pay.amount, expected: order.amount });
      fail('pay_mismatch');
    }
    order = { ...order, status: 'paid', paidAt: now(), method: pay.method || '', receiptUrl: pay.receiptUrl || '' };
    const prod = prods()[order.product], u = store.getUser(order.email);
    let granted = 0;
    if (prod.kind === 'plan') {
      const p = PLANS()[prod.plan];
      const keep = order.kind === 'renew' && u.sub?.nextAt ? u.sub.nextAt : now(); // 갱신은 원래 결제일(기간 끝)부터 이어서 (유예 중에 쓴 날도 그 기간에 셈)
      const periodEnd = keep + PERIOD;
      granted = p.monthlyCredits || 0;
      if (granted) store.addLedger({ at: now(), email: u.email, kind: 'grant', amount: granted, task: prod.plan, ref: order.id });
      const amount = order.kind === 'renew' ? order.amount : prod.krw; // 구독자가 약속한 값: 갱신은 실제로 낸 값(올린 값에 동의 안 했으면 예전 값)
      const sub = { ...(u.sub || {}), product: order.product, status: 'active', amount, nextAt: periodEnd, fails: 0, retryAt: 0, cancelAt: 0, nextProduct: '', lastOrder: order.id };
      if (amount >= (sub.priceUp?.krw || 0)) { delete sub.priceUp; } // 올린 값으로 결제됐으면(또는 새로 가입) 안내 끝
      store.upsertUser(u.email, { plan: prod.plan, periodEnd, subStart: order.kind === 'renew' && u.subStart ? u.subStart : now(), sub });
    } else if (prod.kind === 'pack') {
      granted = prod.credits;
      order.until = now() + PAY.packDays * DAY; // 묶음마다 1년 (기한이 지나면 안 쓴 것만 거둠: sweep)
      store.addLedger({ at: now(), email: u.email, kind: 'pack', amount: granted, task: prod.pack, ref: order.id, until: order.until });
      if (!u.packUntil || u.packUntil > order.until) store.upsertUser(u.email, { packUntil: order.until });
    } else if (prod.kind === 'pass') {
      granted = prod.credits; // 산 기간권: 요금제는 이용권, 크레딧은 이 묶음 (끝나면 passes.js처럼 거둔다 → 3단계)
      store.addLedger({ at: now(), email: u.email, kind: 'pack', amount: granted, task: 'pass_days', ref: order.id, until: now() + prod.days * DAY });
    } else if (prod.kind === 'points') {
      // 독자 포인트: 묶음 하나 = 이 결제. 수수료는 정산 자료가 오기 전 어림값(pricing POINTS.sources.kr_pg.feeRate)
      const S = pricing.POINTS.sources.kr_pg;
      order.lot = points.charge(order.email, { source: 'kr_pg', points: prod.points, krw: order.amount, fee: Math.round(order.amount * (S.feeRate || 0)), ref: order.id });
      granted = prod.points;
    }
    order.granted = granted;
    store.putOrder(order.id, order);
    log({ email: order.email, kind: 'paid', order: order.id, product: order.product, amount: order.amount, granted });
    audit(order.email, { kind: 'pay', product: order.product, amount: order.amount });
    if (prod.kind === 'points') note(order.email, 'points_paid', { product: order.product, amount: order.amount, points: granted, order: order.id, receiptUrl: order.receiptUrl });
    else note(order.email, 'paid', { product: order.product, amount: order.amount, order: order.id, receiptUrl: order.receiptUrl, granted, credits: prod.credits || 0, until: order.until || 0,
      nextAt: prod.kind === 'plan' ? store.getUser(order.email).sub?.nextAt || 0 : 0, renew: order.kind === 'renew' });
    return done(order);
  }
  const done = o => ({ ok: true, orderId: o.id, product: o.product, amount: o.amount, receiptUrl: o.receiptUrl || '' });

  // 웹훅: 서명 확인 → 대행사에서 결제를 다시 읽어 반영. 같은 웹훅 ID는 한 번만
  async function webhook(raw, headers) {
    let ev;
    try { ev = provider.verifyWebhook(raw, headers); } catch { fail('bad_sig'); }
    if (ev.id) { if (store.getRequest('wh:' + ev.id)) return { ok: true, dup: true }; }
    let out = { ok: true, ignored: true };
    if (ev.paymentId && store.getOrder(ev.paymentId)) {
      try { out = await apply(ev.paymentId); }
      catch (e) { if (e.code !== 'pay_pending') throw e; out = { ok: true, pending: true }; } // 아직 결제 전 알림(준비·발급)은 넘긴다
    }
    if (ev.id) store.setRequest('wh:' + ev.id, { at: now() });
    return out;
  }

  // 정기결제 갱신 (하루 몇 번 예약 실행). 실패하면 1·2·3일 뒤 다시, 첫 실패부터 유예 기간만큼 계속 쓸 수 있다
  async function renew() {
    const res = { charged: 0, failed: 0, ended: 0 };
    for (const u0 of store.users()) { const r = await renewOne(u0); if (r) res[r]++; }
    return res;
  }
  // 한 사람 갱신 → 'charged' | 'failed' | 'ended' | '' (할 일 없음). 카드를 바꾼 뒤 밀린 결제를 바로 다시 할 때도 쓴다
  async function renewOne(u0) {
    const u = sweepDue(u0); // 추가 크레딧 기한도 여기서 정리 (화면을 안 여는 사람)
    const s = u.sub;
    if (!s || s.status !== 'active' && s.status !== 'past_due') return '';
    if (s.cancelAt) { if (now() >= s.cancelAt) { end(u, 'canceled'); return 'ended'; } return ''; }
    const due = s.status === 'past_due' ? s.retryAt : s.nextAt;
    priceNotice(u, s);
    if (!due || now() < due) return '';
    const code = s.nextProduct && prods()[s.nextProduct] ? s.nextProduct : s.product, prod = prods()[code];
    if (!prod) { end(u, 'not_for_sale'); return 'ended'; } // 판매 중지된 요금제는 갱신하지 않는다(이미 가입한 사람은 기간 끝까지)
    const order = { id: newId(), email: u.email, product: code, amount: renewAmount(store.getUser(u.email).sub, code, prod, s.nextAt || due), credit: 0, kind: 'renew', status: 'ready', createdAt: now() };
    store.putOrder(order.id, order);
    try {
      await provider.chargeBilling({ paymentId: order.id, billingKey: keyOf(u), amount: order.amount, orderName: orderName(code), customerId: u.email });
      await apply(order.id); return 'charged';
    } catch (e) {
      store.putOrder(order.id, { ...order, status: 'failed' });
      const fails = (s.fails || 0) + 1;
      log({ email: u.email, kind: 'fail', order: order.id, reason: e.code || 'pay_failed', fails });
      if (fails > PAY.retryDays.length) { end(store.getUser(u.email), 'pay_failed'); return 'ended'; }
      const grace = s.fails ? {} : { periodEnd: Math.max(u.periodEnd, now() + PAY.graceDays * DAY) }; // 유예: 새 크레딧은 주지 않고 쓰던 것만
      store.upsertUser(u.email, { ...grace, sub: { ...s, status: 'past_due', fails, retryAt: now() + PAY.retryDays[fails - 1] * DAY } });
      audit(u.email, { kind: 'pay_fail', fails });
      note(u.email, 'pay_failed', { product: code, amount: order.amount, order: order.id, fails, retryAt: now() + PAY.retryDays[fails - 1] * DAY, graceUntil: store.getUser(u.email).periodEnd });
      return 'failed';
    }
  }

  // 카드 바꾸기 (자동결제 카드 다시 등록). 카드 번호는 받지 않는다:
  // ① cardStart: 카드 등록창(빌링키 발급)에 넘길 값과 발급 번호(issueId)를 준다 — 돈은 나가지 않음
  // ② cardChange: 화면이 받은 새 빌링키를 대행사에 다시 물어(발급됨·이 계정·실서버면 실채널) 확인하고 잠가 저장, 예전 키는 지운다.
  //    결제가 밀린(past_due) 사람이면 새 카드로 밀린 결제를 바로 한 번 다시 한다 (안 되면 예전처럼 다음 재시도일)
  const CARD_MS = 3600000; // 발급 번호는 1시간 안에 한 번만
  function cardStart(u) {
    if (closedFor(u)) fail('pay_closed');
    if (!u.sub || u.sub.status === 'ended' || !u.sub.billingKey) fail('not_found');
    if (!provider.getBillingKey) fail('not_ready');
    const issueId = 'nado_card_' + crypto.randomUUID().replace(/-/g, '');
    store.setRequest('card:' + issueId, { email: u.email, at: now() });
    return { issueId, client: provider.clientConfig({ order: { id: issueId, amount: 0 }, recurring: true, customerId: u.email }) };
  }
  const cardChange = (u, b = {}) => once('k:' + u.email, () => cardChangeNow(u, b));
  async function cardChangeNow(u, { issueId, billingKey } = {}) {
    if (closedFor(u)) fail('pay_closed');
    const id = String(issueId || ''), req = id && store.getRequest('card:' + id);
    if (!req || req.email !== u.email || req.used || now() - req.at > CARD_MS) fail('not_found');
    const key = typeof billingKey === 'string' ? billingKey.trim() : '';
    if (!key || key.length > 300 || key === 'NEEDS_CONFIRMATION') fail('bad_request');
    if (!u.sub || u.sub.status === 'ended') fail('not_found');
    let info = null;
    try { info = await provider.getBillingKey(key); } catch { }
    if (!info || info.status !== 'ISSUED' || (info.customerId && info.customerId !== u.email)) fail('card_bad');
    if (!provider.test && info.channelType === 'TEST') { alert({ at: now(), email: u.email, task: 'payment', reason: 'test_channel_on_live', order: id }); fail('card_bad'); }
    store.setRequest('card:' + id, { ...req, used: now() });
    const old = keyOf(u), s0 = store.getUser(u.email).sub;
    store.upsertUser(u.email, { sub: { ...s0, billingKey: sealer.seal(u.email, key), cardAt: now() } });
    if (old && old !== key && provider.deleteBillingKey) provider.deleteBillingKey(old).catch(() => { });
    log({ email: u.email, kind: 'card', order: id });
    audit(u.email, { kind: 'pay_card' });
    note(u.email, 'card_changed', { product: s0.product });
    let charged = null; // null = 밀린 결제 없음, true/false = 새 카드로 바로 다시 한 결과
    if (s0.status === 'past_due') {
      store.upsertUser(u.email, { sub: { ...store.getUser(u.email).sub, retryAt: now() } });
      charged = await renewOne(store.getUser(u.email)) === 'charged';
    }
    return { ok: true, charged };
  }
  // 요금이 바뀐 뒤 구독자 규칙 (총괄3 제안, 대표님 확인 전 기본값, PAYMENT.md 12장):
  // 다음 결제일부터 새 값. 내린 값은 바로 그 결제부터. 올린 값은 30일 전 안내 + 동의가 있어야 올린 값으로 결제, 없으면 예전 값(sub.amount) 유지.
  // 다음 결제일에 다른 요금제로 바꾸기로 한 사람(nextProduct)은 그 요금제의 지금 값(스스로 고른 것)
  const NOTICE_DAYS = 30;
  function renewAmount(s, code, prod, dueAt) {
    if (code !== s.product || !s.amount) return prod.krw;
    if (prod.krw <= s.amount) return prod.krw;
    const up = s.priceUp;
    return up && up.krw === prod.krw && up.ok && dueAt - up.at >= NOTICE_DAYS * DAY ? prod.krw : s.amount;
  }
  // 올린 값 안내: 처음 알게 된 날을 적고(30일 셈의 시작), 알림을 한 번 남긴다. 값을 다시 내리면 안내를 지운다
  function priceNotice(u, s) {
    const prod = prods()[s.product];
    if (!prod || !s.amount || s.cancelAt) return;
    if (prod.krw > s.amount) {
      if (s.priceUp?.krw === prod.krw) return;
      const priceUp = { krw: prod.krw, from: s.amount, at: now(), ok: false };
      store.upsertUser(u.email, { sub: { ...s, priceUp } });
      note(u.email, 'price_up', { product: s.product, amount: prod.krw, from: s.amount, until: earliestUp(s, priceUp) });
    } else if (s.priceUp) { const { priceUp, ...rest } = s; store.upsertUser(u.email, { sub: rest }); }
  }
  // 올린 값이 처음 적용될 수 있는 결제일: 안내한 날부터 30일이 지난 뒤 첫 결제일
  function earliestUp(s, up) { let at = s.nextAt || now(); while (at - up.at < NOTICE_DAYS * DAY) at += PERIOD; return at; }
  // 올린 값 동의 (결제 화면 [새 값에 동의]). 동의하지 않으면 예전 값으로 계속, 해지는 언제든
  function priceOk(u) {
    const s = u.sub;
    if (!s || s.status === 'ended' || !s.priceUp) fail('not_found');
    store.upsertUser(u.email, { sub: { ...s, priceUp: { ...s.priceUp, ok: true, okAt: now() } } });
    audit(u.email, { kind: 'price_ok', amount: s.priceUp.krw });
    log({ email: u.email, kind: 'price_ok', amount: s.priceUp.krw, from: s.priceUp.from });
  }

  // 구독 끝: 요금제는 기간 끝(periodEnd)까지 그대로 두고 더 갱신하지 않는다
  function end(u, why) {
    store.upsertUser(u.email, { sub: { ...u.sub, status: 'ended', endedAt: now(), why } });
    if (u.sub?.billingKey && provider.deleteBillingKey) provider.deleteBillingKey(keyOf(u)).catch(() => { });
    audit(u.email, { kind: 'sub_end', why });
    note(u.email, 'sub_ended', { product: u.sub?.product || '', why });
  }

  // 해지: 이번 기간 끝까지 쓰고 다음 결제를 하지 않는다. 기간이 끝나기 전에는 되돌릴 수 있다
  function cancel(u) {
    if (!u.sub || u.sub.status === 'ended') fail('not_found');
    store.upsertUser(u.email, { sub: { ...u.sub, cancelAt: u.periodEnd } });
    log({ email: u.email, kind: 'cancel', at2: u.periodEnd });
    audit(u.email, { kind: 'sub_cancel' });
    note(u.email, 'canceled', { product: u.sub.product, until: u.periodEnd });
  }
  function resume(u) {
    if (!u.sub || u.sub.status === 'ended' || !u.sub.cancelAt || now() >= u.sub.cancelAt) fail('not_found');
    store.upsertUser(u.email, { sub: { ...u.sub, cancelAt: 0 } });
    audit(u.email, { kind: 'sub_resume' });
    note(u.email, 'resumed', { product: u.sub.product });
  }

  // 환불 (청약철회): 결제하고 7일 안. 쓴 크레딧 값만큼 빼고 돌려준다. 7일이 지나면 해지만(이번 기간은 끝까지 씀)
  const refund = (u, orderId) => once('r:' + String(orderId || ''), () => refundNow(u, orderId));
  // 환불할 수 있는 주문인지 (환불·미리보기 공통)
  function refundable(u, orderId) {
    const order = store.getOrder(String(orderId || ''));
    if (!order || order.email !== u.email) fail('not_found');
    if (order.status !== 'paid') fail('pay_failed');
    if (now() - order.paidAt > PAY.refundDays * DAY) fail('refund_late');
    if (newerPlan(order)) fail('refund_order');
    return order;
  }
  // 환불 금액 미리보기 (화면 확인 창에 금액을 넣는다). 아무것도 바꾸지 않는다
  function refundQuote(u, orderId) {
    const order = refundable(u, orderId), prod = prods()[order.product];
    if (prod.kind === 'points') return { orderId: order.id, product: order.product, amount: order.amount, refund: order.amount, used: 0, nothing: false, endsPlan: false };
    const { back, used } = refundCalc(u, order, prod);
    return { orderId: order.id, product: order.product, amount: order.amount, refund: back, used, nothing: back <= 0, endsPlan: prod.kind === 'plan' };
  }
  // 돌려줄 돈(back)·이 결제 뒤 쓴 크레딧(used)·거둘 크레딧(revoke)
  function refundCalc(u, order, prod) {
    const bal = store.balance(u.email);
    let used = 0, back = order.amount, revoke = 0;
    if (prod.kind === 'plan') {
      // 결제한 뒤 AI에 쓴 크레딧 (예약·확정·돌려줌을 더한 값)
      used = -store.ledgerOf(u.email, 5000).filter(r => r.at >= order.paidAt && /^(hold|settle|refund)$/.test(r.kind)).reduce((s, r) => s + r.amount, 0);
      const per = periodCredits(prod.plan, prices()) || 1;
      back = Math.max(0, order.amount - Math.ceil(order.amount * Math.max(0, used) / per / 10) * 10);
      revoke = Math.min(bal, Math.max(0, (order.granted || 0) - used) + (PLANS()[prod.plan]?.allowance && u.allow ? Math.min(bal, u.allow.cap) : 0));
    } else if (prod.kind === 'pack') {
      // 추가 크레딧: 그 묶음에서 안 쓴 만큼 (차감 순서상 요금제 크레딧을 먼저 쓰므로 묶음은 가장 늦게 줄어든다)
      const lot = packLots(store.ledgerOf(u.email, 1e9), now()).packs.find(p => p.ref === order.id);
      const unused = Math.min(bal, lot ? lot.left : 0);
      used = (order.granted || 0) - unused;
      back = Math.floor(order.amount * unused / (order.granted || 1) / 10) * 10;
      revoke = unused;
    } else {
      const unused = Math.min(bal, order.granted || 0);
      used = (order.granted || 0) - unused;
      back = Math.floor(order.amount * unused / (order.granted || 1) / 10) * 10;
      revoke = unused;
    }
    return { back, used, revoke };
  }
  async function refundNow(u, orderId) {
    const order = refundable(u, orderId), prod = prods()[order.product];
    if (prod.kind === 'points') return refundPoints(u, order);
    let { back, used, revoke } = refundCalc(u, order, prod);
    // 돌려줄 돈이 0원이면 환불하지 않는다: 요금제는 0원을 돌려받고 바로 무료로 끊기는 셈이라 손해 → [해지하기]로 기간 끝까지 쓰게 한다 (2026-12-04)
    if (back <= 0) fail('refund_nothing');
    // 크레딧은 대행사 취소를 기다리기 전에 거둔다 (기다리는 동안 AI로 써 버리면 못 거둠 — 보안 점검 12-04). 주문은 '환불 중'으로 잠가 같은 환불이 두 번 들지 않게.
    // 취소가 안 되면 거둔 크레딧을 같은 묶음으로 되돌린다 (credit-lots: 같은 주문 번호의 + pay_refund는 그 묶음에 다시 넣음)
    store.putOrder(order.id, { ...order, status: 'refunding' });
    revoke = Math.min(revoke, store.balance(u.email));
    if (revoke > 0) store.addLedger({ at: now(), email: u.email, kind: 'pay_refund', amount: -revoke, task: order.product, ref: order.id });
    try { await provider.cancel({ paymentId: order.id, amount: back, reason: '청약철회' }); }
    catch {
      if (revoke > 0) store.addLedger({ at: now(), email: u.email, kind: 'pay_refund', amount: revoke, task: order.product, ref: order.id, why: 'cancel_failed' });
      store.putOrder(order.id, order);
      fail('pay_failed');
    }
    store.putOrder(order.id, { ...order, status: 'refunded', refundedAt: now(), refund: back });
    log({ email: u.email, kind: 'refund', order: order.id, amount: -back, used });
    if (prod.kind === 'plan') {
      store.upsertUser(u.email, { plan: 'free', periodEnd: 0, allow: null, sub: { ...u.sub, status: 'ended', endedAt: now(), why: 'refund' } });
      if (u.sub?.billingKey && provider.deleteBillingKey) provider.deleteBillingKey(keyOf(u)).catch(() => { });
    }
    audit(u.email, { kind: 'pay_refund', amount: back });
    note(u.email, 'refunded', { product: order.product, amount: back, order: order.id });
    return { ok: true, refund: back, used };
  }
  // 포인트 환불: 7일 안, 그 충전 묶음을 하나도 안 썼을 때만 전액 (points.js refundLot)
  async function refundPoints(u, order) {
    try { points.refundLot(u.email, order.lot); } catch (e) { fail(e.code === 'refund_late' ? 'refund_late' : e.code === 'points_used' ? 'points_used' : 'not_found'); }
    try { await provider.cancel({ paymentId: order.id, amount: order.amount, reason: '청약철회' }); }
    catch { store.addPointRow({ at: now(), email: u.email, kind: 'refund_undo', lot: order.lot, points: order.granted || 0, krw: order.amount }); fail('pay_failed'); } // 대행사 취소가 안 되면 포인트를 되살린다
    store.putOrder(order.id, { ...order, status: 'refunded', refundedAt: now(), refund: order.amount });
    log({ email: u.email, kind: 'refund', order: order.id, amount: -order.amount, used: 0 });
    audit(u.email, { kind: 'pay_refund', amount: order.amount });
    note(u.email, 'refunded', { product: order.product, amount: order.amount, order: order.id });
    return { ok: true, refund: order.amount, used: 0 };
  }

  // 추가 크레딧 기한 정리: 1년이 지난 묶음에서 안 쓴 것을 거둔다 (화면을 열 때·갱신 예약 실행 때)
  // 계정 칸 packUntil = 가장 빠른 묶음 기한 → 요청마다 장부를 다 읽지 않고 그때만 정리한다
  function sweep(u) {
    if (!u) return 0;
    let n = 0;
    for (const r of expireRows(store.ledgerOf(u.email, 1e9), now())) {
      store.addLedger({ at: now(), email: u.email, task: 'pack', ...r });
      note(u.email, 'pack_expired', { credits: -r.amount, ref: r.ref });
      n -= r.amount;
    }
    const next = packLots(store.ledgerOf(u.email, 1e9), now()).packs.filter(p => p.left > 0 && !p.expired && p.until).reduce((m, p) => Math.min(m, p.until), Infinity);
    store.upsertUser(u.email, { packUntil: next === Infinity ? 0 : next });
    return n;
  }
  const sweepDue = u => { if (u && u.packUntil && now() >= u.packUntil) { sweep(u); return store.getUser(u.email); } return u; };
  const packsOf = u => packLots(store.ledgerOf(u.email, 1e9), now()).packs.filter(p => p.left > 0 && !p.expired).map(p => ({ left: p.left, until: p.until }));
  const noticesOf = (u, types) => store.payLogOf(u.email).filter(r => r.kind === 'notice' && types.includes(r.type)).slice(-10).reverse()
    .map(r => ({ type: r.type, at: r.at, product: r.product || '', amount: r.amount || 0, receiptUrl: r.receiptUrl || '', until: r.until || r.retryAt || r.nextAt || 0, credits: r.credits || 0, points: r.points || 0, fails: r.fails || 0, why: r.why || '' }));

  // 화면에 보여 줄 결제 상태
  const AI_NOTES = ['paid', 'card_changed', 'price_up', 'pay_failed', 'canceled', 'resumed', 'sub_ended', 'refunded', 'pack_expired'];
  // 요금제를 올린 뒤 예전 요금제 결제만 환불하면 지금 요금제까지 끊기므로, 요금제 결제는 마지막 것부터 환불한다
  const newerPlan = o => /^plan:/.test(o.product) && store.ordersOf(o.email).some(x => x.id !== o.id && x.status === 'paid' && /^plan:/.test(x.product) && ((x.paidAt || 0) > (o.paidAt || 0) || (x.paidAt === o.paidAt && x.createdAt > o.createdAt)));
  const histRow = (o, t) => {
    const can = o.status === 'paid' && t - o.paidAt <= PAY.refundDays * DAY && !newerPlan(o), prod = can ? prods()[o.product] : null;
    // refundAmount: 지금 환불하면 돌려받을 돈 (0이면 서버가 refund_nothing으로 거절 → 화면은 [해지하기]를 권한다)
    const refundAmount = !prod ? 0 : prod.kind === 'points' ? o.amount : refundCalc(store.getUser(o.email), o, prod).back;
    return { id: o.id, product: o.product, amount: o.amount, status: o.status, at: o.paidAt || o.createdAt, refund: o.refund || 0, receiptUrl: o.receiptUrl || '', refundable: can, ...(prod ? { refundAmount } : {}) };
  };
  // 독자 포인트 상태 (나도컷 충전 창): 지갑 잔액·충전 기록·알림
  function pointsStatus(u) {
    const t = now();
    return {
      provider: provider.name, test: !!provider.test, closed: closedFor(u), sdk: PAY.sdk,
      balance: { general: points.balance(u.email, 'general'), adult: points.balance(u.email, 'adult') },
      products: Object.entries(prods()).filter(([, p]) => p.kind === 'points').map(([id, p]) => ({ id, krw: p.krw, points: p.points })),
      history: store.ordersOf(u.email).filter(o => o.status !== 'ready' && /^points:/.test(o.product)).slice(0, 20).map(o => histRow(o, t)),
      notices: noticesOf(u, ['points_paid', 'refunded']).filter(n => /^points:/.test(n.product)),
    };
  }
  // 다음 결제일에 실제로 나갈 돈 (요금이 바뀌었을 때 위 규칙대로)
  function nextAmount(s) {
    const code = s.nextProduct && prods()[s.nextProduct] ? s.nextProduct : s.product, prod = prods()[code];
    return prod ? renewAmount(s, code, prod, s.nextAt || now()) : s.amount;
  }
  function status(u) {
    const s = u.sub && u.sub.status !== 'ended' ? u.sub : null;
    const t = now();
    return {
      provider: provider.name, test: !!provider.test, closed: closedFor(u),
      sub: s ? { product: s.product, status: s.status, amount: nextAmount(s), priceUp: s.priceUp && !s.cancelAt ? { krw: s.priceUp.krw, from: s.priceUp.from, ok: !!s.priceUp.ok, at: earliestUp(s, s.priceUp) } : null, nextAt: s.cancelAt ? 0 : s.status === 'past_due' ? s.retryAt : s.nextAt, cancelAt: s.cancelAt || 0, nextProduct: s.nextProduct || '', fails: s.fails || 0, card: !!s.billingKey, cardAt: s.cardAt || 0, cardChange: !!s.billingKey && !!provider.getBillingKey } : null,
      products: Object.entries(prods()).filter(([, p]) => p.kind !== 'points').map(([id, p]) => ({ id, kind: p.kind, krw: p.krw, credits: p.credits || 0, recurring: p.recurring })),
      history: store.ordersOf(u.email).filter(o => o.status !== 'ready' && o.status !== 'stale' && !/^points:/.test(o.product)).slice(0, 20).map(o => histRow(o, t)),
      packs: packsOf(u), // 남은 추가 크레딧 묶음과 기한
      notices: noticesOf(u, AI_NOTES).filter(n => !/^points:/.test(n.product)),
      sdk: PAY.sdk,
    };
  }

  return { products: prods, priceBook: true, quote, checkout, confirm, apply, webhook, renew, cancel, resume, priceOk, refund, refundQuote, cardStart, cardChange, status, pointsStatus, sweep, sweepDue, points };
}

module.exports = { createPayments, products, periodCredits };
