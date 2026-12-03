// 큰 파일(영상) 조각 올리기: 16MB보다 큰 파일은 조각마다 올리고(한 번 올리기 30MB 한도), 매니페스트에 p:[조각…]
// 다른 기기는 조각을 받아 잇고, 나중에 받기(fetchFile)는 서버가 이어서 통째로 보낸다
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const { createCloud, PART, PUT_MAX } = require('../cloud/server');
const { createKvCloudStore, memBlobs } = require('../cloud/store-kv');
const { createVault, sha256 } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const kv = memKv(), blobs = memBlobs();
const cloud = createCloud({ store: createKvCloudStore(kv, blobs), vault: createVault(crypto.randomBytes(32)), now: () => clock });
const app = createApp({ store: createKvStore(kv), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const puts = [];
const f = (url, init = {}) => {
  if (init.method === 'PUT') puts.push(init.body.length);
  return app(new Request(url, init));
};
const err = async p => { try { await p; return null; } catch (e) { return e; } };

(async () => {
  ok(C.PART === PART && PART < PUT_MAX, '조각 크기는 기기·서버가 같고, 한 번 올리기 한도보다 작다');
  const login = async device => {
    const c = C.createClient({ api: 'http://localhost', fetch: f });
    const { devCode } = await c.start('nadori@example.com');
    await c.verify('nadori@example.com', devCode, device);
    clock += 61000;
    return c;
  };
  const pc = await login('PC'), tab = await login('태블릿');
  const { id } = await pc.createWork('나도리 영상', 'all');
  const video = crypto.randomBytes(PART * 2 + 12345); // 조각 3개
  const A = C.createMemoryFolder({ '나도리_1화.ndc': '# 1화', 'assets/나도리_걷기.mp4': video });
  const steps = [];
  let r = await C.syncWork(pc, id, A, { onProgress: e => steps.push(e) });
  ok(r.rev === 1 && r.pushed === 2, '큰 영상이 든 작품 올리기');
  ok(puts.length === 4 && puts.every(n => n <= PART), '영상은 조각 3개 + 글 1개로 올림 (한 번에 16MB 넘게 안 보냄): ' + puts.join(','));
  ok(steps.filter(e => e.part).map(e => e.part + '/' + e.parts).join() === '1/3,2/3,3/3', '진행 알림에 조각 번호');
  const man = await pc.manifest(id), e = man.files['assets/나도리_걷기.mp4'];
  ok(e.h === sha256(video) && e.n === video.length && e.p.length === 3, '매니페스트: 파일 해시·전체 크기·조각 목록');
  const ov = await pc.overview();
  ok(ov.used >= video.length && ov.used < video.length + 100, '용량은 조각 합(한 번만 셈)');

  // 다른 기기: 조각을 받아 이음
  const B = C.createMemoryFolder();
  r = await C.syncWork(tab, id, B);
  ok(r.pulled === 2 && Buffer.compare(Buffer.from(B.files.get('assets/나도리_걷기.mp4')), video) === 0, '다른 기기: 조각을 받아 원래 영상과 똑같이');
  // 나중에 받기: 서버가 조각을 이어 통째로 (예전 클라이언트도 이 길로 받음)
  const L = C.createMemoryFolder();
  r = await C.syncWork(tab, id, L, { lazy: p => p.endsWith('.mp4') });
  ok(r.waiting.includes('assets/나도리_걷기.mp4'), '태블릿: 영상은 나중에 받기');
  const got = await C.fetchFile(tab, id, L, 'assets/나도리_걷기.mp4');
  ok(Buffer.compare(Buffer.from(got), video) === 0, '나중에 받기: 서버가 이어 보낸 통째 파일이 원래와 같음');

  // 다시 올려도 같은 조각은 다시 안 보냄
  puts.length = 0;
  A.files.set('나도리_1화.ndc', new TextEncoder().encode('# 1화\n나도리가 걷는다'));
  r = await C.syncWork(pc, id, A);
  ok(r.rev === 2 && puts.length === 1, '글만 고치면 글만 올림 (영상 조각은 그대로)');

  // 올리는 사이에 파일이 바뀌면 (해시를 잰 뒤 다시 읽었더니 다름) 멈추고 클라우드는 그대로
  const reads = {};
  const E = C.createMemoryFolder({ '나도리_2화.ndc': '# 2화' });
  const read0 = E.read;
  E.read = async p => { reads[p] = (reads[p] || 0) + 1; return reads[p] > 1 ? new TextEncoder().encode('# 2화 바뀜') : read0(p); };
  const { id: id2 } = await pc.createWork('나도리 2', 'all');
  const e2 = await err(C.syncWork(pc, id2, E));
  ok(e2?.code === 'changed' && (await pc.manifest(id2)).rev === 0, '올리는 사이에 바뀐 파일: 멈추고 클라우드는 그대로');

  // 그림·나도그림·레퍼런스·영상 여러 형식이 모두 오간다 (나도그림 .ndx는 30MB 넘어도 100MB까지)
  const kinds = { 'assets/나도리_시트.png': crypto.randomBytes(500), 'assets/나도리_컷1.webp': crypto.randomBytes(400), 'assets/나도리_ref_1.jpg': crypto.randomBytes(300),
    'assets/나도리_표정.avif': crypto.randomBytes(200), 'assets/나도리_콘티.ndx': crypto.randomBytes(PART * 2 + 99), 'assets/나도리_폰.mov': crypto.randomBytes(700), 'assets/나도리_맥.m4v': crypto.randomBytes(600) };
  const K = C.createMemoryFolder({ '나도리_3화.ndc': '# 3화', ...kinds });
  const { id: id3 } = await pc.createWork('나도리 3', 'all');
  r = await C.syncWork(pc, id3, K);
  ok(r.pushed === 8, '그림·레퍼런스·avif·나도그림(.ndx 32MB)·mov·m4v 모두 올림');
  const K2 = C.createMemoryFolder();
  await C.syncWork(tab, id3, K2);
  ok(Object.entries(kinds).every(([p, b]) => K2.files.has(p) && Buffer.compare(Buffer.from(K2.files.get(p)), b) === 0), '다른 기기에서 모두 똑같이 내려받음');
  ok(C.safePath('assets/나도리.ndx') && !C.safePath('assets/나도리.exe') && !C.safePath('assets/나도리.psd'), '그 밖의 형식(실행 파일 등)은 올리지 않음');

  // 서버 지키기
  const big = crypto.randomBytes(PUT_MAX + 1);
  ok((await err(pc.put(sha256(big), big)))?.code === 'too_big', '한 번에 30MB 넘게 올리면 413 too_big (JSON)');
  const fake = crypto.randomBytes(64), fh = sha256(fake);
  ok((await err(pc.commit(id, 2, [{ path: 'assets/가짜.mp4', h: fh, p: [fh, fh.replace(/^./, 'f')] }])))?.code === 'missing_blob', '없는 조각으로 확정하면 거절');
  const small = crypto.randomBytes(100), sh = sha256(small);
  await pc.put(sh, small);
  ok((await err(pc.commit(id, 2, [{ path: 'assets/가짜.mp4', h: fh, p: [sh, sh] }])))?.code === 'bad_request', '마지막이 아닌 조각이 16MB가 아니면 거절');
  ok((await err(pc.commit(id, 2, [{ path: 'assets/가짜.mp4', h: fh, p: [sh] }])))?.code === 'bad_request', '조각이 하나뿐이면 거절 (작은 파일은 통째로)');

  // 지워도 지난 판에는 남고, 되살리면 받을 수 있다
  A.files.delete('assets/나도리_걷기.mp4');
  r = await C.syncWork(pc, id, A);
  ok(r.rev === 3, '영상 지우기');
  const left = [...blobs.m.keys()].length;
  ok(left >= 4, '지운 영상의 조각은 지난 판 때문에 남음');
  await pc.restore(id, 2);
  const D = C.createMemoryFolder();
  await C.syncWork(tab, id, D);
  ok(Buffer.compare(Buffer.from(D.files.get('assets/나도리_걷기.mp4')), video) === 0, '되살린 판의 영상도 조각으로 받음');
})().catch(e => { console.log('FAIL ' + e.stack); process.exitCode = 1; });
