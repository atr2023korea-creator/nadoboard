// 지난 판이 솎여도 가짜 충돌이 나지 않는다 (2026-12-03 대표님: 태블릿 소설 화면에서 "충돌" 알림이 계속 뜸)
// 태블릿 자동 저장이 3초마다 판을 만들어 무료 10판이 금방 찬다 → 다른 기기의 기준 판이 사라짐
// → 예전에는 서버가 "모르는 기준"이라며 그 기기가 올린 것을 모두 충돌로 남겼다. 이제 기기가 파일마다 지난 해시(b)를 보낸다
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const { createCloud, CLOUD_PLANS } = require('../cloud/server');
const { createKvCloudStore, memBlobs } = require('../cloud/store-kv');
const { createVault, sha256 } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const err = async p => { try { await p; return null; } catch (e) { return e; } };

let clock = 1_800_000_000_000;
const kv = memKv();
const cloud = createCloud({ store: createKvCloudStore(kv, memBlobs()), vault: createVault(crypto.randomBytes(32)), now: () => clock });
const app = createApp({ store: createKvStore(kv), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const f = (url, init = {}) => app(new Request(url, init));
const enc = s => new TextEncoder().encode(s);

(async () => {
  const login = async device => {
    const c = C.createClient({ api: 'http://localhost', fetch: f });
    const { devCode } = await c.start('nadori@example.com');
    await c.verify('nadori@example.com', devCode, device);
    clock += 61000;
    return c;
  };
  const tab = await login('태블릿'), pc = await login('PC');
  const { id } = await tab.createWork('나도리', 'all');
  const T = C.createMemoryFolder({ '나도리_1화.ndc': '# 1화', '나도리_1화_소설.ndc': '나도리가 걷는다', '_마스터.ndc': '# 나도리' });
  await C.syncWork(tab, id, T);
  const P = C.createMemoryFolder();
  await C.syncWork(pc, id, P);
  // 태블릿: 소설만 자동 저장 → 무료 보관 판 수보다 많이
  const keep = CLOUD_PLANS.free.keep;
  for (let i = 0; i <= keep + 2; i++) { clock += 3000; T.files.set('나도리_1화_소설.ndc', enc('나도리가 걷는다 ' + i)); await C.syncWork(tab, id, T); }
  ok((await pc.history(id)).items.every(h => h.rev > 1), '시험 준비: PC가 맞춘 판(1)은 지난 판에서 솎여 없음');

  // PC: 웹툰 화만 고쳐 올림 → 태블릿이 안 건드린 파일이므로 충돌 없음
  clock += 3000;
  P.files.set('나도리_1화.ndc', enc('# 1화 PC에서 고침'));
  let r = await C.syncWork(pc, id, P);
  ok(r.conflicts.length === 0 && r.pushed === 1, '기준 판이 솎여도 다른 기기가 안 바꾼 파일은 충돌 없이 올라감');
  ok(new TextDecoder().decode(P.files.get('나도리_1화_소설.ndc')) === '나도리가 걷는다 ' + (keep + 2), 'PC는 태블릿의 최신 소설을 받음');
  ok(![...P.files.keys()].some(p => p.includes('(충돌 ')), '가짜 충돌 파일이 생기지 않음');
  r = await C.syncWork(tab, id, T);
  ok(r.conflicts.length === 0 && new TextDecoder().decode(T.files.get('나도리_1화.ndc')) === '# 1화 PC에서 고침', '태블릿도 충돌 없이 PC 고침을 받음');

  // 진짜 충돌은 그대로 잡는다: 둘이 같은 파일을 따로 고침 (PC는 또 오래된 기준)
  for (let i = 0; i <= keep; i++) { clock += 3000; T.files.set('나도리_1화_소설.ndc', enc('태블릿 소설 ' + i)); await C.syncWork(tab, id, T); }
  clock += 3000;
  P.files.set('나도리_1화_소설.ndc', enc('PC 소설'));
  r = await C.syncWork(pc, id, P);
  ok(r.conflicts.length === 1 && r.conflicts[0].path === '나도리_1화_소설.ndc' && r.conflicts[0].savedAs, '둘 다 같은 파일을 고치면 여전히 충돌로 둘 다 남김');
  ok(new TextDecoder().decode(P.files.get('나도리_1화_소설.ndc')) === 'PC 소설' && new TextDecoder().decode(P.files.get(r.conflicts[0].savedAs)) === '태블릿 소설 ' + keep,
    '방금 저장해 올린 판이 원래 이름에 남고(받기가 옛 판으로 덮지 않음), 서버 판은 충돌 사본');

  // 2026-12-03 사고: 태블릿이 소설을 저장한 뒤 동기화하면 서버의 옛 판이 원래 이름을 가져가 저장한 글이 사라짐
  // 고친 때(m)가 서버 판보다 앞서 보여도(기기 시계 차이 등), 지난 판을 알고 고친 글 파일은 방금 올린 판이 이긴다
  await C.syncWork(tab, id, T);
  clock += 3000;
  P.files.set('나도리_1화_소설.ndc', enc('PC가 다시 고침')); await C.syncWork(pc, id, P);
  const AI = '거북이가 날았다. AI가 쓴 3화 소설 전체.';
  T.files.set('나도리_1화_소설.ndc', enc(AI));
  T.mtime = async () => 1; // 아주 옛날로 보이는 고친 때
  r = await C.syncWork(tab, id, T);
  ok(new TextDecoder().decode(T.files.get('나도리_1화_소설.ndc')) === AI && r.conflicts[0]?.kept === 'mine', '태블릿에서 저장한 소설이 동기화 뒤에도 그대로 (서버 판은 사본으로)');
  delete T.mtime;

  // 지우기: 상대가 안 바꾼 파일은 그냥 지워짐, 상대가 고친 파일은 살림
  await C.syncWork(tab, id, T);
  for (let i = 0; i <= keep; i++) { clock += 3000; T.files.set('나도리_1화_소설.ndc', enc('또 ' + i)); await C.syncWork(tab, id, T); }
  P.files.delete('_마스터.ndc');
  r = await C.syncWork(pc, id, P);
  ok(r.conflicts.length === 0 && !(await pc.manifest(id)).files['_마스터.ndc'], '상대가 안 바꾼 파일을 지우면 그냥 지워짐 (기준 판이 없어도)');

  // 예전 기기(b 없이 보냄)는 예전대로: 기준 판이 있으면 그것으로
  const man = await pc.manifest(id), h = sha256(enc('예전 기기'));
  await pc.put(h, enc('예전 기기'));
  r = await pc.commit(id, man.rev, [{ path: '예전.md', h }]);
  ok(r.conflicts.length === 0 && r.files['예전.md'].h === h, 'b 없이 보내는 예전 기기도 그대로 됨');
  ok((await err(pc.commit(id, r.rev, [{ path: '예전.md', h: null, b: 'xyz' }])))?.code === 'bad_request', '이상한 b는 거절');
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; });
