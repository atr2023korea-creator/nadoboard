// 크레딧 표. 원본: biz/크레딧-표.md ('나도 사업 기획' 세션, 2026-11-30 초안 — 사용자 확정 전 값).
// 기준: 크레딧 1개 = 원가 약 $0.01. 요청마다 소수까지 더한 뒤 올림 (최소 1).
'use strict';

// 헤비 업로더 1편 크레딧 (사용자 확정 2026-12-01, biz/요금제.md)
// 웹툰 1편 = 70컷(네이버웹툰 작가 실태조사 한 화 평균 68.3컷, 사용자 정정 2026-12-01) × 컷당 평균 1.5장 = 105장 × 표준 그림 7 + 대본·프롬프트 글 45 = 780
// 영상 1편 = 인스타 숏폼 30초 × 장면 1.5배 = 45초 × MAGI-2 12 + 장면 첫 그림·글 60 = 600 (사용자 정정 2026-12-01 "영상 한 편은 30초")
const EPISODE = { webtoon: 105 * 7 + 45, video: 45 * 12 + 60 };

// 요금제 (krw = 부가세 포함 월 원화). sale: false = 새로 팔지 않음 (이미 가입한 사람·이용권·시험용)
// 헤비 업로더는 한도가 하루(day, 한국 시각 자정 기준) 또는 주(week, 가입한 때 기준) 단위:
// 기간마다 allowance까지 채우고, 남은 몫은 다음 기간으로 넘기지 않는다 (core.js allowance)
// cloud: 나도 클라우드 용량 등급 (cloud/server.js CLOUD_PLANS)
const PLANS = {
  free: { monthlyCredits: 0, trialCredits: 50, rolloverMonths: 0, models: ['sonnet', 'haiku'], krw: 0 },
  basic: { monthlyCredits: 250, rolloverMonths: 0, models: ['sonnet', 'haiku'], krw: 9900 },
  // 웹툰 헤비 업로더 (주 1편이 예전 '작가'를 대신함)
  webtoon_w1: { period: 'week', allowance: EPISODE.webtoon, episodes: 1, kind: 'webtoon', models: ['sonnet', 'haiku'], krw: 69000, cloud: 'creator' },
  webtoon_d1: { period: 'day', allowance: EPISODE.webtoon, episodes: 1, kind: 'webtoon', models: ['sonnet', 'haiku'], krw: 330000, cloud: 'studio' },
  webtoon_d5: { period: 'day', allowance: EPISODE.webtoon * 5, episodes: 5, kind: 'webtoon', models: ['sonnet', 'haiku', 'opus'], krw: 1390000, cloud: 'studio' },
  webtoon_d10: { period: 'day', allowance: EPISODE.webtoon * 10, episodes: 10, kind: 'webtoon', models: ['sonnet', 'haiku', 'opus'], krw: 2590000, cloud: 'studio' },
  // 영상 헤비 업로더 (예전 '스튜디오'를 대신함)
  video_w1: { period: 'week', allowance: EPISODE.video, episodes: 1, kind: 'video', models: ['sonnet', 'haiku'], video: true, krw: 49000, cloud: 'creator' },
  video_d1: { period: 'day', allowance: EPISODE.video, episodes: 1, kind: 'video', models: ['sonnet', 'haiku'], video: true, krw: 290000, cloud: 'studio' },
  video_d5: { period: 'day', allowance: EPISODE.video * 5, episodes: 5, kind: 'video', models: ['sonnet', 'haiku', 'opus'], video: true, krw: 1350000, cloud: 'studio' },
  video_d10: { period: 'day', allowance: EPISODE.video * 10, episodes: 10, kind: 'video', models: ['sonnet', 'haiku', 'opus'], video: true, krw: 2490000, cloud: 'studio' },
  // 이용권 전용 (팔지 않음). 크레딧은 이용권이 준다 (passes.js)
  pass: { monthlyCredits: 0, models: ['sonnet', 'haiku', 'opus'], video: true, krw: 0, sale: false, cloud: 'studio' },
  // 판매 중지 (2026-12-01 헤비 업로더로 바꿈, 사용자 결정 "기본만 남기기"). 이미 가입한 사람·시험용
  creator: { monthlyCredits: 800, rolloverMonths: 1, models: ['sonnet', 'haiku'], video: true, krw: 29900, sale: false },
  studio: { monthlyCredits: 2700, rolloverMonths: 2, models: ['sonnet', 'haiku', 'opus'], video: true, krw: 99000, sale: false },
};

