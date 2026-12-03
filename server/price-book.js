// 요금표 저장소: pricing.js 기본값 위에 관리자가 고친 값(저장소 meta 'pr')을 덮는다 (2026-12-03 대표님 "어드민 페이지에서 요금제 바꾸면 홈페이지에서 바로 반영되도록").
// get()은 pricing.js와 같은 모양({ PLANS, PACKS, ... })을 돌려준다. 쓰는 곳은 pricing.PLANS 대신 get().PLANS.
// 고칠 수 있는 칸만 받는다(요금·크레딧·한도·편수·용량·판매). 모델·영상 같은 기능 칸은 코드에서만.
'use strict';
const pricing = require('./pricing');

const CLOUD = ['free', 'basic', 'creator', 'studio']; // cloud/server.js CLOUD_PLANS
const META = 'pr';
const LIMIT = { krw: 10000000, credits: 1000000, episodes: 100 };

// 요금제마다 고칠 수 있는 칸 (기본값 모양을 보고 정한다)
function fieldsOf(p) {
  const f = [];
  if (p.krw > 0) f.push('sale', 'krw');
  if ('trialCredits' in p) f.push('trialCredits');
  if ('monthlyCredits' in p && p.krw > 0) f.push('monthlyCredits');
  if (p.period) f.push('allowance', 'episodes');
  if ('cloud' in p) f.push('cloud');
  return f;
}
const EDITABLE = {
  plans: Object.fromEntries(Object.entries(pricing.PLANS).map(([k, p]) => [k, fieldsOf(p)]).filter(([, f]) => f.length)),
  packs: Object.fromEntries(Object.keys(pricing.PACKS).map(k => [k, ['krw', 'credits']])),
};
const DEFAULTS = { plans: pricing.PLANS, packs: pricing.PACKS };

function check(field, v) {
  if (field === 'sale') return typeof v === 'boolean';
  if (field === 'cloud') return CLOUD.includes(v);
  const max = field === 'krw' ? LIMIT.krw : field === 'episodes' ? LIMIT.episodes : LIMIT.credits;
  const min = field === 'krw' || field === 'allowance' || field === 'episodes' || field === 'credits' ? 1 : 0;
  return Number.isInteger(v) && v >= min && v <= max;
}
const valueOf = (group, key, field, ov) => {
  const o = ov[group]?.[key];
  if (o && field in o) return o[field];
  const d = DEFAULTS[group][key][field];
  return field === 'sale' ? d !== false : d;
};

function createPriceBook({ store, fail = e => { throw Object.assign(new Error(e), { code: e }); } }) {
  const read = () => (store.getMeta && store.getMeta(META)) || { plans: {}, packs: {} };

  function get() {
    const ov = read();
    const merge = (group, base) => Object.fromEntries(Object.entries(base).map(([k, p]) => [k, ov[group]?.[k] ? { ...p, ...ov[group][k] } : p]));
    return { ...pricing, PLANS: merge('plans', pricing.PLANS), PACKS: merge('packs', pricing.PACKS) };
  }

  // patch = { plans: { basic: { krw: 12000 } }, packs: { pack100: { credits: 120 } } }. 값이 null이면 기본값으로 되돌림
  function plan(patch) {
    const cur = read(), next = { plans: { ...cur.plans }, packs: { ...cur.packs } }, changes = [];
    if (!patch || typeof patch !== 'object') fail('bad_request');
    for (const group of ['plans', 'packs']) {
      for (const [key, fields] of Object.entries(patch[group] || {})) {
        const allowed = EDITABLE[group][key];
        if (!allowed || !fields || typeof fields !== 'object') fail('bad_request');
        for (const [field, raw] of Object.entries(fields)) {
          if (!allowed.includes(field)) fail('bad_request');
          const from = valueOf(group, key, field, cur);
          const o = { ...(next[group][key] || {}) };
          if (raw === null) delete o[field];
          else {
            const v = field === 'sale' || field === 'cloud' ? raw : +raw;
            if (!check(field, v)) fail('bad_request');
            const d = valueOf(group, key, field, {});
            if (v === d) delete o[field]; else o[field] = v;
          }
          if (Object.keys(o).length) next[group][key] = o; else delete next[group][key];
          const to = valueOf(group, key, field, next);
          if (to !== from) changes.push({ group, key, field, from, to });
        }
      }
    }
    // 헤비 업로더 편수를 바꾸면 한도도 함께 보게: 한도가 편수보다 적으면 거절 (편당 1크레딧도 안 되는 값)
    for (const [key, f] of Object.entries(EDITABLE.plans)) if (f.includes('episodes') && valueOf('plans', key, 'allowance', next) < valueOf('plans', key, 'episodes', next)) fail('bad_request');
    return { next, changes };
  }
  const preview = patch => plan(patch).changes;
  function save(patch, actor, now) {
    const { next, changes } = plan(patch);
    if (changes.length) store.setMeta(META, { ...next, at: now, by: actor });
    return changes;
  }
  // 관리자 화면용: 지금 값·기본값·고칠 수 있는 칸
  function admin() {
    const ov = read(), pick = (group, key) => Object.fromEntries(EDITABLE[group][key].map(f => [f, valueOf(group, key, f, ov)]));
    const pickD = (group, key) => Object.fromEntries(EDITABLE[group][key].map(f => [f, valueOf(group, key, f, {})]));
    const side = g => Object.fromEntries(Object.keys(EDITABLE[g]).map(k => [k, { now: pick(g, k), base: pickD(g, k), ...(g === 'plans' ? { period: DEFAULTS.plans[k].period || 'month', kind: DEFAULTS.plans[k].kind || '' } : {}) }]));
    return { plans: side('plans'), packs: side('packs'), cloud: CLOUD, changedAt: ov.at || 0 };
  }
  return { get, preview, save, admin };
}

module.exports = { createPriceBook, EDITABLE, CLOUD };
