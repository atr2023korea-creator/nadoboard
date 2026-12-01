// 공급사 잔액 지키기: 원가 기록(계정·공급사별), 잔액 확인(실제 API/추정), 기준 아래면 하루 한 번 알림, 잔액 바닥 거절은 환불 + '점검 중' + 바로 알림
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const { createFunds, MIN_USD } = require('../server/funds');
const { createFal } = require('../server/providers/fal');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const tool = require('../server/tools/funds');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const DAY = 86400000, ADMIN = require('crypto').randomBytes(32).toString('base64');

(async () => {
  /* 1. 모듈 */
  let t = Date.UTC(2027, 0, 10, 3), wsBal = 100;
  const alerts = [], st = createKvStore(memKv());
  const f = createFunds({ store: st, now: () => t, alert: e => alerts.push(e), balances: { wavespeed: async () => wsBal } });
  f.record('fal', 3, 'a@x.com'); f.record('fal', 2, 'b@x.com'); f.record('anthropic', 1, 'a@x.com');
  ok(f.spentOf('a@x.com', 'fal', '2027-01') === 3 && f.spentOf('b@x.com', 'fal', '2027-01') === 2, '원가를 계정·공급사·달별로 기록');
  let s = await f.check();
  ok(s.find(p => p.provider === 'wavespeed').usd === 100 && s.find(p => p.provider === 'wavespeed').source === 'api', '잔액 API가 있으면 실제 잔액 (WaveSpeed)');
  ok(s.find(p => p.provider === 'fal').source === 'unknown' && !alerts.length, '충전액을 모르면 알리지 않음 (모름으로 표시)');
  f.setBalance('fal', 30);
  for (let d = 1; d <= 3; d++) { t += DAY; f.record('fal', 4, 'a@x.com'); }
  t += DAY;
  s = await f.check();
  const fal = s.find(p => p.provider === 'fal');
  ok(fal.source === 'estimate' && fal.usd === 18 && fal.avg3 === 4 && fal.need === MIN_USD && fal.low, '추정 잔액 = 적어 둔 충전액 − 그 뒤 쓴 원가, 기준(max(20, 3일치)) 아래면 낮음');
  ok(alerts.length === 1 && alerts[0].provider === 'fal' && alerts[0].reason === 'low_balance', '관리자 알림 (잔액 적음)');
  await f.check();
  ok(alerts.length === 1, '같은 알림은 하루 한 번');
  wsBal = 5; await f.check();
  ok(alerts.length === 2 && alerts[1].provider === 'wavespeed', '실제 잔액이 기준 아래여도 알림 (WaveSpeed)');
  t += DAY; await f.check();
  ok(alerts.length === 4, '다음 날 다시 알림 (아직 충전 안 함)');
  f.setBalance('fal', 200); await f.check();
  ok(!alerts.slice(4).some(a => a.provider === 'fal'), '충전한 뒤 적어 두면 알림이 멈춤');

  /* 2. 서버: 잔액 바닥 거절 → 환불 + 점검 중 + 바로 알림 */
  let mode = 'ok';
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const fakeFetch = async url => {
    if (url.startsWith('https://cdn')) return new Response(PNG, { headers: { 'content-type': 'image/png' } });
    if (mode === 'broke') return new Response(JSON.stringify({ detail: 'User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.' }), { status: 403 });
    return new Response(JSON.stringify({ images: [{ url: 'https://cdn/x.png', content_type: 'image/png' }] }));
  };
  const alerts2 = [], store = createKvStore(memKv());
  const app = createApp({ store, providers: { text: mock, image: createFal({ apiKey: 'k', fetch: fakeFetch }) }, dev: true, adminKey: ADMIN, alert: e => alerts2.push(e) });
  const call = async (m, p, body, token, admin) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(admin ? { authorization: 'Admin ' + admin } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: await x.json() }; };
  const s1 = await call('POST', '/v1/auth/start', { email: 'u@x.com' });
  const tok = (await call('POST', '/v1/auth/verify', { email: 'u@x.com', code: s1.j.devCode })).j.token;
  let r = await call('POST', '/v1/ai/image', { prompt: '고양이', requestId: 'funds-img-01' }, tok);
  ok(r.status === 200 && app.funds.spentOf('u@x.com', 'fal', new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7)) === pricing.PROVIDER_USD['seedream-5-lite'], '서버: 그림 한 장 원가($0.035)를 fal·계정별로 기록');
  mode = 'broke';
  const before = r.j.credits;
  r = await call('POST', '/v1/ai/image', { prompt: '고양이 2', requestId: 'funds-img-02' }, tok);
  ok(r.status === 503 && r.j.error === 'maintenance' && /점검/.test(r.j.message) && /빠지지 않았/.test(r.j.message), '서버: fal 잔액 바닥 → 사용자에게는 "점검 중" (503)');
  ok((await call('GET', '/v1/me', null, tok)).j.credits === before, '서버: 크레딧은 빠지지 않음 (환불)');
  ok(alerts2.some(a => a.reason === 'out_of_funds' && a.provider === 'fal'), '서버: 관리자에게 바로 알림 (잔액 바닥)');
  ok(!store.policyLogOf('u@x.com').length, '서버: 잔액 바닥은 사용자 거절 횟수에 세지 않음');

  /* 3. 관리자 화면·도구 */
  ok((await call('GET', '/v1/admin/funds', null, tok)).status === 403, '관리자 키 없으면 잔액을 볼 수 없음');
  r = await call('POST', '/v1/admin/funds', { provider: 'fal', usd: 50 }, null, ADMIN);
  ok(r.status === 200 && r.j.providers.find(p => p.provider === 'fal').usd === 50 && r.j.alerts.some(a => a.reason === 'out_of_funds'), '관리자: 충전액 적어 두기·최근 알림 보기');
  const lines = [];
  const viaApp = async (u, init) => { const x = await app(new Request(u.replace('http://localhost:8787', 'http://x'), init)); return { ok: x.ok, status: x.status, json: () => x.json() }; };
  await tool.main(['status'], { fetch: viaApp, log: l => lines.push(l), key: ADMIN });
  ok(lines.some(l => /그림\(fal\): 잔액 \$50 \(추정\)/.test(l)) && lines.some(l => /잔액 바닥/.test(l)), '도구: funds.js status');

  /* 4. 저장소 없이(메모리 시험판)도 돈다 */
  const app2 = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true });
  ok(app2.funds, '메모리 저장소에서도 잔액 감시가 켜짐');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 기한이 있는 몫(프로모션 크레딧): 기한 전에는 그 몫부터 쓰고, 기한이 지나면 남은 몫을 뺀다
(async () => {
  let t = Date.UTC(2027, 1, 1);
  const st = createKvStore(memKv()), f = createFunds({ store: st, now: () => t });
  f.setBalance('anthropic', 134.82, { usd: 119.82, at: t + 10 * DAY });
  f.record('anthropic', 20, 'a@x.com');
  let p = (await f.check()).find(x => x.provider === 'anthropic');
  ok(p.usd === 114.82 && p.expiring.usd === 99.82 && !p.expiring.gone, '기한 전: 전체에서 쓴 만큼 뺌, 기한 있는 몫 남은 값 표시');
  t += 11 * DAY;
  p = (await f.check()).find(x => x.provider === 'anthropic');
  ok(p.usd === 15 && p.expiring.gone, '기한 뒤: 남은 프로모션 몫이 빠지고 구매분만 남음');
  let e = null; try { f.setBalance('anthropic', 10, { usd: 20, at: t }); } catch (x) { e = x; }
  ok(e && e.code === 'bad_request', '기한 있는 몫이 전체보다 크면 거절');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
