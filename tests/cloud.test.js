// 나도 클라우드 시험: 기기 토큰·기기 해제 → 작품 올리기 → 다른 기기에서 받기 → 충돌(둘 다 남기기) → 기록·되살리기 → 암호화·보안
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const { createCloud, CLOUD_PLANS, safePath } = require('../cloud/server');
const { createCloudStore } = require('../cloud/store');
const { createVault, sha256 } = require('../cloud/crypto');
const C = require('../cloud/client');
const { createNodeFolder } = require('../cloud/folder-node');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const store = createStore(), cstore = createCloudStore();
const master = require('crypto').randomBytes(32);
const cloud = createCloud({ store: cstore, vault: createVault(master), now: () => clock });
const handle = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const fetchApp = (url, init = {}) => handle(new Request(url, init));
const API = 'http://localhost';
const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b);

async function login(email, device, scopes) {
  const c = C.createClient({ api: API, fetch: fetchApp });
  const { devCode } = await c.start(email);
  const j = await c.verify(email, devCode, device, scopes);
  clock += 61000; // 확인 코드 다시 보내기 간격
  return { c, j };
}
const err = async p => { try { await p; return null; } catch (e) { return e; } };

(async () => {
  /* ===== 1. 기기 토큰 ===== */
  const pc = await login('writer@example.com', '작업실 PC');
  const tab = await login('writer@example.com', '갤럭시 탭');
  ok(pc.j.deviceId && tab.j.deviceId && pc.j.deviceId !== tab.j.deviceId, '로그인 한 번 = 기기 하나 (기기마다 다른 ID·토큰)');
  let d = await pc.c.devices();
  ok(d.items.length === 2 && d.items.find(x => x.current).name === '작업실 PC' && d.items.some(x => x.name === '갤럭시 탭'), '내 기기 목록: 이름·지금 기기 표시');
  ok(!JSON.stringify(store.sessionsOf('writer@example.com')).includes(pc.j.token), '서버에는 토큰 원문을 두지 않음(해시만)');
  ok(!('ip' in d.items[0]) && Object.keys(d.items[0]).sort().join() === 'current,id,lastUsed,name,scopes', '기기 정보는 이름·사용 날짜·권한만 (IP·고유번호 없음)');

  // 읽기 전용 기기 (최소 권한)
  const ro = await login('writer@example.com', '보기 전용', ['cloud:read']);
  ok((await err(ro.c.createWork('몰래'))).code === 'forbidden', 'cloud:read 기기는 작품을 만들거나 고칠 수 없음');
  ok((await fetchApp(API + '/v1/ai/text', { method: 'POST', headers: { authorization: 'Bearer ' + ro.j.token, 'content-type': 'application/json' }, body: '{"requestId":"req-000001","input":"a"}' })).status === 403, 'cloud:read 기기는 회사 AI도 못 씀');
  ok((await err(login('x@example.com', 'a', ['admin']))).code === 'bad_request', '없는 권한은 거절');

  /* ===== 2. PC에서 작품 올리기 ===== */
  ok((await pc.c.overview()).quota === CLOUD_PLANS.free.quota && CLOUD_PLANS.free.quota === 1024 ** 3, '무료 용량 1GB');
  const { id } = await pc.c.createWork('하루의 길', '15');
  const pcF = C.createMemoryFolder({
    '작품설정.md': '---\nformat: ndc-setting\n---\n# 하루의 길\n',
    '1화.ndc': '---\nformat: ndc\n---\n### #1-1\n- 대사: 안녕\n',
    'assets/1화_1-1_결과.webp': new Uint8Array([1, 2, 3, 4, 5]),
  });
  let r = await C.syncWork(pc.c, id, pcF);
  ok(r.rev === 1 && r.pushed === 3 && !r.conflicts.length, 'PC → 클라우드: 파일 3개 올리고 판 1');
  r = await C.syncWork(pc.c, id, pcF);
  ok(r.rev === 1 && r.pushed === 0 && r.pulled === 0, '바뀐 것 없으면 아무것도 안 올림 (since로 확인만)');
  const m = await pc.c.manifest(id);
  ok(Object.values(m.files).every(f => /^[0-9a-f]{64}$/.test(f.h) && f.d === '작업실 PC'), '매니페스트: 경로별 해시·크기·기기 (짧은 칸 이름)');

  /* ===== 3. 태블릿에서 받기 (그림은 나중에) ===== */
  const tabF = C.createMemoryFolder();
  r = await C.syncWork(tab.c, id, tabF, { lazy: p => p.startsWith('assets/') });
  ok(r.pulled === 2 && tabF.text('1화.ndc').includes('안녕') && r.waiting[0] === 'assets/1화_1-1_결과.webp' && !tabF.files.has('assets/1화_1-1_결과.webp'), '태블릿: 글만 먼저 받고 그림은 기다림');
  r = await C.syncWork(tab.c, id, tabF, { lazy: p => p.startsWith('assets/') });
  ok(r.pushed === 0, '아직 안 받은 그림을 "지웠다"고 올리지 않음');
  const img = await C.fetchFile(tab.c, id, tabF, 'assets/1화_1-1_결과.webp');
  ok(img.length === 5 && img[4] === 5, '컷을 열 때 그림 원본 받기');

  /* ===== 4. 이어 작업: 태블릿에서 고치고 PC가 받기 ===== */
  await tabF.write('1화.ndc', enc('---\nformat: ndc\n---\n### #1-1\n- 대사: 안녕, 태블릿\n'));
  r = await C.syncWork(tab.c, id, tabF);
  ok(r.rev === 2 && r.pushed === 1, '태블릿에서 고친 화 올림 → 판 2');
  r = await C.syncWork(pc.c, id, pcF);
  ok(r.pulled === 1 && pcF.text('1화.ndc').includes('태블릿') && pcF.backups.length === 1 && new TextDecoder().decode(pcF.backups[0].bytes).includes('안녕\n'), 'PC가 받음, 바꾸기 전 이전 내용 백업');

  /* ===== 5. 충돌: 둘 다 남기기 ===== */
  await pcF.write('1화.ndc', enc('PC에서 고침'));
  await pcF.write('2화.ndc', enc('PC 새 화'));
  await tabF.write('1화.ndc', enc('태블릿에서 고침'));
  await tabF.write('작품설정.md', enc('태블릿 설정'));
  r = await C.syncWork(pc.c, id, pcF);
  ok(r.rev === 3 && !r.conflicts.length, 'PC가 먼저 올림');
  clock += 60000;
  r = await C.syncWork(tab.c, id, tabF);
  const cf = r.conflicts.find(x => x.path === '1화.ndc');
  // 2026-12-03: 방금 저장해 올린 쪽이 원래 이름 (예전엔 나중에 올린 태블릿 글이 PC 판에 덮여 사라졌다)
  ok(cf && cf.kept === 'mine' && /^1화 \(충돌 [^)]+ \d\d-\d\d \d\d시\d\d분\)\.ndc$/.test(cf.savedAs) && !cf.savedAs.includes('갤럭시 탭'), '같은 파일을 다르게 고침 → 방금 올린 태블릿 판이 원래 이름, 먼저 올린 PC 판을 "1화 (충돌 PC기기 날짜).ndc"로');
  ok(tabF.text('1화.ndc') === '태블릿에서 고침' && tabF.text(cf.savedAs) === 'PC에서 고침', '덮어쓰지 않음: 태블릿 글은 그대로, PC 판은 사본으로 둘 다 남음');
  ok(tabF.text('2화.ndc') === 'PC 새 화' && tabF.text('작품설정.md') === '태블릿 설정', '서로 다른 파일은 자동으로 합침');
  r = await C.syncWork(pc.c, id, pcF);
  ok(pcF.text('1화.ndc') === '태블릿에서 고침' && pcF.text(cf.savedAs) === 'PC에서 고침' && pcF.backups.some(b => new TextDecoder().decode(b.bytes) === 'PC에서 고침') && pcF.text('작품설정.md') === '태블릿 설정', 'PC도 충돌 파일·합친 결과를 받음 (바뀌는 자기 판은 백업)');

  // 지움 vs 고침 → 고침이 이긴다
  await pcF.remove('2화.ndc');
  await tabF.write('2화.ndc', enc('태블릿이 2화 고침'));
  await C.syncWork(tab.c, id, tabF);
  r = await C.syncWork(pc.c, id, pcF);
  ok(r.conflicts.some(x => x.path === '2화.ndc' && x.kept === 'server') && pcF.text('2화.ndc') === '태블릿이 2화 고침', '한쪽은 지우고 한쪽은 고침 → 고친 쪽을 살림');
  // 지움은 다른 기기에도 (백업 후)
  await pcF.remove(cf.savedAs);
  await C.syncWork(pc.c, id, pcF);
  r = await C.syncWork(tab.c, id, tabF);
  ok(r.removed === 1 && !tabF.files.has(cf.savedAs) && tabF.backups.some(b => b.path === cf.savedAs), '정리한 충돌 파일은 다른 기기에서도 지움 (백업 남김)');

  /* ===== 6. 기록·되살리기·휴지통 ===== */
  const h = await pc.c.history(id);
  ok(h.items[0].rev > h.items.at(-1).rev && h.items.some(x => x.device === '갤럭시 탭'), '판 기록: 언제·어느 기기·무엇');
  const r1 = await pc.c.revFiles(id, 1), f1 = r1.files['1화.ndc'];
  ok(r1.rev === 1 && f1 && dec(await C.getFile(pc.c, id, f1)).includes('- 대사: 안녕'), '지난 판 하나의 파일 목록 → 그 판의 한 화 글만 받기 (한 화 지난 글 보기, 대표님 4번)');
  ok((await err(pc.c.revFiles(id, 9999))).code === 'not_found', '없는 판은 not_found');
  const before = (await pc.c.manifest(id)).rev;
  r = await pc.c.restore(id, 1);
  ok(r.rev === before + 1, '판 1로 되살리기 → 새 판으로');
  r = await C.syncWork(pc.c, id, pcF);
  ok(pcF.text('1화.ndc').includes('- 대사: 안녕\n') && !pcF.files.has('2화.ndc'), '되살린 모습이 기기로 옴');
  await pc.c.removeWork(id);
  let o = await pc.c.overview();
  ok(!o.works.length && o.trash[0].id === id, '작품 지우기 → 휴지통');
  ok((await err(pc.c.manifest(id))).code === 'not_found', '휴지통 작품은 맞추기 안 됨');
  await pc.c.undelete(id);
  ok((await pc.c.overview()).works.length === 1, '휴지통에서 꺼내기');
  const au = await pc.c.audit();
  ok(['login', 'work_create', 'work_restore', 'work_delete', 'work_undelete'].every(k => au.items.some(x => x.kind === k)) && !JSON.stringify(au).includes('ip'), '보안 기록: 로그인·만들기·되살리기·지우기 (IP 없음)');

  /* ===== 7. 보안 ===== */
  const other = await login('other@example.com', '남의 PC');
  ok((await err(other.c.manifest(id))).code === 'not_found', '남의 작품은 ID를 알아도 404');
  const someHash = Object.values((await pc.c.manifest(id)).files)[0].h;
  ok((await err(other.c.file(id, someHash))).code === 'not_found', '남의 파일 내용 못 받음');
  ok((await other.c.missing([someHash])).missing.length === 1, '계정 사이 중복 제거 안 함 (남이 가진 파일인지 알 수 없음)');
  ok((await err(pc.c.put('0'.repeat(64), enc('가짜')))).code === 'bad_hash', '해시가 안 맞는 파일은 받지 않음');
  const evil = ['../밖.md', '/절대.md', 'C:/x.md', '.nado-backup/a.md', 'a\\b.md', 'run.exe', '.nado-cloud.json', 'a/b/c/d/e.md'];
  ok(evil.every(p => !safePath(p) && !C.safePath(p)), '작품 폴더 밖·숨김·실행 파일 경로 거절 (서버·기기 둘 다)');
  const hh = sha256(Buffer.from('x'));
  await pc.c.put(hh, enc('x'));
  ok((await err(pc.c.commit(id, 0, [{ path: '../밖.md', h: hh }]))).code === 'bad_path', '확정 때도 경로 검사');
  ok((await err(pc.c.commit(id, 0, [{ path: 'a.md', h: '1'.repeat(64) }]))).code === 'missing_blob', '안 올린 내용으로는 확정 못 함');

  // 저장소에는 암호문만
  const raw = cstore.getBlob('writer@example.com', sha256(Buffer.from('PC에서 고침')));
  ok(raw && !raw.box.toString('utf8').includes('PC에서 고침') && raw.box.length === Buffer.byteLength('PC에서 고침') + 28, '저장소에는 암호문만 (AES-256-GCM)');
  ok(!cstore.getKey('writer@example.com').includes(master.toString('base64')) && cstore.getKey('writer@example.com').length > 40, '사용자 데이터 키는 마스터 키로 감싸서만 저장');
  const v2 = createVault(require('crypto').randomBytes(32));
  ok(!!(await err(Promise.resolve().then(() => v2.unwrap('writer@example.com', cstore.getKey('writer@example.com'))))), '다른 마스터 키로는 못 풂 (저장소만 털려도 못 읽음)');
  const vault = createVault(master), dk = vault.unwrap('writer@example.com', cstore.getKey('writer@example.com'));
  ok(!!(await err(Promise.resolve().then(() => vault.decrypt(dk, 'other@example.com', someHash, cstore.getBlob('writer@example.com', someHash).box)))), '덩어리를 다른 계정 칸으로 옮기면 안 풀림 (AAD)');

  // 용량
  const small = await login('small@example.com', 'PC');
  CLOUD_PLANS.free.quota = 10;
  const big = enc('12345678901'), bh = sha256(Buffer.from(big));
  ok((await err(small.c.put(bh, big))).code === 'no_space', '용량이 차면 올리기를 멈춤 (507)');
  CLOUD_PLANS.free.quota = 1024 ** 3;

  // 기기 해제·모든 기기 로그아웃
  await pc.c.revokeDevice(tab.j.deviceId);
  ok((await err(tab.c.overview())).code === 'no_auth', '잃어버린 태블릿 해제 → 그 토큰 바로 무효');
  ok((await pc.c.overview()).works.length === 1, '다른 기기는 그대로');
  ok((await pc.c.audit()).items.some(x => x.kind === 'device_revoke' && x.device === '갤럭시 탭'), '기기 해제도 보안 기록에');
  await pc.c.logoutAll();
  ok((await err(pc.c.overview())).code === 'no_auth' && (await err(ro.c.overview())).code === 'no_auth', '모든 기기에서 로그아웃');

  // 토큰 기한: 쓸 때마다 30일 연장, 최대 90일
  const lt = await login('long@example.com', 'PC');
  for (let i = 0; i < 4; i++) { clock += 25 * 86400000; if (i < 3) await lt.c.overview(); }
  ok((await err(lt.c.overview())).code === 'no_auth', '계속 써도 첫 로그인부터 90일이 넘으면 다시 로그인');

  // HTTPS만
  const prod = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, cloud, httpsOnly: true });
  let pr = await prod(new Request('http://api.example/v1/cloud'));
  ok(pr.status === 403 && (await pr.json()).error === 'https_only', '실제 서버: 평문 HTTP 거절');
  pr = await prod(new Request('https://api.example/v1/pricing'));
  ok(pr.status === 200 && /max-age=\d+/.test(pr.headers.get('strict-transport-security')), '실제 서버: HTTPS + HSTS');
  ok(!!(await err(Promise.resolve().then(() => C.createClient({ api: 'http://api.example' })))), '클라이언트도 HTTPS 주소만 (localhost 시험 제외)');

  /* ===== 7-2. 마스터 콘티: _마스터.ndc + 최근 마스터 백업만 (NDC-SPEC v0.3 4절) ===== */
  ok(['.nado-backup/2026-12-01_1432_화순서_마스터.ndc', '.nado-backup/2026-12-01_1432-2_master.ndc', '_마스터.ndc'].every(p => safePath(p) && C.safePath(p)), '마스터·마스터 백업 경로는 허락');
  ok(['.nado-backup/2026-12-01_1432_1화.ndc', '.nado-backup/../_마스터.ndc', '.nado-backup/a/b_마스터.ndc', '.nado-backup/.x_마스터.ndc', '.nado-backup/x_마스터.md'].every(p => !safePath(p) && !C.safePath(p)), '화 파일 백업·이상한 백업 경로는 거절');
  const pk = C.pickPaths(['.nado-backup/2026-12-01_1432_마스터.ndc', '.nado-backup/2026-12-01_1432-2_순서_마스터.ndc', '.nado-backup/2026-11-30_2359_master.ndc'], 1);
  ok(pk.length === 1 && pk[0].includes('1432-2'), '같은 분에 또 저장한 백업(-2)이 더 새것');
  const ms = await login('master@example.com', 'PC');
  const mw = (await ms.c.createWork('마스터 작품')).id;
  const bname = i => `.nado-backup/2026-11-${String(i).padStart(2, '0')}_0900_화순서_마스터.ndc`;
  const mInit = { '_마스터.ndc': '---\nformat: ndc-master\n---\n', '1화.ndc': '화', '.nado-backup/2026-11-30_0900_1화.ndc': '화 백업' };
  for (let i = 1; i <= 12; i++) mInit[bname(i)] = '마스터 판 ' + i;
  const mA = C.createMemoryFolder(mInit);
  await C.syncWork(ms.c, mw, mA);
  let mf = Object.keys((await ms.c.manifest(mw)).files);
  ok(mf.includes('_마스터.ndc') && mf.filter(p => p.startsWith('.nado-backup/')).length === C.MASTER_BACKUPS_KEEP && mf.includes(bname(12)) && !mf.includes(bname(2)), `마스터 백업은 최근 ${C.MASTER_BACKUPS_KEEP}개만 올림`);
  ok(!mf.includes('.nado-backup/2026-11-30_0900_1화.ndc'), '화 파일 백업은 올리지 않음');
  const mB = C.createMemoryFolder();
  await C.syncWork(ms.c, mw, mB);
  ok(mB.text('_마스터.ndc').includes('ndc-master') && mB.text(bname(12)) === '마스터 판 12', '다른 기기가 마스터와 최근 백업을 받음');
  await mA.write(bname(13), enc('마스터 판 13'));
  await C.syncWork(ms.c, mw, mA);
  mf = Object.keys((await ms.c.manifest(mw)).files);
  ok(mf.includes(bname(13)) && !mf.includes(bname(3)), '새 백업이 생기면 클라우드에서 가장 오래된 것이 빠짐');
  await C.syncWork(ms.c, mw, mB);
  ok(mB.text(bname(13)) === '마스터 판 13' && mB.text(bname(3)) === '마스터 판 3', '클라우드에서 빠진 백업도 기기에는 남김 (솎아 내기는 마스터 엔진 몫)');
  await mA.remove(bname(10));
  await C.syncWork(ms.c, mw, mA);
  mf = Object.keys((await ms.c.manifest(mw)).files);
  ok(!mf.includes(bname(10)) && (await ms.c.history(mw)).items.length > 3, '기기에서 솎아 낸 백업은 클라우드에서도 지움 (판 기록에는 남음)');

  // 다른 기기가 마스터 백업을 솎아 내도, 아직 그 백업을 가진 기기가 되살려 올리지 않음
  await C.syncWork(ms.c, mw, mB); await C.syncWork(ms.c, mw, mB);
  mf = Object.keys((await ms.c.manifest(mw)).files);
  ok(!mf.includes(bname(10)) && mB.text(bname(10)) === '마스터 판 10', '솎아 낸 백업을 다른 기기가 다시 올리지 않음 (기기에는 남음)');

  /* ===== 7-2b. 못 지우는 기기 (어댑터 remove가 안 되는 곳) ===== */
  const nd = await login('noremove@example.com', 'PC');
  const nw = (await nd.c.createWork('못 지움')).id;
  const nA = C.createMemoryFolder({ '1화.ndc': '1', '2화.ndc': '2' });
  const nB = C.createMemoryFolder(); nB.remove = async () => { }; // 지우는 척만 함
  const nC = C.createMemoryFolder(); nC.remove = async () => { throw new Error('지울 수 없음'); };
  await C.syncWork(nd.c, nw, nA); await C.syncWork(nd.c, nw, nB); await C.syncWork(nd.c, nw, nC);
  await nA.remove('2화.ndc'); await C.syncWork(nd.c, nw, nA);
  r = await C.syncWork(nd.c, nw, nB);
  const r2 = await C.syncWork(nd.c, nw, nC);
  ok(r.keptLocal[0] === '2화.ndc' && r.removed === 0 && r2.keptLocal[0] === '2화.ndc', '못 지운 파일은 알려 줌 (keptLocal)');
  await C.syncWork(nd.c, nw, nB); await C.syncWork(nd.c, nw, nC);
  ok(!('2화.ndc' in (await nd.c.manifest(nw)).files), '못 지운 파일을 다음 맞추기 때 새 파일로 되살려 올리지 않음');

  /* ===== 7-3. 태블릿 앱(Capacitor) 출처 허락 (기본 설정) ===== */
  const { start } = require('../server/index');
  const srv = await start({ port: 0, dev: false, store: createStore(), providers: { text: mock, image: { mock } }, cloud });
  try {
    const at = o => fetch('http://127.0.0.1:' + srv.address().port + '/v1/pricing', { headers: { origin: o } }).then(x => x.headers.get('access-control-allow-origin'));
    ok(await at('https://localhost') === 'https://localhost' && await at('capacitor://localhost') === 'capacitor://localhost', '태블릿 앱 주소(안드로이드 https://localhost, iOS capacitor://localhost)를 기본으로 허락');
    ok(!(await at('https://evil.example')), '목록에 없는 주소는 허락 안 함');
  } finally { srv.close(); }

  /* ===== 8. 데스크톱 폴더 어댑터 (실제 파일) ===== */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-cloud-'));
  try {
    const dk1 = await login('desk@example.com', '데스크톱');
    const w2 = (await dk1.c.createWork('폴더 작품')).id;
    const A = path.join(tmp, 'A'), B = path.join(tmp, 'B');
    fs.mkdirSync(path.join(A, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(A, '1화.ndc'), '첫 판');
    fs.writeFileSync(path.join(A, 'assets', '그림.png'), Buffer.from([9, 9]));
    fs.mkdirSync(path.join(A, '.nado-backup')); fs.writeFileSync(path.join(A, '.nado-backup', 'old.ndc'), '백업');
    fs.writeFileSync(path.join(A, '.nado-backup', '2026-12-01_0900_화순서_마스터.ndc'), '마스터 백업');
    fs.writeFileSync(path.join(A, '메모.txt'), '올리지 않음');
    const fa = createNodeFolder(A), fb = createNodeFolder(B);
    r = await C.syncWork(dk1.c, w2, fa);
    ok(r.pushed === 3, '폴더 어댑터: 숨김 폴더(마스터 백업 빼고)·허용 안 된 확장자는 올리지 않음');
    await C.syncWork(dk1.c, w2, fb);
    ok(fs.readFileSync(path.join(B, '1화.ndc'), 'utf8') === '첫 판' && fs.readFileSync(path.join(B, 'assets', '그림.png'))[1] === 9 && fs.existsSync(path.join(B, '.nado-cloud.json')), '다른 폴더로 받음 (하위 폴더 포함, 상태 파일)');
    fs.writeFileSync(path.join(A, '1화.ndc'), '둘째 판');
    await C.syncWork(dk1.c, w2, fa); await C.syncWork(dk1.c, w2, fb);
    const bk = fs.readdirSync(path.join(B, '.nado-backup')).filter(n => !/마스터\.ndc$/.test(n));
    ok(fs.readFileSync(path.join(B, '.nado-backup', '2026-12-01_0900_화순서_마스터.ndc'), 'utf8') === '마스터 백업', '폴더 어댑터: 마스터 백업도 .nado-backup/ 으로 받음');
    ok(fs.readFileSync(path.join(B, '1화.ndc'), 'utf8') === '둘째 판' && bk.length === 1 && /^\d{4}-\d\d-\d\d_\d{4}_클라우드받기_1화\.ndc$/.test(bk[0]) && fs.readFileSync(path.join(B, '.nado-backup', bk[0]), 'utf8') === '첫 판', '덮어쓰기 전 .nado-backup/ 에 이전 내용');
    ok((await err(fb.write('../밖.ndc', enc('x')))) && !fs.existsSync(path.join(tmp, '밖.ndc')), '폴더 어댑터: 작품 폴더 밖 쓰기 거절');
    ok((await err(C.syncWork(dk1.c, (await dk1.c.createWork('다른 작품')).id, fa))).code === 'other_work', '한 폴더는 한 클라우드 작품에만 이어짐');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
