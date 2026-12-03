// 같은 requestId 다시 보내기 (편집기는 끊김·시간 초과·wait 응답이면 같은 ID로 다시 보낸다) + /v1/me의 sessionEnds
'use strict';
const { createApp, LIMITS } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const DAY = 86400000;
let clock = 1_800_000_000_000, calls = 0, gate = null;
// 느린 AI: gate가 있으면 풀릴 때까지 기다린다 (첫 요청이 아직 처리 중인 동안 다시 보내기를 흉내)
const slow = { ...mock, name: 'mock', async text(a) { calls++; if (gate) await gate.p; return mock.text(a); }, async image(a) { calls++; if (gate) await gate.p; return mock.image(a); } };
const open = () => { let r; const p = new Promise(x => { r = x; }); gate = { p, release: () => { gate = null; r(); } }; };
const store = createStore();
const handle = createApp({ store, providers: { text: slow, image: { mock: slow } }, now: () => clock, dev: true });
const call = async (method, p, { body, token } = {}) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  const r = await handle(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
  return { status: r.status, j: await r.json() };
};
const bal = () => store.balance('nadori@example.com');

(async () => {
  const code = (await call('POST', '/v1/auth/start', { body: { email: 'nadori@example.com' } })).j.devCode;
  const login = (await call('POST', '/v1/auth/verify', { body: { email: 'nadori@example.com', code } })).j;
  const token = login.token, t0 = clock;
  await call('POST', '/v1/dev/subscribe', { token, body: { plan: 'creator' } });

  /* ===== 1. sessionEnds ===== */
  let r = await call('GET', '/v1/me', { token });
  ok(r.status === 200 && r.j.sessionEnds === t0 + LIMITS.sessionTtl, '/v1/me에 sessionEnds (처음엔 로그인 + 30일)');
  clock += 20 * DAY; r = await call('GET', '/v1/me', { token });
  ok(r.j.sessionEnds === clock + LIMITS.sessionTtl, '쓰면 늘어난 기한을 바로 보여 줌 (지금 + 30일)');
  clock = t0 + 45 * DAY; await call('GET', '/v1/me', { token }); clock = t0 + 70 * DAY; r = await call('GET', '/v1/me', { token });
  ok(r.j.sessionEnds === t0 + LIMITS.sessionMax, '90일 상한: min(expires, created + 90일)');
  clock = t0 + 91 * DAY;
  ok((await call('GET', '/v1/me', { token })).status === 401, '90일이 지나면 로그아웃 (401)');

  const tok2 = (await call('POST', '/v1/auth/verify', { body: { email: 'nadori@example.com', code: (await call('POST', '/v1/auth/start', { body: { email: 'nadori@example.com' } })).j.devCode } })).j.token;

  await call('POST', '/v1/dev/subscribe', { token: tok2, body: { plan: 'creator' } }); // 91일 뒤라 구독 기간이 끝났으므로 다시

  /* ===== 2. 처리 중에 같은 ID 다시 보내기 → wait, 끝난 뒤 다시 보내기 → 같은 결과, 한 번만 차감 ===== */
  for (const [what, path, body] of [
    ['글', '/v1/ai/text', { requestId: 'retry-text-0001', input: '나도리가 펜을 든다' }],
    ['그림', '/v1/ai/image', { requestId: 'retry-image-0001', provider: 'mock', tier: 'preview', prompt: '나도리, 세일러복 단발, 초록 눈' }],
  ]) {
    const b0 = bal(), c0 = calls;
    open();
    const first = call('POST', path, { token: tok2, body }); // 첫 요청: 처리 중 (편집기에선 시간 초과로 끊겼다고 침)
    await new Promise(x => setImmediate(x));
    const again = await call('POST', path, { token: tok2, body });
    ok(again.status === 429 && again.j.error === 'wait', `${what}: 처리 중에 같은 requestId → wait(429)`);
    gate.release();
    const a = await first;
    ok(a.status === 200 && bal() === b0 - a.j.cost, `${what}: 첫 요청 끝 → ${a.j.cost} 크레딧 한 번 차감`);
    const b = await call('POST', path, { token: tok2, body });
    ok(b.status === 200 && JSON.stringify(b.j) === JSON.stringify(a.j), `${what}: 끝난 뒤 같은 requestId → 처음 결과 그대로`);
    const c = await call('POST', path, { token: tok2, body });
    ok(c.status === 200 && bal() === b0 - a.j.cost && calls === c0 + 1, `${what}: 몇 번 다시 보내도 AI는 한 번, 크레딧도 한 번`);
  }

  /* ===== 3. 동시에 여러 번 (끊김 재시도가 겹침) ===== */
  { const body = { requestId: 'retry-burst-0001', input: '나도리 동시 요청' }, b0 = bal(), c0 = calls;
    open();
    const all = [call('POST', '/v1/ai/text', { token: tok2, body })];
    await new Promise(x => setImmediate(x));
    for (let i = 0; i < 4; i++) all.push(call('POST', '/v1/ai/text', { token: tok2, body }));
    await new Promise(x => setImmediate(x)); gate.release();
    const rs = await Promise.all(all), done = rs.filter(x => x.status === 200);
    ok(done.length === 1 && rs.filter(x => x.j.error === 'wait').length === 4 && calls === c0 + 1 && bal() === b0 - done[0].j.cost, '동시에 5번 → 1번만 처리·차감, 나머지 4번은 wait'); }

  /* ===== 4. 다른 사람이 같은 requestId를 써도 섞이지 않음 ===== */
  { const c2 = (await call('POST', '/v1/auth/start', { body: { email: 'other@example.com' } })).j.devCode;
    const t3 = (await call('POST', '/v1/auth/verify', { body: { email: 'other@example.com', code: c2 } })).j.token;
    const b0 = bal(), o0 = store.balance('other@example.com');
    const r3 = await call('POST', '/v1/ai/text', { token: t3, body: { requestId: 'retry-text-0001', input: '다른 사람' } });
    ok(r3.status === 200 && store.balance('other@example.com') === o0 - r3.j.cost && bal() === b0, '다른 계정의 같은 requestId는 따로 처리·따로 차감'); }

  /* ===== 5. 서버가 도중에 멈춰 처리 중으로 남은 것: 15분 뒤 같은 ID → 실패로 끝냄 (끝없는 wait 막기) ===== */
  { const key = 'nadori@example.com:retry-stuck-0001', b0 = bal(), body = { requestId: 'retry-stuck-0001', input: '나도리' };
    store.setRequest(key, { pending: true, at: clock });
    ok((await call('POST', '/v1/ai/text', { token: tok2, body })).j.error === 'wait', '멈춘 요청: 15분 전에는 wait');
    clock += 16 * 60000;
    const s = await call('POST', '/v1/ai/text', { token: tok2, body });
    ok(s.status === 502 && s.j.error === 'ai_failed' && bal() === b0, '15분 넘으면 ai_failed(편집기가 재시도 멈춤), 저절로 다시 돌려 빼지 않음');
    store.setRequest('nadori@example.com:retry-old-0001', { pending: true }); // 예전 기록(at 없음)도 풀림
    ok((await call('POST', '/v1/ai/text', { token: tok2, body: { requestId: 'retry-old-0001', input: 'x' } })).j.error === 'ai_failed', '시각 없는 예전 처리 중 기록도 풀림'); }
})();
