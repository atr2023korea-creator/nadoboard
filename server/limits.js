// 요청 본문 크기 한도 (보안 점검 2026-12-04 서버 1번): 로그인 없이 큰 본문을 보내 Durable Object(서버 하나) 메모리를 채우는 것을 막는다.
// worker.mjs 입구(DO에 넘기기 전)와 core.js(내 PC 시험판·이중 방어)가 같이 쓴다.
// - content-length가 한도를 넘으면 바로 413. 길이를 안 밝힌(chunked) 본문은 흘려보내며 세다가 한도를 넘으면 끊는다(읽는 쪽은 bad_request/too_big).
'use strict';
const KB = 1024, MB = 1024 * KB;

// 주소별 한도 (앞에서부터 먼저 맞는 것). 클라우드는 자기 한도(cloud/server.js PUT_MAX)가 있고 로그인 확인 뒤에 본문을 읽는다
const RULES = [
  [/^\/v1\/(auth|pay|points|pass|devices)(\/|$)/, 64 * KB],
  [/^\/v1\/admin(\/|$)/, 1 * MB],
  [/^\/v1\/ai\/text$/, 16 * MB], // 글 20만 자 + 그림 4장(base64)
  [/^\/v1\/(ai\/(image|video)|ikhim\/sheet)$/, 20 * MB],
  [/^\/v1\/ikhim\/train$/, 64 * MB], // 학습 그림 10~20장
  [/^\/v1\/convert$/, 41 * MB], // 영상 형식 바꾸기 (core.js CONVERT.maxBytes 40MB)
  [/^\/v1\/pub(\/|$)/, 32 * MB], // 나도컷 게시 (영상 조각 30MB)
  [/^\/v1\/cloud(\/|$)/, 100 * MB], // Cloudflare 요청 한도
];
const DEFAULT = 1 * MB;
const limitOf = pathname => { for (const [re, n] of RULES) if (re.test(pathname)) return n; return DEFAULT; };

const tooBig = (headers = {}) => new Response(JSON.stringify({ error: 'too_big', message: '요청이 너무 큽니다.' }), { status: 413, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

// 한도를 넘으면 오류를 내며 끊기는 본문 흐름
function capStream(body, max) {
  let n = 0;
  return body.pipeThrough(new TransformStream({
    transform(chunk, ctl) { n += chunk.byteLength; if (n > max) ctl.error(Object.assign(new Error('too_big'), { code: 'too_big' })); else ctl.enqueue(chunk); },
  }));
}

// → { res: 413 응답 } 또는 { req: 그대로/흐름에 한도를 단 요청 }
function limitRequest(req, headers) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' || !req.body) return { req };
  const max = limitOf(new URL(req.url).pathname), len = req.headers.get('content-length');
  if (len !== null && len !== '') {
    const n = Number(len);
    if (!Number.isFinite(n) || n < 0 || n > max) return { res: tooBig(headers) };
    return { req }; // 길이를 밝힌 본문은 런타임이 그 길이까지만 받는다
  }
  return { req: new Request(req, { body: capStream(req.body, max), duplex: 'half' }) };
}

module.exports = { limitOf, limitRequest, tooBig, RULES, DEFAULT };
