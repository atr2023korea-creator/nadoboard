// WaveSpeedAI 영상 공급자 (MAGI-2): 가짜 fetch로 올리기 → 만들기 → 기다리기 → 내려받기 흐름 (실제 키·네트워크·돈 안 씀)
'use strict';
const fs = require('fs'), path = require('path');
const { createWaveSpeed } = require('../server/providers/wavespeed');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const PNG = { type: 'image/png', data: 'iVBORw0KGgo=' };
const res = (body, status = 200, type = 'application/json') => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } });

function fake({ statuses = ['processing', 'completed'], submitStatus = 200, final = 'completed' } = {}) {
  const calls = [];
  let polls = 0;
  const fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.endsWith('/api/v3/media/upload/binary')) return res({ code: 200, data: { download_url: 'https://cdn.example/img' + calls.length + '.png' } });
    if (/\/sand-ai\/magi-2\//.test(url)) return submitStatus === 200 ? res({ code: 200, data: { id: 'task 1', status: 'created' } }) : res({ code: submitStatus, message: 'nope' }, submitStatus);
    if (/\/predictions\//.test(url)) {
      const st = statuses[Math.min(polls++, statuses.length - 1)];
      return res({ code: 200, data: { status: st === 'completed' ? final : st, outputs: st === 'completed' && final === 'completed' ? ['https://cdn.example/out.mp4'] : [], error: final === 'failed' ? 'boom' : '' } });
    }
    if (url === 'https://cdn.example/out.mp4') return res('MP4DATA', 200, 'video/mp4');
    return res({}, 404);
  };
  return { fetch, calls };
}

(async () => {
  ok((() => { try { createWaveSpeed({}); return false; } catch { return true; } })(), '키 없으면 만들지 않음');

  // 첫 장면 그림 1장 → image-to-video
  let f = fake();
  let ws = createWaveSpeed({ apiKey: 'test-key', fetch: f.fetch, sleep: async () => { }, pollMs: 0 });
  const v = await ws.video({ prompt: '파도', seconds: 5, image: PNG });
  ok(v.type === 'video/mp4' && Buffer.from(v.data, 'base64').toString() === 'MP4DATA', '완료되면 영상을 내려받아 돌려줌');
  const up = f.calls[0], sub = f.calls[1], body = JSON.parse(sub.opts.body);
  ok(up.opts.headers.authorization === 'Bearer test-key' && up.opts.body instanceof FormData && up.opts.body.get('file').type === 'image/png', '그림은 multipart file로 올림 (Bearer 키)');
  ok(sub.url === 'https://api.wavespeed.ai/api/v3/sand-ai/magi-2/image-to-video' && body.image === 'https://cdn.example/img1.png' && body.duration === 5 && body.generate_audio === true && body.prompt === '파도', 'image-to-video: image·prompt·duration·generate_audio');
  ok(f.calls.some(c => c.url.endsWith('/api/v3/predictions/task%201/result')), '작업 ID로 결과를 기다림');
  ok(f.calls.at(-1).opts.headers === undefined, '결과 내려받기에는 키를 보내지 않음');

  // 인물 기준 그림 여러 장 → reference-to-video
  f = fake();
  ws = createWaveSpeed({ apiKey: 'k', fetch: f.fetch, sleep: async () => { }, pollMs: 0 });
  await ws.video({ prompt: '두 사람', seconds: 4, refs: [PNG, PNG, PNG], audio: false });
  const rsub = f.calls.find(c => /magi-2/.test(c.url)), rb = JSON.parse(rsub.opts.body);
  ok(rsub.url.endsWith('/reference-to-video') && rb.images.length === 3 && rb.generate_audio === false && !('image' in rb), 'reference-to-video: images 배열, 소리 끄기');

  // 실패들
  const code = async p => { try { await p; return 'none'; } catch (e) { return e.code; } };
  f = fake({ final: 'failed' });
  ok(await code(createWaveSpeed({ apiKey: 'k', fetch: f.fetch, sleep: async () => { } }).video({ prompt: 'x', seconds: 4, image: PNG })) === 'ai_failed', '공급사 failed → ai_failed (크레딧 돌려줌)');
  f = fake({ submitStatus: 429 });
  ok(await code(createWaveSpeed({ apiKey: 'k', fetch: f.fetch, sleep: async () => { } }).video({ prompt: 'x', seconds: 4, image: PNG })) === 'rate_limited', '공급사 429 → rate_limited');
  f = fake({ submitStatus: 401 });
  ok(await code(createWaveSpeed({ apiKey: 'k', fetch: f.fetch, sleep: async () => { } }).video({ prompt: 'x', seconds: 4, image: PNG })) === 'ai_failed', '키 틀림(401) → ai_failed');
  f = fake({ statuses: ['processing'] });
  ok(await code(createWaveSpeed({ apiKey: 'k', fetch: f.fetch, sleep: async () => { }, timeoutMs: -1 }).video({ prompt: 'x', seconds: 4, image: PNG })) === 'ai_failed', '오래 안 끝나면 시간 초과 → ai_failed');
  ok(await code(createWaveSpeed({ apiKey: 'k', fetch: async () => { throw new Error('offline'); } }).video({ prompt: 'x', seconds: 4, image: PNG })) === 'ai_failed', '연결 실패 → ai_failed');

  // 키는 이름표만
  const env = fs.readFileSync(path.join(__dirname, '..', 'server/.env.example'), 'utf8');
  ok(/^WAVESPEED_API_KEY=$/m.test(env), '.env.example의 WAVESPEED_API_KEY는 빈 이름표');
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
