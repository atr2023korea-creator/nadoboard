// WaveSpeedAI 공급자: 영상 MAGI-2 (Sand AI). 공급사 결정 사용자 2026-11-30, 실측 biz 656a62c (1080p 소리 포함 초당 $0.08, 5초에 약 167초).
// 흐름: 그림 올리기(media/upload/binary) → 만들기(image-to-video / reference-to-video) → 결과(predictions/{id}/result)가 completed가 될 때까지 기다림
// 키는 서버 비밀값(.env의 WAVESPEED_API_KEY)에만. 저장소에 넣지 않는다.
'use strict';

const DONE = 'completed', FAILED = ['failed', 'cancelled', 'timeout', 'deleted'];
const err = (code, msg, reason) => Object.assign(new Error(msg || code), { code }, reason ? { reason } : {});
// 공급사 안전 필터 문구 → 거절(refused) + 이유 코드 (나도보드에 '누가·왜' 보여 주기)
const SAFETY = /safety|nsfw|sensitive|content.?polic|moderat|not allowed|prohibited|violat/i;
const reasonOf = s => { const m = /\b([A-Za-z]+_)*[A-Za-z]*(SAFETY|POLICY|NSFW|MODERATION)[A-Za-z_]*\b/i.exec(s || ''); return m ? m[0].toUpperCase() : 'SAFETY_FILTER'; };
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

function createWaveSpeed({ apiKey, fetch = globalThis.fetch, sleep = ms => new Promise(r => setTimeout(r, ms)),
  pollMs = 5000, timeoutMs = 15 * 60000, base = 'https://api.wavespeed.ai' }) {
  if (!apiKey) throw new Error('WAVESPEED_API_KEY 없음');

  async function call(path, opts = {}) {
    let res;
    try { res = await fetch(base + path, { ...opts, headers: { authorization: 'Bearer ' + apiKey, ...opts.headers } }); }
    catch (e) { throw err('ai_failed', '연결 실패: ' + e.message); }
    if (res.status === 429) throw err('rate_limited');
    let j = null;
    try { j = await res.json(); } catch { }
    const msg = `WaveSpeed ${res.status} ${j?.message || ''}`.trim();
    if (res.status === 402 || /balance|insufficient|recharge|top.?up|credit/i.test(j?.message || '')) throw err('no_funds', msg);
    if (!res.ok || !j || (j.code && j.code !== 200)) throw SAFETY.test(j?.message || '') ? err('refused', msg, reasonOf(j.message)) : err('ai_failed', msg);
    return j.data || j;
  }

  // 그림 한 장 올리기 → 모델 입력에 쓸 주소
  async function upload({ type, data }) {
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from(data, 'base64')], { type }), 'ref.' + (EXT[type] || 'png'));
    const d = await call('/api/v3/media/upload/binary', { method: 'POST', body: fd });
    if (!d.download_url) throw err('ai_failed', '올리기 응답에 주소 없음');
    return d.download_url;
  }

  // image: 첫 장면 그림 1장 → image-to-video. refs: 인물 기준 그림 여러 장(최대 10) → reference-to-video
  async function video({ prompt, seconds, image, refs, audio = true }) {
    const pics = refs || [image];
    const urls = await Promise.all(pics.map(upload));
    const path = refs ? 'reference-to-video' : 'image-to-video';
    const input = refs ? { images: urls } : { image: urls[0] };
    const job = await call('/api/v3/sand-ai/magi-2/' + path, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, prompt, duration: seconds, generate_audio: audio }),
    });
    if (!job.id) throw err('ai_failed', '만들기 응답에 작업 ID 없음');
    const until = Date.now() + timeoutMs;
    for (;;) {
      const r = await call('/api/v3/predictions/' + encodeURIComponent(job.id) + '/result');
      if (r.status === DONE) {
        const out = r.outputs?.[0], url = typeof out === 'string' ? out : out?.url;
        if (!url) throw err('ai_failed', '결과 주소 없음');
        let res;
        try { res = await fetch(url); } catch (e) { throw err('ai_failed', '결과 내려받기 실패: ' + e.message); }
        if (!res.ok) throw err('ai_failed', '결과 내려받기 ' + res.status);
        const buf = Buffer.from(await res.arrayBuffer());
        return { type: res.headers.get('content-type') || 'video/mp4', data: buf.toString('base64'), providerId: job.id };
      }
      if (FAILED.includes(r.status)) throw SAFETY.test(r.error || '') ? err('refused', `영상 ${r.status} ${r.error}`, reasonOf(r.error)) : err('ai_failed', `영상 ${r.status} ${r.error || ''}`.trim());
      if (Date.now() > until) throw err('ai_failed', '영상 만들기 시간 초과');
      await sleep(pollMs);
    }
  }

  // 영상 형식 바꾸기 (wavespeed-ai/video-converter, 영상 1초에 $0.0002, 실측 2026-12-03: mp4 4초 → webm VP9 26초)
  // bytes: 영상 원본(Uint8Array·Buffer), format: mp4|webm|mov|mkv|avi|gif → { type, data(base64), bytes }
  const CONV_TYPE = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', avi: 'video/x-msvideo', gif: 'image/gif' };
  async function convert({ bytes, type = 'video/mp4', format }) {
    if (!CONV_TYPE[format]) throw err('bad_request', '바꿀 수 없는 형식: ' + format);
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type }), 'in.' + (Object.keys(CONV_TYPE).find(k => CONV_TYPE[k] === type) || 'mp4'));
    const up = await call('/api/v3/media/upload/binary', { method: 'POST', body: fd });
    if (!up.download_url) throw err('ai_failed', '올리기 응답에 주소 없음');
    const job = await call('/api/v3/wavespeed-ai/video-converter', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ video: up.download_url, output_format: format }),
    });
    if (!job.id) throw err('ai_failed', '변환 응답에 작업 ID 없음');
    const until = Date.now() + timeoutMs;
    for (;;) {
      const r = await call('/api/v3/predictions/' + encodeURIComponent(job.id) + '/result');
      if (r.status === DONE) {
        const out = r.outputs?.[0], url = typeof out === 'string' ? out : out?.url;
        if (!url) throw err('ai_failed', '변환 결과 주소 없음');
        let res;
        try { res = await fetch(url); } catch (e) { throw err('ai_failed', '변환 결과 내려받기 실패: ' + e.message); }
        if (!res.ok) throw err('ai_failed', '변환 결과 내려받기 ' + res.status);
        const buf = Buffer.from(await res.arrayBuffer());
        return { type: CONV_TYPE[format], data: buf.toString('base64'), bytes: buf.length, providerId: job.id };
      }
      if (FAILED.includes(r.status)) throw err('ai_failed', `변환 ${r.status} ${r.error || ''}`.trim());
      if (Date.now() > until) throw err('ai_failed', '변환 시간 초과');
      await sleep(pollMs);
    }
  }

  // 계정 잔액(달러). 잔액 감시(funds.js)가 1시간마다 부른다
  async function balance() { const d = await call('/api/v3/balance'); const v = +(d.balance ?? d.amount ?? NaN); return Number.isFinite(v) ? v : null; }
  return { name: 'wavespeed', video, convert, balance };
}

module.exports = { createWaveSpeed };