// 이용권 (관리자가 코드 발행, passes.js). 평생권 = 회사 작가(끝나는 날 없음, 30일마다 월 크레딧까지 다시 채움),
// 기간권 = 작가 지망생(받은 날부터 days일, 크레딧 묶음). 발행할 때 바꿀 수 있다. redeemDays: 코드를 넣어야 하는 기한 (사용자 결정 2026-12-01)
// owner = 대표 본인 무제한권 (하나만, 사용자 결정 2026-12-01 "내꺼는 크레딧 무제한"): 잔액이 floor 아래면 다시 채움, 하루 alertCredits(원가 약 5만 원) 넘게 쓰면 관리자 알림
const PASSES = { lifetime: { plan: 'pass', monthlyCredits: 2700 }, days: { plan: 'pass', days: 3, credits: 300 }, owner: { plan: 'pass', credits: 0, floor: 10000, alertCredits: 3600, krwPerCredit: 14 }, free: { plan: 'pass', days: 30, daily: 0 }, redeemDays: 30 };
// free = 자유이용권 (행사·베타테스터): 크레딧 무제한, days 0 = 끝 없음, daily = 하루 크레딧 한도(0 = 한도 없음, 하루 쓴 원가가 owner.alertCredits를 넘으면 관리자 알림)

// 추가 크레딧 (basic 이상, 유효 1년 = PAY.packDays). 차감 순서: 요금제·체험·이용권 크레딧 먼저 → 추가 구매분(기한이 빠른 묶음부터).
// 묶음마다 기한이 따로라 기한이 지나면 그 묶음에서 안 쓴 것만 거둔다 (server/credit-lots.js)
const PACKS = { pack100: { credits: 100, krw: 3900 }, pack500: { credits: 500, krw: 17900 } };

// 결제 (server/payment.js, server/PAYMENT.md). periodDays: 구독 한 기간, refundDays: 청약철회(전자상거래법 7일),
// retryDays: 자동결제 실패 뒤 다시 시도(1·2·3일 뒤), graceDays: 첫 실패부터 계속 쓸 수 있는 날, minKrw: 대행사 최소 결제 금액
// passSale: 기간 이용권을 결제로 팔지 (대표 결정 전 null = 코드 발행만. 예: { days: 3, credits: 300, krw: 9900 })
// packDays: 추가 크레딧 묶음 기한(1년, 대표님 확정 2026-12-01). sdk: 화면이 쓰는 포트원 브라우저 SDK 버전 (고정, 나도보드·나도컷 같은 값)
const PAY = { periodDays: 30, refundDays: 7, retryDays: [1, 2, 3], graceDays: 3, minKrw: 100, passSale: null, packDays: 365, sdk: '@portone/browser-sdk@0.2.1' };

// 독자 포인트·작가 정산 (server/points.js, PAYMENT.md 9장. 대표님 확정 2026-12-01).
// 1P = 100원(부가세 포함). 지갑: general(국내 PG·PayPal·보너스) / adult(해외 성인 전용 — 성인 전문 결제사로만 충전, 19세관 전용).
// adultKr: 국내 본인인증(만 19세) 계정이면 그 출처 포인트로 19세를 열 수 있음. PayPal은 성인 디지털 콘텐츠 금지라 false
// share: 작가 몫 = 순매출 × 비율. 19세는 무조건 5:5(예외 없음), 일반은 70%·신규 1년 80%
// 순매출 = 낸 돈 − 부가세(1/11) − 결제 수수료 − 환전 수수료 (보너스 포인트는 0). 차지백은 그 묶음으로 낸 작가 몫을 되돌림
const POINTS = {
  krwPerPoint: 100, vatRate: 1 / 11, paidDays: 365 /* 유료 포인트 이용·환불 기간 = 결제일부터 1년 (토스페이먼츠 계약 조건 2026-12-04, 예전 5년) */, bonusDays: 90, refundDays: 7,
  share: { general: 0.7, generalNew: 0.8, adult: 0.5 },
  // 국내 독자 충전 묶음 (포트원 + 토스페이먼츠 → 출처 kr_pg). 1P = 100원 그대로, 덤 없음 — 대표님 확정 전 값(덤·묶음은 나중에 여기만 고침)
  packs: { p10: { points: 10, krw: 1000 }, p30: { points: 30, krw: 3000 }, p50: { points: 50, krw: 5000 }, p100: { points: 100, krw: 10000 } },
  sources: {
    // feeRate: 결제사 정산 자료가 오기 전 수수료 어림값 (카드 약 3.4%). 실제 값으로 맞추는 일은 PAYMENT.md 7장 남은 일
    kr_pg: { wallet: 'general', adultKr: true, feeRate: 0.034 },   // 포트원 + 토스페이먼츠 (국내)
    paypal: { wallet: 'general', adultKr: false }, // 해외 일반
    bonus: { wallet: 'general', adultKr: true },   // 이벤트·보상 (순매출 0)
    adult: { wallet: 'adult', adultKr: false },    // 해외 성인 전문 결제사 (Verotel·CCBill 등, 계약 전)
  },
};

