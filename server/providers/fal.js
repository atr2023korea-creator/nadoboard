// fal.ai 그림 공급사 (나도 AI 그림). 비밀값 FAL_KEY. Node와 Cloudflare Workers 양쪽에서 돈다 (fetch만 씀).
// - seedream-5-lite: 표준·미리보기 그림, 익힘 시트 (ByteDance Seedream 5 Lite). 참조 그림(refs)이 있으면 edit 모델로 인물 일관성
// - nano-banana-2: 고급 그림 (Google). refs가 있으면 edit
// 공급사 안전 필터에 걸리면 code 'refused' → core가 크레딧을 돌려주고 거절 횟수에 센다.
// 모델 주소는 biz/그림시험(2026-11-30)에서 쓴 것. 바뀌면 MODELS만 고친다.
'use strict';

const MODELS = {
  'seedream-5-lite': { t2i: 'fal-ai/bytedance/seedream/v5/lite/text-to-image', edit: 'fal-ai/bytedance/seedream/v5/lite/edit', size: 'image_size' },
  'nano-banana-2': { t2i: 'fal-ai/nano-banana-2', edit: 'fal-ai/nano-banana-2/edit', size: 'aspect_ratio' },
};
// 웹툰 컷은 세로가 기본 (3:4). 미리보기는 작게 → 빠르고 가볍게
const SIZES = { preview: { width: 768, height: 1024 }, standard: { width: 1152, height: 1536 }, high: { width: 1152, height: 1536 } };
const FUNDS = /balance|insufficient|exhausted|credits? (are|is) (depleted|insufficient)|payment required|billing|top.?up/i;
const SAFETY = /safety|nsfw|content.?polic|moderat|not allowed|prohibited|blocked/i;
const err = (code, msg, reason) => Object.assign(new Error(msg), { code }, reason ? { reason } : {});
// 거절 이유 코드: 응답 문구 안의 IMAGE_SAFETY·content_policy_violation 같은 코드, 없으면 SAFETY_FILTER
const reasonOf = s => { const m = /\b([A-Za-z]+_)*[A-Za-z]*(SAFETY|POLICY|NSFW|MODERATION)[A-Za-z_]*\b/i.exec(s || ''); return m ? m[0].toUpperCase() : 'SAFETY_FILTER'; };

function createFal({ apiKey, fetch = globalThis.fetch, base = 'https://fal.run/', timeoutMs = 120000 } = {}) {
  if (!apiKey) throw new Error('FAL_KEY 없음');
  async function call(model, input) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl && setTimeout(() => ctl.abort(), timeoutMs);
    let r;
    try { r = await fetch(base + model, { method: 'POST', headers: { authorization: 'Key ' + apiKey, 'content-type': 'application/json' }, body: JSON.stringify(input), signal: ctl && ctl.signal }); }
    catch (e) { throw err('ai_failed', 'fal 연결 실패: ' + (e.name === 'AbortError' ? '시간 초과' : e.message)); }
    finally { if (timer) clearTimeout(timer); }
    const j = await r.json().catch(() => ({}));
    const detail = JSON.stringify(j.detail || j.error || j).slice(0, 300);
    if (r.status === 429) throw err('rate_limited', 'fal 요청이 너무 잦음');
    // 잔액 부족은 사용자 탓이 아니므로 거절(refused)과 따로: no_funds → core가 환불하고 '점검 중' 안내 + 관리자 알림
    if (r.status === 402 || ((r.status === 403 || r.status === 400) && FUNDS.test(detail))) throw err('no_funds', 'fal 잔액 부족: ' + detail);
    if (!r.ok) throw SAFETY.test(detail) ? err('refused', 'fal 오류 ' + r.status + ': ' + detail, reasonOf(detail)) : err('ai_failed', 'fal 오류 ' + r.status + ': ' + detail);
    if (Array.isArray(j.has_nsfw_concepts) && j.has_nsfw_concepts.some(Boolean)) throw err('refused', 'fal 안전 필터', 'NSFW_CONCEPTS');
    const img = j.images && j.images[0];
    if (!img || !img.url) throw err('ai_failed', 'fal 응답에 그림이 없음');
    // 결과 주소에서 그림을 받아 base64로 (data: 주소로 오면 그대로)
    if (/^data:/.test(img.url)) {
      const m = /^data:([^;]+);base64,(.*)$/.exec(img.url);
      if (!m) throw err('ai_failed', 'fal 그림 형식');
      return { type: m[1], data: m[2] };
    }
    const g = await fetch(img.url);
    if (!g.ok) throw err('ai_failed', '그림 받기 실패 ' + g.status);
    const type = (img.content_type || g.headers.get('content-type') || 'image/png').split(';')[0];
    if (!/^image\/(png|jpeg|webp)$/.test(type)) throw err('ai_failed', '그림 형식 ' + type);
    return { type, data: Buffer.from(await g.arrayBuffer()).toString('base64') };
  }

  // 공급사 하나 = core가 부르는 { image({ prompt, tier, refs }) }
  const provider = name => ({
    name,
    async image({ prompt, tier = 'standard', refs = [] }) {
      const M = MODELS[name], size = SIZES[tier] || SIZES.standard;
      const input = { prompt, num_images: 1 };
      if (M.size === 'image_size') { input.image_size = size; input.enable_safety_checker = true; }
      else { input.aspect_ratio = '3:4'; input.output_format = 'png'; }
      if (refs.length) input.image_urls = refs.map(x => 'data:' + x.type + ';base64,' + x.data); // 인물 기준 그림 (최대 4장, core가 검사)
      return call(refs.length ? M.edit : M.t2i, input);
    },
  });
  return Object.fromEntries(Object.keys(MODELS).map(n => [n, provider(n)]));
}

module.exports = { createFal, MODELS, SIZES };
