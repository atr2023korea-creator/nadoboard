// 컷 그림 크기(size): /v1/ai/image 가 'WxH'를 받아 → Seedream은 같은 비율로 크게(총 픽셀 하한 이상), Nano Banana 2는 가까운 비율 + 2K
// → 받은 뒤 resizeImage(실제 서버: Cloudflare Images)로 정확히 그 크기. size가 없으면 지금처럼 3:4. 크레딧: Seedream 같음, Nano Banana 2는 2K라 21
'use strict';
const fs = require('fs'), path = require('path');
const { createFal, seedreamSize, nanoRatio } = require('../server/providers/fal');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const calls = [];
const fakeFetch = async (url, init = {}) => {
  calls.push({ url, body: JSON.parse(init.body || '{}') });
  return new Response(JSON.stringify({ images: [{ url: 'data:image/png;base64,' + PNG.toString('base64') }] }));
};

(async () => {
  /* 1. 크기 계산 */
  const MIN = 2560 * 1440, MAX = 4096 * 4096;
  for (const [w, h] of [[800, 1422], [800, 2133], [800, 2844], [800, 3400], [800, 1067], [1600, 900]]) {
    const s = seedreamSize({ width: w, height: h });
    const err = Math.abs(s.height / s.width - h / w) / (h / w);
    ok(s.width * s.height >= MIN && s.width * s.height <= MAX && s.width >= w && s.width % 16 === 0 && s.height % 16 === 0 && err < 0.003, `Seedream ${w}x${h} → ${s.width}x${s.height} (하한 이상, 비율 차이 ${(err * 100).toFixed(2)}%)`);
  }
  ok(nanoRatio({ width: 800, height: 1422 }) === '9:16', 'Nano Banana 2: 800x1422 → 9:16');
  ok(nanoRatio({ width: 800, height: 2844 }) === '1:4' && nanoRatio({ width: 800, height: 3400 }) === '1:4', 'Nano Banana 2: 800x2844·800x3400 → 1:4');
  ok(nanoRatio({ width: 800, height: 2133 }) === '1:4', 'Nano Banana 2: 800x2133 → 9:16보다 긴 1:4로 만들고 세로를 잘라 맞춤');
  ok(nanoRatio({ width: 800, height: 1067 }) === '3:4', 'Nano Banana 2: 800x1067 → 3:4 (1% 안이면 같은 비율로 봄)');
  ok(nanoRatio({ width: 1600, height: 900 }) === '16:9', 'Nano Banana 2: 가로 1600x900 → 16:9');

  /* 2. fal 요청 모양 */
  const fal = createFal({ apiKey: 'k', fetch: fakeFetch });
  await fal['seedream-5-lite'].image({ prompt: 'p', tier: 'standard', want: { width: 800, height: 3400 } });
  ok(calls[0].body.image_size.width === 960 && calls[0].body.image_size.height === 4080, 'Seedream: 800x3400 → 실측과 같은 960x4080 사용자 크기 (' + JSON.stringify(calls[0].body.image_size) + ')');
  await fal['nano-banana-2'].image({ prompt: 'p', tier: 'high', want: { width: 800, height: 2844 } });
  ok(calls[1].body.aspect_ratio === '1:4' && calls[1].body.resolution === '2K', 'Nano Banana 2: aspect_ratio 1:4 + resolution 2K');
  await fal['seedream-5-lite'].image({ prompt: 'p', tier: 'standard' });
  await fal['nano-banana-2'].image({ prompt: 'p', tier: 'high' });
  ok(calls[2].body.image_size.width === 1152 && calls[2].body.image_size.height === 1536 && calls[3].body.aspect_ratio === '3:4' && !calls[3].body.resolution, 'size가 없으면 지금처럼 3:4 (1152x1536 / 3:4, 해상도 기본)');

  /* 3. 서버 흐름 */
  const resized = [];
  const resizeImage = async (img, want) => { resized.push(want); return { type: 'image/jpeg', data: Buffer.from('jpeg-' + want.width + 'x' + want.height).toString('base64') }; };
  const store = createStore();
  const app = createApp({ store, providers: { text: mock, image: fal }, dev: true, resizeImage });
  const call = async (m, p, body, token) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: x.headers.get('content-type').startsWith('application/json') ? await x.json() : { type: x.headers.get('content-type'), text: Buffer.from(await x.arrayBuffer()).toString() } }; };
  const s = await call('POST', '/v1/auth/start', { email: 'size@example.com' });
  const tok = (await call('POST', '/v1/auth/verify', { email: 'size@example.com', code: s.j.devCode })).j.token;
  store.upsertUser('size@example.com', { plan: 'studio', periodEnd: Date.now() + 864e5 });
  store.addLedger({ at: Date.now(), email: 'size@example.com', kind: 'adjust', amount: 500 });

  let r = await call('POST', '/v1/ai/image', { prompt: '골목 계단', size: '800x2844', requestId: 'size-0001' }, tok);
  ok(r.status === 200 && r.j.cost === 7 && r.j.size === '800x2844' && r.j.resized === true, '표준(Seedream)+크기: 7 크레딧 그대로, 응답에 size·resized');
  ok(resized.at(-1).width === 800 && resized.at(-1).height === 2844, '받은 뒤 정확히 800x2844로 줄이기 요청');
  const a = await call('GET', '/v1/assets/' + r.j.assetId, null, tok);
  ok(a.j.type === 'image/jpeg' && a.j.text === 'jpeg-800x2844', '저장된 결과물 = 줄인 그림');

  r = await call('POST', '/v1/ai/image', { prompt: '표지', tier: 'high', size: { width: 800, height: 1422 }, requestId: 'size-0002' }, tok);
  ok(r.status === 200 && r.j.cost === 21 && calls.at(-1).body.aspect_ratio === '9:16', '고급(Nano Banana 2)+크기: 2K라 21 크레딧, 9:16');
  r = await call('POST', '/v1/ai/image', { prompt: '표지', tier: 'high', requestId: 'size-0003' }, tok);
  ok(r.status === 200 && r.j.cost === 14 && r.j.size === undefined, '크기 없으면 고급 14 크레딧 그대로');

  for (const bad of ['800x5000', '100x400', '800x3500', 'abc', '3000x3000', { width: 800.5, height: 1000 }]) {
    r = await call('POST', '/v1/ai/image', { prompt: 'x', size: bad, requestId: 'size-bad-' + JSON.stringify(bad).length + Math.random() }, tok);
    ok(r.status === 400 && r.j.error === 'bad_request', '범위 밖 크기 거절: ' + JSON.stringify(bad));
  }

  // 줄이기가 실패해도 그림은 받은 그대로 (크레딧 정상)
  const app2 = createApp({ store, providers: { text: mock, image: fal }, dev: true, resizeImage: async () => { throw new Error('x'); } });
  const x = await app2(new Request('http://x/v1/ai/image', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ prompt: 'y', size: '800x1422', requestId: 'size-0009' }) }));
  const xj = await x.json();
  ok(x.status === 200 && xj.resized === false && xj.cost === 7, '줄이기 실패 → 원본 그대로, resized:false');

  const pr = await call('GET', '/v1/pricing');
  ok(pr.j.imageSized && pr.j.imageSized.high === 21 && pr.j.imageSize.maxRatio === 4.25, '/v1/pricing에 imageSized·imageSize (편집기 예상 크레딧)');
  ok(pricing.PROVIDER_USD['nano-banana-2@2K'] === 0.12 && pricing.PROVIDER_USD['seedream-5-lite'] === 0.035, '원가: Seedream $0.035(크기 상관없음), Nano Banana 2 2K $0.12');

  const worker = fs.readFileSync(path.join(__dirname, '../server/worker.mjs'), 'utf8'), toml = fs.readFileSync(path.join(__dirname, '../server/wrangler.toml'), 'utf8');
  ok(/\[images\]\s*\nbinding = "IMAGES"/.test(toml) && /env\.IMAGES \? imagesResize\(env\.IMAGES\)/.test(worker) && /fit: 'cover'/.test(worker), '실제 서버: Cloudflare Images 바인딩으로 줄이기·가운데 자르기');
})();