// 글: 1천 토큰당 크레딧 (입력 / 캐시 읽기 / 출력). 원가보다 높게 두고 남는 돈으로 서버비·인건비를 낸다 (사용자 결정, biz 4c03db5).
// 기본 모델 Sonnet. long: 요청(입력 + 캐시 읽기)이 over 토큰을 넘으면 쓰는 단가 (Haiku 5.5)
const TEXT_MODELS = {
  sonnet: { id: 'claude-sonnet-5-5', in: 0.3, cacheRead: 0.03, out: 1.5 },
  haiku: { id: 'claude-haiku-5-5', in: 0.1, cacheRead: 0.01, out: 0.5, long: { over: 100000, in: 0.5, cacheRead: 0.05, out: 2.5 } },
  opus: { id: 'claude-opus-5-5', in: 0.5, cacheRead: 0.05, out: 2.5 },
};
// thinkRoom: 생각(thinking) 몫으로 출력 한도에 더 얹는 토큰. Sonnet·Opus·Haiku 5.5는 기본으로 먼저 생각하고, 생각도 max_tokens 안에서 쓴다 →
// 얹지 않으면 생각이 한도를 다 써서 글 없이 끝난다(빈 답, 2026-12-04 대표님 '목차가 비어 있음'). 예약에도 함께 넣는다
const TEXT = { defaultModel: 'sonnet', defaultMaxTokens: 4000, maxMaxTokens: 16000, thinkRoom: 4000 };

// 그림: 장당 정액 (등급별). 공급사 (사용자 결정 2026-11-30, biz e3d57f6 — biz/그림시험/결과.md):
// preview·standard = ByteDance Seedream 5 Lite (웹툰 느낌·지시 따르기, fal 장당 $0.035)
// high = Google Nano Banana 2 (인물 일관성·속도, fal 장당 $0.08)
const IMAGE_TIERS = { preview: 5, standard: 7, high: 14 };
// 컷 그림 크기(size)를 고르면: Seedream은 크기와 상관없이 $0.035라 같음. Nano Banana 2(high)는 2K로 만들어야 해서 $0.08 → $0.12 → 14 × 1.5 = 21
// (2026-12-03 서버 관리 세션 제안, biz/크레딧-표.md 확정 전 — 바뀌면 이 숫자만)
const IMAGE_SIZED = { preview: 5, standard: 7, high: 21 };
// 컷 그림 크기 허용 범위: 폭 256~2048, 세로/가로 비율 1/4.25 ~ 4.25 (휴대폰 화면 2배 800x3400까지)
const IMAGE_SIZE = { minSide: 256, maxSide: 4096, maxWidth: 2048, maxRatio: 4.25 };
const IMAGE_PROVIDERS = { preview: 'seedream-5-lite', standard: 'seedream-5-lite', high: 'nano-banana-2' };
// 영상: 초당 (creator 이상). fast = MAGI-2 (Sand AI, 공급사 WaveSpeedAI, 1080p 소리 포함 초당 $0.08 실측 — biz 656a62c)
const VIDEO_TIERS = { fast: 12 };
// 공급사는 4~30초. 크레딧 보호로 우선 10초까지, refs(인물 기준 그림)는 최대 10장
const VIDEO = { minSeconds: 4, maxSeconds: 10, maxRefs: 10 };
// 보류: 요청이 오면 '아직 준비 중'. 고급 영상(Veo 3.1)은 MAGI-2와 비슷한데 비싸서 보류, 다음에 고급 영상 요금제를 다시 짠다 (사용자 결정 2026-11-30)
const VIDEO_ON_HOLD = ['high'];

