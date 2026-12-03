// 영상 형식 바꾸기 POST /v1/convert (영상편집기 [영상 내보내기]): 무료(크레딧 그대로), 작업 방식(202 → /v1/jobs → /v1/assets),
// JSON(base64)·본문 그대로 두 가지, 형식·크기 검사, 계정당 하루 한도, 실패하면 한도를 돌려놓음. 안쪽은 진짜 wavespeed.js convert 에 가짜 fetch
'use strict';
const { createApp, CONVERT } = require('../server/core');
const { createStore } = require('../server/store');
const { createWaveSpeed } = require('../server/providers/wavespeed');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

(async () => {
  // 가짜 WaveSpeed: 올리기 → 변환 작업 → 결과(두 번째에 completed) → 결과 파일
  const seen = []; let failNext = false, polls = 0;
  const fakeFetch = async (u, o = {}) => {
    const p = String(u).replace('https://api.wavespeed.ai', '');
    const j = d => ({ ok: true, status: 200, json: async () => ({ code: 200, data: d }) });
    if (p === '/api/v3/media/upload/binary') { const f = o.body.get('file'); seen.push({ up: f.size, type: f.type }); return j({ download_url: 'https://cdn.example/in.mp4' }); }
    if (p === '/api/v3/wavespeed-ai/video-converter') { const b = JSON.parse(o.body); seen.push({ conv: b }); return j({ id: 'c' + seen.length }); }
    if (p.startsWith('/api/v3/predictions/')) { if (failNext) return j({ status: 'failed', error: 'bad input' }); return j(++polls % 2 ? { status: 'processing' } : { status: 'completed', outputs: ['https://cdn.example/out.' + seen[seen.length - 1].conv.output_format] }); }
    if (u.startsWith('https://cdn.example/out.')) return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('CONVERTED').buffer };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const ws = createWaveSpeed({ apiKey: 'test', fetch: fakeFetch, sleep: async () => { }, pollMs: 0 });
  const store = createStore();
  const app = createApp({ store, providers: { text: mock, image: { mock }, video: { 'magi-2': ws } }, dev: true });
  const call = async (method, path, body, token, headers = {}) => {
    const raw = body instanceof Uint8Array;
    const res = await app(new Request('http://x' + path, { method, headers: { ...(raw ? {} : { 'content-type': 'application/json' }), ...headers, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: raw ? body : body && JSON.stringify(body) }));
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, j: ct.includes('json') ? await res.json() : null, bytes: ct.includes('json') ? null : new Uint8Array(await res.arrayBuffer()) };
  };
  const code = (await call('POST', '/v1/auth/start', { email: 'v@example.com' })).j.devCode;
  const tk = (await call('POST', '/v1/auth/verify', { email: 'v@example.com', code })).j.token;
  const before = store.balance('v@example.com');
  const vid = Buffer.from('fake mp4 bytes').toString('base64');
  const settle = () => app.idle();

  // 1. JSON(base64) → 202 → 작업 끝 → 결과
  let r = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-000001' }, tk);
  ok(r.status === 202 && r.j.status === 'running' && r.j.url === '/v1/jobs/' + r.j.jobId, 'JSON으로 보내면 202 { jobId, status: running, url: /v1/jobs/<id> }');
  await settle();
  let jb = await call('GET', r.j.url, null, tk);
  ok(jb.j.status === 'done' && jb.j.cost === 0 && /^\/v1\/assets\//.test(jb.j.url), '작업이 끝나면 /v1/jobs 가 done·비용 0·결과 주소');
  let a = await call('GET', jb.j.url, null, tk);
  ok(a.status === 200 && a.headers.get('content-type') === 'video/webm' && Buffer.from(a.bytes).toString() === 'CONVERTED' && a.headers.get('x-nado-model') === 'video-converter', '결과물: video/webm 파일, 모델 표시 video-converter');
  ok(seen.some(x => x.conv && x.conv.output_format === 'webm' && x.conv.video === 'https://cdn.example/in.mp4') && seen.some(x => x.up === 14 && x.type === 'video/mp4'), '안에서는 WaveSpeed 올리기 → video-converter(output_format)');
  ok(store.balance('v@example.com') === before, '무료: 크레딧이 빠지지 않음');
  const list = (await call('GET', '/v1/assets', null, tk)).j;
  ok(list.items.some(x => x.type === 'video/webm') && list.keepDays === 180, '내 결과물 목록에 들어가고 보관 180일');
  // 같은 requestId 다시 → 같은 작업
  const again = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-000001' }, tk);
  ok(again.j.jobId === r.j.jobId, '같은 requestId는 한 번만 (같은 작업을 돌려줌)');

  // 2. 큰 영상: 본문에 그대로 + ?format=
  r = await call('POST', '/v1/convert?format=mov&requestId=conv-000002', new Uint8Array(Buffer.from('raw webm')), tk, { 'content-type': 'video/webm' });
  await settle();
  jb = await call('GET', r.j.url, null, tk); a = await call('GET', jb.j.url, null, tk);
  ok(r.status === 202 && a.headers.get('content-type') === 'video/quicktime' && seen.some(x => x.up === 8 && x.type === 'video/webm'), '본문에 영상 그대로(video/webm) + ?format=mov → MOV 결과');
  for (const [f, t] of [['gif', 'image/gif'], ['mkv', 'video/x-matroska'], ['avi', 'video/x-msvideo'], ['mp4', 'video/mp4']]) {
    r = await call('POST', '/v1/convert', { format: f, video: { type: 'video/webm', data: vid }, requestId: 'conv-f-' + f + '00' }, tk); await settle();
    jb = await call('GET', r.j.url, null, tk); a = await call('GET', jb.j.url, null, tk);
    ok(a.headers.get('content-type') === t, `${f} → ${t}`);
  }

  // 3. 막는 것
  ok((await call('POST', '/v1/convert', { format: 'exe', video: { type: 'video/mp4', data: vid }, requestId: 'conv-bad-01' }, tk)).status === 400, '모르는 형식은 거절');
  ok((await call('POST', '/v1/convert', { format: 'webm', video: { type: 'image/png', data: vid }, requestId: 'conv-bad-02' }, tk)).status === 400, '영상이 아닌 입력은 거절');
  ok((await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-bad-03' })).status === 401, '로그인 없이는 안 됨');
  ok((await call('POST', '/v1/convert?format=webm&requestId=conv-bad-04', new Uint8Array(4), tk, { 'content-type': 'video/mp4', 'content-length': String(CONVERT.maxBytes + 1) })).status === 413, `본문이 ${CONVERT.maxBytes / 1048576}MB를 넘으면 413`);
  ok((await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: 'A'.repeat(CONVERT.jsonMax + 4) }, requestId: 'conv-bad-05' }, tk)).status === 413, 'JSON base64가 너무 크면 413');

  // 4. 실패하면 한도를 돌려놓음
  const dayKey = 'conv:v@example.com:' + new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const n0 = store.getMeta(dayKey).n;
  failNext = true;
  r = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-fail-1' }, tk); await settle();
  jb = await call('GET', r.j.url, null, tk);
  ok(jb.j.status === 'failed' && jb.j.error === 'convert_failed' && /형식을 바꾸지 못했/.test(jb.j.message) && store.getMeta(dayKey).n === n0, '변환이 실패하면 failed·convert_failed, 하루 횟수는 돌려놓음');
  failNext = false;

  // 5. 하루 한도
  store.setMeta(dayKey, { n: CONVERT.perDay, bytes: 0 });
  r = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-limit-1' }, tk);
  ok(r.status === 429 && r.j.error === 'daily_limit', `하루 ${CONVERT.perDay}번을 넘으면 429 daily_limit`);
  store.setMeta(dayKey, { n: 0, bytes: CONVERT.dayBytes - 5 });
  r = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-limit-2' }, tk);
  ok(r.status === 429 && r.j.error === 'daily_limit', `하루 용량 ${CONVERT.dayBytes / 1048576}MB를 넘으면 429 daily_limit`);
  store.setMeta(dayKey, { n: 0, bytes: 0 });
  r = await call('POST', '/v1/convert', { format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-limit-2' }, tk);
  ok(r.status === 202, '한도에 걸린 requestId는 다음에 다시 보낼 수 있음');
  await settle();

  // 6. 공급사가 없으면 준비 중
  const app2 = createApp({ store: createStore(), providers: { text: mock, image: { mock }, video: {} }, dev: true });
  const c2 = await app2(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'z@example.com' }) })).then(x => x.json());
  const t2 = await app2(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'z@example.com', code: c2.devCode }) })).then(x => x.json());
  const r2 = await app2(new Request('http://x/v1/convert', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t2.token }, body: JSON.stringify({ format: 'webm', video: { type: 'video/mp4', data: vid }, requestId: 'conv-none-1' }) }));
  ok(r2.status === 501, '변환 공급사가 연결되지 않았으면 501 not_ready');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
