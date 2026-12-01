// 클라우드 충돌 때 원래 이름은 누가 갖나 (2026-12-01 사고: PC 폴더가 태블릿이 올린 옛 판 작품에 다시 이어지면서
// 기준을 모르는 맞추기 → PC의 새 판(캐릭터 시트 연결 7줄)이 충돌 사본으로 밀리고 옛 판이 원래 이름을 차지함)
// 규칙: ① 그림 연결(assets/…)을 잃지 않는 쪽 ② 더 최근에 고친 쪽 ③ 모르면 서버 쪽
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const { createCloud } = require('../cloud/server');
const { createCloudStore } = require('../cloud/store');
const { createVault } = require('../cloud/crypto');
const C = require('../cloud/client');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const store = createStore();
const cloud = createCloud({ store: createCloudStore(), vault: createVault(require('crypto').randomBytes(32)), now: () => clock });
const handle = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
const fetchApp = (url, init = {}) => handle(new Request(url, init));
async function login(email, device) {
  const c = C.createClient({ api: 'http://localhost', fetch: fetchApp });
  const { devCode } = await c.start(email);
  await c.verify(email, devCode, device);
  clock += 61000;
  return c;
}
// 고친 때를 알려 주는 메모리 폴더
function folder(init, mt = {}) {
  const f = C.createMemoryFolder(init);
  f.mt = mt;
  const w = f.write; f.write = async (p, b) => { f.mt[p] = clock; return w(p, b); };
  f.mtime = async p => f.mt[p] || 0;
  return f;
}
const MIN = 60000;
const OLD = '# 거북이날다\n## 인물\n### 강하루\n- 외모: 단발\n';
const NEW = OLD + '- 시트: ![강하루 시트](assets/캐릭터_강하루_시트.jpg)\n- 시트: ![서유나 시트](assets/캐릭터_서유나_시트.jpg)\n';

