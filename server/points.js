// 독자 포인트 지갑과 작가 정산 (server/PAYMENT.md 8-6·9장, 대표님 확정 2026-12-01).
// - 충전 1건 = 묶음(lot) 1개. 묶음마다 출처(source)·낸 돈·결제 수수료를 둔다 → 회차를 열 때 쓴 묶음별로 순매출을 셈한다.
// - 지갑 두 개: general(국내 PG·PayPal·보너스) / adult(해외 성인 전용, 성인 전문 결제사로만 충전).
//   국내(kr_pg) 포인트는 성인 확인 계정이면 19세도 연다. PayPal 포인트는 19세를 못 연다. 해외 성인 포인트는 19세 전용.
// - 정산: 작가 몫 = 순매출 × 비율. 19세 작품은 무조건 5:5, 일반은 70%(신규 1년 80%).
// - 장부는 더하기만: 충전·차감·환불·차지백 모두 줄을 더한다. 저장은 store(같은 모양: points 목록) — 실제는 D1/Durable Object.
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');

const DAY = 86400000;
const R = () => pricing.POINTS;

function createPoints({ store, now = () => Date.now() }) {
  const id = p => p + '_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const rows = email => store.pointRows(email);
  const add = row => store.addPointRow({ at: now(), ...row });

  // 묶음별 남은 포인트 (충전 − 차감 − 환불 − 차지백 − 소멸)
  function lots(email) {
    const m = new Map();
    for (const r of rows(email)) {
      if (r.kind === 'charge') m.set(r.lot, { ...r, left: r.points });
      else if (r.kind === 'fee_fix' && m.has(r.lot)) m.get(r.lot).fee = r.fee; // 결제사 정산 자료로 맞춘 실제 수수료
      else if (r.lot && m.has(r.lot) && r.points) m.get(r.lot).left += r.points; // 차감·환불은 음수
      if (r.kind === 'spend') for (const u of r.uses) m.get(u.lot).left -= u.points;
    }
    return [...m.values()].filter(l => l.left > 0 && !(l.until && l.until < now()));
  }
  const balance = (email, wallet) => lots(email).filter(l => R().sources[l.source].wallet === wallet).reduce((s, l) => s + l.left, 0);

  // 충전: 결제가 확인된 뒤(payment.js의 apply처럼 대행사에 다시 물은 뒤) 부른다. fee = 대행사가 실제로 뗀 수수료(원)
  function charge(email, { source, points, krw = 0, fee = 0, fx = 0, ref = '' }) {
    const S = R().sources[source];
    if (!S || !(points > 0)) throw Object.assign(new Error('bad_request'), { code: 'bad_request' });
    const lot = id('lot');
    const until = now() + (source === 'bonus' ? R().bonusDays : R().paidDays) * DAY;
    add({ email, kind: 'charge', lot, source, points, krw, fee, fx, ref, until });
    return lot;
  }

  // 이 묶음으로 이 작품을 열 수 있나
  function canUse(l, rating, u) {
    const S = R().sources[l.source];
    if (rating !== '19') return S.wallet === 'general'; // 일반 작품은 일반 지갑으로만 (해외 성인 포인트는 19세 전용)
    if (S.wallet === 'adult') return !!u.adultGlobal;    // 해외 성인: 성인 전문 결제사에서 나이 확인한 계정
    return S.adultKr && !!u.adultKr;                      // 국내 PG·보너스: 국내 본인인증(만 19세) 계정만. PayPal은 adultKr = false
  }

  // 회차 열기: 쓸 수 있는 묶음을 보너스 먼저 → 오래된 것부터 차감. 쓸 수 없는 묶음은 건너뛴다
  function spend(u, { work, episode, rating = 'all', points, author, authorNew = false, ref = '' }) {
    if (rating === '19' && !u.adultKr && !u.adultGlobal) throw Object.assign(new Error('adult_check'), { code: 'adult_check' });
    const all = lots(u.email), ok = all.filter(l => canUse(l, rating, u))
      .sort((a, b) => (a.source === 'bonus' ? 0 : 1) - (b.source === 'bonus' ? 0 : 1) || a.at - b.at);
    const have = ok.reduce((s, l) => s + l.left, 0);
    if (have < points) {
      const other = all.filter(l => !canUse(l, rating, u)).reduce((s, l) => s + l.left, 0);
      throw Object.assign(new Error('no_points'), { code: other ? 'insufficient_eligible_points' : 'no_points', eligible: have, other });
    }
    let need = points; const uses = [];
    for (const l of ok) { if (!need) break; const n = Math.min(need, l.left); uses.push({ lot: l.lot, source: l.source, points: n, net: netPerPoint(l) * n }); need -= n; }
    const net = Math.round(uses.reduce((s, x) => s + x.net, 0) * 100) / 100;
    const share = shareOf(rating, authorNew);
    const row = add({ email: u.email, kind: 'spend', work, episode, rating, points, uses: uses.map(({ net: n, ...x }) => ({ ...x, net: Math.round(n * 100) / 100 })), net, share, author, authorKrw: Math.floor(net * share), ref });
    return row;
  }

  // 순매출(원) / 포인트: (낸 돈 − 부가세 − 결제 수수료 − 환전 수수료) ÷ 포인트. 보너스(회사가 준 것)는 0
  function netPerPoint(l) {
    if (!l.krw) return 0;
    const vat = l.krw * R().vatRate;
    return Math.max(0, l.krw - vat - (l.fee || 0) - (l.fx || 0)) / l.points;
  }
  // 작가 비율: 19세는 무조건 5:5 (대표님 확정 2026-12-01, 예외 없음)
  const shareOf = (rating, authorNew) => rating === '19' ? R().share.adult : authorNew ? R().share.generalNew : R().share.general;

  // 환불(청약철회): 충전하고 7일 안, 안 쓴 묶음만 전액. 쓴 포인트는 환불 없음(작품 오류는 운영자 조정)
  function refundLot(email, lot) {
    const l = lots(email).find(x => x.lot === lot), c = rows(email).find(r => r.kind === 'charge' && r.lot === lot);
    if (!c || c.source === 'bonus') throw Object.assign(new Error('not_found'), { code: 'not_found' });
    if (now() - c.at > R().refundDays * DAY) throw Object.assign(new Error('refund_late'), { code: 'refund_late' });
    if (!l || l.left !== c.points) throw Object.assign(new Error('used'), { code: 'points_used' });
    add({ email, kind: 'refund', lot, points: -c.points, krw: -c.krw });
    return { krw: c.krw, source: c.source };
  }

  // 차지백(카드사 강제 취소): 그 묶음의 남은 포인트를 거두고, 그 묶음으로 낸 작가 몫을 되돌린다(정산에서 뺌)
  function chargeback(email, lot, { fee = 0 } = {}) {
    const c = rows(email).find(r => r.kind === 'charge' && r.lot === lot);
    if (!c) throw Object.assign(new Error('not_found'), { code: 'not_found' });
    const l = lots(email).find(x => x.lot === lot);
    const back = [];
    for (const r of rows(email)) if (r.kind === 'spend') for (const u of r.uses) if (u.lot === lot) back.push({ author: r.author, work: r.work, krw: -Math.floor(u.net * r.share) });
    add({ email, kind: 'chargeback', lot, points: l ? -l.left : 0, krw: -c.krw, fee, back });
    return { back };
  }

  // 결제 수수료 맞추기 (PAYMENT.md 7장 6번): 충전 때는 어림값(카드 3.4%)을 적고, 결제사 정산 자료가 오면 실제 수수료로 고친다.
  // 장부는 더하기만이라 fee_fix 줄을 더하고, 그 묶음으로 이미 낸 작가 몫의 차이(adj)를 적어 다음 정산에서 더하거나 뺀다(차지백과 같은 방식).
  // 앞으로 이 묶음을 쓰는 회차는 고친 수수료로 순매출을 셈한다. 같은 값이면 아무것도 하지 않음
  function fixFee(email, lot, fee) {
    const c = rows(email).find(r => r.kind === 'charge' && r.lot === lot);
    if (!c) throw Object.assign(new Error('not_found'), { code: 'not_found' });
    fee = Math.round(+fee);
    if (!(fee >= 0) || fee > c.krw) throw Object.assign(new Error('bad_request'), { code: 'bad_request' });
    let old = c.fee || 0;
    for (const r of rows(email)) if (r.kind === 'fee_fix' && r.lot === lot) old = r.fee;
    if (old === fee) return { changed: false, adj: [] };
    const per = netPerPoint({ ...c, fee }), adj = [], before = new Map(); // 앞서 고친 차이 (회차별)
    for (const r of rows(email)) if (r.kind === 'fee_fix' && r.lot === lot) for (const b of r.adj || []) before.set(b.key, (before.get(b.key) || 0) + b.krw);
    for (const r of rows(email)) if (r.kind === 'spend' && r.author) r.uses.forEach((u, i) => {
      if (u.lot !== lot) return;
      const key = `${r.at}:${r.work}:${r.episode}:${i}`;
      const d = Math.floor(per * u.points * r.share) - Math.floor(u.net * r.share) - (before.get(key) || 0); // 고친 몫 − 이미 셈한 몫
      if (d) adj.push({ key, author: r.author, work: r.work, rating: r.rating, krw: d });
    });
    add({ email, kind: 'fee_fix', lot, fee, was: old, adj });
    return { changed: true, adj };
  }
  // 결제사 정산 자료 한 묶음 맞추기: [{ ref(주문 번호), fee(원) }] → 고친 것·못 찾은 것
  function reconcile(items) {
    const byRef = new Map();
    for (const r of store.allPointRows()) if (r.kind === 'charge' && r.ref) byRef.set(r.ref, r);
    const out = { fixed: 0, same: 0, missing: [] };
    for (const it of items || []) {
      const c = byRef.get(String(it.ref || ''));
      if (!c) { out.missing.push(String(it.ref || '')); continue; }
      fixFee(c.email, c.lot, it.fee).changed ? out.fixed++ : out.same++;
    }
    return out;
  }

  // 작가 정산: 기간 안의 차감·차지백·수수료 맞추기를 모아 작가별 금액
  function settle({ from, to }) {
    const out = {};
    for (const r of store.allPointRows()) {
      if (r.at < from || r.at >= to) continue;
      if (r.kind === 'spend' && r.author) { const a = out[r.author] ||= { net: 0, krw: 0, adultKrw: 0 }; a.net += r.net; a.krw += r.authorKrw; if (r.rating === '19') a.adultKrw += r.authorKrw; }
      if (r.kind === 'chargeback') for (const b of r.back || []) { const a = out[b.author] ||= { net: 0, krw: 0, adultKrw: 0 }; a.krw += b.krw; }
      if (r.kind === 'fee_fix') for (const b of r.adj || []) { const a = out[b.author] ||= { net: 0, krw: 0, adultKrw: 0 }; a.krw += b.krw; if (b.rating === '19') a.adultKrw += b.krw; }
    }
    return out;
  }

  return { charge, spend, balance, lots, refundLot, chargeback, fixFee, reconcile, settle, shareOf, netPerPoint, canUse };
}

module.exports = { createPoints };
