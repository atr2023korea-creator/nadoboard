// 나도 AI 이용권 (회사 작가 평생권 · 작가 지망생 기간권)
// - 코드: NADO-XXXX-XXXX-XXXX (헷갈리는 0·O·1·I 뺀 32글자 → 12글자 = 60비트 무작위). 서버에는 해시만 둔다.
// - 한 번만 쓸 수 있고 쓴 계정에 묶인다. 넣어야 하는 마감 날짜와 취소가 있다. 여러 번 틀리면 잠깐 막는다.
// - 자유이용권(free): 행사·베타테스터용. 여러 장 발행, 크레딧 무제한(대표 무제한권처럼 다시 채움). 쓸 수 있는 날(0=끝 없음)과 하루 크레딧 한도(0=한도 없음)를 고른다.
// - 평생권: 끝나는 날은 없고 30일마다 월 크레딧까지 다시 채운다(쌓이지 않음). 기간권: 받은 날부터 N일, 끝나면 남은 이용권 크레딧은 사라진다.
//   매달 채우는 기간권(monthly, 2026-12-04 대표님 "기본 1년 이용권을 매달로"): 받을 때 credits, 그 뒤 30일마다 평생권처럼 credits까지 다시 채움(쌓이지 않음), 끝나는 날에 끝.
// - 정책 검사와 회사 AI 15세 상한은 이용권이어도 그대로다 (core.js의 gate가 그대로 돈다).
// - 발행·목록·취소는 관리자 키(비밀값 NADO_ADMIN_KEY)로만. 키 값은 코드·저장소에 넣지 않는다.
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');
const { freeBalance } = require('./credit-lots');

const DAY = 86400000, MONTH = 30 * DAY, FOREVER = 8.64e15;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0·O·1·I 없음 (32글자)
const TRIES = { max: 5, window: 15 * 60000 };
const MAX_DAYS = 1827; // 넣는 기한·기간권 일수 상한 = 5년 (2026-12-03 대표님 "5년으로 바꿔") // 15분에 5번 틀리면 15분 막음
const UNLIMITED = type => type === 'owner' || type === 'free'; // 크레딧 무제한으로 다시 채우는 이용권
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function newCode() {
  const b = crypto.randomBytes(12); // 32글자 = 5비트 → 바이트마다 하위 5비트(256은 32로 나누어떨어져 치우침 없음)
  let s = '';
  for (let i = 0; i < 12; i++) s += ABC[b[i] & 31];
  return 'NADO-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8);
}
// 사람이 옮겨 적은 코드 → 12글자 (띄어쓰기·하이픈·소문자·앞머리 NADO 허용)
function normalize(code) {
  let s = String(code || '').toUpperCase().replace(/[\s-]/g, '');
  if (s.startsWith('NADO') && s.length === 16) s = s.slice(4);
  return s.length === 12 && [...s].every(c => ABC.includes(c)) ? s : null;
}
const hashOf = norm => sha('nado-pass:' + norm);

