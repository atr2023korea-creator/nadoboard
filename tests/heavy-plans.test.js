// 헤비 업로더 요금제: 1편 크레딧, 하루·주 한도, 남은 몫 안 넘김, 원가율, 판매 목록, 클라우드 용량
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const pricing = require('../server/pricing');
const { CLOUD_PLANS } = require('../cloud/server');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const { PLANS, EPISODE } = pricing, DAY = 86400000, KST = 9 * 3600000;
const USD = 1400, IMG = 49, SEC = 112; // 원가 기준 (원): $1, Seedream 장당, MAGI-2 초당

/* 1. 표 */
ok(EPISODE.webtoon === 780 && EPISODE.video === 600, '1편 = 웹툰 780 크레딧(70컷 × 1.5 = 그림 105장+글), 영상 600 크레딧(30초 × 장면 1.5배 = 45초 + 장면 그림·글)');
const krw = { webtoon_w1: 69000, webtoon_d1: 330000, webtoon_d5: 1390000, webtoon_d10: 2590000, video_w1: 49000, video_d1: 290000, video_d5: 1350000, video_d10: 2490000 };
ok(Object.entries(krw).every(([k, v]) => PLANS[k] && PLANS[k].krw === v), '가격 (부가세 포함 월): 사용자 확정값');
ok(Object.keys(krw).every(k => PLANS[k].allowance === EPISODE[PLANS[k].kind] * PLANS[k].episodes), '한도 = 편수 × 1편 크레딧');
const onSale = Object.keys(PLANS).filter(k => PLANS[k].sale !== false);
ok(onSale.join() === 'free,basic,webtoon_w1,webtoon_d1,webtoon_d5,webtoon_d10,video_w1,video_d1,video_d5,video_d10', '판매: 무료·기본 + 헤비 업로더 8개 (작가·스튜디오는 판매 중지)');
ok(PLANS.video_d1.video && !PLANS.webtoon_d10.video, '영상은 영상 요금제에서만');
// 원가율: 한 달(30일, 주 요금제는 30/7주) 한도를 모두 쓴다고 해도 부가세 뺀 매출보다 원가가 적다
for (const k of Object.keys(krw)) {
  const p = PLANS[k], n = p.period === 'week' ? 30 / 7 : 30, eps = p.episodes * n;
  const cost = p.kind === 'webtoon' ? eps * 105 * IMG : eps * 45 * SEC;
  const rate = cost / (p.krw / 1.1);
  ok(rate < 0.85, `${k}: 다 써도 원가율 ${Math.round(rate * 100)}% (부가세 뺀 매출 대비)`);
}
ok(Object.values(PLANS).every(p => !p.cloud || CLOUD_PLANS[p.cloud]), '헤비 업로더·이용권의 클라우드 용량 등급이 있음');

