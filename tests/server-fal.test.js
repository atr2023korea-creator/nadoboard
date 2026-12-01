// fal 그림 공급사: 가짜 fal 응답으로 — 모델 고르기(글/참조 그림), 크기, 그림 받기, 안전 필터 거절(환불 + 거절 횟수), 오류, 키 없음
'use strict';
const fs = require('fs'), path = require('path');
const { createFal, MODELS } = require('../server/providers/fal');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const calls = [];
let mode = 'ok';
const fakeFetch = async (url, init = {}) => {
  if (url === 'https://cdn.fal.test/out.png') return new Response(PNG, { headers: { 'content-type': 'image/png' } });
  calls.push({ url, auth: init.headers && init.headers.authorization, body: JSON.parse(init.body || '{}') });
  if (mode === 'nsfw') return new Response(JSON.stringify({ images: [{ url: 'https://cdn.fal.test/out.png' }], has_nsfw_concepts: [true] }));
  if (mode === 'policy') return new Response(JSON.stringify({ detail: [{ msg: 'Content policy violation: blocked by safety system' }] }), { status: 422 });
  if (mode === 'down') return new Response(JSON.stringify({ detail: 'internal' }), { status: 500 });
  if (mode === 'busy') return new Response('{}', { status: 429 });
  return new Response(JSON.stringify({ images: [{ url: 'https://cdn.fal.test/out.png', content_type: 'image/png' }], seed: 1 }));
};

(async () => {
  let e = null; try { createFal({}); } catch (x) { e = x; }
  ok(e && /FAL_KEY/.test(e.message), '키가 없으면 만들지 않음');
  const fal = createFal({ apiKey: 'test-key', fetch: fakeFetch });
  ok(fal['seedream-5-lite'] && fal['nano-banana-2'], '공급사 이름이 pricing.IMAGE_PROVIDERS와 같음 (seedream-5-lite·nano-banana-2)');

  let r = await fal['seedream-5-lite'].image({ prompt: '비 오는 골목', tier: 'standard' });
  ok(r.type === 'image/png' && Buffer.from(r.data, 'base64').equals(PNG), '그림을 받아 base64로');
  ok(calls[0].url === 'https://fal.run/' + MODELS['seedream-5-lite'].t2i && calls[0].auth === 'Key test-key', '참조 그림 없으면 text-to-image, 키는 머리말로만');
  ok(calls[0].body.image_size.height > calls[0].body.image_size.width && calls[0].body.enable_safety_checker === true, '세로 크기·공급사 안전 필터 켬');
  await fal['seedream-5-lite'].image({ prompt: '같은 인물', tier: 'preview', refs: [{ type: 'image/png', data: PNG.toString('base64') }] });
  ok(calls[1].url.endsWith(MODELS['seedream-5-lite'].edit) && calls[1].body.image_urls[0].startsWith('data:image/png;base64,'), '참조 그림(얼굴 기준)이 있으면 edit 모델 + image_urls');
  ok(calls[1].body.image_size.width < calls[0].body.image_size.width, '미리보기는 작게');
  await fal['nano-banana-2'].image({ prompt: '표지', tier: 'high' });
  ok(calls[2].url.endsWith(MODELS['nano-banana-2'].t2i) && calls[2].body.aspect_ratio === '3:4', '고급: Nano Banana 2, 세로 비율');

  const errOf = async () => { try { await fal['seedream-5-lite'].image({ prompt: 'x' }); return null; } catch (x) { return x.code; } };
  mode = 'nsfw'; ok(await errOf() === 'refused', '안전 필터(has_nsfw_concepts) → refused');
  mode = 'policy'; ok(await errOf() === 'refused', '공급사 정책 거절(422) → refused');
  mode = 'down'; ok(await errOf() === 'ai_failed', '공급사 오류 → ai_failed');
  mode = 'busy'; ok(await errOf() === 'rate_limited', '공급사 혼잡 → rate_limited');

  /* 서버 흐름: 크레딧 예약 → fal → 정산, 거절이면 환불 + 거절 기록 */
  mode = 'ok';
  const store = createStore();
  const app = createApp({ store, providers: { text: mock, image: fal }, dev: true });
  const call = async (m, p, body, token) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: await x.json() }; };
  const s = await call('POST', '/v1/auth/start', { email: 'fal@example.com' });
  const tok = (await call('POST', '/v1/auth/verify', { email: 'fal@example.com', code: s.j.devCode })).j.token;
  r = await call('POST', '/v1/ai/image', { prompt: '비 오는 골목, 우산 든 소녀', requestId: 'fal-req-0001' }, tok);
  ok(r.status === 200 && r.j.assetId && r.j.cost === 7 && r.j.credits === 43, '서버: 표준 그림 1장 = 7 크레딧, 결과물 저장');
  const first = await call('POST', '/v1/ai/image', { prompt: '얼굴 기준으로 같은 인물', refs: [r.j.assetId], requestId: 'fal-req-0002' }, tok);
  ok(first.status === 200 && calls.at(-1).url.endsWith(MODELS['seedream-5-lite'].edit), '서버: 내 그림을 참조 그림(refs)으로 → edit');
  mode = 'nsfw';
  const before = first.j.credits;
  r = await call('POST', '/v1/ai/image', { prompt: '해변의 두 사람', requestId: 'fal-req-0003' }, tok);
  ok(r.status === 422 && r.j.error === 'refused', '서버: 공급사 안전 필터 → refused');
  ok((await call('GET', '/v1/me', null, tok)).j.credits === before, '서버: 거절되면 크레딧 돌려줌');
  ok(store.policyLogOf('fal@example.com').some(x => x.reason === 'provider_filter'), '서버: 거절 횟수에 셈 (provider_filter)');

  /* 배포 파일 */
  const wk = fs.readFileSync(path.join(__dirname, '..', 'server', 'worker.mjs'), 'utf8');
  ok(/env\.FAL_KEY \? falMod\.createFal/.test(wk) && !/FAL_KEY\s*=\s*['"]/.test(wk), 'worker: 그림은 비밀값 FAL_KEY로만');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
