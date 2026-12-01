// 나도 AI 결제: 구독(정기결제)·추가 크레딧·업그레이드·해지·환불. 설계는 server/PAYMENT.md.
// - 결제 대행사(PG)는 바꿔 끼우는 어댑터(payments/*.js): 시험 = mock, 실제 = portone(국내 토스페이먼츠 등).
// - 카드 번호는 받지 않는다. 화면은 대행사 결제창을 띄우고, 서버는 대행사에 직접 다시 물어 확인한다.
// - 금액은 서버 값만 믿는다(pricing.js). 같은 결제는 한 번만 반영한다(주문 상태 + 웹훅 ID).
// - 돈 기록(payLog)은 크레딧 장부처럼 더하기만 한다.
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');

const DAY = 86400000;

// 팔 수 있는 상품 (값은 pricing.js에서만). plan:<요금제> = 매달 자동결제, pack:<묶음> = 한 번 결제
function products() {
  const out = {};
  for (const [k, p] of Object.entries(pricing.PLANS)) if (p.sale !== false && p.krw > 0) out['plan:' + k] = { kind: 'plan', plan: k, krw: p.krw, recurring: true };
  for (const [k, p] of Object.entries(pricing.PACKS)) out['pack:' + k] = { kind: 'pack', pack: k, krw: p.krw, credits: p.credits, recurring: false };
  const s = pricing.PAY.passSale; // 기간 이용권 판매 (대표 결정 전에는 null = 팔지 않음)
  if (s) out['pass:days'] = { kind: 'pass', days: s.days, credits: s.credits, krw: s.krw, recurring: false };
  return out;
}

// 한 기간에 주는 크레딧 (환불 때 '쓴 크레딧 값' 계산용). 헤비 업로더는 30일 동안 받을 한도 합
function periodCredits(plan) {
  const p = pricing.PLANS[plan] || {};
  if (p.allowance) return p.allowance * (p.period === 'week' ? pricing.PAY.periodDays / 7 : pricing.PAY.periodDays);
  return p.monthlyCredits || 0;
}