function createPasses({ store, now, fail, audit, adminKey, alert = () => { } }) {
  const P = pricing.PASSES;
  const all = () => store.passes();
  const view = (hash, p) => ({
    id: p.id, type: p.type, plan: p.plan, credits: p.credits, days: p.days || 0, daily: p.daily || 0, monthly: !!p.monthly, note: p.note || '', tail: p.tail,
    createdAt: p.createdAt, redeemBy: p.redeemBy, usedBy: p.usedBy ? ((store.getUser(p.usedBy) || {}).shownEmail || p.usedBy) : '', usedAt: p.usedAt || 0, revokedAt: p.revokedAt || 0,
    status: p.revokedAt ? 'revoked' : p.usedBy ? 'used' : p.redeemBy < now() ? 'expired' : 'ready',
  });

  // 이용권이 끝나면: 요금제를 받기 전으로 되돌리고 남은 이용권 크레딧을 거둔다
  function end(u, why) {
    const left = Math.min(freeBalance(store, u.email, now()), UNLIMITED(u.pass.type) ? Infinity : u.pass.credits); // 무제한권을 끊으면 채워 둔 크레딧을 모두 거둔다. 산 추가 크레딧은 거두지 않음
    if (left > 0) store.addLedger({ at: now(), email: u.email, kind: 'pass_end', amount: -left, task: u.pass.id });
    audit(u.email, { kind: 'pass_end', pass: u.pass.id, why });
    return store.upsertUser(u.email, { plan: u.pass.prevPlan || 'free', periodEnd: u.pass.prevPeriodEnd || 0, pass: null });
  }
  // 30일마다 채우는 이용권: 평생권, 매달 채우는 기간권
  const refills = p => p.type === 'lifetime' || (p.type === 'days' && !!p.monthly);
  // 요청마다 한 번: 끝났는지·취소됐는지 보고, 평생권·매달 기간권은 30일마다 다시 채운다
  function refresh(u) {
    if (!u || !u.pass) return u;
    const rec = store.getPass(u.pass.hash);
    if (!rec || rec.revokedAt) return end(u, 'revoked');
    if ((u.pass.type === 'days' || u.pass.type === 'free') && u.pass.until && now() >= u.pass.until) return end(u, 'expired');
    if (UNLIMITED(u.pass.type)) return owner(u);
    if (refills(u.pass) && now() - u.pass.refilledAt >= MONTH) {
      const top = u.pass.credits - store.balance(u.email);
      if (top > 0) store.addLedger({ at: now(), email: u.email, kind: 'pass_refill', amount: top, task: u.pass.id });
      const k = Math.floor((now() - u.pass.refilledAt) / MONTH);
      return store.upsertUser(u.email, { pass: { ...u.pass, refilledAt: u.pass.refilledAt + k * MONTH } });
    }
    return u;
  }
  // 대표 무제한권: 잔액이 바닥(OWNER.floor) 아래로 내려가면 다시 채운다 → 크레딧 때문에 막히지 않음.
  // 안전장치(계정이 털렸을 때): 하루(한국 시각) 쓴 크레딧이 OWNER.alertCredits(원가 약 5만 원)를 넘으면 관리자에게 하루 한 번 알림.
  // 분당 요청 수·동시 요청 한도, 정책 검사·15세 상한은 그대로. 이상하면 관리자가 revoke로 바로 끊는다
  // 자유이용권도 같은 길: 하루 한도(daily)가 있으면 그날 쓴 만큼 빼고 한도까지만 채운다 (한도에 닿으면 다음 날까지 크레딧 부족으로 막힘)
  function owner(u) {
    const t = now(), day = Math.floor((t + 9 * 3600000) / DAY);
    const used = -store.ledgerOf(u.email, 2000).filter(r => Math.floor((r.at + 9 * 3600000) / DAY) === day && !/^pass/.test(r.kind)).reduce((s, r) => s + r.amount, 0);
    let patch = null;
    if (used > P.owner.alertCredits && u.pass.alertedDay !== day) {
      alert({ at: t, email: u.email, task: u.pass.type === 'free' ? 'free_pass' : 'owner_pass', reason: 'owner_daily_spend', credits: used, krw: Math.round(used * P.owner.krwPerCredit) });
      audit(u.email, { kind: 'pass_alert', pass: u.pass.id, credits: used });
      patch = { ...u.pass, alertedDay: day };
    }
    const bal = store.balance(u.email), cap = u.pass.daily || 0;
    if (cap) { const top = Math.max(0, cap - used) - bal; if (top > 0) store.addLedger({ at: t, email: u.email, kind: 'pass_refill', amount: top, task: u.pass.id }); }
    else if (bal < P.owner.floor) store.addLedger({ at: t, email: u.email, kind: 'pass_refill', amount: P.owner.floor * 2 - bal, task: u.pass.id });
    return patch ? store.upsertUser(u.email, { pass: patch }) : u;
  }
  // 사용자에게 보여 줄 모습 (평생권은 다음 채움 날짜)
  const status = u => u && u.pass ? {
    type: u.pass.type, plan: u.pass.plan, credits: u.pass.credits, since: u.pass.since, unlimited: UNLIMITED(u.pass.type), daily: u.pass.daily || 0,
    until: u.pass.type === 'days' || u.pass.type === 'free' ? u.pass.until || 0 : 0, monthly: refills(u.pass), nextRefill: refills(u.pass) && (u.pass.type === 'lifetime' || u.pass.refilledAt + MONTH < u.pass.until) ? u.pass.refilledAt + MONTH : 0,
  } : null;

  function redeem(u, code) {
    const t = now(), tr = u.passTries && t - u.passTries.first < TRIES.window ? u.passTries : { n: 0, first: t };
    if (tr.n >= TRIES.max) fail('wait');
    const bad = () => { store.upsertUser(u.email, { passTries: { ...tr, n: tr.n + 1 } }); fail('bad_pass'); };
    const norm = normalize(code);
    if (!norm) bad();
    const hash = hashOf(norm), rec = store.getPass(hash);
    // 없음·취소·남이 쓴 코드는 모두 같은 답 (어떤 코드가 있는지 알려 주지 않는다)
    if (!rec || rec.revokedAt || (rec.usedBy && rec.usedBy !== u.email)) bad();
    if (rec.usedBy === u.email) fail('pass_used');
    if (rec.redeemBy < t) fail('pass_late');
    if (u.pass && (u.pass.type === 'lifetime' || u.pass.type === 'owner' || (u.pass.type === 'free' && !u.pass.until))) fail('pass_active');
    if (u.pass) u = end(u, 'replaced'); // 기간권·기한 있는 자유이용권을 쓰는 중에 새 이용권을 넣으면 새것으로 바꾼다
    store.putPass(hash, { ...rec, usedBy: u.email, usedAt: t });
    const pass = { hash, id: rec.id, type: rec.type, plan: rec.plan, credits: rec.credits, since: t, ...(rec.daily ? { daily: rec.daily } : {}),
      until: (rec.type === 'days' || rec.type === 'free') && rec.days ? t + rec.days * DAY : 0, ...(rec.type === 'days' && rec.monthly ? { monthly: true } : {}), refilledAt: t, prevPlan: u.plan, prevPeriodEnd: u.periodEnd || 0 };
    if (rec.credits) store.addLedger({ at: t, email: u.email, kind: 'pass', amount: rec.credits, task: rec.id });
    audit(u.email, { kind: 'pass_redeem', pass: rec.id, type: rec.type });
    return refresh(store.upsertUser(u.email, { plan: rec.plan, periodEnd: pass.until || FOREVER, pass, passTries: null }));
  }

  // 관리자 확인: 키 해시를 일정 시간 비교. 키가 설정되지 않은 서버에서는 관리자 주소가 없는 것처럼
  function admin(req) {
    if (!adminKey) fail('not_found');
    const m = /^Admin (\S+)$/.exec(req.headers.get('authorization') || '');
    const a = Buffer.from(sha(m ? m[1] : '')), b = Buffer.from(sha(adminKey));
    if (!m || !crypto.timingSafeEqual(a, b)) fail('forbidden');
  }
  function issue(b) {
    const type = ['lifetime', 'days', 'owner', 'free'].includes(b.type) ? b.type : fail('bad_request');
    // 대표 무제한권은 하나만 (취소하지 않은 것이 있으면 새로 못 만듦)
    if (type === 'owner' && ((b.count !== undefined && +b.count !== 1) || all().some(([, p]) => p.type === 'owner' && !p.revokedAt))) fail('bad_request');
    const d = P[type], count = b.count === undefined ? 1 : +b.count;
    const plan = b.plan === undefined ? d.plan : b.plan;
    const credits = type === 'free' ? 0 : b.credits === undefined ? (type === 'lifetime' ? d.monthlyCredits : d.credits) : +b.credits;
    const days = type === 'days' || type === 'free' ? (b.days === undefined ? d.days : +b.days) : 0;
    const daily = type === 'free' ? (b.daily === undefined || b.daily === null || b.daily === '' ? d.daily : +b.daily) : 0;
    const monthly = b.monthly === true || b.monthly === 'true' || b.monthly === 1; // 매달 채움 (기간권만)
    if (monthly && type !== 'days') fail('bad_request');
    const redeemDays = b.redeemDays === undefined ? P.redeemDays : +b.redeemDays;
    if (!Number.isInteger(count) || count < 1 || count > 50 || !pricing.PLANS[plan] || plan === 'free'
      || !Number.isInteger(credits) || credits < 0 || credits > 100000
      || (type === 'days' && (!Number.isInteger(days) || days < 1 || days > MAX_DAYS))
      || (type === 'free' && (!Number.isInteger(days) || days < 0 || days > MAX_DAYS || !Number.isInteger(daily) || daily < 0 || daily > 100000))
      || !Number.isInteger(redeemDays) || redeemDays < 1 || redeemDays > MAX_DAYS) fail('bad_request');
    const note = typeof b.note === 'string' ? b.note.slice(0, 60) : '';
    const out = [];
    for (let i = 0; i < count; i++) {
      let code, hash;
      do { code = newCode(); hash = hashOf(normalize(code)); } while (store.getPass(hash));
      const id = crypto.randomBytes(4).toString('hex');
      store.putPass(hash, { id, type, plan, credits, days, ...(daily ? { daily } : {}), ...(monthly ? { monthly: true } : {}), note, tail: code.slice(-4), createdAt: now(), redeemBy: now() + redeemDays * DAY });
      out.push({ id, code }); // 코드 원문은 이 응답에만 (서버에는 해시만)
    }
    return { type, plan, credits, days, daily, monthly, redeemBy: now() + redeemDays * DAY, codes: out };
  }
  function revoke(id) {
    const hit = all().find(([, p]) => p.id === id);
    if (!hit) fail('not_found');
    if (!hit[1].revokedAt) store.putPass(hit[0], { ...hit[1], revokedAt: now() });
    // 이미 쓴 이용권이면 그 계정의 다음 요청에서 refresh가 끝낸다. 지금 바로 끝내 둔다
    const u = hit[1].usedBy && store.getUser(hit[1].usedBy);
    if (u && u.pass && u.pass.hash === hit[0]) end(u, 'revoked');
    return view(hit[0], store.getPass(hit[0]));
  }

  // 안 쓴 이용권의 넣는 기한을 발행일부터 redeemDays일로 (기간권은 days도 바꿀 수 있음). 쓴 것·취소한 것은 그대로 두고 알려 준다
  function extend(b) {
    const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String))] : [];
    const redeemDays = +b.redeemDays, days = b.days === undefined || b.days === null || b.days === '' ? null : +b.days;
    if (!ids.length || ids.length > 200 || !Number.isInteger(redeemDays) || redeemDays < 1 || redeemDays > MAX_DAYS
      || (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_DAYS))) fail('bad_request');
    const byId = new Map(all().map(([h, p]) => [p.id, [h, p]]));
    const out = { updated: [], skipped: [], notFound: [] };
    for (const id of ids) {
      const hit = byId.get(id);
      if (!hit) { out.notFound.push(id); continue; }
      const [h, p] = hit;
      if (p.revokedAt) { out.skipped.push({ id, why: 'revoked' }); continue; }
      if (p.usedBy) {
        // 이미 넣어 쓰는 기간권: days를 주면 받은 날부터 다시 계산 (2026-12-03 대표님 "응, 늘려"). 넣는 기한은 의미 없으니 그대로
        const u = store.getUser(p.usedBy);
        if (days === null || (p.type !== 'days' && p.type !== 'free') || !u || !u.pass || u.pass.hash !== h) { out.skipped.push({ id, why: 'used' }); continue; }
        const until = u.pass.since + days * DAY;
        store.putPass(h, { ...p, days });
        store.upsertUser(u.email, { pass: { ...u.pass, until }, periodEnd: until });
        audit(u.email, { kind: 'pass_extend', pass: p.id, days });
        out.updated.push({ ...view(h, store.getPass(h)), until });
        continue;
      }
      store.putPass(h, { ...p, redeemBy: p.createdAt + redeemDays * DAY, ...(days !== null && (p.type === 'days' || p.type === 'free') ? { days } : {}) });
      out.updated.push(view(h, store.getPass(h)));
    }
    return out;
  }

  return {
    refresh, status, redeem, admin, issue, revoke, extend,
    list: () => all().map(([h, p]) => view(h, p)).sort((a, b) => b.createdAt - a.createdAt),
  };
}

module.exports = { createPasses, newCode, normalize, ABC, MAX_DAYS };
