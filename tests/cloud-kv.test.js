// 실제 서버용 저장소(kv + R2 모양) 시험: 같은 흐름이 돌고, 서버를 다시 켜도(저장소만 남기고 새로 만들어도) 계정·작품이 남는다
'use strict';
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const { createCloud } = require('../cloud/server');
const { createKvCloudStore, memBlobs } = require('../cloud/store-kv');
const { createVault, sha256 } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const kv = memKv(), blobs = memBlobs(), master = require('crypto').randomBytes(32);
// "서버 켜기": 저장소(kv·blobs)는 그대로 두고 앱을 새로 만든다 (Durable Object가 다시 깨어날 때와 같음)
const boot = () => {
  const cloud = createCloud({ store: createKvCloudStore(kv, blobs), vault: createVault(master), now: () => clock });
  const app = createApp({ store: createKvStore(kv), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
  return (url, init = {}) => app(new Request(url, init));
};
const err = async p => { try { await p; return null; } catch (e) { return e; } };
const enc = s => new TextEncoder().encode(s);

(async () => {
  let f = boot();
  const login = async (email, device) => {
    const c = C.createClient({ api: 'http://localhost', fetch: (u, i) => f(u, i) });
    const { devCode } = await c.start(email);
    const j = await c.verify(email, devCode, device);
    clock += 61000;
    return { c, j };
  };
  const pc = await login('kv@example.com', 'PC'), tab = await login('kv@example.com', '태블릿');
  const { id } = await pc.c.createWork('kv 작품', '15');
  const A = C.createMemoryFolder({ '1화.ndc': '첫 판', 'assets/a.webp': new Uint8Array([7, 7, 7]) });
  let r = await C.syncWork(pc.c, id, A);
  ok(r.rev === 1 && r.pushed === 2, 'kv 저장소: 올리기');
  ok([...blobs.m.keys()].every(k => /^[0-9a-f]{32}\/[0-9a-f]{64}$/.test(k)) && ![...blobs.m.keys()].some(k => k.includes('kv@')), 'R2 이름에는 이메일 대신 해시');
  ok([...blobs.m.values()].every(b => !b.toString().includes('첫 판')), 'R2에는 암호문만');

  // 서버 다시 켜기
  f = boot();
  ok((await pc.c.overview()).works[0].id === id, '다시 켜도 로그인(기기 토큰)과 작품이 남음');
  const B = C.createMemoryFolder();
  r = await C.syncWork(tab.c, id, B);
  ok(B.text('1화.ndc') === '첫 판' && B.files.get('assets/a.webp')[2] === 7, '다시 켠 뒤에도 다른 기기가 받음 (R2에서 풀어서)');

  // 충돌·기록
  await A.write('1화.ndc', enc('PC 판')); await B.write('1화.ndc', enc('태블릿 판'));
  await C.syncWork(pc.c, id, A);
  r = await C.syncWork(tab.c, id, B);
  ok(r.conflicts[0] && r.conflicts[0].savedAs && B.text(r.conflicts[0].savedAs) === 'PC 판' && B.text('1화.ndc') === '태블릿 판', 'kv 저장소: 충돌 시 둘 다 남기기 (방금 올린 판이 원래 이름)');
  r = await pc.c.restore(id, 1);
  await C.syncWork(pc.c, id, A);
  ok(A.text('1화.ndc') === '첫 판', 'kv 저장소: 되살리기');

  // 기기·보안 기록·크레딧(같은 kv의 계정 장부)
  const d = await pc.c.devices();
  ok(d.items.length === 2, 'kv 저장소: 기기 목록');
  await pc.c.revokeDevice(tab.j.deviceId);
  ok((await err(tab.c.overview())).code === 'no_auth', 'kv 저장소: 기기 해제');
  ok((await pc.c.audit()).items.some(x => x.kind === 'device_revoke'), 'kv 저장소: 보안 기록');
  const me = await (await f('http://localhost/v1/me', { headers: { authorization: 'Bearer ' + pc.j.token } })).json();
  ok(me.credits > 0 && me.plan === 'free', 'kv 저장소: 계정·체험 크레딧 장부');

  // 쓰지 않는 덩어리 정리 (지난 판 보관 기간 지나면 R2에서도 지움)
  const before = blobs.m.size;
  clock += 8 * 86400000; // 무료는 지난 판 7일 보관
  for (let i = 0; i < 12; i++) { await A.write('1화.ndc', enc('판 ' + i)); await C.syncWork(pc.c, id, A); }
  ok(blobs.m.size < before + 12, '오래된 판의 덩어리는 R2에서도 정리');

  // 탈퇴: 키부터 지움
  const cs = createKvCloudStore(kv, blobs);
  await cs.purgeUser('kv@example.com');
  ok(!cs.getKey('kv@example.com') && !cs.blobsOf('kv@example.com').length && !cs.worksOf('kv@example.com').length && blobs.m.size === 0, '탈퇴하면 키·작품·R2 덩어리 모두 지움');

  // 배포 파일: 비밀값을 코드에 넣지 않음
  const wt = fs.readFileSync(path.join(__dirname, '..', 'server', 'wrangler.toml'), 'utf8');
  const wk = fs.readFileSync(path.join(__dirname, '..', 'server', 'worker.mjs'), 'utf8');
  ok(/new_sqlite_classes = \["NadoServer"\]/.test(wt) && /bucket_name = "nado-cloud"/.test(wt) && !/NADO_CLOUD_KEY\s*=/.test(wt), 'wrangler.toml: SQLite Durable Object·R2, 비밀값 없음');
  ok(/httpsOnly: true/.test(wk) && wk.includes("this.env.NADO_LOCAL_TEST === '1' && !/^(localhost|127\\.0\\.0\\.1)$/") && /env\.NADO_CLOUD_KEY/.test(wk), 'worker: HTTPS만·실제 모드·마스터 키는 비밀값에서');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// AI 결과물: R2가 있으면 파일은 R2(계정 해시 경로), kv에는 메타데이터만. 없으면 kv에 1MB씩 나눔. 예전 방식도 읽음. 보관 기간 지나면 지움
(async () => {
  const kv2 = memKv(), st = createKvStore(kv2);
  const big = Buffer.alloc(3_500_000, 7).toString('base64');
  await st.putAsset('vid1', { email: 'a@b.c', type: 'video/mp4', data: big, at: 1 });
  const maxVal = Math.max(...[...kv2.list('')].map(([, v]) => v.length));
  ok((await st.getAsset('vid1')).data === big && maxVal <= 1_000_200, 'R2 없을 때: 큰 결과물은 kv에 1MB씩 나눠 저장하고 그대로 되읽음');

  const kv3 = memKv(), r2 = memBlobs(), st3 = createKvStore(kv3, r2);
  kv3.put('a:old', JSON.stringify({ email: 'a@b.c', type: 'image/png', data: 'b2xk', at: 1 })); // R2로 옮기기 전에 저장된 결과
  const png = Buffer.alloc(2_600_000, 9).toString('base64');
  await st3.putAsset('img1', { email: 'a@b.c', type: 'image/png', data: png, at: 5, meta: { model: 'nano-banana-2' } });
  const meta = JSON.parse(kv3.get('a:img1'));
  ok(meta.r2 && !meta.data && meta.size === Buffer.from(png, 'base64').length && [...r2.m.keys()].every(k => k.startsWith('as/') && k.endsWith('/img1') && k.split('/')[1].length === 32), 'R2 있을 때: 파일은 R2(as/계정해시/id, 이메일 없음), kv에는 메타데이터만');
  const back = await st3.getAsset('img1');
  ok(back.data === png && back.meta.model === 'nano-banana-2', 'R2 결과물을 그대로 되읽음');
  ok((await st3.getAsset('old')).data === 'b2xk', '예전(kv base64) 결과물도 그대로 읽음');
  await st3.delAsset('img1');
  ok(!(await st3.getAsset('img1')) && r2.m.size === 0 && !st3.assetsOf('a@b.c').some(x => x.id === 'img1'), '지우면 R2 파일·메타데이터·목록 모두 지움');

  // 서버 흐름: 보관 기간(180일) 지난 결과는 새 결과를 저장할 때 지움, /v1/assets는 그대로
  let t = 1_800_000_000_000;
  const kv4 = memKv(), r24 = memBlobs(), st4 = createKvStore(kv4, r24);
  const app = createApp({ store: st4, providers: { text: mock, image: { mock } }, now: () => t, dev: true });
  const call = async (m, p, body, token) => app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }));
  const s1 = await (await call('POST', '/v1/auth/start', { email: 'r2@example.com' })).json();
  const tok = (await (await call('POST', '/v1/auth/verify', { email: 'r2@example.com', code: s1.devCode })).json()).token;
  const r1 = await (await call('POST', '/v1/ai/image', { prompt: '고양이', provider: 'mock', requestId: 'r2-img-0001' }, tok)).json();
  const g = await call('GET', '/v1/assets/' + r1.assetId, null, tok);
  ok(g.status === 200 && g.headers.get('content-type') === 'image/png' && r24.m.size === 1, '서버: 결과물이 R2에 들어가고 /v1/assets로 그대로 받음');
  const ref = await call('POST', '/v1/ai/image', { prompt: '같은 고양이', provider: 'mock', refs: [r1.assetId], requestId: 'r2-img-0002' }, tok);
  ok(ref.status === 200, '서버: R2 결과물을 참조 그림으로 씀');
  t += 181 * 86400000;
  const s2 = await (await call('POST', '/v1/auth/start', { email: 'r2@example.com' })).json();
  const tok2 = (await (await call('POST', '/v1/auth/verify', { email: 'r2@example.com', code: s2.devCode })).json()).token;
  await call('POST', '/v1/ai/image', { prompt: '새 그림', provider: 'mock', requestId: 'r2-img-0003' }, tok2);
  ok((await call('GET', '/v1/assets/' + r1.assetId, null, tok2)).status === 404 && r24.m.size === 1, '서버: 180일 지난 결과물은 새로 저장할 때 R2에서도 지움');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
