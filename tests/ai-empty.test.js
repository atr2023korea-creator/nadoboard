// 빈 답 막기 (2026-12-04 대표님 신고: 소설 'AI로 목차 쓰기'가 한참 뒤 "다 됐어요"인데 결과가 비어 있음)
// 원인: Sonnet 5.5는 기본으로 먼저 생각(thinking, 기본 effort high)하고 생각도 max_tokens(4000) 안에서 쓴다 → 생각만 하다 한도에 닿아 글 블록 없이 끝남.
// 고침: 생각 몫(thinkRoom)을 한도·예약에 더하고 effort low, 빈 답은 ai_empty + 크레딧 돌려줌. 진짜 API는 부르지 않는다(가짜 fetch).
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const pricing = require('../server/pricing');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const sse = events => events.map(([e, d]) => 'event: ' + e + '\ndata: ' + JSON.stringify(d) + '\n\n').join('');
const usage = { input_tokens: 900, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const msgStart = { type: 'message_start', message: { id: 'msg_x', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, stop_sequence: null, usage } };
const thinkingOnly = sse([['message_start', msgStart],
  ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }],
  ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } }],
  ['content_block_stop', { type: 'content_block_stop', index: 0 }],
  ['message_delta', { type: 'message_delta', delta: { stop_reason: 'max_tokens', stop_sequence: null }, usage: { output_tokens: 4000 } }],
  ['message_stop', { type: 'message_stop' }]]);
const withText = sse([['message_start', msgStart],
  ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }],
  ['content_block_stop', { type: 'content_block_stop', index: 0 }],
  ['content_block_start', { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }],
  ['content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '## 1화 시작' } }],
  ['content_block_stop', { type: 'content_block_stop', index: 1 }],
  ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1200 } }],
  ['message_stop', { type: 'message_stop' }]]);

(async () => {
  const sent = []; let reply = thinkingOnly;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(reply, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_x' } }); };
  try {
    const claude = require('../server/providers/claude').createClaude({ apiKey: 'test-key-not-real' });
    const store = createStore();
    const h = createApp({ store, providers: { text: claude, image: {} }, dev: true });
    const call = async (method, p, { body, token } = {}) => { const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
    const email = 'empty@example.com';
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    const tok = (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token;
    store.addLedger({ at: Date.now(), email, kind: 'pass', amount: 500, ref: 'grant-empty' });
    const cr = async () => (await call('GET', '/v1/me', { token: tok })).j.credits;
    const before = await cr();
    let r = await call('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스: 신입 작가의 성장', requestId: 'empty-req-1' } });
    const req = sent[0];
    ok(req && req.output_config && req.output_config.effort === 'low', 'Claude 요청에 effort low (생각을 짧게)');
    ok(req.max_tokens === pricing.TEXT.defaultMaxTokens + pricing.TEXT.thinkRoom, 'max_tokens = 글 몫 ' + pricing.TEXT.defaultMaxTokens + ' + 생각 몫 ' + pricing.TEXT.thinkRoom + ' (' + req.max_tokens + ')');
    ok(r.status === 502 && r.j.error === 'ai_empty' && /빈 답/.test(r.j.message), '생각만 하고 글이 없으면 성공이 아니라 ai_empty (예전: text "" 로 200)');
    ok(await cr() === before, '빈 답이면 크레딧을 모두 돌려줌');
    r = await call('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스: 신입 작가의 성장', requestId: 'empty-req-1' } });
    ok(r.status === 200 || r.status === 502, '같은 요청 번호로 다시 보내면 새로 부름 (빈 답은 기억하지 않음)');
    reply = withText;
    r = await call('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스: 신입 작가의 성장', requestId: 'empty-req-2' } });
    ok(r.status === 200 && r.j.text === '## 1화 시작' && r.j.cost > 0 && await cr() === before - r.j.cost, '생각 + 글이 오면 글만 돌려주고 쓴 만큼 차감');
    ok(pricing.textHold('sonnet', 100, pricing.TEXT.defaultMaxTokens + pricing.TEXT.thinkRoom) >= pricing.textCost('sonnet', { inputTokens: 150, outputTokens: 8000 }), '예약에 생각 몫까지 들어감 (모자라서 손해 보지 않음)');
  } finally { globalThis.fetch = realFetch; }
})();
