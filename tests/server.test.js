// 나도 AI 서버 시험판: 모의 AI로 "로그인 → 크레딧 확인 → AI 요청 → 차감 → 결과" 흐름 (실제 API 키·네트워크 없음)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const { createApp, LIMITS } = require('../server/core');
const { createStore } = require('../server/store');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const store = createStore();
const handle = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, origins: ['https://nadotool.com'] });
const call = async (method, p, { body, token, origin } = {}) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  if (origin) headers.origin = origin;
  const r = await handle(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, headers: r.headers, j: ct.includes('json') ? await r.json() : null, buf: ct.includes('json') ? null : Buffer.from(await r.arrayBuffer()) };
};
let n = 0; const rid = () => 'req-' + String(++n).padStart(6, '0');

(async () => {
  /* ===== 1. 로그인 ===== */
  let r = await call('GET', '/v1/me');
  ok(r.status === 401 && r.j.error === 'no_auth' && /로그인/.test(r.j.message), '로그인 없이 /v1/me → 401, 한국어 안내');
  ok((await call('POST', '/v1/auth/start', { body: { email: 'not-email' } })).status === 400, '이메일 형식 검사');
  r = await call('POST', '/v1/auth/start', { body: { email: 'Writer@Example.com' } });
  ok(r.status === 200 && /^\d{6}$/.test(r.j.devCode), '확인 코드 발급 (시험판은 응답에 코드)');
  const code = r.j.devCode;
  ok((await call('POST', '/v1/auth/start', { body: { email: 'writer@example.com' } })).status === 429, '1분 안에 다시 보내기는 막음');
  ok(!JSON.stringify(store.getCode('writer@example.com')).includes(code), '확인 코드는 해시로만 저장');
  r = await call('POST', '/v1/auth/verify', { body: { email: 'writer@example.com', code: code === '000000' ? '111111' : '000000' } });
  ok(r.status === 401 && r.j.error === 'bad_code', '틀린 코드 → 401');
  r = await call('POST', '/v1/auth/verify', { body: { email: 'writer@example.com', code } });
  ok(r.status === 200 && r.j.token && r.j.user.plan === 'free' && r.j.user.credits === pricing.PLANS.free.trialCredits, `맞는 코드 → 토큰, 무료·가입 체험 ${pricing.PLANS.free.trialCredits} 크레딧`);
  const token = r.j.token;
  ok((await call('POST', '/v1/auth/verify', { body: { email: 'writer@example.com', code } })).status === 401, '한 번 쓴 코드는 다시 못 씀');

  // 5번 틀리면 코드 폐기
  r = await call('POST', '/v1/auth/start', { body: { email: 'b@example.com' } });
  const codeB = r.j.devCode, wrong = codeB === '999999' ? '999998' : '999999';
  for (let i = 0; i < LIMITS.codeTries; i++) await call('POST', '/v1/auth/verify', { body: { email: 'b@example.com', code: wrong } });
  ok((await call('POST', '/v1/auth/verify', { body: { email: 'b@example.com', code: codeB } })).status === 401, '5번 틀리면 맞는 코드도 폐기');

  /* ===== 2. 구독·크레딧 확인 ===== */
  const trial = pricing.PLANS.free.trialCredits;
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: '안녕' } });
  ok(r.status === 200 && r.j.model === 'sonnet' && r.j.credits === trial - r.j.cost, '무료 계정은 체험 크레딧으로 사용, 기본 모델 Sonnet');
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: '안녕', model: 'opus' } });
  ok(r.status === 403 && r.j.error === 'no_model', 'Opus는 studio만 → 403');
  const before = store.balance('writer@example.com');
  r = await call('POST', '/v1/dev/subscribe', { token, body: { plan: 'creator' } });
  const grant = before + pricing.PLANS.creator.monthlyCredits;
  ok(r.status === 200 && r.j.plan === 'creator' && r.j.credits === grant, `creator 구독(흉내) → ${pricing.PLANS.creator.monthlyCredits} 크레딧 지급`);
  r = await call('GET', '/v1/me', { token });
  ok(r.j.credits === grant && r.j.periodEnd > clock, '/v1/me에 남은 크레딧·기간');
  ok((await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: 'a', model: 'gpt' } })).status === 400, '없는 모델 → 400');

  /* ===== 2-1. 크레딧 계산 (biz/크레딧-표.md) ===== */
  ok(pricing.textCost('sonnet', { inputTokens: 20000, outputTokens: 4000 }) === 12, 'Sonnet 입력 2만 + 출력 4천 = 6 + 6 = 12 크레딧 (biz 예시)');
  ok(pricing.textCost('sonnet', { inputTokens: 2000, cacheReadTokens: 18000, outputTokens: 4000 }) === 8, '캐시가 맞으면 8 크레딧 (0.6 + 0.54 + 6 올림)');
  ok(pricing.textCost('haiku', { inputTokens: 10, outputTokens: 10 }) === 1, '소수까지 더해 올림, 최소 1');
  ok(pricing.textCost('haiku', { inputTokens: 100000, outputTokens: 20000 }) === 20 && pricing.textCost('haiku', { inputTokens: 100001, outputTokens: 20000 }) === 101, 'Haiku는 10만 토큰을 넘으면 비싼 구간 (10+10=20 → 50.0005+50 올림=101)');
  ok(pricing.textCost('opus', { inputTokens: 10000, outputTokens: 1000 }) === 8, 'Opus 입력 1만 + 출력 1천 = 5 + 2.5 올림 = 8');
  ok(pricing.imageCost('preview') === 5 && pricing.imageCost('standard') === 7 && pricing.imageCost('high') === 14, '그림 장당 5·7·14');

  /* ===== 3. AI 요청 → 차감 → 결과 ===== */
  const id1 = rid();
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: id1, task: 'cut-prompt', input: '컷 1: 비 오는 골목, 지우가 우산을 접는다' } });
  ok(r.status === 200 && /^\[모의 응답\]/.test(r.j.text) && r.j.cost >= 1 && r.j.credits === grant - r.j.cost, `글 요청 → 결과, ${r.j.cost} 크레딧 차감`);
  const after1 = r.j.credits, cost1 = r.j.cost;
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: id1, task: 'cut-prompt', input: '컷 1: 비 오는 골목, 지우가 우산을 접는다' } });
  ok(r.status === 200 && r.j.credits === after1 && store.balance('writer@example.com') === after1, '같은 requestId 다시 보내도 두 번 빠지지 않음');

  r = await call('GET', '/v1/usage', { token });
  const kinds = r.j.items.map(x => x.kind);
  ok(kinds.includes('trial') && kinds.includes('grant') && kinds.includes('hold') && kinds.includes('settle') && r.j.items.reduce((s, x) => s + x.amount, 0) === after1, '장부: 체험·지급·예약·확정, 합계 = 잔액');
  ok(r.j.items.find(x => x.kind === 'settle').cost === cost1, '장부에 실제 사용 크레딧 기록');

  /* ===== 4. 실패·거절은 돌려준다 ===== */
  const idF = rid();
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: idF, input: '#실패 시험' } });
  ok(r.status === 502 && r.j.error === 'ai_failed' && store.balance('writer@example.com') === after1, 'AI 실패 → 502, 크레딧 그대로');
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: '#거절 시험' } });
  ok(r.status === 422 && r.j.error === 'refused' && store.balance('writer@example.com') === after1, 'AI 거절 → 422, 크레딧 그대로');
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: idF, input: '이번엔 정상' } });
  ok(r.status === 200, '실패한 requestId는 다시 보낼 수 있음');

  /* ===== 5. 입력 검사·한도 ===== */
  ok((await call('POST', '/v1/ai/text', { token, body: { input: '아이디 없음' } })).status === 400, 'requestId 없으면 400');
  ok((await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: 'x'.repeat(LIMITS.inputChars + 1) } })).status === 413, '너무 긴 입력 → 413');
  ok((await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: 'a', images: [{ type: 'text/html', data: 'x' }] } })).status === 400, '그림이 아닌 첨부 → 400');
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: 'a', images: [{ type: 'image/png', data: 'iVBO', what: '러프 콘티' }] } });
  ok(r.status === 200, '편집기 cutImages() 모양의 그림 첨부 받음');

  // 크레딧 부족: 남은 크레딧보다 큰 예약
  store.addLedger({ at: clock, email: 'writer@example.com', kind: 'adjust', amount: -(store.balance('writer@example.com') - 3), task: 'test' });
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: '긴 답', maxTokens: 16000 } });
  ok(r.status === 402 && r.j.error === 'no_credits' && store.balance('writer@example.com') === 3, '크레딧 부족 → 402, 차감 없음');
  store.addLedger({ at: clock, email: 'writer@example.com', kind: 'adjust', amount: 500, task: 'test' });

  /* ===== 6. 그림 → 결과물 저장 ===== */
  r = await call('POST', '/v1/ai/image', { token, body: { requestId: rid(), provider: 'mock', tier: 'high', prompt: '비 오는 골목, 웹툰 그림체' } });
  const imgCost = pricing.imageCost('high');
  ok(r.status === 200 && r.j.cost === imgCost && /^\/v1\/assets\//.test(r.j.url), `그림 요청 → 결과물 주소, ${imgCost} 크레딧`);
  const url = r.j.url;
  r = await call('GET', url, { token });
  ok(r.status === 200 && r.headers.get('content-type') === 'image/png' && r.buf[1] === 0x50, '결과물 내려받기 (PNG)');
  ok((await call('GET', url)).status === 401, '결과물은 로그인 필요');
  ok((await call('POST', '/v1/ai/image', { token, body: { requestId: rid(), provider: 'none', prompt: 'x' } })).status === 400, '없는 그림 공급자 → 400');
  ok((await call('POST', '/v1/ai/image', { token, body: { requestId: rid(), provider: 'mock', tier: '8k', prompt: 'x' } })).status === 400, '없는 그림 등급 → 400');
  ok(pricing.IMAGE_PROVIDERS.preview === 'seedream-5-lite' && pricing.IMAGE_PROVIDERS.standard === 'seedream-5-lite' && pricing.IMAGE_PROVIDERS.high === 'nano-banana-2', '그림 공급사: preview·standard Seedream 5 Lite, high Nano Banana 2');
  ok((await call('POST', '/v1/ai/image', { token, body: { requestId: rid(), tier: 'high', prompt: 'x' } })).status === 501, '기본 공급사 연결 전 → 준비 중(501)');
  {
    const iapp = createApp({ store, providers: { text: mock, image: { 'seedream-5-lite': mock, 'nano-banana-2': { image: async o => { seen = o; return mock.image(o); } } } }, now: () => clock, dev: true });
    let seen;
    const icall = async (path, b) => { const res = await iapp(new Request('http://x' + path, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(b) })); return { status: res.status, j: await res.json() }; };
    const base = await icall('/v1/ai/image', { requestId: rid(), tier: 'preview', prompt: '주인공 기준 그림' });
    ok(base.status === 200 && base.j.cost === 5, '공급사 생략 → 등급 기본 공급사(Seedream)로 그림');
    const ed = await icall('/v1/ai/image', { requestId: rid(), tier: 'high', prompt: '같은 인물, 비 오는 골목', refs: [base.j.assetId] });
    ok(ed.status === 200 && seen && seen.refs.length === 1 && seen.refs[0].type === 'image/png', '기준 그림(refs)이 공급사에 넘어감 (edit 방식)');
    ok((await icall('/v1/ai/image', { requestId: rid(), tier: 'high', prompt: 'x', refs: ['없는것'] })).status === 400, '없는 기준 그림 → 400');
    ok((await icall('/v1/ai/image', { requestId: rid(), tier: 'high', prompt: 'x', refs: [1, 2, 3, 4, 5] })).status === 400, '기준 그림 5장 이상 → 400');
  }

  /* ===== 6-1. 영상: 빠른 영상만, 고급 영상은 보류 ===== */
  r = await call('POST', '/v1/ai/video', { token, body: { requestId: rid(), tier: 'high', prompt: '비 오는 골목', seconds: 5 } });
  ok(r.status === 501 && r.j.error === 'not_ready' && /준비 중/.test(r.j.message), '고급 영상(Veo 3.1)은 보류 → 501 아직 준비 중');
  ok(!('high' in pricing.VIDEO_TIERS) && pricing.VIDEO_ON_HOLD.includes('high'), '요금 표에 고급 영상 단가 없음, 보류 목록에 있음');
  r = await call('POST', '/v1/ai/video', { token, body: { requestId: rid(), prompt: '비 오는 골목', seconds: 5 } });
  ok(r.status === 501 && r.j.error === 'not_ready', 'MAGI-2 연결 전에는 빠른 영상도 준비 중');
  const vapp = createApp({ store, providers: { text: mock, image: { mock }, video: { 'magi-2': mock } }, now: () => clock, dev: true });
  const vreq = (method, path, b, tk = token) => vapp(new Request('http://x' + path, { method, headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }));
  const vcall = (b, tk) => vreq('POST', '/v1/ai/video', b, tk);
  const pic = (await (await vapp(new Request('http://x/v1/ai/image', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ requestId: rid(), provider: 'mock', tier: 'preview', prompt: '첫 장면' }) }))).json()).assetId;
  const vb = store.balance('writer@example.com');
  const vr = await vcall({ requestId: rid(), prompt: '비 오는 골목', seconds: 5, image: pic }), vj = await vr.json();
  ok(vr.status === 202 && vj.status === 'running' && vj.hold === 60 && vj.url === '/v1/jobs/' + vj.jobId, '영상은 바로 작업 ID를 돌려줌 (202, 예약 60)');
  ok(store.balance('writer@example.com') === vb - 60, '만드는 동안 60 크레딧 예약');
  await vapp.idle();
  let jr = await vreq('GET', vj.url), jj = await jr.json();
  ok(jr.status === 200 && jj.status === 'done' && jj.cost === 60 && jj.credits === vb - 60 && jj.url.startsWith('/v1/assets/'), '끝나면 결과 주소, 빠른 영상 5초 = 초당 12 × 5 = 60 크레딧');
  ok((await vreq('GET', jj.url)).headers.get('content-type') === 'video/mp4', '영상 내려받기');
  const rid2 = rid(), again1 = await (await vcall({ requestId: rid2, prompt: '골목', seconds: 4, image: pic })).json();
  const again2 = await (await vcall({ requestId: rid2, prompt: '골목', seconds: 4, image: pic })).json();
  await vapp.idle();
  ok(again1.jobId === again2.jobId, '같은 requestId → 같은 작업 (한 번만 차감)');
  const vbefore = store.balance('writer@example.com'), vf = await (await vcall({ requestId: rid(), prompt: '#실패', seconds: 4, image: pic })).json();
  await vapp.idle();
  jj = await (await vreq('GET', vf.url)).json();
  ok(jj.status === 'failed' && jj.error === 'ai_failed' && jj.credits === vbefore, '영상 실패 → 작업 failed, 크레딧 돌려줌');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 11, image: pic })).status === 400, '영상은 10초까지');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 3, image: pic })).status === 400, '영상은 4초부터 (MAGI-2)');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 5 })).status === 400, '그림 없이 영상 → 400');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 5, image: pic, refs: [pic] })).status === 400, 'image와 refs는 둘 중 하나');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 5, refs: Array(11).fill(pic) })).status === 400, '기준 그림 11장 → 400');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 5, image: 'nope' })).status === 400, '없는 그림 → 400');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 4, image: { type: 'image/jpeg', data: '/9j/4AAQ' } })).status === 202, '편집기 그림을 base64로 바로 보내도 됨');
  ok((await vcall({ requestId: rid(), prompt: 'x', seconds: 4, image: { type: 'text/html', data: 'x' } })).status === 400, '그림이 아닌 첨부 → 400');
  await vapp.idle();
  ok((await vcall({ requestId: rid(), tier: 'high', prompt: 'x', seconds: 5, image: pic })).status === 501, '공급사가 있어도 고급 영상은 보류');

  // 다른 사람은 내 결과물을 못 봄
  r = await call('POST', '/v1/auth/start', { body: { email: 'other@example.com' } });
  const other = (await call('POST', '/v1/auth/verify', { body: { email: 'other@example.com', code: r.j.devCode } })).j.token;
  ok((await call('GET', url, { token: other })).status === 404, '남의 결과물 → 404');

  /* ===== 7. 기간 만료·로그아웃·한도·CORS ===== */
  const pe = store.getUser('writer@example.com').periodEnd;
  store.upsertUser('writer@example.com', { periodEnd: clock - 1 });
  r = await call('POST', '/v1/ai/text', { token, body: { requestId: rid(), input: '만료 뒤' } });
  ok(r.status === 402 && r.j.error === 'no_plan', '구독 기간이 지나면 402');
  store.upsertUser('writer@example.com', { periodEnd: pe });

  // 분당 한도
  const t2 = (await call('POST', '/v1/auth/verify', { body: { email: 'other@example.com', code: (await (async () => { clock += 61000; return (await call('POST', '/v1/auth/start', { body: { email: 'other@example.com' } })).j.devCode; })()) } })).j.token;
  await call('POST', '/v1/dev/subscribe', { token: t2, body: {} });
  let last;
  for (let i = 0; i <= LIMITS.perMinute; i++) last = await call('POST', '/v1/ai/text', { token: t2, body: { requestId: rid(), input: 'a' } });
  if (last.status !== 429) console.log('  ' + JSON.stringify(last.j));
  ok(last.status === 429 && last.j.error === 'rate_limited', `분당 ${LIMITS.perMinute}번 넘으면 429`);

  r = await call('GET', '/v1/me', { token, origin: 'https://nadotool.com' });
  ok(r.headers.get('access-control-allow-origin') === 'https://nadotool.com', '허용한 주소(nadotool.com)에 CORS 허락');
  r = await call('GET', '/v1/me', { token, origin: 'https://evil.example' });
  ok(!r.headers.get('access-control-allow-origin'), '모르는 주소는 CORS 허락 안 함');
  r = await call('GET', '/v1/me', { token, origin: 'null' });
  ok(r.headers.get('access-control-allow-origin') === 'null', '시험판: 파일로 연 편집기(출처 null) 허락');
  r = await call('GET', '/v1/me', { token, origin: 'http://localhost:8765' });
  ok(r.headers.get('access-control-allow-origin') === 'http://localhost:8765', '시험판: 아무 포트의 localhost 허락');
  r = await call('GET', '/v1/me', { token, origin: 'http://localhost.evil.example' });
  ok(!r.headers.get('access-control-allow-origin'), 'localhost처럼 보이는 남의 주소는 안 됨');

  ok((await call('POST', '/v1/auth/logout', { token })).status === 200 && (await call('GET', '/v1/me', { token })).status === 401, '로그아웃하면 토큰 폐기');
  clock += 31 * 86400000;
  ok((await call('GET', '/v1/me', { token: other })).status === 401, '세션은 30일 뒤 만료');

  /* ===== 8. 시험판 아닌 서버 ===== */
  const prod = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: false });
  const pr0 = await prod(new Request('http://x/v1/auth/start', { method: 'POST', body: JSON.stringify({ email: 'a@b.co' }) }));
  ok(pr0.status === 404, '실제 모드는 이메일 코드 로그인이 닫힘 (구글 로그인만, tests/server-google.test.js)');
  const prodMail = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: false, emailLogin: true, sendCode: async () => { } });
  const pr = await prodMail(new Request('http://x/v1/auth/start', { method: 'POST', body: JSON.stringify({ email: 'a@b.co' }) }));
  ok(pr.status === 200 && !('devCode' in await pr.json()), '이메일 로그인을 따로 켜도 실제 모드는 확인 코드를 응답에 넣지 않음');
  const pn = await prod(new Request('http://x/v1/pricing', { headers: { origin: 'null' } }));
  ok(!pn.headers.get('access-control-allow-origin'), '실제 모드는 출처 null·localhost를 허락하지 않음');
  ok((await prod(new Request('http://x/v1/dev/subscribe', { method: 'POST', body: '{}' }))).status === 404, '실제 모드에는 구독 흉내 주소가 없음');

  /* ===== 9. 실제 http로 한 바퀴 ===== */
  const { start } = require('../server/index');
  const srv = await start({ port: 0, dev: true, store: createStore(), providers: { text: mock, image: { mock } } });
  const base = 'http://127.0.0.1:' + srv.address().port;
  const post = (p, b, t) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b) }).then(x => x.json());
  const c = (await post('/v1/auth/start', { email: 'http@example.com' })).devCode;
  const tk = (await post('/v1/auth/verify', { email: 'http@example.com', code: c })).token;
  await post('/v1/dev/subscribe', {}, tk);
  const res = await post('/v1/ai/text', { requestId: 'http-000001', input: '안녕하세요' }, tk);
  ok(/모의 응답/.test(res.text) && res.credits === trial + pricing.PLANS.creator.monthlyCredits - res.cost, 'http 서버로 로그인 → 구독 → 요청 → 차감');
  srv.close();

  /* ===== 10. 보안: 키는 저장소에 없음 ===== */
  const files = fs.readdirSync(path.join(ROOT, 'server'), { recursive: true }).map(f => path.join(ROOT, 'server', f)).filter(f => fs.statSync(f).isFile() && path.basename(f) !== '.env');
  ok(files.every(f => !/sk-ant-[\w-]{10,}/.test(fs.readFileSync(f, 'utf8'))), 'server/ 파일에 API 키 없음');
  ok(/^\.env$/m.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')), '.env는 .gitignore로 막힘');
  ok(/^ANTHROPIC_API_KEY=$/m.test(fs.readFileSync(path.join(ROOT, 'server/.env.example'), 'utf8')), '.env.example은 값 없는 이름표');
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
