// 웹훅 서명 확인 (Standard Webhooks 방식: 포트원 V2가 쓰는 형식).
// 머리: webhook-id, webhook-timestamp(초), webhook-signature("v1,<base64> v1,<base64>" — 키를 바꿀 때 여러 개)
// 서명 = base64(HMAC-SHA256(비밀키, `${id}.${timestamp}.${본문 그대로}`)). 비밀키는 "whsec_<base64>"
'use strict';
const crypto = require('crypto');

const keyOf = secret => Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64');
const head = (h, k) => typeof h.get === 'function' ? h.get(k) : h[k];

function sign(secret, id, ts, raw) {
  return 'v1,' + crypto.createHmac('sha256', keyOf(secret)).update(`${id}.${ts}.${raw}`).digest('base64');
}

// 맞으면 { id, body(JSON) }, 틀리면 던진다. tolerance: 시각 차이 허용(초) — 옛 웹훅을 다시 보내는 공격 막기
function verify(secret, raw, headers, { now = Date.now(), tolerance = 300 } = {}) {
  if (!secret) throw new Error('no_secret');
  const id = head(headers, 'webhook-id'), ts = head(headers, 'webhook-timestamp'), sig = head(headers, 'webhook-signature');
  if (!id || !ts || !sig) throw new Error('missing');
  if (!/^\d+$/.test(ts) || Math.abs(now / 1000 - +ts) > tolerance) throw new Error('stale');
  const want = Buffer.from(sign(secret, id, ts, raw).slice(3), 'base64');
  const hit = String(sig).split(' ').some(part => {
    const [v, b64] = part.split(',');
    if (v !== 'v1' || !b64) return false;
    const got = Buffer.from(b64, 'base64');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  });
  if (!hit) throw new Error('bad_sig');
  return { id, body: JSON.parse(raw) };
}

module.exports = { sign, verify };
