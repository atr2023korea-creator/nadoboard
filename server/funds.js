// 공급사 잔액 지키기 (fal 그림·WaveSpeed 영상·Anthropic 글은 선불이라 잔액이 바닥나면 AI가 멈춘다)
// - 요청마다 공급사 원가(달러, 추정)를 계정·공급사·날짜별로 적는다
// - 1시간마다(Durable Object 알람) 잔액을 본다: 공급사 잔액 API가 있으면 그 값(WaveSpeed), 없으면 "관리자가 적어 둔 충전액 − 그 뒤 쓴 원가"(fal·Anthropic)
// - 잔액 < max(MIN_USD, 최근 3일 하루 평균 × RUNWAY_DAYS)면 관리자 알림 (공급사마다 하루 한 번)
// - 공급사가 잔액 부족으로 거절하면 바로 알림 (core가 크레딧을 돌려주고 사용자에게는 '점검 중' 안내)
// 키 값은 다루지 않는다. 알림은 alert(운영 기록) + 관리자 화면(GET /v1/admin/funds)
'use strict';

const DAY = 86400000, KST = 9 * 3600000;
const PROVIDERS = ['fal', 'wavespeed', 'anthropic'];
const MIN_USD = 20, RUNWAY_DAYS = 3;
const dayOf = t => new Date(t + KST).toISOString().slice(0, 10);

function createFunds({ store, now = () => Date.now(), alert = () => { }, balances = {} }) {
  const get = (k, d) => { const v = store.getMeta(k); return v === null || v === undefined ? d : v; };
  const set = (k, v) => store.setMeta(k, v);

  // 원가 기록: 공급사·날짜 합계, 계정·공급사·달 합계
  function record(provider, usd, email) {
    if (!PROVIDERS.includes(provider) || !(usd > 0)) return;
    const d = dayOf(now());
    set('fd:' + provider + ':' + d, +(get('fd:' + provider + ':' + d, 0) + usd).toFixed(6));
    const m = d.slice(0, 7), k = 'fa:' + email + ':' + provider + ':' + m;
    set(k, +(get(k, 0) + usd).toFixed(6));
    const base = get('fb:' + provider, null);
    if (base) set('fb:' + provider, { ...base, spent: +((base.spent || 0) + usd).toFixed(6) });
  }
  const dailyAvg = provider => {
    let s = 0;
    for (let i = 1; i <= 3; i++) s += get('fd:' + provider + ':' + dayOf(now() - i * DAY), 0);
    return s / 3;
  };
  // 관리자가 충전한 뒤 적어 두는 잔액 (잔액 API가 없는 공급사용)
  // expiring: 그중 기한이 있는 몫 { usd, at } (예: 프로모션 크레딧). 기한 전에는 그 몫부터 쓴다고 보고, 기한이 지나면 남은 몫을 뺀다
  function setBalance(provider, usd, expiring = null) {
    if (!PROVIDERS.includes(provider) || !(usd >= 0)) throw Object.assign(new Error('bad'), { code: 'bad_request' });
    if (expiring && !(expiring.usd >= 0 && expiring.usd <= usd && expiring.at > 0)) throw Object.assign(new Error('bad'), { code: 'bad_request' });
    set('fb:' + provider, { usd, at: now(), spent: 0, ...(expiring ? { expiring } : {}) });
    set('fn:' + provider, null); // 충전했으니 알림 다시 가능
  }
  async function balanceOf(provider) {
    if (balances[provider]) {
      try { const v = await balances[provider](); if (typeof v === 'number') return { usd: v, source: 'api' }; } catch { }
    }
    const b = get('fb:' + provider, null);
    if (!b) return { usd: null, source: 'unknown' };
    const spent = b.spent || 0, ex = b.expiring;
    const lost = ex && now() >= ex.at ? Math.max(0, ex.usd - spent) : 0; // 기한이 지나 사라진 몫
    return { usd: +(b.usd - spent - lost).toFixed(2), source: 'estimate', since: b.at, ...(ex ? { expiring: { usd: +Math.max(0, ex.usd - spent).toFixed(2), at: ex.at, gone: now() >= ex.at } } : {}) };
  }
  function notify(provider, reason, info) {
    const d = dayOf(now()), last = get('fn:' + provider, null);
    if (last && last.day === d && last.reason === reason) return false; // 같은 알림은 하루 한 번
    set('fn:' + provider, { day: d, reason, at: now() });
    const ev = { at: now(), task: 'funds', reason, provider, ...info };
    alert(ev);
    const log = get('fl', []); log.push(ev); set('fl', log.slice(-50));
    return true;
  }
  async function check() {
    const out = [];
    for (const p of PROVIDERS) {
      const b = await balanceOf(p), avg = dailyAvg(p), need = Math.max(MIN_USD, avg * RUNWAY_DAYS);
      const low = b.usd !== null && b.usd < need;
      if (low) notify(p, 'low_balance', { usd: b.usd, need: +need.toFixed(2), avg3: +avg.toFixed(2) });
      out.push({ provider: p, ...b, avg3: +avg.toFixed(2), need: +need.toFixed(2), low });
    }
    set('fc', now());
    return out;
  }
  // 공급사가 잔액 부족으로 거절함 → 바로 알림
  const outOfFunds = provider => notify(provider, 'out_of_funds', {});

  return {
    record, check, setBalance, outOfFunds,
    status: async () => ({ checkedAt: get('fc', 0), providers: await check(), alerts: get('fl', []).slice().reverse() }),
    spentOf: (email, provider, month) => get('fa:' + email + ':' + provider + ':' + month, 0),
  };
}

module.exports = { createFunds, PROVIDERS, MIN_USD, RUNWAY_DAYS };
