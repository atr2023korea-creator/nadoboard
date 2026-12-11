/* 런칭 할인 (대표님 결정 2026-12-07): 2026-12-08 00:00 ~ 2026-12-25 23:59:59(KST)에 가입한 사람 (종료 시각은 12-09 대표님 명령으로 2026-12-26 00:00 KST = 2026-12-25T15:00:00Z부터 정가), 첫 3개월 구독료 15% 할인.
   추가 크레딧·3일권은 할인하지 않는다. 처음이자 마지막 할인. 시작 전과 끝난 뒤에는 화면에 보이지 않는다.
   이름·값·계산은 서버 server/pricing.js의 LAUNCH와 같다 (tests/launch-site.test.js가 비교). 서버가 /v1/pricing에 launch를 주면 그 값을 쓴다.
   실제 결제 금액은 서버가 정한다. 로그인한 결제 쪽은 서버가 준 /v1/pay/status의 launch(true/false)를 따른다. */
window.NADO_LAUNCH = { from: Date.parse('2026-12-08T00:00:00+09:00'), to: Date.parse('2026-12-25T15:00:00Z'), percent: 15, months: 3 };
// 지금 보일지 (from ≤ 지금 < to)
window.nadoLaunchOn = (L, now = Date.now()) => !!L && now >= L.from && now < L.to;
// 할인가: 서버와 같이 10원 아래를 버린다 (9,900원 → 8,410원)
window.nadoLaunchKrw = (krw, L) => Math.floor(krw * (100 - L.percent) / 1000) * 10;
// 기간 표시용 날짜 (KST 기준, 끝은 그 전날까지)
window.nadoLaunchDays = (L, lang) => {
  const f = ms => new Date(ms).toLocaleDateString(lang === 'en' ? 'en-US' : 'ko-KR', { timeZone: 'Asia/Seoul', month: lang === 'en' ? 'short' : 'long', day: 'numeric' });
  return { lnStart: f(L.from), lnEnd: f(L.to - 1), pct: L.percent, months: L.months };
};
