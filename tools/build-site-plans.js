// 홈페이지 요금 쪽이 읽는 값(site/data/plans.js)을 서버 요금 원본(server/pricing.js)에서 만든다.
// 요금·크레딧을 바꾸면 server/pricing.js만 고치고 이걸 다시 돌린다 (npm run build에 들어 있음). 시험이 둘이 같은지 본다.
'use strict';
const fs = require('fs'), path = require('path');
const { PLANS, PACKS, EPISODE, IMAGE_TIERS } = require('../server/pricing');
const CLOUD_GB = { free: 1, basic: 20, creator: 100, studio: 500 }; // cloud/server.js CLOUD_PLANS의 quota

function sitePlans() {
  const heavy = Object.entries(PLANS).filter(([, p]) => p.period && p.sale !== false)
    .map(([id, p]) => ({ id, kind: p.kind, period: p.period, episodes: p.episodes, allowance: p.allowance, krw: p.krw, cloudGB: CLOUD_GB[p.cloud] }));
  return {
    episode: EPISODE, image: IMAGE_TIERS.standard,
    basic: { credits: PLANS.basic.monthlyCredits, krw: PLANS.basic.krw, cloudGB: CLOUD_GB.basic },
    packs: Object.values(PACKS).map(p => ({ credits: p.credits, krw: p.krw })),
    heavy,
  };
}

function text() {
  return `/* 자동으로 만든 파일: node tools/build-site-plans.js (원본 server/pricing.js). 손으로 고치지 않는다.\n   요금 쪽(pricing.html)의 기본·추가 크레딧 숫자와 헤비 업로더 표가 이 값으로 그려진다. */\nwindow.NADO_PLANS = ${JSON.stringify(sitePlans(), null, 1)};\n`;
}

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, '..', 'site', 'data', 'plans.js'), text());
  console.log('site/data/plans.js 만듦');
}
module.exports = { sitePlans, text };