(async () => {
  const pc = await login('w@example.com', '나도보드 데스크톱'), tab = await login('w@example.com', '갤럭시 탭');

  /* 1. 사고 다시 만들기: 태블릿이 옛 판으로 새 작품을 올림 → PC 폴더(시트 있는 새 판)를 그 작품에 처음 이음(기준 모름) */
  const { id } = await tab.createWork('거북이날다', 'all');
  clock += 10 * MIN;
  const tabF = folder({ '작품설정.md': OLD, '1화.ndc': '태블릿에서 고친 대사' }, { '작품설정.md': clock - 5 * MIN, '1화.ndc': clock - MIN });
  await C.syncWork(tab, id, tabF);
  clock += MIN;
  // PC의 1화는 태블릿 판보다 먼저 고친 것, 작품설정은 시트를 넣은 새 판(태블릿 옛 판보다 나중에 고침이 아니어도 그림 연결 규칙으로 이김)
  const pcF = folder({ '작품설정.md': NEW, '1화.ndc': 'PC에서 고친 대사', 'assets/캐릭터_강하루_시트.jpg': new Uint8Array([1, 2]), 'assets/캐릭터_서유나_시트.jpg': new Uint8Array([3, 4]) },
    { '작품설정.md': clock - 20 * MIN, '1화.ndc': clock - 30 * MIN });
  let r = await C.syncWork(pc, id, pcF);
  ok(pcF.text('작품설정.md') === NEW, '기준 모르는 맞추기: 시트 연결이 있는 PC 판이 원래 이름을 지킴 (옛 판에 덮이지 않음)');
  const cs = r.conflicts.find(c => c.path === '작품설정.md');
  ok(cs && cs.kept === 'mine' && /^작품설정 \(충돌 갤럭시 탭 /.test(cs.savedAs) && pcF.text(cs.savedAs) === OLD, '밀린 옛 판은 "작품설정 (충돌 갤럭시 탭 날짜).md"로 옆에 남음 (그 판을 만든 기기 이름)');
  const c1 = r.conflicts.find(c => c.path === '1화.ndc');
  ok(pcF.text('1화.ndc') === '태블릿에서 고친 대사' && c1 && /^1화 \(충돌 나도보드 데스크톱 /.test(c1.savedAs) && pcF.text(c1.savedAs) === 'PC에서 고친 대사', '그림 연결 차이가 없으면 더 최근에 고친 쪽(태블릿)이 원래 이름, PC 판은 충돌 사본');
  r = await C.syncWork(tab, id, tabF);
  ok(tabF.text('작품설정.md') === NEW && tabF.text(cs.savedAs) === OLD && tabF.text('1화.ndc') === '태블릿에서 고친 대사', '태블릿도 같은 모습을 받음 (시트 있는 판이 원래 이름)');

  /* 2. 다음 맞추기에서 옛 판이 다시 덮지 않음 */
  r = await C.syncWork(pc, id, pcF);
  ok(r.pushed === 0 && pcF.text('작품설정.md') === NEW, '다음 맞추기: 그대로 (되살린 판을 옛 판이 다시 덮지 않음)');

  /* 3. 아는 기준에서 둘 다 고침: 더 최근에 고친 쪽이 원래 이름 */
  clock += MIN;
  await pcF.write('1화.ndc', new TextEncoder().encode('PC가 나중에 고침')); pcF.mt['1화.ndc'] = clock + 3 * MIN; // PC에서 더 나중에 고쳤지만 늦게 올림
  await tabF.write('1화.ndc', new TextEncoder().encode('태블릿이 먼저 고침')); tabF.mt['1화.ndc'] = clock;
  await C.syncWork(tab, id, tabF);
  clock += 5 * MIN;
  r = await C.syncWork(pc, id, pcF);
  const c3 = r.conflicts.find(c => c.path === '1화.ndc');
  ok(pcF.text('1화.ndc') === 'PC가 나중에 고침' && c3 && c3.kept === 'mine' && pcF.text(c3.savedAs) === '태블릿이 먼저 고침', '나중에 올렸어도 더 최근에 고친 판(PC)이 원래 이름, 먼저 고친 판은 옆에');

  /* 4. 그림 연결을 지우는 쪽은 원래 이름을 못 가짐 (더 최근이어도) — 지운 판은 충돌 사본으로 남아 고를 수 있음 */
  clock += MIN;
  const noSheet = NEW.replace(/- 시트: !\[서유나[^\n]*\n/, '') + '- 말투: 반말\n';
  await tabF.write('작품설정.md', new TextEncoder().encode(NEW + '- 말투: 존댓말\n'));
  await C.syncWork(tab, id, tabF);
  clock += MIN;
  await pcF.write('작품설정.md', new TextEncoder().encode(noSheet)); pcF.mt['작품설정.md'] = clock;
  r = await C.syncWork(pc, id, pcF);
  const c4 = r.conflicts.find(c => c.path === '작품설정.md');
  ok(pcF.text('작품설정.md') === NEW + '- 말투: 존댓말\n' && c4 && !c4.kept && pcF.text(c4.savedAs) === noSheet, '시트 줄이 빠지는 쪽으로는 합치지 않음 (빠진 판은 충돌 사본)');

  /* 5. 고친 때를 모르는 예전 기기·이상한 값 */
  const bad = await fetchApp('http://localhost/v1/cloud/works/' + id + '/commit', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: '{}' });
  ok(bad.status === 401, '(로그인 없으면 거절)');
  const res = await (async () => { try { await pc.commit(id, 0, [{ path: '1화.ndc', h: null, m: 'x' }]); return null; } catch (e) { return e.code; } })();
  ok(res === 'bad_request', '고친 때(m)가 숫자가 아니면 거절');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 2026-12-01 사고 2: 같은 작품을 새 빈 폴더로 받을 때 다른 폴더의 맞춘 기록(state)을 쓰면 파일이 모두 '내가 지움'으로 올라가 클라우드가 비었다
(async () => {
  const pc = await login('m@example.com', '나도보드 데스크톱');
  const { id } = await pc.createWork('거북이날다', 'all');
  const init = {}; for (let i = 1; i <= 8; i++) init[`assets/컷${i}.jpg`] = new Uint8Array([i]); init['작품설정.md'] = NEW; init['1화.ndc'] = '대사';
  const A = folder(init);
  await C.syncWork(pc, id, A);
  const shared = await A.loadState(); // 작품마다 하나뿐인 기록 (폴더 구분 없음)
  // 새 빈 폴더 B로 받기 — 같은 기록을 씀
  const B = folder({}); B.loadState = async () => JSON.parse(JSON.stringify(shared));
  let r = await C.syncWork(pc, id, B);
  ok(r.pushed === 0 && r.pulled === 10 && B.text('작품설정.md') === NEW, '새 빈 폴더: 다른 폴더의 기록이면 버리고 처음 받기 (아무것도 지우지 않고 10개 받음)');
  const m = await pc.manifest(id);
  ok(Object.keys(m.files).length === 10, '클라우드 파일은 그대로 10개');
  // 폴더에서 파일 대부분이 사라짐(옮김·실수) → 한 번에 많이 지우지 않고 멈춤
  for (let i = 1; i <= 7; i++) A.files.delete(`assets/컷${i}.jpg`);
  let e = null; try { await C.syncWork(pc, id, A); } catch (x) { e = x; }
  ok(e && e.code === 'mass_delete' && /7개/.test(e.message) && Object.keys((await pc.manifest(id)).files).length === 10, '한 번에 많이(7개) 지우려 하면 멈춤 (mass_delete), 클라우드는 그대로');
  r = await C.syncWork(pc, id, A, { allowMassDelete: true });
  ok(Object.keys((await pc.manifest(id)).files).length === 3, '사용자가 확인하면(allowMassDelete) 지움');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
