// 크레딧 표. 원본: biz/크레딧-표.md ('나도 사업 기획' 세션, 2026-11-30 초안 — 사용자 확정 전 값).
// 기준: 크레딧 1개 = 원가 약 $0.01. 요청마다 소수까지 더한 뒤 올림 (최소 1).
'use strict';

const PLANS = {
  free: { monthlyCredits: 0, trialCredits: 50, rolloverMonths: 0, models: ['sonnet', 'haiku'] },
  basic: { monthlyCredits: 250, rolloverMonths: 0, models: ['sonnet', 'haiku'] },
  creator: { monthlyCredits: 800, rolloverMonths: 1, models: ['sonnet', 'haiku'] },
  studio: { monthlyCredits: 2700, rolloverMonths: 2, models: ['sonnet', 'haiku', 'opus'] },
};

// 추가 크레딧 (basic 이상, 유효 1년). 차감 순서: 이월분 → 이번 달 지급분 → 추가 구매분
const PACKS = { pack100: { credits: 100, krw: 3900 }, pack500: { credits: 500, krw: 17900 } };

// 글: 1천 토큰당 크레딧 (입력 / 캐시 읽기 / 출력). 원가보다 높게 두고 남는 돈으로 서버비·인건비를 낸다 (사용자 결정, biz 4c03db5).
// 기본 모델 Sonnet. long: 요청(입력 + 캐시 읽기)이 over 토큰을 넘으면 쓰는 단가 (Haiku 5.5)
const TEXT_MODELS = {
  sonnet: { id: 'claude-sonnet-5-5', in: 0.3, cacheRead: 0.03, out: 1.5 },
  haiku: { id: 'claude-haiku-5-5', in: 0.1, cacheRead: 0.01, out: 0.5, long: { over: 100000, in: 0.5, cacheRead: 0.05, out: 2.5 } },
  opus: { id: 'claude-opus-5-5', in: 0.5, cacheRead: 0.05, out: 2.5 },
};
const TEXT = { defaultModel: 'sonnet', defaultMaxTokens: 4000, maxMaxTokens: 16000 };

// 그림: 장당 정액 (등급별). 첫 공급자: Google Nano Banana 2
const IMAGE_TIERS = { preview: 5, standard: 7, high: 14 };
// 영상: 초당 (다음 단계, creator 이상 / high는 studio만). 첫 공급사: fast = MAGI-2(Sand AI, 720p, 공개 가중치라 나중에 자체 GPU 가능), high = Veo 3.1
const VIDEO_TIERS = { fast: 12, high: 40 };

const up = x => Math.max(1, Math.ceil(x - 1e-9));
// usage: { inputTokens(캐시 읽기 제외), cacheReadTokens, outputTokens }
function textCost(model, { inputTokens = 0, cacheReadTokens = 0, outputTokens = 0 }) {
  let m = TEXT_MODELS[model];
  if (m.long && inputTokens + cacheReadTokens > m.long.over) m = m.long;
  return up((inputTokens * m.in + cacheReadTokens * m.cacheRead + outputTokens * m.out) / 1000);
}
// 예약: 입력은 대략 (글자 수 / 2) 토큰, 캐시 없이, 출력은 최대치로 잡는다.
// 입력 추정이 빗나가도 모자라지 않게 비싼 구간(long)이 있으면 그 단가로 잡는다 (남는 예약은 확정 때 돌려줌)
function textHold(model, inputChars, maxTokens) {
  const m = TEXT_MODELS[model], r = m.long || m, inputTokens = Math.ceil(inputChars / 2);
  return up((inputTokens * r.in + maxTokens * r.out) / 1000);
}
const imageCost = tier => IMAGE_TIERS[tier];

module.exports = { PLANS, PACKS, TEXT, TEXT_MODELS, IMAGE_TIERS, VIDEO_TIERS, textCost, textHold, imageCost };
