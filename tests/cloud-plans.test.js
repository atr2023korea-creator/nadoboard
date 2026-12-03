// 어드민 [요금제]에서 바꾼 클라우드 용량(요금표 cloud 칸)이 실제 클라우드 한도에 바로 들어간다
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const { createCloud, CLOUD_PLANS } = require('../cloud/server');
const { createKvCloudStore, memBlobs } = require('../cloud/store-kv');
const { createVault } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const kv = memKv(), store = createKvStore(kv);
const cloud = createCloud({ store: createKvCloudStore(kv, memBlobs()), vault: createVault(crypto.randomBytes(32)), now: () => clock });
const app = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const f = (url, init = {}) => app(new Request(url, init));

(async () => {
  const c = C.createClient({ api: 'http://localhost', fetch: f });
  const { devCode } = await c.start('nadori@example.com');
  await c.verify('nadori@example.com', devCode, 'PC');
  store.upsertUser('nadori@example.com', { plan: 'webtoon_w1', periodEnd: clock + 7 * 86400000 });
  ok((await c.overview()).quota === CLOUD_PLANS.creator.quota, '기본: 웹툰 주1편 = 크리에이터 용량');
  store.setMeta('pr', { plans: { webtoon_w1: { cloud: 'studio' } }, at: clock, by: 'test' }); // 어드민이 저장한 모양 (server/price-book.js)
  ok((await c.overview()).quota === CLOUD_PLANS.studio.quota, '어드민이 스튜디오로 바꾸면 바로 스튜디오 용량');
  store.setMeta('pr', null);
  ok((await c.overview()).quota === CLOUD_PLANS.creator.quota, '되돌리면 다시 기본값');
  store.upsertUser('nadori@example.com', { periodEnd: clock - 1 });
  ok((await c.overview()).quota === CLOUD_PLANS.free.quota, '기간이 끝나면 무료 용량');
  ok(cloud.tierOf('없는요금제') === '없는요금제' && createCloud({ store: createKvCloudStore(memKv(), memBlobs()), vault: createVault(crypto.randomBytes(32)) }).tierOf('pass') === 'studio', '요금표를 안 넘기면 pricing.js 기본값');
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; });
