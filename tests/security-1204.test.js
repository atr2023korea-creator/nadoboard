// 보안 점검 2026-12-04 서버 고침 시험 (보안점검-1204.md "## 서버")
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const limits = require('../server/limits');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const HOUR = 3600000;

const mkCall = h => async (method, p, { body, token, headers = {}, raw } = {}) => {
  const init = { method, headers: { 'content-type': 'application/json', ...headers, ...(token ? { authorization: 'Bearer ' + token } : {}) } };
  if (raw !== undefined) { init.body = raw; init.duplex = 'half'; } else if (body) init.body = JSON.stringify(body);
  const r = await h(new Request('http://x' + p, init));
  let j = null; try { j = await r.json(); } catch { }
  return { status: r.status, j };
};
const login = async (call, email) => {
  const s = await call('POST', '/v1/auth/start', { body: { email } });
  return (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token;
};
const chunks = (n, size) => new ReadableStream({ start(c) { for (let i = 0; i < n; i++) c.enqueue(new Uint8Array(size).fill(32)); c.close(); } });

(async () => {
  /* 1-1. 본문 크기 한도 */
  ok(limits.limitOf('/v1/auth/start') === 64 * 1024 && limits.limitOf('/v1/ai/text') === 16 * 1024 * 1024 && limits.limitOf('/v1/cloud/files/a') === 100 * 1024 * 1024 && limits.limitOf('/v1/whatever') === 1024 * 1024, '주소별 한도 (로그인 64KB·글 AI 16MB·클라우드 100MB·그 밖 1MB)');
  const big = new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-length': String(65 * 1024) }, body: 'x' });
  const lr = limits.limitRequest(big, { 'access-control-allow-origin': 'https://nadotool.com' });
  ok(lr.res && lr.res.status === 413 && lr.res.headers.get('access-control-allow-origin') === 'https://nadotool.com', '입구: content-length가 한도를 넘으면 바로 413 (CORS 머리 함께)');
  ok(limits.limitRequest(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-length': 'abc' }, body: 'x' })).res.status === 413, '입구: 이상한 content-length도 413');
  ok(limits.limitRequest(new Request('http://x/v1/me')).req, 'GET은 그대로 통과');

  for (const [label, store] of [['메모리', createStore()], ['kv', createKvStore(memKv())]]) {
    const call = mkCall(createApp({ store, providers: { text: mock, image: { mock } }, dev: true }));
    let r = await call('POST', '/v1/auth/start', { raw: chunks(80, 1024) }); // 길이를 밝히지 않은 80KB
    ok(r.status === 413 && r.j.error === 'too_big', `[${label}] 길이 안 밝힌(chunked) 80KB 로그인 본문 → 413 too_big`);
    r = await call('POST', '/v1/auth/start', { raw: chunks(1, 200), headers: {} });
    ok(r.status === 400, `[${label}] 한도 안의 작은 본문은 평소처럼 처리 (빈칸 JSON → 400)`);
    const tok = await login(call, 'big-' + label + '@example.com');
    r = await call('POST', '/v1/ai/text', { token: tok, raw: chunks(17, 1024 * 1024) });
    ok(r.status === 413, `[${label}] 글 AI 17MB → 413`);
    r = await call('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스', requestId: 'small-req-' + label.length } });
    ok(r.status === 200, `[${label}] 보통 글 AI 요청은 그대로 됨`);
  }

  /* 1-2. 서버가 다시 켜지면 남은 예약 돌려주기 */
  for (const [label, mkStore] of [['메모리', () => createStore()], ['kv', () => createKvStore(memKv())]]) {
    const store = mkStore();
    let clock = 1_800_000_000_000;
    const hang = { text: () => new Promise(() => { }) }; // 끝나지 않는 AI (서버가 도중에 죽은 것처럼)
    const app1 = createApp({ store, providers: { text: hang, image: { mock } }, now: () => clock, dev: true });
    const call1 = mkCall(app1), email = 'restart-' + label + '@example.com';
    const tok = await login(call1, email);
    const credits = async c => (await c('GET', '/v1/me', { token: tok })).j.credits;
    const before = await credits(call1);
    call1('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스', requestId: 'hang-req-' + label.length } }); // 기다리지 않음
    await new Promise(r => setTimeout(r, 20));
    const held = await credits(call1);
    ok(held < before && store.requestsWith('hold:').length === 1, `[${label}] AI 도중: 크레딧 예약됨·예약 표시 남음`);
    ok(app1.recover().refunded === 0 && await credits(call1) === held, `[${label}] 같은 서버, 2시간 안: 진행 중으로 보고 돌려주지 않음`);
    // 이미 확정된 예약 표시가 남은 경우(확정 직후 죽음): 두 번 돌려주지 않음
    store.addLedger({ at: clock, email, kind: 'hold', amount: -5, task: 'text', ref: 'done-ref' });
    store.addLedger({ at: clock, email, kind: 'settle', amount: 2, task: 'text', ref: 'done-ref', cost: 3 });
    store.setRequest('hold:done-ref', { email, task: 'text', hold: 5, at: clock });
    // 다시 켜짐 (배포)
    clock += 60000;
    const app2 = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true });
    const out = app2.recover();
    const call2 = mkCall(app2);
    ok(out.refunded === 1 && await credits(call2) === before - 3, `[${label}] 다시 켜지면 앞 서버의 예약을 돌려줌 (확정된 것은 두 번 안 돌려줌)`);
    ok(store.requestsWith('hold:').length === 0, `[${label}] 예약 표시 지워짐`);
    ok(app2.recover().refunded === 0, `[${label}] 다시 불러도 또 돌려주지 않음`);
    const led = store.ledgerOf(email, 50).find(x => x.why === 'server_restart');
    ok(led && led.kind === 'refund', `[${label}] 기록에 '서버 다시 켜짐' 환불`);
    // 같은 서버에서 2시간 넘게 남은 예약도 돌려줌
    store.addLedger({ at: clock, email, kind: 'hold', amount: -7, task: 'text', ref: 'stuck-ref' });
    store.setRequest('hold:stuck-ref', { email, task: 'text', hold: 7, at: clock });
    clock += 2 * HOUR + 1000;
    ok(app2.recover().refunded === 1, `[${label}] 같은 서버여도 2시간 넘게 남은 예약은 돌려줌`);
    // 진행 중 작업(영상 등)은 실패로 끝냄
    store.putJob('job-x', { id: 'job-x', email, status: 'running', at: clock });
    store.setRequest('hold:job-ref', { email, task: 'video', hold: 0, at: clock - 3 * HOUR, job: 'job-x' });
    const o3 = app2.recover();
    const j = store.getJob('job-x');
    ok(o3.jobs === 1 && j.status === 'failed' && j.why && j.why.reason === 'server_restart', `[${label}] 진행 중이던 작업은 실패(서버 다시 켜짐)로 끝냄`);
    // 정상 흐름은 표시를 남기지 않음
    const t2 = await login(call2, 'normal-' + label + '@example.com');
    await call2('POST', '/v1/ai/text', { token: t2, body: { task: 'outline', input: '시놉시스', requestId: 'norm-req-' + label.length } });
    await call2('POST', '/v1/ai/text', { token: t2, body: { task: 'outline', input: '#실패', requestId: 'fail-req-' + label.length } });
    ok(store.requestsWith('hold:').length === 0, `[${label}] 성공·실패한 요청은 예약 표시를 남기지 않음`);
  }

  /* 2. 그림 공급사(b.provider)로 싼 등급에 비싼 모델 쓰기 막기 */
  {
    const codes = {}, store = createStore();
    const imgs = { 'seedream-5-lite': mock, 'nano-banana-2': mock, 'flux-klein-lora': mock, mock };
    const call = mkCall(createApp({ store, providers: { text: mock, image: imgs }, dev: false, emailLogin: true, sendCode: async (e, c) => { codes[e] = c; } }));
    const email = 'prov@example.com';
    await call('POST', '/v1/auth/start', { body: { email } });
    const tok = (await call('POST', '/v1/auth/verify', { body: { email, code: codes[email] } })).j.token;
    store.addLedger({ at: Date.now(), email, kind: 'pass', amount: 500, ref: 'grant-prov' }); // 시험용 크레딧
    const cr = async () => (await call('GET', '/v1/me', { token: tok })).j.credits;
    let n = 0;
    const img = async extra => { const b0 = await cr(); const r = await call('POST', '/v1/ai/image', { token: tok, body: { prompt: '고양이', requestId: 'prov-req-' + (++n), ...extra } }); return { r, spent: b0 - await cr() }; };
    let x = await img({ tier: 'preview' });
    ok(x.r.status === 200 && x.spent === 5, '미리보기 기본(seedream) = 5');
    x = await img({ tier: 'preview', provider: 'nano-banana-2' });
    ok(x.r.status === 200 && x.spent === 14, '미리보기 + nano-banana-2 → 고급 값 14 (예전엔 5)');
    x = await img({ tier: 'preview', provider: 'nano-banana-2', size: '800x1200' });
    ok(x.r.status === 200 && x.spent === 21, '크기 지정 + nano-banana-2 → 21');
    x = await img({ tier: 'high', provider: 'seedream-5-lite' });
    ok(x.r.status === 200 && x.spent === 14, '고급 등급에 싼 공급사를 골라도 고급 값 (비싼 쪽)');
    for (const p of ['flux-klein-lora', 'mock', 'constructor', '__proto__', 'toString', 123]) {
      x = await img({ tier: 'preview', provider: p });
      ok(x.r.status === 400 && x.spent === 0, '실제 서버: 등급 기본 공급사가 아닌 ' + JSON.stringify(p) + ' → 400, 크레딧 그대로');
    }
    const v = await call('POST', '/v1/ai/video', { token: tok, body: { prompt: 'a', provider: 'constructor', image: 'x', requestId: 'prov-vid-1' } });
    ok(v.status !== 500, '영상 공급사 이름이 constructor여도 500이 아님 (' + v.status + ')');
  }

  /* 3·4. 나도컷: 막힌 화 다시 올리기·막힌 계정 새 작품·계정별 하루 올리기 한도·매일 정리 */
  {
    const crypto = require('crypto');
    const { createPub, LIMITS } = require('../pub/server');
    const { createPubStore } = require('../pub/store');
    const { createKvPubStore } = require('../pub/store-kv');
    const fakeR2 = () => { const m = new Map(); return { m, put: async (k, b) => { m.set(k, b); }, get: async k => m.get(k) || null, delete: async k => { m.delete(k); } }; };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const webp = x => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(x)]);
    const sha = b => crypto.createHash('sha256').update(b).digest('hex');
    for (const [label, pstore] of [['메모리', createPubStore()], ['kv', createKvPubStore(memKv(), fakeR2())]]) {
      let clock = 1_800_000_000_000;
      const pub = createPub({ store: pstore, now: () => clock });
      const users = { a: { email: 'bad@example.com' }, b: { email: 'good@example.com' } };
      const call = async (method, p, { as, body, raw } = {}) => {
        const init = { method }; if (raw) init.body = raw; else if (body !== undefined) init.body = JSON.stringify(body);
        const req = new Request('http://localhost' + p, init);
        const ctx = { json, can: () => true, auth: () => { if (!as) { const e = new Error('login'); e.login = true; throw e; } return users[as]; } };
        const r = await pub.handle(req, new URL(req.url), ctx); let j = null; try { j = await r.json(); } catch { } return { status: r.status, j };
      };
      const T = m => '[' + label + '] ' + m;
      const pic = webp('pic-' + label), h = sha(pic);
      await call('PUT', '/v1/pub/blobs/' + h, { as: 'a', raw: pic });
      await call('POST', '/v1/pub/works', { as: 'a', body: { slug: 'w1', title: '작품', pen: '가', rights: true } });
      await call('PUT', '/v1/pub/works/w1/episodes/1', { as: 'a', body: { title: '1화', images: ['assets/' + h + '.webp'] } });
      await call('PUT', '/v1/pub/works/w1/episodes/2', { as: 'a', body: { title: '2화', images: ['assets/' + h + '.webp'] } });
      pub.admin.block('w1', 1);
      let r = await call('PUT', '/v1/pub/works/w1/episodes/1', { as: 'a', body: { title: '1화 다시', images: ['assets/' + h + '.webp'] } });
      ok(r.j.status === 'blocked' && (await call('GET', '/v1/pub/works/w1/1')).status === 404, T('막힌 화를 다시 올려도 공개 안 됨 (예전: 다시 공개됨)'));
      ok(pstore.getEp('w1', 1).status === 'review' && pstore.getEp('w1', 1).blocked === true, T('다시 올린 막힌 화는 막힌 채 검토 대기'));
      pstore.putEp('w1', 1, { ...pstore.getEp('w1', 1), status: 'ready' }); // 옛 자료(막힘 + ready)도
      ok((await call('GET', '/v1/pub/works/w1/1')).status === 404 && !(await call('GET', '/v1/pub/works/w1')).j.episodes.some(e => e.n === 1), T('막힘 표시가 있으면 status가 ready여도 독자에게 안 보임'));
      pub.admin.unblock('w1', 1);
      ok((await call('GET', '/v1/pub/works/w1/1')).status === 200, T('운영자가 풀면 공개'));
      // 작품째 막힌 계정이 새로 올려도 바로 공개 (2026-12-05 대표님 "다 승인하고 바로 올려 나중에 문제되면 그때 내리던지" — 예전: 검토 대기). 운영자가 다시 막을 수 있음
      pub.admin.block('w1');
      await call('DELETE', '/v1/pub/works/w1', { as: 'a' });
      r = await call('POST', '/v1/pub/works', { as: 'a', body: { slug: 'w2', title: '새 작품', pen: '가', rights: true } });
      ok(r.status === 201 && r.j.status === 'live', T('막힌 작품이 있는 계정의 새 작품도 바로 공개'));
      r = await call('PUT', '/v1/pub/works/w2/episodes/1', { as: 'a', body: { title: '1화', images: ['assets/' + h + '.webp'] } });
      ok(r.j.status === 'live' && (await call('GET', '/v1/pub/works/w2/1')).status === 200, T('그 화도 바로 공개'));
      pub.admin.block('w2');
      ok((await call('GET', '/v1/pub/works/w2/1')).status === 404, T('운영자가 막으면(내리기) 안 보임'));
      r = await call('POST', '/v1/pub/works', { as: 'b', body: { slug: 'w3', title: '착한 작품', pen: '나', rights: true } });
      ok(r.j.status === 'live', T('다른(막힌 적 없는) 계정은 바로 공개'));
      pub.admin.unblock('w2');
      ok((await call('GET', '/v1/pub/works/w2/1')).status === 200, T('운영자가 새 작품을 풀면 그 화도 공개'));

      // 4. 하루 올리기 한도 (개수)
      const save = LIMITS.dayFiles; LIMITS.dayFiles = 3;
      let codes = [];
      for (let i = 0; i < 4; i++) { const b = webp('f' + i + label); codes.push((await call('PUT', '/v1/pub/blobs/' + sha(b), { as: 'b', raw: b })).status); }
      ok(codes.join() === '200,200,200,429', T('계정당 하루 그림 개수 한도 → 429 daily_upload (' + codes.join() + ')'));
      const again = webp('f0' + label);
      ok((await call('PUT', '/v1/pub/blobs/' + sha(again), { as: 'b', raw: again })).status === 429, T('한도 넘으면 이미 있는 그림도 그날은 거절'));
      const other = webp('o' + label);
      ok((await call('PUT', '/v1/pub/blobs/' + sha(other), { as: 'a', raw: other })).status === 200, T('다른 계정은 따로 셈'));
      clock += 86400000; pub.tidy();
      const next = webp('next' + label);
      ok((await call('PUT', '/v1/pub/blobs/' + sha(next), { as: 'b', raw: next })).status === 200, T('다음 날 다시 올릴 수 있음'));
      ok(pstore.uploadsOf(new Date(clock - 86400000 + 9 * 3600000).toISOString().slice(0, 10), 'good@example.com').n === 0, T('tidy가 지난날 올린 양 기록을 지움'));
      LIMITS.dayFiles = save;
      // 바이트 한도
      const saveB = LIMITS.dayBytes;
      const b1 = webp('x'.repeat(20) + label), b2 = webp('y'.repeat(20) + label); LIMITS.dayBytes = b1.length + 5;
      codes = [(await call('PUT', '/v1/pub/blobs/' + sha(b1), { as: 'a', raw: b1 })).status, (await call('PUT', '/v1/pub/blobs/' + sha(b2), { as: 'a', raw: b2 })).status];
      ok(codes.join() === '200,429', T('계정당 하루 바이트 한도 → 429 (' + codes.join() + ')'));
      LIMITS.dayBytes = saveB;
    }
  }

  /* 5. 글 AI 예약이 실제 값보다 작지 않게 (한글 1글자 ≈ 1토큰, 그림) */
  {
    const pricing = require('../server/pricing');
    const input = '가'.repeat(10000);
    const real = pricing.textCost('sonnet', { inputTokens: 12000, outputTokens: 4000 }); // 한글 1.2토큰/글자
    ok(pricing.textHold('sonnet', input.length, 4000) >= real, '예약 ≥ 한글 1만 자의 실제 값 (예전: 글자/2 토큰으로 모자람)');
    ok(pricing.textHold('sonnet', 100, 1000, 4) > pricing.textHold('sonnet', 100, 1000), '그림이 있으면 예약에 그림 토큰을 더함');
    const store = createStore();
    const korean = { text: async ({ input, maxTokens }) => ({ text: '답', truncated: false, usage: { inputTokens: input.length, cacheReadTokens: 0, outputTokens: maxTokens } }) };
    const call = mkCall(createApp({ store, providers: { text: korean, image: { mock } }, dev: true }));
    const email = 'hold@example.com', tok = await login(call, email);
    store.addLedger({ at: Date.now(), email, kind: 'pass', amount: 500, ref: 'grant-hold' });
    const r = await call('POST', '/v1/ai/text', { token: tok, body: { task: 'free', input, maxTokens: 4000, requestId: 'hold-req-1' } });
    const want = pricing.textCost('sonnet', { inputTokens: input.length + 0, outputTokens: 4000 });
    ok(r.status === 200 && r.j.cost >= want - 1 && r.j.cost >= pricing.textCost('sonnet', { inputTokens: 10000, outputTokens: 4000 }), '실제 값만큼 받음 (' + r.j.cost + ' 크레딧, 예전 예약 상한 ' + Math.ceil((5000 * 0.3 + 4000 * 1.5) / 1000) + ')');
  }

  /* 6. 환불을 기다리는 동안 크레딧을 써도 못 빠져나감 */
  {
    const crypto = require('crypto');
    const { createMockPay } = require('../server/payments/mock');
    const seal = require('../server/payments/seal');
    for (const failCancel of [false, true]) {
      const pg = createMockPay(), store = createStore();
      let release; const gate = new Promise(r => { release = r; });
      const cancel0 = pg.cancel.bind(pg);
      pg.cancel = async a => { await gate; if (failCancel) throw Object.assign(new Error('x'), { code: 'pay_failed' }); return cancel0(a); };
      const call = mkCall(createApp({ store, providers: { text: mock, image: { mock } }, dev: true, payProvider: pg, paySealer: seal.createSealer(crypto.randomBytes(32)), payNotify: () => { } }));
      const email = 'race' + failCancel + '@example.com', tok = await login(call, email);
      store.upsertUser(email, { plan: 'basic', periodEnd: Date.now() + 30 * 86400000 }); // 추가 크레딧은 유료 요금제만
      const c = await call('POST', '/v1/pay/checkout', { token: tok, body: { product: 'pack:pack100' } });
      pg.pay(c.j.orderId, c.j.amount);
      await call('POST', '/v1/pay/confirm', { token: tok, body: { orderId: c.j.orderId } });
      const cr = async () => (await call('GET', '/v1/me', { token: tok })).j.credits;
      const before = await cr();
      const refund = call('POST', '/v1/pay/refund', { token: tok, body: { orderId: c.j.orderId } });
      await new Promise(r => setTimeout(r, 10));
      const during = await cr();
      const ai = await call('POST', '/v1/ai/image', { token: tok, body: { prompt: '고양이', provider: 'mock', requestId: 'race-img-' + failCancel } });
      const second = await call('POST', '/v1/pay/refund', { token: tok, body: { orderId: c.j.orderId } });
      release();
      const rr = await refund;
      if (!failCancel) {
        ok(during <= before - 100, '환불 처리 중: 추가 크레딧 100을 대행사 취소 전에 먼저 거둠 (' + before + '→' + during + ')');
        ok(second.status !== 200, '환불 처리 중 같은 주문 두 번째 환불은 거절 (' + second.status + ')');
        ok(rr.status === 200 && (await cr()) === during - (ai.status === 200 ? ai.j.cost : 0), '환불 끝: 처리 중에 쓴 크레딧은 남은 크레딧에서 빠짐 (공짜로 못 씀)');
      } else {
        ok(rr.status === 402 && (await cr()) === before - (ai.status === 200 ? ai.j.cost : 0), '대행사 취소 실패: 거둔 크레딧을 되돌림');
        ok(store.getOrder(c.j.orderId).status === 'paid', '대행사 취소 실패: 주문은 그대로 결제됨(다시 환불 가능)');
      }
    }
  }

  /* 7. 클라우드: 동시에 올려 용량 넘기기 막기 */
  {
    const crypto = require('crypto');
    const { createCloud, CLOUD_PLANS } = require('../cloud/server');
    const { createCloudStore } = require('../cloud/store');
    const { createVault } = require('../cloud/crypto');
    let release; const gate = new Promise(r => { release = r; });
    const base = createCloudStore();
    const slow = { ...base, putBlob: async (...a) => { await gate; return base.putBlob(...a); } };
    const cloud = createCloud({ store: slow, vault: createVault(crypto.randomBytes(32)) });
    const saveQ = CLOUD_PLANS.free.quota; CLOUD_PLANS.free.quota = 1000;
    class F extends Error { constructor(c) { super(c); this.code = c; } }
    const ctx = { user: { email: 'q@example.com', plan: 'free' }, device: { id: 'd', name: 'pc' }, can: () => true, fail: c => { throw new F(c); }, json: b => b, body: async r => r.json(), audit: () => { } };
    const put = bytes => { const h = crypto.createHash('sha256').update(bytes).digest('hex'); const req = new Request('http://x/v1/cloud/blobs/' + h, { method: 'PUT', body: bytes }); return cloud.handle(req, new URL(req.url), ctx).then(() => 'ok', e => e.code || e.message); };
    const ps = [0, 1, 2, 3].map(i => put(Buffer.alloc(400, i + 1))); // 400바이트 × 4 = 1600 > 1000
    await new Promise(r => setTimeout(r, 10));
    release();
    const res = await Promise.all(ps);
    ok(res.filter(x => x === 'ok').length === 2 && res.filter(x => x === 'no_space').length === 2, '동시에 4개 올려도 용량(1000바이트) 안의 2개만 받음 (' + res.join() + ')');
    ok(base.blobsOf('q@example.com').reduce((a, b) => a + b.size, 0) <= 1000, '저장된 양이 용량을 넘지 않음');
    ok(await put(Buffer.alloc(150, 9)) === 'ok', '올리기가 끝나면 잡아 둔 양을 풀어 남은 자리에 올릴 수 있음');
    CLOUD_PLANS.free.quota = saveQ;
  }

  /* 8. 구글 인증서: 모르는 kid로 1분에 한 번만 다시 받기 */
  {
    const { createGoogle } = require('../server/google');
    let fetches = 0, t = 1_800_000_000_000;
    const g = createGoogle({ clientIds: { web: 'web-id' }, now: () => t, fetch: async () => { fetches++; return new Response(JSON.stringify({ keys: [] }), { headers: { 'cache-control': 'max-age=3600' } }); } });
    const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const tokenWith = kid => b64({ alg: 'RS256', kid }) + '.' + b64({ iss: 'accounts.google.com', aud: 'web-id', exp: t / 1000 + 600 }) + '.' + 'sig';
    for (let i = 0; i < 20; i++) await g.verifyIdToken(tokenWith('k' + i)).catch(() => { });
    ok(fetches === 1, '모르는 kid 20번 → 구글 인증서는 1번만 받음 (' + fetches + ')');
    t += 61000;
    await g.verifyIdToken(tokenWith('new')).catch(() => { });
    ok(fetches === 2, '1분 지나면 새 키를 다시 받을 수 있음 (구글이 키를 바꿨을 때)');
  }

  /* 9. 이용권 목록: 직원에게는 쓴 사람 이메일을 가림 */
  {
    const { totp, newOtpSecret } = require('../server/admin');
    let clock = 1_800_000_000_000;
    const s1 = newOtpSecret(), s2 = newOtpSecret(), store = createStore();
    const call = mkCall(createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, adminKey: 'admin-test-key', admins: 'boss@example.com|owner|' + s1 + ';staff@example.com|staff|' + s2, alert: () => { } }));
    const lg = async e => { const t = await login(call, e); clock += 61000; return t; };
    const boss = await lg('boss@example.com'), staff = await lg('staff@example.com'), user = await lg('writer.kim@example.com');
    const iss = await call('POST', '/v1/admin/passes', { headers: { authorization: 'Admin admin-test-key' }, body: { type: 'days', days: 7, credits: 10 } });
    await call('POST', '/v1/pass/redeem', { token: user, body: { code: iss.j.codes[0].code } });
    const sess = async (tok, sec) => 'AdminSession ' + (await call('POST', '/v1/admin/login', { token: tok, body: { otp: totp(sec, clock) } })).j.token;
    const B = await sess(boss, s1), S = await sess(staff, s2);
    const byKey = (await call('GET', '/v1/admin/passes', { headers: { authorization: 'Admin admin-test-key' } })).j.items[0].usedBy;
    const byBoss = (await call('GET', '/v1/admin/passes', { headers: { authorization: B } })).j.items[0].usedBy;
    const byStaff = (await call('GET', '/v1/admin/passes', { headers: { authorization: S } })).j.items[0].usedBy;
    ok(byKey === 'writer.kim@example.com' && byBoss === 'writer.kim@example.com', '대표(owner)·관리자 키는 쓴 사람 이메일 그대로');
    ok(byStaff && byStaff !== 'writer.kim@example.com' && byStaff.endsWith('****@example.com'), '직원(staff)에게는 가린 이메일 (' + byStaff + ')');
  }
})();
