// 실제 Claude 공급자 (2단계). ANTHROPIC_API_KEY가 서버 환경에 있을 때만 쓴다. 시험판·시험에서는 부르지 않는다.
// 키는 server/.env 또는 배포 환경의 비밀 값에서만 읽는다. 코드·저장소에 넣지 않는다.
'use strict';

function createClaude({ apiKey } = {}) {
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY 없음');
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey, timeout: 20 * 60 * 1000 }); // 긴 글(최대 64000토큰)은 10분을 넘길 수 있다
  return {
    name: 'claude',
    async text({ model, system, input, images = [], maxTokens }) { // model: pricing.TEXT_MODELS의 id (기본 Sonnet)
      const content = [
        ...images.map(im => ({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } })),
        { type: 'text', text: input },
      ];
      let msg;
      try {
        msg = await client.beta.messages.stream({
          model, max_tokens: maxTokens, // core가 글 몫 + 생각 몫(pricing TEXT.thinkRoom)으로 넘김
          // 5.5 모델은 기본으로 먼저 생각한다(Sonnet 기본 effort high). 생각이 길면 글을 쓰기 전에 한도를 다 써 빈 답이 된다 → 생각을 짧게(low)
          output_config: { effort: 'low' },
          // 거절 시 서버쪽 대체 모델 (Haiku에는 이 기능이 없어 뺀다)
          ...(/haiku/.test(model) ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
          // 작업별 고정 안내문을 맨 앞에 두고 캐시 (철칙 3: 토큰 최소)
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content }],
        }).finalMessage();
      } catch (e) {
        if (e instanceof Anthropic.RateLimitError) throw Object.assign(new Error(e.message), { code: 'rate_limited' });
        if (/credit balance|billing|insufficient|purchase credits/i.test(e.message || '')) throw Object.assign(new Error(e.message), { code: 'no_funds' });
        throw Object.assign(new Error(e.message), { code: 'ai_failed' });
      }
      if (msg.stop_reason === 'refusal') throw Object.assign(new Error('refused'), { code: 'refused', reason: 'REFUSAL' });
      const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
      const u = msg.usage;
      return {
        text, truncated: msg.stop_reason === 'max_tokens',
        stop: msg.stop_reason, // 빈 답일 때 서버 기록용 (core가 ai_empty로 돌려줌)
        // 캐시 쓰기는 입력으로, 캐시 읽기는 따로 (크레딧 단가가 다름)
        usage: { inputTokens: u.input_tokens + (u.cache_creation_input_tokens || 0), cacheReadTokens: u.cache_read_input_tokens || 0, outputTokens: u.output_tokens },
      };
    },
  };
}

module.exports = { createClaude };
