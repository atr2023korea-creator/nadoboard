// 독자 포인트 지갑·작가 정산 (server/points.js, 대표님 확정 2026-12-01):
// 국내 PG 포인트는 일반·19세(국내 성인 확인) 모두, PayPal 포인트는 일반만, 해외 성인 포인트는 19세 전용,
// 순매출 = 낸 돈 − 부가세 − 결제 수수료 − 환전 수수료, 19세는 무조건 5:5, 일반 70%(신규 80%), 7일 환불, 차지백 되돌림
'use strict';
const { createPoints } = require('../server/points');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const pricing = require('../server/pricing');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000;
const err = fn => { try { fn(); return null; } catch (e) { return e; } };

for (const [name, mk] of [['메모리 저장소', () => createStore()], ['kv 저장소', () => createKvStore(memKv())]]) {
  let clock = Date.UTC(2027, 0, 1);
  const P = createPoints({ store: mk(), now: () => clock });
  const kr = { email: 'kr@example.com', adultKr: true }, krKid = { email: 'kid@example.com' }, us = { email: 'us@example.com' }, usAdult = { email: 'usa@example.com', adultGlobal: true };

  ok(pricing.POINTS.share.adult === 0.5 && pricing.POINTS.share.general === 0.7 && pricing.POINTS.share.generalNew === 0.8, `[${name}] 비율: 19세 5:5, 일반 70%·신규 80%`);
  ok(P.shareOf('19', true) === 0.5, `[${name}] 19세는 신규 작가여도 5:5 (예외 없음)`);

  // 국내: 국내 PG로 100P(1만 원, 수수료 340원) → 일반·19세 모두
  P.charge(kr.email, { source: 'kr_pg', points: 100, krw: 10000, fee: 340 });
  let r = P.spend(kr, { work: 'w1', episode: 1, rating: '15', points: 3, author: 'a1' });
  const npp = (10000 - 10000 / 11 - 340) / 100; // 1P 순매출 약 87.51원
  ok(Math.abs(r.net - npp * 3) < 0.01 && r.authorKrw === Math.floor(r.net * 0.7), `[${name}] 국내 일반 회차: 순매출 ${r.net}원, 작가 70% = ${r.authorKrw}원`);
  r = P.spend(kr, { work: 'w19', episode: 1, rating: '19', points: 4, author: 'a2' });
  ok(r.share === 0.5 && r.authorKrw === Math.floor(npp * 4 * 0.5), `[${name}] 국내 19세 회차: 국내 포인트로 열림, 작가 5:5 = ${r.authorKrw}원`);
  P.charge(krKid.email, { source: 'kr_pg', points: 50, krw: 5000, fee: 170 });
  ok(err(() => P.spend(krKid, { work: 'w19', episode: 1, rating: '19', points: 4, author: 'a2' }))?.code === 'adult_check', `[${name}] 성인 확인 안 한 계정은 19세를 못 엶`);

  // 해외 일반: PayPal 포인트는 19세 불가
  const us2 = { ...us, adultGlobal: true };
  P.charge(us.email, { source: 'paypal', points: 70, krw: 7000, fee: 420, fx: 100 });
  r = P.spend(us, { work: 'w1', episode: 2, rating: 'all', points: 3, author: 'a1', authorNew: true });
  ok(r.share === 0.8 && r.uses[0].source === 'paypal', `[${name}] 해외 일반 회차: PayPal 포인트, 신규 작가 80%`);
  let e = err(() => P.spend(us2, { work: 'w19', episode: 1, rating: '19', points: 4, author: 'a2' }));
  ok(e?.code === 'insufficient_eligible_points' && e.other === 67 && e.eligible === 0, `[${name}] PayPal 포인트로는 19세를 못 엶 (따로 결제 안내)`);

  // 해외 성인: 성인 전용 포인트 → 19세만
  P.charge(usAdult.email, { source: 'adult', points: 50, krw: 5000, fee: 650 });
  P.charge(usAdult.email, { source: 'paypal', points: 10, krw: 1000, fee: 60 });
  r = P.spend(usAdult, { work: 'w19', episode: 2, rating: '19', points: 5, author: 'a2' });
  ok(r.uses.every(u => u.source === 'adult') && r.share === 0.5 && Math.abs(r.net - (5000 - 5000 / 11 - 650) / 50 * 5) < 0.01, `[${name}] 해외 19세: 성인 전용 포인트만, 수수료가 커도 순매출 기준 5:5`);
  r = P.spend(usAdult, { work: 'w1', episode: 3, rating: '12', points: 3, author: 'a1' });
  ok(r.uses.every(u => u.source === 'paypal'), `[${name}] 일반 작품은 일반 지갑에서 (성인 전용 포인트는 19세 전용)`);
  e = err(() => P.spend(usAdult, { work: 'w1', episode: 4, rating: '12', points: 20, author: 'a1' }));
  ok(e?.code === 'insufficient_eligible_points', `[${name}] 성인 포인트가 남아도 일반 작품에는 못 씀`);
  ok(P.balance(usAdult.email, 'adult') === 45 && P.balance(usAdult.email, 'general') === 7, `[${name}] 지갑별 잔액: 성인 45 · 일반 7`);

  // 보너스: 먼저 쓰고, 순매출 0
  P.charge(kr.email, { source: 'bonus', points: 5 });
  r = P.spend(kr, { work: 'w1', episode: 3, rating: '15', points: 3, author: 'a1' });
  ok(r.uses[0].source === 'bonus' && r.net === 0 && r.authorKrw === 0, `[${name}] 보너스 먼저 차감, 보너스는 순매출 0`);

  // 환불: 7일 안 안 쓴 묶음만
  const lot = P.charge(kr.email, { source: 'kr_pg', points: 30, krw: 3000, fee: 102 });
  ok(P.refundLot(kr.email, lot).krw === 3000, `[${name}] 7일 안 안 쓴 충전은 전액 환불`);
  ok(err(() => P.refundLot(kr.email, lot))?.code === 'points_used', `[${name}] 두 번 환불 안 됨`);
  const lot2 = P.charge(kr.email, { source: 'kr_pg', points: 30, krw: 3000, fee: 102 });
  clock += 8 * DAY;
  ok(err(() => P.refundLot(kr.email, lot2))?.code === 'refund_late', `[${name}] 7일 지나면 환불 안 됨`);

  // 차지백: 그 묶음으로 낸 작가 몫을 되돌림
  const cbLot = P.lots(usAdult.email).find(l => l.source === 'adult').lot;
  const before = P.settle({ from: 0, to: clock + 1 }).a2.krw;
  const cb = P.chargeback(usAdult.email, cbLot, { fee: 15000 });
  const after = P.settle({ from: 0, to: clock + 1 }).a2.krw;
  ok(cb.back.length === 1 && after === before + cb.back[0].krw && cb.back[0].krw < 0 && P.balance(usAdult.email, 'adult') === 0, `[${name}] 차지백: 성인 포인트 회수, 작가 몫 ${cb.back[0].krw}원 되돌림`);

  // 정산
  const st = P.settle({ from: 0, to: clock + 1 });
  ok(st.a2.adultKrw > 0 && st.a1.adultKrw === 0 && st.a1.krw > 0, `[${name}] 정산: 작가별 금액, 19세 몫 따로 표시`);

  // 결제 수수료 맞추기 (PAYMENT.md 7장 6번): 어림값 → 결제사 정산 자료의 실제 값
  clock += DAY;
  const fl = P.charge('fee@example.com', { source: 'kr_pg', points: 100, krw: 10000, fee: 340, ref: 'ord_fee1' });
  const sp = P.spend({ email: 'fee@example.com' }, { work: 'w1', episode: 9, rating: '15', points: 100, author: 'a3' });
  ok(sp.uses.some(u => u.lot === fl), `[${name}] 수수료 맞추기 준비: 새 묶음으로 회차 열기`);
  const t0 = clock + 1; clock += DAY; // 회차를 연 때 다음부터 = 다음 정산 기간
  const fx1 = P.fixFee('fee@example.com', fl, 250); // 실제 수수료가 어림값보다 90원 적음 → 작가 몫이 늘어남
  const want = Math.floor((10000 - 10000 / 11 - 250) / 100 * 100 * 0.7) - Math.floor(sp.uses.find(u => u.lot === fl).net * 0.7);
  ok(fx1.changed && fx1.adj.length === 1 && fx1.adj[0].author === 'a3' && fx1.adj[0].krw === want && want > 0, `[${name}] 수수료를 실제 값(250원)으로 → 작가 몫 차이 ${want}원`);
  const st2 = P.settle({ from: t0, to: clock + 1 });
  ok(st2.a3 && st2.a3.krw === want, `[${name}] 차이는 고친 날이 든 정산에 더함 (지난 정산은 그대로)`);
  ok(P.lots('fee@example.com').every(l => l.lot !== fl) || P.lots('fee@example.com').find(l => l.lot === fl).fee === 250, `[${name}] 묶음의 수수료가 실제 값으로 바뀜`);
  ok(!P.fixFee('fee@example.com', fl, 250).changed, `[${name}] 같은 값으로 다시 맞추면 아무것도 안 함`);
  ok(err(() => P.fixFee('fee@example.com', fl, 20000))?.code === 'bad_request' && err(() => P.fixFee('fee@example.com', 'lot_none', 10))?.code === 'not_found', `[${name}] 낸 돈보다 큰 수수료·없는 묶음은 거절`);
  const rc = P.reconcile([{ ref: 'ord_fee1', fee: 300 }, { ref: 'ord_none', fee: 10 }]);
  ok(rc.fixed === 1 && rc.same === 0 && rc.missing.join() === 'ord_none', `[${name}] 정산 자료 한 묶음 맞추기: 주문 번호로 찾음, 못 찾은 것 알려 줌`);
  const after3 = P.settle({ from: t0, to: clock + 1 }).a3.krw;
  ok(after3 === Math.floor((10000 - 10000 / 11 - 300) / 100 * 100 * 0.7) - Math.floor(sp.uses.find(u => u.lot === fl).net * 0.7), `[${name}] 두 번 고쳐도 합은 '마지막 실제 값 − 처음 어림값' 그대로`);
}

// 토스페이먼츠 계약 조건 (2026-12-04): 유료 포인트 이용·환불 기간은 결제일부터 1년
{
  let clock = Date.UTC(2027, 0, 1);
  const store = createStore(), P = createPoints({ store, now: () => clock });
  ok(pricing.POINTS.paidDays === 365, '유료 포인트 기한 = 365일 (예전 5년)');
  P.charge('year@example.com', { source: 'kr_pg', points: 100, krw: 10000, fee: 340 });
  const row = store.pointRows('year@example.com').find(r => r.kind === 'charge');
  ok(row.until === clock + 365 * DAY, '충전 묶음 기한 = 결제일 + 1년');
  clock += 364 * DAY;
  ok(P.balance('year@example.com', 'general') === 100, '1년 안에는 그대로 씀');
  clock += 2 * DAY;
  ok(P.balance('year@example.com', 'general') === 0, '1년이 지나면 잔액에서 빠짐');
  ok(!Object.keys(P).some(k => /transfer|gift|send/i.test(k)), '포인트 양도(다른 계정에 넘기기) 기능 없음');
}
