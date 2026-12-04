// 매달 채우는 기간권 (2026-12-04 대표님 "기본 1년 이용권을 매달로"): 받을 때 credits, 30일마다 credits까지 다시 채움(쌓이지 않음), 끝나는 날에 끝.
// 예전 기간권(한 번에 주고 다시 채우지 않음)은 그대로.
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const tool = require('../server/tools/pass');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const DAY = 86400000, ADMIN = require('crypto').randomBytes(32).toString('base64');
let clock = 1_800_000_000_000;
const mk = store => {
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, adminKey: ADMIN });
  return async (method, p, { body, token, admin } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    if (admin) headers.authorization = 'Admin ' + admin;
    const r = await h(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
};

(async () => {
  for (const [label, store] of [['메모리', createStore()], ['kv(실제 서버 저장소)', createKvStore(memKv())]]) {
    const call = mk(store);
    const login = async email => {
      const s = await call('POST', '/v1/auth/start', { body: { email } });
      const v = await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } });
      clock += 61000;
      return v.j.token;
    };
    const spend = (email, n) => store.addLedger({ at: clock, email, kind: 'settle', amount: -n, task: 'text', ref: 'm-' + clock });

    /* 1. 발행: basic · 365일 · 매달 250 */
    let r = await call('POST', '/v1/admin/passes', { admin: ADMIN, body: { type: 'days', plan: 'basic', days: 365, credits: 250, monthly: true, note: '기본 1년(매달)' } });
    ok(r.status === 200 && r.j.monthly === true && r.j.days === 365 && r.j.credits === 250 && r.j.plan === 'basic', `[${label}] 발행: 기본·365일·매달 250`);
    const code = r.j.codes[0].code, id = r.j.codes[0].id;
    ok((await call('POST', '/v1/admin/passes', { admin: ADMIN, body: { type: 'lifetime', monthly: true } })).status === 400, `[${label}] 매달 채움은 기간권만`);
    const list = (await call('GET', '/v1/admin/passes', { admin: ADMIN })).j.items;
    ok(list.find(p => p.id === id).monthly === true, `[${label}] 목록에 매달 표시`);

    /* 2. 넣기 → 250, 30일마다 250까지 다시 (쌓이지 않음) */
    const email = 'monthly-' + label.length + '@example.com';
    let tok = await login(email);
    const before = (await call('GET', '/v1/me', { token: tok })).j.credits;
    r = await call('POST', '/v1/pass/redeem', { token: tok, body: { code } });
    const since = clock;
    ok(r.status === 200 && r.j.plan === 'basic' && r.j.credits === before + 250 && r.j.pass.monthly === true && r.j.pass.until === since + 365 * DAY, `[${label}] 넣으면 기본 요금제·250 크레딧·365일`);
    ok(r.j.pass.nextRefill === since + 30 * DAY, `[${label}] 다음 채움 날짜 = 30일 뒤`);
    spend(email, 200);
    clock += 29 * DAY;
    ok((await call('GET', '/v1/me', { token: tok })).j.credits === before + 50, `[${label}] 30일 전에는 다시 채우지 않음`);
    clock += 1 * DAY + 1000;
    let me = (await call('GET', '/v1/me', { token: tok })).j;
    ok(me.credits === 250 && me.pass.nextRefill === since + 60 * DAY, `[${label}] 30일 뒤 250까지 다시 채움, 다음 채움 60일째`);
    clock += 30 * DAY;
    me = (await call('GET', '/v1/me', { token: tok })).j;
    ok(me.credits === 250, `[${label}] 안 쓰면 쌓이지 않음 (그대로 250)`);
    // 석 달 동안 안 들어와도 한 번만 채움
    spend(email, 250);
    clock += 95 * DAY; tok = await login(email);
    me = (await call('GET', '/v1/me', { token: tok })).j;
    const nr = me.pass.nextRefill;
    ok(me.credits === 250 && nr > clock && nr - clock <= 30 * DAY && (nr - since) % (30 * DAY) === 0, `[${label}] 오래 안 들어와도 250까지 한 번, 채움 날짜는 30일 간격 그대로`);
    // 끝나는 날
    clock = since + 365 * DAY - 120000; tok = await login(email); // 로그인이 61초 흐르게 함
    me = (await call('GET', '/v1/me', { token: tok })).j;
    ok(me.plan === 'basic' && me.pass && me.pass.nextRefill === 0, `[${label}] 마지막 달: 끝나는 날 뒤 채움 날짜는 안 보임`);
    clock += 60000;
    me = (await call('GET', '/v1/me', { token: tok })).j;
    ok(me.plan === 'free' && !me.pass && me.credits <= before, `[${label}] 365일 뒤 끝: 무료로, 이용권 크레딧 거둠`);

    /* 3. 예전 기간권(일시 지급)은 그대로 */
    r = await call('POST', '/v1/admin/passes', { admin: ADMIN, body: { type: 'days', plan: 'basic', days: 365, credits: 250 } });
    ok(r.j.monthly === false, `[${label}] monthly 없이 발행하면 일시 지급 기간권`);
    const e2 = 'oneshot-' + label.length + '@example.com';
    let t2 = await login(e2);
    const b2 = (await call('GET', '/v1/me', { token: t2 })).j.credits;
    const rr = await call('POST', '/v1/pass/redeem', { token: t2, body: { code: r.j.codes[0].code } });
    ok(rr.j.pass.monthly === false && rr.j.pass.nextRefill === 0, `[${label}] 일시 지급 기간권: 다음 채움 없음`);
    spend(e2, 200);
    clock += 31 * DAY; t2 = await login(e2);
    ok((await call('GET', '/v1/me', { token: t2 })).j.credits === b2 + 50, `[${label}] 일시 지급 기간권은 30일이 지나도 다시 채우지 않음`);
  }

  /* 4. 발행 도구 --monthly */
  const viaApp = mk(createStore()), lines = [];
  const fakeFetch = async (u, init) => {
    const p = new URL(u).pathname, x = await viaApp(init.method, p, { body: init.body && JSON.parse(init.body), admin: init.headers.authorization.slice(6) });
    return { ok: x.status < 300, status: x.status, json: async () => x.j };
  };
  ok(tool.parse(['issue', '--monthly', '--note', '기본']).monthly === true && tool.parse(['issue', '--monthly', '--note', '기본']).note === '기본', '도구: --monthly는 값 없는 스위치 (다음 옵션을 먹지 않음)');
  const out = await tool.main(['issue', '--type', 'days', '--plan', 'basic', '--days', '365', '--credits', '250', '--monthly', '--note', '기본 1년'], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(out.monthly === true && /365일 · 매달 250 크레딧/.test(lines[0]), '도구: 발행 문구 "365일 · 매달 250 크레딧"');
  lines.length = 0;
  await tool.main(['issue', '--type', 'days', '--days', '7', '--credits', '500'], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(/7일 · 500 크레딧/.test(lines[0]) && !/매달/.test(lines[0]), '도구: 일시 지급 기간권 문구는 그대로');
  lines.length = 0;
  await tool.main(['list'], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(lines.some(l => /기간권\(365일 · 매달 250\)/.test(l)) && lines.some(l => /기간권\(7일 · 500\)/.test(l)), '도구 목록: 매달 여부·일수·크레딧 표시');
})();
