// 한글 파일 이름 NFC/NFD: 맥·아이폰은 '메모'를 자모가 나뉜 꼴(NFD)로 줄 수 있다. 클라우드에는 언제나 NFC 하나로 두고,
// 기기에서는 그 기기의 이름 그대로 읽고 쓴다 → 같은 이름이 두 꼴로 생기지 않음 (2026-12-02)
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const { createCloud } = require('../cloud/server');
const { createCloudStore } = require('../cloud/store');
const { createVault } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const enc = s => new TextEncoder().encode(s);
const D = s => s.normalize('NFD'), N = s => s.normalize('NFC');

let clock = 1_800_000_000_000;
const store = createStore(), cstore = createCloudStore();
const cloud = createCloud({ store: cstore, vault: createVault(require('crypto').randomBytes(32)), now: () => clock });
const handle = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const fetchApp = (url, init = {}) => handle(new Request(url, init));
async function login(email, device) {
  const c = C.createClient({ api: 'http://localhost', fetch: fetchApp });
  const { devCode } = await c.start(email); await c.verify(email, devCode, device); clock += 61000; return c;
}
(async () => {
  ok(D('메모') !== '메모' && N(D('메모')) === '메모', '시험 준비: NFD 이름은 NFC와 글자가 다름');
  const mac = await login('nfc@example.com', '맥북'), pc = await login('nfc@example.com', '윈도 PC');
  const { id } = await mac.createWork('거북이날다');
  // 맥: 파일·폴더 이름이 모두 NFD
  const macF = C.createMemoryFolder({ [D('거북이날다_1화.ndc')]: '---\nformat: ndc\n---\n본문', [D('메모/1화_1-1_메모1.md')]: '메모 하나', [D('작품설정.md')]: 'x' });
  let r = await C.syncWork(mac, id, macF);
  let m = await mac.manifest(id);
  const paths = Object.keys(m.files);
  ok(r.pushed === 3 && paths.length === 3 && paths.every(p => p === N(p)) && paths.includes('메모/1화_1-1_메모1.md'), '맥(NFD)에서 올리면 클라우드에는 NFC 이름으로');
  r = await C.syncWork(mac, id, macF);
  ok(r.pushed === 0 && r.pulled === 0 && macF.files.size === 3 && [...macF.files.keys()].every(p => p === D(p)), '다시 동기화해도 바뀐 것 없음, 맥 폴더에 NFC 사본이 생기지 않음');
  // PC(NFC)가 1화를 고침 → 맥은 NFD 이름 그대로 덮어씀 (새 NFC 파일을 만들지 않음)
  const pcF = C.createMemoryFolder({});
  await C.syncWork(pc, id, pcF);
  ok(pcF.text('거북이날다_1화.ndc')?.includes('본문') && pcF.text('메모/1화_1-1_메모1.md') === '메모 하나', 'PC는 NFC 이름으로 받음');
  pcF.files.set('거북이날다_1화.ndc', enc('---\nformat: ndc\n---\n고친 본문'));
  await C.syncWork(pc, id, pcF);
  r = await C.syncWork(mac, id, macF);
  ok(r.pulled === 1 && macF.text(D('거북이날다_1화.ndc'))?.includes('고친 본문') && !macF.files.has('거북이날다_1화.ndc') && macF.files.size === 3, '맥은 받은 판을 자기(NFD) 이름에 씀 — 같은 이름이 두 꼴로 생기지 않음');
  // PC에서 메모를 지우면 맥의 NFD 파일이 지워짐
  pcF.files.delete('메모/1화_1-1_메모1.md'); await C.syncWork(pc, id, pcF);
  r = await C.syncWork(mac, id, macF);
  ok(r.removed === 1 && !macF.files.has(D('메모/1화_1-1_메모1.md')), '다른 기기에서 지운 파일은 맥의 NFD 파일을 지움');
  // 한 폴더에 두 꼴이 다 있으면 NFC 쪽만 올림
  const both = C.createMemoryFolder({ '새.md': 'nfc', [D('새.md')]: 'nfd' });
  const w2 = (await pc.createWork('두 꼴')).id;
  await C.syncWork(pc, w2, both);
  m = await pc.manifest(w2);
  ok(Object.keys(m.files).join() === '새.md', '같은 이름이 두 꼴로 있으면 NFC 하나만 클라우드에');
  // 서버: 다른 프로그램이 NFD 경로를 보내도 NFC로 받음 (거절하지 않음)
  const h = await C.sha256(enc('서버 시험'));
  await mac.put(h, enc('서버 시험'));
  const cur = await mac.manifest(id);
  const cm = await mac.commit(id, cur.rev, [{ path: D('메모/서버.md'), h }]);
  ok(cm.files['메모/서버.md'] && !cm.files[D('메모/서버.md')], '서버는 NFD 경로를 NFC로 바꿔 받음');
  let e = null; try { await mac.commit(id, cm.rev, [{ path: '메모/둘.md', h }, { path: D('메모/둘.md'), h }]); } catch (x) { e = x; }
  ok(e?.code === 'bad_path', '한 번에 같은 이름을 두 꼴로 보내면 거절');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
