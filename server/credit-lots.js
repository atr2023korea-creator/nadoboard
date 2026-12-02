// 크레딧 묶음 (추가 크레딧 기한·차감 순서, server/PAYMENT.md 3장).
// 장부(ledger)는 지금처럼 '더하기만' — 잔액은 합계 그대로. 이 파일은 장부를 시간순으로 다시 읽어
// "남은 크레딧 중 어느 추가 크레딧 묶음이 얼마나 남았나"를 계산한다.
// - 차감 순서: 요금제·체험·이용권·한도 크레딧(기한 없는 몫) 먼저 → 추가 크레딧 묶음(기한이 빠른 것부터).
// - 예약(hold)을 돌려받으면(refund·settle +) 가져갔던 묶음으로 그대로 돌려준다(같은 ref).
// - 기한이 지난 묶음은 쓰지 않고, sweep이 남은 만큼 'pack_expire' 줄(음수)로 거둔다.
'use strict';

const PACK_IN = new Set(['pack']);

// rows: 한 계정의 장부 (아무 순서) → { packs: [{ ref, amount, left, until }], other }
function packLots(rows, now) {
  const list = [...rows].sort((a, b) => a.at - b.at);
  const packs = [], byRef = new Map(), taken = new Map();
  let other = 0;
  const live = (p, t) => p.left > 0 && !(p.until && p.until <= t) && !p.gone;
  for (const r of list) {
    const a = r.amount || 0;
    if (PACK_IN.has(r.kind) && a > 0) { const p = { ref: r.ref || '', amount: a, left: a, until: r.until || 0, at: r.at }; packs.push(p); if (p.ref) byRef.set(p.ref, p); continue; }
    if (r.kind === 'pack_expire') { const p = byRef.get(r.ref); if (p) { p.left = Math.max(0, p.left + a); p.gone = true; } continue; }
    if (r.kind === 'pay_refund' && byRef.has(r.ref)) { const p = byRef.get(r.ref); const n = Math.min(p.left, -a); p.left -= n; other += a + n; continue; } // 추가 크레딧 환불: 그 묶음에서 거둔다
    if (a > 0) {
      // 돌려받기: 같은 요청(ref)에서 가져간 묶음으로 먼저 (뒤에 가져간 것부터)
      const t = r.ref && taken.get(r.ref);
      let back = a;
      if (t) while (back > 0 && t.length) { const x = t[t.length - 1], n = Math.min(back, x.n); x.n -= n; if (!x.n) t.pop(); back -= n; if (x.p && !x.p.gone) x.p.left += n; else other += n; }
      other += back;
      continue;
    }
    if (a < 0) {
      let need = -a; const got = [];
      if (other > 0) { const n = Math.min(other, need); other -= n; need -= n; got.push({ p: null, n }); }
      if (need > 0) {
        const ok = packs.filter(p => live(p, r.at)).sort((x, y) => (x.until || Infinity) - (y.until || Infinity) || x.at - y.at);
        for (const p of ok) { if (!need) break; const n = Math.min(p.left, need); p.left -= n; need -= n; got.push({ p, n }); }
      }
      other -= need; // 묶음으로 못 덮은 몫(이론상 없음)은 기한 없는 몫에서
      if (r.ref) taken.set(r.ref, [...(taken.get(r.ref) || []), ...got.filter(x => x.n)]);
    }
  }
  return { packs: packs.map(({ ref, amount, left, until, gone }) => ({ ref, amount, left: gone ? 0 : left, until, expired: !!gone || (!!until && until <= now) })), other };
}

// 기한이 지났는데 아직 거두지 않은 묶음 → 거둘 줄 목록
function expireRows(rows, now) {
  return packLots(rows, now).packs.filter(p => p.until && p.until <= now && p.left > 0).map(p => ({ kind: 'pack_expire', amount: -p.left, ref: p.ref, until: p.until }));
}

module.exports = { packLots, expireRows };
// 추가 크레딧을 뺀 잔액 (이용권·한도가 끝날 때 거둘 수 있는 몫). 산 추가 크레딧은 거두지 않는다
module.exports.freeBalance = (store, email, now) => Math.max(0, packLots(store.ledgerOf(email, 1e9), now).other);
