// 거절됐을 때 '누가·왜' (2026-12-01 대표님: "왜 거절했는지도 모르겠고"): refused·rejected_policy 응답에 why { by, provider?, reason, refund }
// 프롬프트 원문·개인정보는 싣지 않는다. 관리자는 /v1/admin/rejects 로 계정의 최근 거절 기록을 본다
'use strict';
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const { createFal } = require('../server/providers/fal');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const ADMIN = require('crypto').randomBytes(32).toString('base64');

(async () => {
  let mode = 'safety';
  const fakeFetch = async () => mode === 'safety'
    ? new Response(JSON.stringify({ detail: [{ type: 'content_policy_violation', msg: 'IMAGE_SAFETY: output blocked' }] }), { status: 422 })
    : new Response(JSON.stringify({ images: [{ url: 'data:image/png;base64,AAAA' }], has_nsfw_concepts: [true] }));
  const store = createKvStore(memKv());
  const app = createApp({ store, providers: { text: mock, image: createFal({ apiKey: 'k', fetch: fakeFetch }) }, dev: true, adminKey: ADMIN });
  const call = async (m, p, body, token, admin) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(admin ? { authorization: 'Admin ' + admin } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: await x.json() }; };
  const s1 = await call('POST', '/v1/auth/start', { email: 'u@x.com' });
  const tok = (await call('POST', '/v1/auth/verify', { email: 'u@x.com', code: s1.j.devCode })).j.token;
  const before = (await call('GET', '/v1/me', null, tok)).j.credits;
  const PROMPT = '10대 후반 여자 인물, 옷에 FXCK OFF 문구';

  let r = await call('POST', '/v1/ai/image', { prompt: PROMPT, requestId: 'why-img-0001' }, tok);
  ok(r.status === 422 && r.j.error === 'refused' && r.j.why && r.j.why.by === 'provider' && r.j.why.provider === 'fal' && r.j.why.reason === 'CONTENT_POLICY_VIOLATION' && r.j.why.refund === 'refunded', '공급사 안전 필터: why { by: provider, provider: fal, reason 코드, refund: refunded }');
  ok(!JSON.stringify(r.j).includes('FXCK') && !JSON.stringify(r.j).includes('u@x.com'), '응답에 프롬프트 원문·이메일 없음');
  ok((await call('GET', '/v1/me', null, tok)).j.credits === before, '크레딧은 돌려받음');
  mode = 'nsfw';
  r = await call('POST', '/v1/ai/image', { prompt: '바다', requestId: 'why-img-0002' }, tok);
  ok(r.j.why && r.j.why.reason === 'NSFW_CONCEPTS', '결과 검사(has_nsfw_concepts) 거절은 NSFW_CONCEPTS');

  r = await call('POST', '/v1/ai/text', { requestId: 'why-txt-0001', input: '대사 #거절' }, tok);
  ok(r.j.error === 'refused' && r.j.why && r.j.why.by === 'claude' && r.j.why.provider === 'anthropic' && r.j.why.reason === 'REFUSAL' && r.j.why.refund === 'refunded', 'Claude 거절: why { by: claude, reason: REFUSAL }');

  r = await call('POST', '/v1/ai/image', { prompt: '고등학생 섹시 포즈', requestId: 'why-img-0003' }, tok);
  ok(r.j.error === 'rejected_policy' && r.j.why && r.j.why.by === 'nado' && r.j.why.reason === 'minor' && r.j.why.refund === 'not_charged' && !r.j.why.provider, '나도 정책: why { by: nado, reason: 정책 항목, refund: not_charged }');

  // 필터 거절 2번 + 정책 위반 1번 = 멈춤 아님 (필터 거절은 세지 않음, 2026-12-01 "필터 거절은 빼")
  r = await call('POST', '/v1/ai/image', { prompt: '바다', requestId: 'why-img-0004' }, tok);
  ok(r.j.error !== 'suspended', '공급사 필터 거절은 멈춤 횟수에 세지 않음 (필터 2번 + 정책 1번 → 멈추지 않음)');
  await call('POST', '/v1/ai/image', { prompt: '고등학생 섹시 2', requestId: 'why-img-0005' }, tok);
  await call('POST', '/v1/ai/image', { prompt: '고등학생 섹시 3', requestId: 'why-img-0006' }, tok);
  r = await call('POST', '/v1/ai/image', { prompt: '바다', requestId: 'why-img-0007' }, tok);
  ok(r.j.error === 'suspended' && r.j.why && r.j.why.by === 'nado' && r.j.why.reason === 'too_many_rejects', '하루 거절이 쌓여 멈춤: why { by: nado, reason: too_many_rejects }');

  ok((await call('GET', '/v1/admin/rejects?email=u@x.com', null, tok)).status === 403, '관리자 키 없으면 거절 기록을 볼 수 없음');
  r = await call('GET', '/v1/admin/rejects?email=u@x.com', null, null, ADMIN);
  const it = r.j.items || [];
  ok(r.status === 200 && it.length >= 3 && it.some(x => x.requestId === 'why-img-0001' && x.by === 'provider' && x.code === 'CONTENT_POLICY_VIOLATION') && it.some(x => x.by === 'nado' && x.reason === 'minor') && !JSON.stringify(it).includes('FXCK'), '관리자: 최근 거절 기록 (누가·이유 코드·요청 ID, 원문 없음)');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 관리자 멈춤 풀기 (2026-12-01 대표님 계정): 거절 횟수 0으로, 기록은 남기고 cleared 표시. 멈춤 응답에는 풀리는 때(until)·막힌 것(blocked)
(async () => {
  const { createKvStore, memKv } = require('../server/store-kv');
  let t = Date.UTC(2027, 0, 1);
  const store = createKvStore(memKv());
  const app = createApp({ store, providers: { text: mock, image: { mock } }, dev: true, adminKey: ADMIN, now: () => t });
  const call = async (m, p, body, token, admin) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(admin ? { authorization: 'Admin ' + admin } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: await x.json() }; };
  const s1 = await call('POST', '/v1/auth/start', { email: 'v@x.com' });
  const tok = (await call('POST', '/v1/auth/verify', { email: 'v@x.com', code: s1.j.devCode })).j.token;
  const first = t;
  for (let i = 0; i < 3; i++) { await call('POST', '/v1/ai/image', { prompt: '고등학생 섹시 ' + i, requestId: 'clr-img-000' + i }, tok); t += 60000; }
  let r = await call('POST', '/v1/ai/image', { prompt: '바다', requestId: 'clr-img-0009' }, tok);
  ok(r.j.error === 'suspended' && r.j.why.until === first + 86400000 && r.j.why.blocked.join() === 'image,video', '멈춤 응답: 풀리는 때(until, 첫 거절 + 24시간)·막힌 것(그림·영상)');
  ok((await call('POST', '/v1/admin/rejects/clear', { email: 'v@x.com' }, tok)).status === 403, '관리자 키 없으면 멈춤을 풀 수 없음');
  r = await call('POST', '/v1/admin/rejects/clear', { email: 'v@x.com' }, null, ADMIN);
  ok(r.status === 200 && r.j.recent === 0, '관리자: 멈춤 풀기 → 지금 거절 횟수 0');
  r = await call('POST', '/v1/ai/image', { prompt: '바다', requestId: 'clr-img-0010' }, tok);
  ok(r.j.error !== 'suspended' && r.status !== 403, '풀린 뒤 바로 그림 요청이 멈춤에 막히지 않음');
  const items = (await call('GET', '/v1/admin/rejects?email=v@x.com', null, null, ADMIN)).j.items;
  ok(items.length === 3 && items.every(x => x.cleared), '거절 기록은 지우지 않고 풀어 줌(cleared) 표시로 남김');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
