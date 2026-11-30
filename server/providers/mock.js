// 모의 AI: 키 없이 흐름을 시험한다. 입력에 '#실패'가 있으면 실패, '#거절'이면 거절을 흉내 낸다.
'use strict';

const approxTokens = s => Math.ceil(String(s || '').length / 2);

const mock = {
  name: 'mock',
  async text({ system, input, maxTokens }) {
    if (/#실패/.test(input)) throw Object.assign(new Error('mock failure'), { code: 'ai_failed' });
    if (/#거절/.test(input)) throw Object.assign(new Error('mock refusal'), { code: 'refused' });
    const text = `[모의 응답] ${String(input).slice(0, 40)}`;
    const outTok = Math.min(approxTokens(text), maxTokens);
    return { text, truncated: false, usage: { inputTokens: approxTokens(system) + approxTokens(input), cacheReadTokens: 0, outputTokens: outTok } };
  },
  async video({ prompt }) {
    if (/#실패/.test(prompt)) throw Object.assign(new Error('mock failure'), { code: 'ai_failed' });
    return { type: 'video/mp4', data: Buffer.from('mock video').toString('base64') };
  },
  async train({ images, trigger }) {
    if (images.some(x => /#실패/.test(x.caption))) throw Object.assign(new Error('mock failure'), { code: 'ai_failed' });
    return { type: 'application/octet-stream', data: Buffer.from('mock lora ' + trigger).toString('base64') };
  },
  async image({ prompt }) {
    if (/#실패/.test(prompt)) throw Object.assign(new Error('mock failure'), { code: 'ai_failed' });
    // 1×1 PNG (투명)
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    return { type: 'image/png', data: png };
  },
};

module.exports = mock;
