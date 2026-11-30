// 나도 익힘 (캐릭터·화풍 학습) 서버: 시트 12장 → 익히기(작업) → 익힌 컷, 소유 검사·권리 확인·환불 (모의 공급자, 돈 안 씀)
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const T = pricing.IKHIM;
let n = 0;
const rid = () => 'ikhim-' + (++n).toString().padStart(4, '0');

(async () => {
  ok(T.sheet === 60 && T.sheetImages === 12 && T.train === 450 && T.cut === 5, '익힘 크레딧: 시트 12장 60 / 익히기 450 / 익힌 컷 5');

  // 모의 공급자 (익힌 컷은 받은 값을 엿봄)
  let seen = null;
  const cutProv = { image: async o => { seen = o; return mock.image(o); } };
  const store = createStore();
  const mk = providers => createApp({ store, providers, dev: true, now: () => Date.now() });
  const app = mk({ text: mock, image: { mock, 'seedream-5-lite': mock, 'flux-klein-lora': cutProv }, train: { 'flux-klein': mock } });
  const call = async (method, path, body, token, a = app) => {
    const res = await a(new Request('http://x' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }));
    return { status: res.status, j: res.headers.get('content-type')?.includes('json') ? await res.json() : null };
  };
  const login = async email => {
    const code = (await call('POST', '/v1/auth/start', { email })).j.devCode;
    const token = (await call('POST', '/v1/auth/verify', { email, code })).j.token;
    await call('POST', '/v1/dev/subscribe', { plan: 'studio' }, token);
    return token;
  };
  const tk = await login('artist@example.com'), other = await login('other@example.com');
  const bal = () => store.balance('artist@example.com');

  // 기준 그림
  const ref = (await call('POST', '/v1/ai/image', { requestId: rid(), provider: 'mock', tier: 'preview', prompt: '주인공' }, tk)).j.assetId;

  /* 1. 시트 */
  let b0 = bal(), r = await call('POST', '/v1/ikhim/sheet', { requestId: rid(), ref, desc: '단발머리 소녀' }, tk);
  ok(r.status === 200 && r.j.images.length === 12 && r.j.cost === 60 && bal() === b0 - 60, '시트: 기준 그림 1장 → 12장, 60 크레딧');
  ok(r.j.images.every(x => x.url.startsWith('/v1/assets/') && x.caption), '시트 그림마다 결과 주소와 학습 캡션');
  const sheet = r.j.images;
  const failing = mk({ text: mock, image: { 'seedream-5-lite': { image: async () => { throw Object.assign(new Error('x'), { code: 'ai_failed' }); } } } });
  b0 = bal();
  ok((await call('POST', '/v1/ikhim/sheet', { requestId: rid(), ref }, tk, failing)).status === 502 && bal() === b0, '시트 실패 → 전액 돌려줌');
  ok((await call('POST', '/v1/ikhim/sheet', { requestId: rid(), ref }, other)).status === 400, '남의 그림으로 시트 → 400');
  ok((await call('POST', '/v1/ikhim/sheet', { requestId: rid(), ref }, tk, mk({ text: mock }))).status === 501, '시트 공급사 연결 전 → 준비 중');

  /* 2. 익히기 */
  const imgs = sheet.map(x => ({ id: x.assetId, caption: x.caption }));
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs }, tk)).j.error === 'no_rights', '권리 확인(ownWork) 없으면 학습 안 함');
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs.slice(0, 9), ownWork: true }, tk)).status === 400, '학습 그림 9장 → 400 (10~20장)');
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs, ownWork: true, kind: 'face' }, tk)).status === 400, '없는 종류 → 400');
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs, ownWork: true }, other)).status === 400, '남의 그림으로 학습 → 400');
  b0 = bal();
  r = await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs, ownWork: true, name: '하루' }, tk);
  ok(r.status === 202 && r.j.hold === 450 && bal() === b0 - 450, '익히기: 바로 작업 ID (202), 450 예약');
  await app.idle();
  let j = (await call('GET', r.j.url, null, tk)).j;
  ok(j.status === 'done' && j.loraId && j.cost === 450, '끝나면 LoRA ID');
  ok((await call('GET', r.j.url, null, other)).status === 404, '남의 학습 작업 → 404');
  const lora = j.loraId, rec = store.getLora(lora);
  ok(/^nado_[0-9a-f]{6}$/.test(rec.trigger) && rec.trainSet.length === 12 && rec.email === 'artist@example.com', '트리거 단어는 서버가 정하고 LoRA는 계정에 묶임');
  let list = (await call('GET', '/v1/loras', null, tk)).j.loras;
  ok(list.length === 1 && list[0].name === '하루' && !('file' in list[0]) && !('trigger' in list[0]), '내 LoRA 목록 (파일·트리거는 안 보임)');
  ok((await call('GET', '/v1/loras', null, other)).j.loras.length === 0, '남에게는 안 보임');

  b0 = bal();
  const bad = imgs.map((x, i) => i ? x : { ...x, caption: '#실패' });
  r = await call('POST', '/v1/ikhim/train', { requestId: rid(), images: bad, ownWork: true }, tk);
  await app.idle();
  j = (await call('GET', r.j.url, null, tk)).j;
  ok(j.status === 'failed' && bal() === b0, '익히기 실패 → 전액 환불');

  /* 3. 익힌 컷 */
  b0 = bal();
  r = await call('POST', '/v1/ai/image', { requestId: rid(), prompt: '비 오는 골목에 선 모습', lora: [{ id: lora, scale: 0.8 }] }, tk);
  ok(r.status === 200 && r.j.cost === 5 && bal() === b0 - 5, '익힌 컷: 5 크레딧');
  ok(seen && seen.prompt.startsWith(rec.trigger + ', ') && seen.loras[0].scale === 0.8 && seen.loras[0].data === rec.file.data, '트리거 단어를 앞에 붙이고 LoRA를 공급사에 넘김');
  ok((await call('POST', '/v1/ai/image', { requestId: rid(), prompt: 'x', lora: [{ id: lora }] }, other)).status === 403, '남의 LoRA → 403');
  ok((await call('POST', '/v1/ai/image', { requestId: rid(), prompt: 'x', lora: [{ id: lora, scale: 3 }] }, tk)).status === 400, 'scale은 0~2');
  ok((await call('POST', '/v1/ai/image', { requestId: rid(), prompt: 'x', lora: [{ id: 'nope' }] }, tk)).status === 404, '없는 LoRA → 404');

  /* 4. 지우기 */
  ok((await call('DELETE', '/v1/loras/' + lora, null, other)).status === 403, '남의 LoRA는 못 지움');
  ok((await call('DELETE', '/v1/loras/' + lora, null, tk)).status === 200 && !store.getLora(lora), 'LoRA·학습 그림 함께 지움');
  ok((await call('POST', '/v1/ai/image', { requestId: rid(), prompt: 'x', lora: [{ id: lora }] }, tk)).status === 404, '지운 LoRA는 못 씀');

  /* 5. 연결 전 */
  ok((await call('POST', '/v1/ikhim/train', { requestId: rid(), images: imgs, ownWork: true }, tk, mk({ text: mock }))).status === 501, '학습 공급사 연결 전 → 준비 중');
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