/* 2. 하루 한도 */
(async () => {
  // 한국 시각 2027-01-15 10:00
  let clock = Date.UTC(2027, 0, 15, 1, 0);
  const store = createStore();
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true });
  const call = async (method, p, { body, token } = {}) => {
    const r = await h(new Request('http://x' + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const s = await call('POST', '/v1/auth/start', { body: { email: 'heavy@example.com' } });
  const tok = (await call('POST', '/v1/auth/verify', { body: { email: 'heavy@example.com', code: s.j.devCode } })).j.token;
  let r = await call('POST', '/v1/dev/subscribe', { token: tok, body: { plan: 'webtoon_d5' } });
  ok(r.j.plan === 'webtoon_d5' && r.j.credits === 50 + 3900 && r.j.limit.cap === 3900 && r.j.limit.period === 'day', '하루 5편 가입 → 오늘 3900 크레딧 (체험 50 별도)');
  const midnight = Math.floor((clock + KST) / DAY + 1) * DAY - KST;
  ok(r.j.limit.next === midnight, '다음 채움 = 한국 시각 자정');
  store.addLedger({ at: clock, email: 'heavy@example.com', kind: 'use', amount: -3650, task: 't' }); // 오늘 3650 씀
  clock = midnight - 60000;
  ok((await call('GET', '/v1/me', { token: tok })).j.credits === 300, '자정 전: 남은 300');
  clock = midnight + 60000;
  r = await call('GET', '/v1/me', { token: tok });
  ok(r.j.credits === 50 + 3900, '자정 지나면 3900으로 다시 (남은 250은 넘기지 않음, 체험 50은 그대로)');
  ok((await call('GET', '/v1/me', { token: tok })).j.credits === r.j.credits, '같은 날 다시 물어도 한 번만 채움');
  // 하루 안 쓰고 지나도 쌓이지 않음
  clock += DAY;
  ok((await call('GET', '/v1/me', { token: tok })).j.credits === r.j.credits, '안 쓴 날이 지나도 쌓이지 않음');
  // 추가 크레딧은 거두지 않음
  store.addLedger({ at: clock, email: 'heavy@example.com', kind: 'pack', amount: 500, task: 'pack500' });
  clock += DAY;
  ok((await call('GET', '/v1/me', { token: tok })).j.credits === r.j.credits + 500, '기간 중에 산 추가 크레딧은 다음 날에도 남음');

  r = await call('POST', '/v1/ai/video', { token: tok, body: { prompt: 'a cat walking', seconds: 5, requestId: 'heavy-vid-1' } });
  ok(r.j.error === 'no_model', '웹툰 요금제로는 영상 못 만듦');
  /* 3. 주 한도 */
  const s2 = await call('POST', '/v1/auth/start', { body: { email: 'weekly@example.com' } });
  const t2 = (await call('POST', '/v1/auth/verify', { body: { email: 'weekly@example.com', code: s2.j.devCode } })).j.token;
  r = await call('POST', '/v1/dev/subscribe', { token: t2, body: { plan: 'webtoon_w1' } });
  ok(r.j.credits === 50 + 780 && r.j.limit.period === 'week' && r.j.limit.next === clock + 7 * DAY, '주 1편 가입 → 이번 주 780, 다음 채움은 7일 뒤');
  store.addLedger({ at: clock, email: 'weekly@example.com', kind: 'use', amount: -730, task: 't' });
  clock += 3 * DAY;
  ok((await call('GET', '/v1/me', { token: t2 })).j.credits === 100, '주 중간에는 다시 채우지 않음');
  clock += 4 * DAY + 1000;
  ok((await call('GET', '/v1/me', { token: t2 })).j.credits === 780 + 50, '7일 지나면 780으로 다시 (남은 50 한도는 넘기지 않음)');

  /* 4. 구독이 끝나면 채우지 않음 · 영상 권한 */
  clock += 30 * DAY;
  const s3 = await call('POST', '/v1/auth/start', { body: { email: 'weekly@example.com' } });
  const t3 = (await call('POST', '/v1/auth/verify', { body: { email: 'weekly@example.com', code: s3.j.devCode } })).j.token;
  const before = (await call('GET', '/v1/me', { token: t3 })).j.credits;
  clock += 8 * DAY;
  ok((await call('GET', '/v1/me', { token: t3 })).j.credits === before, '구독 기간이 끝나면 더 채우지 않음');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
// /v1/pricing에 1편 크레딧(episode)이 들어감 (나도보드 요금제 보기)
(async () => {
  const h = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true });
  const j = await (await h(new Request('http://x/v1/pricing'))).json();
  ok(j.episode && j.episode.webtoon === 780 && j.episode.video === 600, '/v1/pricing에 1편 크레딧 episode');
})();

// 클라우드 용량 구간 (2026-12-01 확정): 주 1편 = 크리에이터 100GB, 하루 1편 이상 = 스튜디오 500GB
{
  const { CLOUD_PLANS: CP } = require('../cloud/server');
  const P2 = require('../server/pricing').PLANS, GB = 1024 ** 3;
  ok(CP.free.quota === GB && CP.basic.quota === 20 * GB && CP.creator.quota === 100 * GB && CP.studio.quota === 500 * GB && CP.free.keep === 10 && CP.free.keepDays === 7 && CP.studio.keep === 100 && CP.studio.keepDays === 90, '클라우드 구간: 무료 1GB·기본 20GB·크리에이터 100GB·스튜디오 500GB');
  ok(['webtoon_w1', 'video_w1'].every(k => P2[k].cloud === 'creator') && ['webtoon_d1', 'webtoon_d5', 'webtoon_d10', 'video_d1', 'video_d5', 'video_d10'].every(k => P2[k].cloud === 'studio'), '헤비: 주 1편 크리에이터, 하루 1편 이상 스튜디오');
}
