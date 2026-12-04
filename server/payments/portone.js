// 포트원(PortOne) V2 어댑터 — 국내 토스페이먼츠(카드·간편결제·자동결제)를 포트원 한 곳으로 붙인다.
// 비밀값(코드·저장소에 넣지 않음): PORTONE_API_SECRET, PORTONE_WEBHOOK_SECRET. 공개 값: PORTONE_STORE_ID, PORTONE_CHANNEL_KEY(일반결제 채널), PORTONE_BILLING_CHANNEL_KEY(정기결제 채널 — 토스는 카드 등록용 상점이 따로라 채널이 둘. 비우면 일반결제 채널 키를 씀)
// 처음에는 포트원 '테스트 채널'(돈이 안 빠짐) 키로만 쓴다. 실제 채널 전환은 대표님 허락 뒤.
// REST: https://developers.portone.io (V2) — 결제 조회 GET /payments/{id}, 빌링키 결제 POST /payments/{id}/billing-key,
//       취소 POST /payments/{id}/cancel, 빌링키 삭제 DELETE /billing-keys/{key}. 머리: Authorization: PortOne <API Secret>
'use strict';
const webhook = require('./webhook');

const API = 'https://api.portone.io';
// 포트원 결제 상태 → 나도 상태
const STATUS = { PAID: 'paid', READY: 'ready', PENDING: 'ready', VIRTUAL_ACCOUNT_ISSUED: 'ready', FAILED: 'failed', CANCELLED: 'cancelled', PARTIAL_CANCELLED: 'partial_cancelled' };

function createPortOne({ apiSecret, storeId, channelKey, billingChannelKey = '', webhookSecret, fetch = globalThis.fetch, now = () => Date.now(), test = true }) {
  if (!apiSecret) throw new Error('PORTONE_API_SECRET 비밀값이 없습니다.');
  async function call(method, path, body) {
    const r = await fetch(API + path, { method, headers: { authorization: 'PortOne ' + apiSecret, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch { }
    if (!r.ok) throw Object.assign(new Error(j.message || j.type || 'portone ' + r.status), { code: 'pay_failed', type: j.type });
    return j;
  }
  const enc = encodeURIComponent;
  return {
    name: 'portone', test,
    clientConfig: ({ order, recurring, customerId }) => recurring
      // 화면: PortOne.requestIssueBillingKey({ storeId, channelKey, billingKeyMethod: 'CARD', issueId, customer })
      ? { provider: 'portone', storeId, channelKey: billingChannelKey || channelKey, billingKeyMethod: 'CARD', issueId: order.id, customerId }
      // 화면: PortOne.requestPayment({ storeId, channelKey, paymentId, orderName, totalAmount, currency: 'CURRENCY_KRW', payMethod: 'CARD' })
      : { provider: 'portone', storeId, channelKey, paymentId: order.id, totalAmount: order.amount, currency: 'CURRENCY_KRW', payMethod: 'CARD', customerId },
    async getPayment(id) {
      const p = await call('GET', '/payments/' + enc(id) + (storeId ? '?storeId=' + enc(storeId) : ''));
      return { id: p.id, status: STATUS[p.status] || 'ready', amount: p.amount?.total ?? 0, currency: p.currency === 'KRW' ? 'KRW' : String(p.currency || ''), method: p.method?.type || '', receiptUrl: p.receiptUrl || '', channelType: p.channel?.type || '' }; // channelType: LIVE | TEST (실결제 서버가 시험 채널 결제를 받지 않게)
    },
    async chargeBilling({ paymentId, billingKey, amount, orderName, customerId }) {
      await call('POST', '/payments/' + enc(paymentId) + '/billing-key', { storeId, billingKey, orderName, customer: { id: customerId }, amount: { total: amount }, currency: 'KRW' });
      return { paymentId };
    },
    async cancel({ paymentId, amount, reason }) { await call('POST', '/payments/' + enc(paymentId) + '/cancel', { storeId, amount, reason }); return { ok: true }; },
    // 빌링키 확인 (카드 바꾸기): GET /billing-keys/{key} → 상태 ISSUED|DELETED, 고객 ID, 채널 LIVE|TEST
    async getBillingKey(key) {
      const b = await call('GET', '/billing-keys/' + enc(key) + (storeId ? '?storeId=' + enc(storeId) : ''));
      const ch = Array.isArray(b.channels) ? b.channels : [];
      return { status: String(b.status || ''), customerId: b.customer?.id || '', channelType: ch.some(c => c && c.type === 'TEST') ? 'TEST' : ch.length ? 'LIVE' : '' };
    },
    async deleteBillingKey(key) { await call('DELETE', '/billing-keys/' + enc(key) + (storeId ? '?storeId=' + enc(storeId) : '')); },
    verifyWebhook(raw, headers) {
      const { id, body } = webhook.verify(webhookSecret, raw, headers, { now: now() });
      return { id, type: body.type, paymentId: body.data?.paymentId || '' };
    },
  };
}

module.exports = { createPortOne, STATUS };
