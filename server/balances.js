// 외부 AI 업체 잔액 읽기 (관리자 화면 잔액 게이지, funds.js의 balances 자리). 키 값은 여기서만 쓰고 돌려주지 않는다.
// - fal: GET https://api.fal.ai/v1/account/billing?expand=credits → credits.current_balance (달러). 키 권한 billing:usage:read 필요
//   (BILLING·READONLY·FULL 키). 그림용 FAL_KEY에 권한이 없으면 비밀값 FAL_BILLING_KEY를 따로 둔다.
// - WaveSpeed: providers/wavespeed.js의 balance()
// - Anthropic: 공개 잔액 API가 없다 → 관리자가 적은 값 − 우리 서버가 쓴 원가로 추정 (funds.js)
'use strict';

function falBalance({ apiKey, fetch = globalThis.fetch }) {
  return async () => {
    const r = await fetch('https://api.fal.ai/v1/account/billing?expand=credits', { headers: { authorization: 'Key ' + apiKey } });
    if (!r.ok) return null; // 권한 없음(403) 등 → 추정값으로 돌아간다
    const j = await r.json().catch(() => null);
    const v = +(j && j.credits && j.credits.current_balance);
    return Number.isFinite(v) ? v : null;
  };
}

module.exports = { falBalance };
