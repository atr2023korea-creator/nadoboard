// 결제 알림 (server/PAYMENT.md 7장 4번): 결제 완료·실패·해지·환불 등.
// 메일은 보내지 않는다 — 앱 알림만 (2026-12-03 대표님 결정). 알림 줄은 돈 기록(payLog, kind 'notice')에 남겨
// 나도보드·웹 결제 페이지·나도컷의 '최근 알림'에 보인다. render()는 그 알림의 제목·본문 틀이다. 보내는 이름: 나도컷.
// 한국어가 원본, 영어는 번역 (철칙 2). 개인 이름·카드 번호는 넣지 않는다.
'use strict';

const FROM = { ko: '나도컷', en: 'NadoCut' };
const PAY_URL = 'https://nadotool.com/pay.html', POINTS_URL = 'https://nadocut.com/points.html';
const NAMES = {
  ko: { basic: '기본', webtoon_w1: '웹툰 헤비 업로더 · 주 1편', webtoon_d1: '웹툰 헤비 업로더 · 하루 1편', webtoon_d5: '웹툰 헤비 업로더 · 하루 5편', webtoon_d10: '웹툰 헤비 업로더 · 하루 10편',
    video_w1: '영상 헤비 업로더 · 주 1편', video_d1: '영상 헤비 업로더 · 하루 1편', video_d5: '영상 헤비 업로더 · 하루 5편', video_d10: '영상 헤비 업로더 · 하루 10편', creator: '작가', studio: '스튜디오',
    pack: n => `추가 크레딧 ${n}개`, points: n => `포인트 ${n}P` },
  en: { basic: 'Basic', webtoon_w1: 'Webtoon heavy uploader · 1/week', webtoon_d1: 'Webtoon heavy uploader · 1/day', webtoon_d5: 'Webtoon heavy uploader · 5/day', webtoon_d10: 'Webtoon heavy uploader · 10/day',
    video_w1: 'Video heavy uploader · 1/week', video_d1: 'Video heavy uploader · 1/day', video_d5: 'Video heavy uploader · 5/day', video_d10: 'Video heavy uploader · 10/day', creator: 'Creator', studio: 'Studio',
    pack: n => `${n} extra credits`, points: n => `${n} points` },
};
function productName(code, lang = 'ko', extra = {}) {
  const L = NAMES[lang] || NAMES.ko, [k, v = ''] = String(code || '').split(':');
  if (k === 'plan') return L[v] || v;
  if (k === 'pack') return L.pack(extra.credits || v.replace(/\D/g, ''));
  if (k === 'points') return L.points(extra.points || v.replace(/\D/g, ''));
  return String(code || '');
}
const won = (n, lang) => lang === 'en' ? `KRW ${Number(n || 0).toLocaleString('en-US')}` : `${Number(n || 0).toLocaleString('ko-KR')}원`;
// 날짜는 한국 시각으로
const day = (ms, lang) => new Date(ms).toLocaleDateString(lang === 'en' ? 'en-US' : 'ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });

const WHY = {
  ko: { pay_failed: '자동결제가 네 번 실패해서', canceled: '해지하신 대로', not_for_sale: '이 요금제 판매가 끝나서', refund: '환불하셔서' },
  en: { pay_failed: 'automatic payment failed four times', canceled: 'you canceled it', not_for_sale: 'this plan is no longer sold', refund: 'you got a refund' },
};

// 알림 하나 → { from, subject, text }. n = { type, product, amount, receiptUrl, at, ... }
function render(n, lang = 'ko') {
  const en = lang === 'en', name = productName(n.product, lang, n), L = [];
  const receipt = n.receiptUrl && /^https:\/\//.test(n.receiptUrl) ? (en ? `Receipt: ${n.receiptUrl}` : `영수증: ${n.receiptUrl}`) : '';
  // 관리 주소: 요금제·크레딧은 웹 결제 페이지, 포인트는 나도컷 포인트 화면 (앱 안 결제 창 대신)
  const url = (n.type === 'points_paid' || /^points:/.test(n.product || '') ? POINTS_URL : PAY_URL) + (en ? '?lang=en' : '');
  const manage = en ? `Manage: ${url}` : `관리: ${url}`;
  let subject;
  switch (n.type) {
    case 'paid':
      subject = en ? `[NadoCut] Payment complete: ${name}` : `[나도컷] 결제 완료: ${name}`;
      L.push(en ? `We received ${won(n.amount, lang)} for ${name}.` : `${name} ${won(n.amount, lang)} 결제가 끝났어요.`);
      if (n.nextAt) L.push(en ? `Next automatic payment: ${day(n.nextAt, lang)}` : `다음 자동결제: ${day(n.nextAt, lang)}`);
      if (n.granted) L.push(en ? `Credits added: ${n.granted}` : `넣어 드린 크레딧: ${n.granted}개`);
      if (n.until) L.push(en ? `Use by: ${day(n.until, lang)}` : `쓸 수 있는 기한: ${day(n.until, lang)}까지`);
      L.push(en ? 'You can get a refund within 7 days (minus credits you used).' : '7일 안에는 환불할 수 있어요(쓴 크레딧 값은 빼고).');
      break;
    case 'points_paid':
      subject = en ? `[NadoCut] Points charged: ${name}` : `[나도컷] 포인트 충전 완료: ${name}`;
      L.push(en ? `${name} were added for ${won(n.amount, lang)}.` : `${won(n.amount, lang)}으로 ${name}를 충전했어요.`);
      L.push(en ? 'Unused points can be refunded within 7 days.' : '쓰지 않은 포인트는 7일 안에 환불할 수 있어요.');
      break;
    case 'card_changed':
      subject = en ? `[NadoCut] Payment card changed: ${name}` : `[나도컷] 결제 카드를 바꿨어요: ${name}`;
      L.push(en ? 'Automatic payments will use the new card from now on. The old card was removed.' : '이제부터 자동결제는 새 카드로 해요. 예전 카드 정보는 지웠어요.');
      L.push(en ? "If you didn't do this, contact customer support right away." : '직접 바꾸지 않으셨다면 바로 고객센터에 알려 주세요.');
      break;
    case 'price_up':
      subject = en ? `[NadoCut] Price change for ${name}` : `[나도컷] 요금이 바뀌어요: ${name}`;
      L.push(en ? `The monthly price of ${name} changes from ${won(n.from, lang)} to ${won(n.amount, lang)}.` : `${name} 월 요금이 ${won(n.from, lang)}에서 ${won(n.amount, lang)}(으)로 바뀌어요.`);
      L.push(en ? `If you agree, the new price applies from ${day(n.until, lang)} at the earliest. If you don't, you keep paying ${won(n.from, lang)}.` : `동의하시면 빨라도 ${day(n.until, lang)} 결제부터 새 값이에요. 동의하지 않으면 지금처럼 ${won(n.from, lang)}으로 이어져요.`);
      L.push(en ? 'You can agree or cancel any time on the payment page.' : '결제 화면에서 언제든 동의하거나 해지할 수 있어요.');
      break;
    case 'pay_failed':
      subject = en ? `[NadoCut] Automatic payment failed: ${name}` : `[나도컷] 자동결제가 되지 않았어요: ${name}`;
      L.push(en ? `We couldn't charge ${won(n.amount, lang)} for ${name} (attempt ${n.fails}).` : `${name} ${won(n.amount, lang)} 자동결제가 되지 않았어요(${n.fails}번째).`);
      L.push(en ? 'No money was taken. Please check your card limit or register another card.' : '돈은 빠지지 않았어요. 카드 한도·유효기간을 확인하거나 다른 카드로 바꿔 주세요.');
      if (n.retryAt) L.push(en ? `We'll try again on ${day(n.retryAt, lang)}.` : `${day(n.retryAt, lang)}에 다시 결제해 볼게요.`);
      if (n.graceUntil) L.push(en ? `You can keep using your current credits until ${day(n.graceUntil, lang)}.` : `${day(n.graceUntil, lang)}까지는 지금 크레딧을 계속 쓸 수 있어요.`);
      break;
    case 'canceled':
      subject = en ? `[NadoCut] Subscription canceled: ${name}` : `[나도컷] 해지 신청 완료: ${name}`;
      L.push(en ? `You can keep using it until ${day(n.until, lang)}. There will be no more payments.` : `${day(n.until, lang)}까지 그대로 쓰고, 더는 결제하지 않아요.`);
      L.push(en ? 'Changed your mind? You can undo it before then.' : '마음이 바뀌면 그 전에 [해지 취소]를 누르면 돼요.');
      break;
    case 'resumed':
      subject = en ? `[NadoCut] Cancellation undone: ${name}` : `[나도컷] 해지 취소: ${name}`;
      L.push(en ? 'Your subscription continues as before.' : '구독이 예전처럼 이어져요.');
      break;
    case 'sub_ended':
      subject = en ? `[NadoCut] Subscription ended: ${name}` : `[나도컷] 구독이 끝났어요: ${name}`;
      L.push(en ? `The subscription ended because ${(WHY.en[n.why] || n.why)}.` : `${(WHY.ko[n.why] || '')} 구독이 끝났어요.`.trim());
      if (n.why === 'pay_failed') L.push(en ? 'Your registered card was removed. Subscribe again any time.' : '등록된 카드 정보는 지웠어요. 언제든 다시 결제할 수 있어요.');
      break;
    case 'refunded':
      subject = en ? `[NadoCut] Refund complete: ${name}` : `[나도컷] 환불 완료: ${name}`;
      L.push(en ? `${won(n.amount, lang)} will be returned to your payment method.` : `${won(n.amount, lang)}을 결제한 수단으로 돌려드려요.`);
      L.push(en ? 'Card refunds can take 3–7 business days to show up.' : '카드는 카드사에 따라 영업일 3~7일 뒤에 보여요.');
      break;
    case 'pack_expired':
      subject = en ? '[NadoCut] Extra credits expired' : '[나도컷] 추가 크레딧 기한이 지났어요';
      L.push(en ? `${n.credits} unused extra credits passed their 1-year limit and were removed.` : `1년 기한이 지난 추가 크레딧 ${n.credits}개를 거뒀어요.`);
      break;
    default:
      subject = en ? '[NadoCut] Payment notice' : '[나도컷] 결제 알림';
  }
  if (receipt) L.push(receipt);
  L.push('', manage);
  return { from: FROM[lang] || FROM.ko, subject, text: L.join('\n') };
}

const TYPES = ['paid', 'points_paid', 'card_changed', 'price_up', 'pay_failed', 'canceled', 'resumed', 'sub_ended', 'refunded', 'pack_expired'];
module.exports = { render, productName, TYPES };