// 나도 익힘 (캐릭터·화풍 학습). 요금제 지급분에 포함하지 않고 쓸 때마다 차감 (사용자 확정 2026-11-30, ikhim 2f77ab7)
// 시트 = Seedream 5 Lite edit 12장 / 익히기 = FLUX Klein LoRA 학습(fal 약 $4.30, 약 6분, 실패하면 전액 환불) / 익힌 컷 = Klein LoRA 그림
// firstTrainDiscount: 가입 후 첫 익히기 1번 할인 (할인 폭 미정 → 0)
const IKHIM = {
  sheet: 60, sheetImages: 12, train: 450, firstTrainDiscount: 0, cut: 5,
  trainImages: { min: 10, max: 20 }, maxLoras: 2, kinds: ['character', 'style'],
  sheetProvider: 'seedream-5-lite', trainProvider: 'flux-klein', cutProvider: 'flux-klein-lora',
};

const up = x => Math.max(1, Math.ceil(x - 1e-9));
// usage: { inputTokens(캐시 읽기 제외), cacheReadTokens, outputTokens }
function textCost(model, { inputTokens = 0, cacheReadTokens = 0, outputTokens = 0 }) {
  let m = TEXT_MODELS[model];
  if (m.long && inputTokens + cacheReadTokens > m.long.over) m = m.long;
  return up((inputTokens * m.in + cacheReadTokens * m.cacheRead + outputTokens * m.out) / 1000);
}
// 예약: 실제 값보다 모자라지 않게 넉넉히 잡는다 (확정 때 남는 만큼 돌려줌, 예약보다 더 빼지는 않으므로 모자라면 손해 — 보안 점검 12-04).
// 입력: 한글은 한 글자가 1토큰 안팎이라 글자 수 × 1.5 토큰, 그림은 장당 IMAGE_TOKENS. 캐시 없이, 출력은 최대치, 비싼 구간(long)이 있으면 그 단가
const HOLD_PER_CHAR = 1.5, IMAGE_TOKENS = 1600;
function textHold(model, inputChars, maxTokens, images = 0) {
  const m = TEXT_MODELS[model], r = m.long || m, inputTokens = Math.ceil(inputChars * HOLD_PER_CHAR) + images * IMAGE_TOKENS;
  return up((inputTokens * r.in + maxTokens * r.out) / 1000);
}
// 공급사 원가(달러, 잔액 감시용 추정). 그림 장당, 영상 초당, 글 100만 토큰당 (입력/캐시 읽기/출력)
const PROVIDER_USD = { 'seedream-5-lite': 0.035, 'nano-banana-2': 0.08, 'nano-banana-2@2K': 0.12, 'magi-2': 0.08, text: { sonnet: [3, 0.3, 15], haiku: [1, 0.1, 5], opus: [5, 0.5, 25] } };
function textUsd(model, { inputTokens = 0, cacheReadTokens = 0, outputTokens = 0 } = {}) {
  const p = PROVIDER_USD.text[model] || PROVIDER_USD.text.sonnet;
  return (inputTokens * p[0] + cacheReadTokens * p[1] + outputTokens * p[2]) / 1e6;
}
const imageCost = (tier, sized = false) => (sized ? IMAGE_SIZED : IMAGE_TIERS)[tier];
const videoCost = (tier, seconds) => VIDEO_TIERS[tier] * seconds;

module.exports = { PLANS, EPISODE, PASSES, PACKS, PAY, POINTS, TEXT, TEXT_MODELS, IMAGE_TIERS, IMAGE_SIZED, IMAGE_SIZE, IMAGE_PROVIDERS, VIDEO_TIERS, VIDEO, VIDEO_ON_HOLD, IKHIM, textCost, textHold, imageCost, videoCost, PROVIDER_USD, textUsd };
