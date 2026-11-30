// 크레딧 표. ※ 숫자는 자리 표시용 임시값 — 실제 요금·한도는 '나도 사업 기획' 세션(biz/)이 정한다.
'use strict';

const PLANS = {
  free: { monthlyCredits: 0 },          // 무료: 서버 AI 없음 (자기 AI를 커넥터로)
  pro: { monthlyCredits: 1000 },        // 임시값
};

// 글: 1,000토큰당 크레딧 (입력·출력 따로). 올림해서 최소 1.
const TEXT = { inPer1k: 1, outPer1k: 5, defaultMaxTokens: 4000, maxMaxTokens: 16000 };

// 그림: 장당 정액 (공급자별)
const IMAGE = { mock: 10 };

const textCost = (inTok, outTok) => Math.max(1, Math.ceil(inTok / 1000 * TEXT.inPer1k + outTok / 1000 * TEXT.outPer1k));
// 예약: 입력은 대략(글자 수/2) 토큰, 출력은 최대치로 잡는다
const textHold = (inputChars, maxTokens) => textCost(Math.ceil(inputChars / 2), maxTokens);
const imageCost = provider => IMAGE[provider];

module.exports = { PLANS, TEXT, IMAGE, textCost, textHold, imageCost };