function createPayments({ store, now, fail, audit, alert = () => { }, provider }) {
  const PAY = pricing.PAY, PERIOD = PAY.periodDays * DAY;
  const log = row => store.addPayLog({ at: now(), ...row });
  const newId = () => 'nado_' + crypto.randomUUID().replace(/-/g, '');
  const paidPlan = u => u.plan !== 'free' && u.plan !== 'pass' && (pricing.PLANS[u.plan]?.krw || 0) > 0 && u.periodEnd > now();

  // 업그레이드·다운그레이드 견적: 남은 기간 값만큼 빼 준다(일할). 낮은 요금제로는 다음 결제일부터
  function quote(u, code) {
    const prod = products()[code];
    if (!prod) fail('bad_request');
    if (prod.kind !== 'plan') {
      if (prod.kind === 'pack' && !paidPlan(u) && !u.pass) fail('no_plan'); // 추가 크레딧은 유료 요금제·이용권이 있을 때만
      return { product: code, mode: 'now', amount: prod.krw, credit: 0 };
    }
    if (u.pass) fail('pass_active');
    const sub = u.sub;
    if (!sub || sub.status === 'ended' || !paidPlan(u)) return { product: code, mode: 'now', amount: prod.krw, credit: 0 };
    if (u.plan === prod.plan) fail('same_plan');
    const cur = pricing.PLANS[u.plan].krw;
    if (prod.krw < cur) return { product: code, mode: 'next', amount: prod.krw, credit: 0, at: u.periodEnd };
    const left = Math.max(0, u.periodEnd - now()) / PERIOD;
    const credit = Math.floor((sub.amount || cur) * Math.min(1, left) / 10) * 10; // 10원 아래 버림
    const amount = Math.max(0, prod.krw - credit);
    return { product: code, mode: 'now', amount: amount && amount < PAY.minKrw ? PAY.minKrw : amount, credit };
  }

  // 결제 시작: 주문(금액은 서버 값)을 만들고 대행사 결제창에 넘길 값을 준다
  function checkout(u, code) {
    const q = quote(u, code), prod = products()[code];
    if (q.mode === 'next') { // 다운그레이드: 돈을 받지 않고 다음 결제일에 바꾼다
      store.upsertUser(u.email, { sub: { ...u.sub, nextProduct: code } });
      audit(u.email, { kind: 'pay_downgrade', product: code });
      return { mode: 'next', product: code, at: q.at };
    }
    const order = { id: newId(), email: u.email, product: code, amount: q.amount, credit: q.credit, kind: u.sub && paidPlan(u) && prod.kind === 'plan' ? 'upgrade' : prod.kind === 'plan' ? 'first' : prod.kind, status: 'ready', createdAt: now() };
    store.putOrder(order.id, order);
    log({ email: u.email, kind: 'order', order: order.id, product: code, amount: order.amount });
    const reuseKey = prod.recurring && !!u.sub?.billingKey && u.sub.status !== 'ended'; // 이미 등록된 카드로 바로 결제(업그레이드)
    return { mode: 'now', orderId: order.id, product: code, amount: order.amount, credit: order.credit, orderName: orderName(code), recurring: !!prod.recurring, reuseKey,
      client: provider.clientConfig({ order, recurring: !!prod.recurring, customerId: u.email }) };
  }
  const orderName = code => '나도 AI ' + code.replace(/^(plan|pack|pass):/, '');

  // 화면이 결제창을 마치고 부른다. 자동결제는 받은 빌링키(또는 저장된 것)로 서버가 직접 결제한다.
  // 일회 결제는 대행사에 다시 물어 확인만 한다 (화면이 '결제됨'이라고 해도 믿지 않는다)
  async function confirm(u, { orderId, billingKey }) {
    const order = store.getOrder(String(orderId || ''));
    if (!order || order.email !== u.email) fail('not_found');
    if (order.status === 'paid') return done(order);
    if (order.status !== 'ready') fail('pay_failed');
    const prod = products()[order.product];
    if (prod.recurring) {
      const key = typeof billingKey === 'string' && billingKey ? billingKey : u.sub?.billingKey;
      if (!key) fail('bad_request');
      if (order.amount > 0) {
        try { await provider.chargeBilling({ paymentId: order.id, billingKey: key, amount: order.amount, orderName: orderName(order.product), customerId: u.email }); }
        catch (e) { store.putOrder(order.id, { ...order, status: 'failed' }); log({ email: u.email, kind: 'fail', order: order.id, reason: e.code || 'pay_failed' }); fail('pay_failed'); }
      }
      store.upsertUser(u.email, { sub: { ...(store.getUser(u.email).sub || {}), billingKey: key } });
    }
    return apply(order.id);
  }

  // 결제 반영 (확인·웹훅·갱신이 모두 여기로). 대행사에서 다시 읽어 상태·금액·통화를 맞춰 본다
  async function apply(orderId) {
    let order = store.getOrder(orderId);
    if (!order) return null;
    if (order.status === 'paid') return done(order); // 같은 결제는 한 번만
    let pay = { id: order.id, status: 'paid', amount: 0, currency: 'KRW' }; // 0원(남은 값으로 다 덮은 업그레이드)은 대행사를 거치지 않는다
    if (order.amount > 0) pay = await provider.getPayment(order.id);
    if (pay.status !== 'paid') { if (pay.status === 'failed') store.putOrder(order.id, { ...order, status: 'failed' }); fail('pay_pending'); }
    if (pay.amount !== order.amount || pay.currency !== 'KRW') {
      store.putOrder(order.id, { ...order, status: 'review' });
      log({ email: order.email, kind: 'mismatch', order: order.id, amount: pay.amount, expected: order.amount });
      alert({ at: now(), email: order.email, task: 'payment', reason: 'amount_mismatch', order: order.id, amount: pay.amount, expected: order.amount });
      fail('pay_mismatch');
    }
    order = { ...order, status: 'paid', paidAt: now(), method: pay.method || '', receiptUrl: pay.receiptUrl || '' };
    const prod = products()[order.product], u = store.getUser(order.email);
    let granted = 0;
    if (prod.kind === 'plan') {
      const p = pricing.PLANS[prod.plan];
      const keep = order.kind === 'renew' && u.sub?.nextAt ? u.sub.nextAt : now(); // 갱신은 원래 결제일(기간 끝)부터 이어서 (유예 중에 쓴 날도 그 기간에 셈)
      const periodEnd = keep + PERIOD;
      granted = p.monthlyCredits || 0;
      if (granted) store.addLedger({ at: now(), email: u.email, kind: 'grant', amount: granted, task: prod.plan, ref: order.id });
      const sub = { ...(u.sub || {}), product: order.product, status: 'active', amount: prod.krw, nextAt: periodEnd, fails: 0, retryAt: 0, cancelAt: 0, nextProduct: '', lastOrder: order.id };
      store.upsertUser(u.email, { plan: prod.plan, periodEnd, subStart: order.kind === 'renew' && u.subStart ? u.subStart : now(), sub });
    } else if (prod.kind === 'pack') {
      granted = prod.credits;
      store.addLedger({ at: now(), email: u.email, kind: 'pack', amount: granted, task: prod.pack, ref: order.id, until: now() + 365 * DAY });
    } else if (prod.kind === 'pass') {
      granted = prod.credits; // 산 기간권: 요금제는 이용권, 크레딧은 이 묶음 (끝나면 passes.js처럼 거둔다 → 3단계)
      store.addLedger({ at: now(), email: u.email, kind: 'pack', amount: granted, task: 'pass_days', ref: order.id, until: now() + prod.days * DAY });
    }
    order.granted = granted;
    store.putOrder(order.id, order);
    log({ email: order.email, kind: 'paid', order: order.id, product: order.product, amount: order.amount, granted });
    audit(order.email, { kind: 'pay', product: order.product, amount: order.amount });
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
    for (const u of store.users()) {
      const s = u.sub;
      if (!s || s.status !== 'active' && s.status !== 'past_due') continue;
      if (s.cancelAt) { if (now() >= s.cancelAt) { end(u, 'canceled'); res.ended++; } continue; }
      const due = s.status === 'past_due' ? s.retryAt : s.nextAt;
      if (!due || now() < due) continue;
      const code = s.nextProduct && products()[s.nextProduct] ? s.nextProduct : s.product, prod = products()[code];
      if (!prod) { end(u, 'not_for_sale'); res.ended++; continue; } // 판매 중지된 요금제는 갱신하지 않는다(이미 가입한 사람은 기간 끝까지)
      const order = { id: newId(), email: u.email, product: code, amount: prod.krw, credit: 0, kind: 'renew', status: 'ready', createdAt: now() };
      store.putOrder(order.id, order);
      try {
        await provider.chargeBilling({ paymentId: order.id, billingKey: s.billingKey, amount: order.amount, orderName: orderName(code), customerId: u.email });
        await apply(order.id); res.charged++;
      } catch (e) {
        store.putOrder(order.id, { ...order, status: 'failed' });
        const fails = (s.fails || 0) + 1;
        log({ email: u.email, kind: 'fail', order: order.id, reason: e.code || 'pay_failed', fails });
        if (fails > PAY.retryDays.length) { end(store.getUser(u.email), 'pay_failed'); res.ended++; continue; }
        const grace = s.fails ? {} : { periodEnd: Math.max(u.periodEnd, now() + PAY.graceDays * DAY) }; // 유예: 새 크레딧은 주지 않고 쓰던 것만
        store.upsertUser(u.email, { ...grace, sub: { ...s, status: 'past_due', fails, retryAt: now() + PAY.retryDays[fails - 1] * DAY } });
        audit(u.email, { kind: 'pay_fail', fails });
        res.failed++;
      }
    }
    return res;
  }
  // 구독 끝: 요금제는 기간 끝(periodEnd)까지 그대로 두고 더 갱신하지 않는다
  function end(u, why) {
    store.upsertUser(u.email, { sub: { ...u.sub, status: 'ended', endedAt: now(), why } });
    if (u.sub?.billingKey && provider.deleteBillingKey) provider.deleteBillingKey(u.sub.billingKey).catch(() => { });
    audit(u.email, { kind: 'sub_end', why });
  }

  // 해지: 이번 기간 끝까지 쓰고 다음 결제를 하지 않는다. 기간이 끝나기 전에는 되돌릴 수 있다
  function cancel(u) {
    if (!u.sub || u.sub.status === 'ended') fail('not_found');
    store.upsertUser(u.email, { sub: { ...u.sub, cancelAt: u.periodEnd } });
    log({ email: u.email, kind: 'cancel', at2: u.periodEnd });
    audit(u.email, { kind: 'sub_cancel' });
  }
  function resume(u) {
    if (!u.sub || u.sub.status === 'ended' || !u.sub.cancelAt || now() >= u.sub.cancelAt) fail('not_found');
    store.upsertUser(u.email, { sub: { ...u.sub, cancelAt: 0 } });
    audit(u.email, { kind: 'sub_resume' });
  }

  // 환불 (청약철회): 결제하고 7일 안. 쓴 크레딧 값만큼 빼고 돌려준다. 7일이 지나면 해지만(이번 기간은 끝까지 씀)
  async function refund(u, orderId) {
    const order = store.getOrder(String(orderId || ''));
    if (!order || order.email !== u.email) fail('not_found');
    if (order.status !== 'paid') fail('pay_failed');
    if (now() - order.paidAt > PAY.refundDays * DAY) fail('refund_late');
    const prod = products()[order.product], bal = store.balance(u.email);
    let used = 0, back = order.amount, revoke = 0;
    if (prod.kind === 'plan') {
      // 결제한 뒤 AI에 쓴 크레딧 (예약·확정·돌려줌을 더한 값)
      used = -store.ledgerOf(u.email, 5000).filter(r => r.at >= order.paidAt && /^(hold|settle|refund)$/.test(r.kind)).reduce((s, r) => s + r.amount, 0);
      const per = periodCredits(prod.plan) || 1;
      back = Math.max(0, order.amount - Math.ceil(order.amount * Math.max(0, used) / per / 10) * 10);
      revoke = Math.min(bal, Math.max(0, (order.granted || 0) - used) + (pricing.PLANS[prod.plan].allowance && u.allow ? Math.min(bal, u.allow.cap) : 0));
    } else {
      const unused = Math.min(bal, order.granted || 0);
      used = (order.granted || 0) - unused;
      back = Math.floor(order.amount * unused / (order.granted || 1) / 10) * 10;
      revoke = unused;
    }
    if (back > 0) {
      try { await provider.cancel({ paymentId: order.id, amount: back, reason: '청약철회' }); }
      catch { fail('pay_failed'); }
    }
    revoke = Math.min(revoke, store.balance(u.email));
    if (revoke > 0) store.addLedger({ at: now(), email: u.email, kind: 'pay_refund', amount: -revoke, task: order.product, ref: order.id });
    store.putOrder(order.id, { ...order, status: 'refunded', refundedAt: now(), refund: back });
    log({ email: u.email, kind: 'refund', order: order.id, amount: -back, used });
    if (prod.kind === 'plan') {
      store.upsertUser(u.email, { plan: 'free', periodEnd: 0, allow: null, sub: { ...u.sub, status: 'ended', endedAt: now(), why: 'refund' } });
      if (u.sub?.billingKey && provider.deleteBillingKey) provider.deleteBillingKey(u.sub.billingKey).catch(() => { });
    }
    audit(u.email, { kind: 'pay_refund', amount: back });
    return { ok: true, refund: back, used };
  }

  // 화면에 보여 줄 결제 상태
  function status(u) {
    const s = u.sub && u.sub.status !== 'ended' ? u.sub : null;
    const t = now();
    return {
      provider: provider.name, test: !!provider.test,
      sub: s ? { product: s.product, status: s.status, amount: s.amount, nextAt: s.cancelAt ? 0 : s.status === 'past_due' ? s.retryAt : s.nextAt, cancelAt: s.cancelAt || 0, nextProduct: s.nextProduct || '', fails: s.fails || 0 } : null,
      products: Object.entries(products()).map(([id, p]) => ({ id, kind: p.kind, krw: p.krw, credits: p.credits || 0, recurring: p.recurring })),
      history: store.ordersOf(u.email).filter(o => o.status !== 'ready').slice(0, 20).map(o => ({ id: o.id, product: o.product, amount: o.amount, status: o.status, at: o.paidAt || o.createdAt, refund: o.refund || 0, receiptUrl: o.receiptUrl || '',
        refundable: o.status === 'paid' && t - o.paidAt <= PAY.refundDays * DAY })),
    };
  }

  return { products, quote, checkout, confirm, apply, webhook, renew, cancel, resume, refund, status };
}

module.exports = { createPayments, products, periodCredits };
