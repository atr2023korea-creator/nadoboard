// 시험 모드 결제 대행사 (돈이 오가지 않음). 실제 대행사와 같은 함수 모양 → payment.js를 고치지 않고 바꿔 끼운다.
// 시험에서 '사용자가 결제창에서 결제함'은 pay(), '카드 등록함'은 issueBillingKey()로 흉내 낸다.
'use strict';
const crypto = require('crypto');
const webhook = require('./webhook');

function createMockPay({ secret = 'whsec_' + Buffer.from('nado-test-webhook-secret').toString('base64'), now = () => Date.now() } = {}) {
  const pays = new Map(), keys = new Set(), failing = new Set(), owners = new Map(); // owners: 빌링키 → 고객 ID (카드 바꾸기 확인용)
  const view = p => ({ id: p.id, status: p.status, amount: p.amount, currency: 'KRW', method: p.method, receiptUrl: 'https://example.test/receipt/' + p.id, cancelled: p.cancelled });
  return {
    name: 'mock', test: true, secret,
    // 화면이 대행사 결제창을 띄울 때 쓸 값 (실제는 상점 ID·채널 키 같은 공개 값)
    clientConfig: ({ order, recurring }) => ({ provider: 'mock', paymentId: order.id, recurring, storeId: 'store-test', channelKey: 'channel-test' }),
    async getPayment(id) { const p = pays.get(id); return p ? view(p) : { id, status: 'ready', amount: 0, currency: 'KRW' }; },
    async chargeBilling({ paymentId, billingKey, amount }) {
      if (!keys.has(billingKey) || failing.has(billingKey)) { pays.set(paymentId, { id: paymentId, status: 'failed', amount, method: 'card', cancelled: 0 }); throw Object.assign(new Error('declined'), { code: 'pay_failed' }); }
      pays.set(paymentId, { id: paymentId, status: 'paid', amount, method: 'card', cancelled: 0 });
      return { paymentId };
    },
    async cancel({ paymentId, amount }) {
      const p = pays.get(paymentId);
      if (!p || p.status !== 'paid' && p.status !== 'partial_cancelled' || amount > p.amount - p.cancelled) throw Object.assign(new Error('cancel'), { code: 'pay_failed' });
      p.cancelled += amount; p.status = p.cancelled === p.amount ? 'cancelled' : 'partial_cancelled';
      return { ok: true };
    },
    async deleteBillingKey(k) { keys.delete(k); },
    async getBillingKey(k) { if (!keys.has(k) && !owners.has(k)) throw Object.assign(new Error('not found'), { code: 'pay_failed' }); return { status: keys.has(k) ? 'ISSUED' : 'DELETED', customerId: owners.get(k) || '', channelType: 'TEST' }; },
    verifyWebhook(raw, headers) {
      const { id, body } = webhook.verify(secret, raw, headers, { now: now() });
      return { id, type: body.type, paymentId: body.data?.paymentId || '' };
    },
    // ---- 시험용 손잡이 ----
    pay(id, amount, { status = 'paid' } = {}) { pays.set(id, { id, status, amount, method: 'card', cancelled: 0 }); },
    issueBillingKey(customerId = '') { const k = 'billing-key-test-' + crypto.randomUUID(); keys.add(k); if (customerId) owners.set(k, customerId); return k; },
    hasKey: k => keys.has(k),
    failKey(k, on = true) { on ? failing.add(k) : failing.delete(k); },
    payment: id => pays.get(id),
    // 대행사가 보내는 웹훅을 흉내 (서명 포함)
    hook(type, paymentId, id = 'msg_' + crypto.randomUUID()) {
      const raw = JSON.stringify({ type, timestamp: new Date(now()).toISOString(), data: { paymentId, storeId: 'store-test' } }), ts = String(Math.floor(now() / 1000));
      return { raw, headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': webhook.sign(secret, id, ts, raw) } };
    },
  };
}

module.exports = { createMockPay };
