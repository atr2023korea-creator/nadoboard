// 나도메모(핸드폰 앱): 메모 규격(ndc-memo.js) → 클라우드에서 PC와 충돌 없음 → 앱 화면(말풍선·번역 짝·목차·메모 저장·올리기·음성 없을 때 가운데 창)
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const M = require('../ndc-memo');
const NM = require('../ndc-master');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await wait(20); } return false; };

const EP1 = fs.readFileSync(path.join(ROOT, 'samples/나도웹툰/나도웹툰_1화.ndc'), 'utf8');
const MASTER = fs.readFileSync(path.join(ROOT, 'samples/나도웹툰/_마스터.ndc'), 'utf8');

(async () => {
  /* ===== 1. 메모 규격 ===== */
  const memo = { to: { file: '나도웹툰_1화.ndc', kind: 'cut', n: 2, m: 1 }, hint: M.hintOf(EP1, { kind: 'cut', n: 2, m: 1 }), body: '팀장 대사를 더 차갑게.\n![](assets/1화_2-1_메모1.jpg)' };
  const txt = M.serialize(memo);
  ok(txt.startsWith('---\nformat: ndc-memo\nto: 나도웹툰_1화.ndc #2-1\nhint: 창밖이 밝다.') && !/done:|title:|device:/.test(txt), '메모 파일: format·to·hint만, 빈 칸·제목·기기는 쓰지 않음(토큰 최소)');
  const back = M.parse(txt);
  ok(back && back.to.kind === 'cut' && back.to.n === 2 && back.to.m === 1 && back.body === memo.body && back.done === '', '메모 읽기·쓰기가 같은 내용으로 돌아옴');
  ok(M.parse('# 그냥 글') === null && M.parse('---\nformat: ndc\n---\n') === null, '메모 형식이 아닌 .md는 null');
  ok(M.parseTo('내 웹툰 1화.ndc 씬3').kind === 'scene' && M.parseTo('내 웹툰 1화.ndc').file === '내 웹툰 1화.ndc' && M.parseTo('a.ndc 장면2').novel, 'to: 화 파일 이름에 공백이 있어도 .ndc까지가 파일, 씬·소설 장면');
  ok(M.serialize({ to: { file: 'a.ndc', kind: 'ep' }, hint: 'x', body: 'b' }).indexOf('hint') < 0, '화 메모에는 hint 없음');
  const d = new Date(2026, 11, 2, 14, 5);
  const p1 = M.fileName({ file: '나도웹툰_1화.ndc', kind: 'cut', n: 2, m: 3, date: d });
  ok(p1 === '메모/나도웹툰_1화_2-3_1202-1405.md', '이름: 메모/화파일_2-3_시각.md (# 없음)');
  ok(M.fileName({ file: '나도웹툰_1화.ndc', kind: 'cut', n: 2, m: 3, date: d, taken: [p1] }) === '메모/나도웹툰_1화_2-3_1202-1405-2.md', '같은 분이면 -2');
  ok(M.fileName({ file: '나도웹툰_1화.ndc', kind: 'cut', n: 2, m: 3, date: d, taken: ['메모/적용함/나도웹툰_1화_2-3_1202-1405.md'] }).endsWith('-2.md'), '적용함으로 옮긴 이름과도 겹치지 않음');
  ok(M.fileName({ file: 'x_1화.ndc', kind: 'scene', n: 2, date: d }) === '메모/x_1화_씬2_1202-1405.md' && M.fileName({ file: 'x_ep1.ndc', kind: 'scene', n: 2, date: d, lang: 'en' }) === 'memo/x_ep1_scene2_1202-1405.md' && M.fileName({ file: 'x_1화.ndc', date: d }) === '메모/x_1화_1202-1405.md', '씬·화 메모 이름, 영어판 memo/');
  ok(M.appliedPath(p1) === '메모/적용함/나도웹툰_1화_2-3_1202-1405.md' && M.appliedPath('memo/a.md') === 'memo/applied/a.md' && M.appliedPath('작품설정.md') === null, '적용함 경로 (폴더 언어 그대로)');
  ok(M.isMemoPath(p1).applied === false && M.isMemoPath('메모/적용함/a.md').applied && !M.isMemoPath('메모/a.png') && !M.isMemoPath('메모/x/y/a.md'), '메모 경로 알아보기');
  const C = require('../cloud/client');
  ok(C.safePath(p1) && C.safePath('메모/적용함/나도웹툰_1화_2-3_1202-1405-2.md'), '메모 경로는 클라우드 경로 규칙(safePath)을 통과');

  // 목차·찾기
  const o = M.outline(EP1);
  ok(!o.novel && o.scenes.length === 2 && o.scenes[0].cuts.length === 3 && o.scenes[0].title === '원룸 · 새벽 2시' && o.scenes[1].cuts[0].hint.startsWith('창밖이 밝다'), '화 파일 목차: 씬·컷·컷 hint(장면 첫 20자)');
  ok(M.locate(back, EP1).status === 'ok', '찾기: 그대로면 ok');
  const shifted = EP1.replace('### #2-1', '### #2-1\n#### 장면\n새로 끼운 컷\n\n### #2-2').replace(/### #2-2\n#### 장면\n모니터에 완성된/, '### #2-3\n#### 장면\n모니터에 완성된');
  const lc = M.locate(back, shifted);
  ok(lc.status === 'moved' && lc.n === 2 && lc.m === 2, '컷을 앞에 끼워 번호가 밀려도 hint로 원래 컷을 찾음(moved)');
  const changed = EP1.replace(/창밖이 밝다\.[^\n]*/, '완전히 다른 장면');
  ok(M.locate(back, changed).status === 'changed', '번호는 있으나 장면이 바뀌면 changed');
  ok(M.locate({ ...back, to: { ...back.to, n: 9 } }, changed).status === 'missing' && M.locate({ ...back, to: { ...back.to, n: 9 } }, changed).kind === 'ep', '못 찾으면 missing → 화 메모로');
  ok(M.locate({ to: { file: 'a', kind: 'scene', n: 2 }, hint: '원룸 · 다음 날 아침' }, EP1).status === 'ok', '씬 메모 찾기 (hint = 장소·시간)');
  const novel = '---\nformat: ndc\nmedium: novel\n---\n\n## 장면 1 · 원룸\n불 꺼진 방.\n민수.\n### 메모\n작가 메모\n\n## 장면 2\n아침이다.';
  const on = M.outline(novel);
  ok(on.novel && on.scenes.length === 2 && on.scenes[0].hint === '불 꺼진 방.' && !on.scenes[0].cuts.length, '소설 화: 장면만, hint = 첫 문단, ### 메모는 컷이 아님');
  // 제목
  const mst = NM.resolveFiles(NM.parse(MASTER), ['나도웹툰_1화.ndc', '나도웹툰_2화.ndc']), eps = NM.episodes(mst);
  const e1 = eps.find(e => e.file === '나도웹툰_1화.ndc');
  ok(M.title(back.to, eps) === `${e1.order}화 · 씬 2 · #2-1` && M.title(back.to, eps, 'en') === `Ep ${e1.order} · Scene 2 · #2-1`, '보이는 제목은 마스터 차례로 계산: "1화 · 씬 2 · #2-1"');
  ok(M.title({ file: 'x.ndc', kind: 'scene', n: 1 }, eps, 'ko', { novel: true }) === 'x · 장면 1', '마스터에 없는 화는 파일 이름, 소설은 장면');
  // 부·작품 전체 메모 (마스터 파일에 붙음)
  const pto = M.parseTo('_마스터.ndc 부2'), wto = M.parseTo('_master.ndc');
  ok(pto.kind === 'part' && pto.n === 2 && wto.kind === 'work' && M.parseTo('_마스터.ndc 씬2') === null && M.parseTo('나도웹툰_1화.ndc').kind === 'ep', 'to: 작품 전체(_마스터.ndc)·부(_마스터.ndc 부2)');
  const pm = { to: pto, hint: M.hintOf(MASTER, pto), body: '2부는 더 어둡게' };
  ok(M.serialize(pm) === '---\nformat: ndc-memo\nto: _마스터.ndc 부2\nhint: 2부 · 위기\n---\n2부는 더 어둡게\n' && M.serialize(pm, 'en').includes('to: _마스터.ndc part2') && M.parse(M.serialize(pm, 'en')).to.kind === 'part', '부 메모: hint = 부 제목 (영어 part2)');
  ok(!M.serialize({ to: wto, hint: 'x', body: 'b' }).includes('hint'), '작품 전체 메모에는 hint 없음');
  ok(M.fileName({ file: '_마스터.ndc', kind: 'part', n: 2, date: d }) === '메모/_마스터_부2_1202-1405.md' && M.fileName({ file: '_마스터.ndc', kind: 'work', date: d }) === '메모/_마스터_1202-1405.md' && C.safePath('메모/_마스터_부2_1202-1405.md'), '부·작품 메모 이름 (클라우드 경로 규칙 통과)');
  const swapped = MASTER.replace('## 1부 · 시작', '## 1부 · 프롤로그\n\n## 1-2부 · 시작');
  ok(M.locate(pm, MASTER).status === 'ok' && M.locate(pm, swapped).status === 'moved' && M.locate(pm, swapped).n === 3, '부를 앞에 끼워 순서가 밀려도 부 제목으로 다시 찾음');
  ok(M.locate({ to: { ...pto, n: 9 }, hint: '없는 부' }, MASTER).kind === 'work' && M.locate({ to: wto }, MASTER).status === 'ok', '부를 못 찾으면 작품 전체 메모로');
  ok(M.title(pto, eps, 'ko', { parts: mst.parts }) === '2부 · 위기' && M.title(pto, eps) === '2부' && M.title(pto, eps, 'en') === 'Part 2' && M.title(wto, eps) === '작품 전체' && M.title(wto, eps, 'en') === 'Whole work', '부·작품 제목');
  ok(M.partsOf(MASTER).length === mst.parts.length && M.partsOf(mst)[1].hint === '2부 · 위기', '부 목록: 마스터 글·읽은 마스터 둘 다 (## 복선 제외)');
  // 매체 판 파일 (같은 폴더의 꼬리 파일 작품_1화_소설.ndc·_영상.ndc, nado-pc 37bdd66)
  ok(M.variantOf('나도웹툰_1화_소설.ndc').base === '나도웹툰_1화.ndc' && M.variantOf('나도웹툰_1화_video.ndc').medium === 'video' && M.variantOf('나도웹툰_1화.ndc') === null && M.variantOf('소설_1화.ndc') === null, '판 파일 알아보기 (_소설·_novel·_영상·_video)');
  ok(JSON.stringify(M.variantsOf('나도웹툰_1화.ndc', ['나도웹툰_1화_영상.ndc', '나도웹툰_1화_소설.ndc', '나도웹툰_2화_소설.ndc']).map(v => v.medium)) === '["novel","video"]', '화의 판 파일 찾기 (다른 화의 판은 빼고)');
  const mst2 = NM.resolveFiles(NM.parse(MASTER), ['나도웹툰_1화.ndc', '나도웹툰_1화_소설.ndc', '나도웹툰_1화_영상.ndc', '나도웹툰_2화.ndc']);
  ok(NM.episodes(mst2).every(e => !M.variantOf(e.file)), '판 파일은 마스터 차례에 따로 잡히지 않음');
  ok(M.title(M.parseTo('나도웹툰_1화_소설.ndc 씬2'), eps) === `${e1.order}화 소설 판 · 장면 2` && M.title(M.parseTo('나도웹툰_1화_영상.ndc #2-3'), eps) === `${e1.order}화 영상 판 · 씬 2 · #2-3` && M.title(M.parseTo('나도웹툰_1화_novel.ndc'), eps, 'en') === `Ep ${e1.order} (novel)`, '판 메모 제목: "1화 소설 판 · 장면 2" (소설 판은 씬 대신 장면)');
  const done = M.parse(M.serialize({ ...back, done: 'ai' }));
  ok(done.done === 'ai' && M.serialize({ ...back, done: 'field' }, 'en').includes('done: memo') && M.parse(M.serialize({ ...back, done: 'seen' }, 'en')).done === 'seen', 'done: 적용한 방법 (한/영)');

  /* ===== 2. 클라우드: 폰 메모 + PC 화 고침 = 충돌 없음 ===== */
  const { createApp } = require('../server/core');
  const { createStore } = require('../server/store');
  const mock = require('../server/providers/mock');
  const { createCloud } = require('../cloud/server');
  const { createCloudStore } = require('../cloud/store');
  const { createVault } = require('../cloud/crypto');
  let clock = 1_800_000_000_000;
  const cloud = createCloud({ store: createCloudStore(), vault: createVault(require('crypto').randomBytes(32)), now: () => clock });
  const handle = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud });
  const fetchApp = (url, init = {}) => handle(new Request(url, init));
  const API = 'http://localhost';
  const enc = s => new TextEncoder().encode(s);
  async function login(device) { const c = C.createClient({ api: API, fetch: fetchApp }); const { devCode } = await c.start('w@example.com'); const j = await c.verify('w@example.com', devCode, device, device === 'pc' ? undefined : ['cloud']); clock += 61000; return { c, j }; }
  async function putAll(c, id, base, files) {
    const ch = [];
    for (const [p, s] of Object.entries(files)) { const b = typeof s === 'string' ? enc(s) : s, h = await C.sha256(b); if ((await c.missing([h])).missing.length) await c.put(h, b); ch.push({ path: p, h: s === null ? null : h }); }
    return c.commit(id, base, ch);
  }
  const pc = await login('pc'), ph = await login('휴대폰 · SM-S916N');
  const { id } = await pc.c.createWork('나도웹툰');
  let r = await putAll(pc.c, id, 0, { '_마스터.ndc': MASTER, '나도웹툰_1화.ndc': EP1, '나도웹툰_2화.ndc': EP1.replace('episode: 1', 'episode: 2'), 'assets/a.png': new Uint8Array([1, 2, 3]),
    '나도웹툰_1화_소설.ndc': '---\nformat: ndc\nmedium: novel\n---\n\n## 장면 1 · 원룸\n불 꺼진 방에 모니터 불빛만 남아 있었다.\n\n## 장면 2 · 회사\n팀장이 원고를 넘겼다.\n' });
  const base = r.rev;
  const r2 = await putAll(pc.c, id, base, { '나도웹툰_1화.ndc': EP1 + '\n' });
  const r3 = await putAll(ph.c, id, base, { [p1]: txt });
  ok(r3.conflicts.length === 0 && r3.files[p1] && r3.files['나도웹툰_1화.ndc'].h === r2.files['나도웹툰_1화.ndc'].h, '폰이 낡은 기준 판으로 메모를 올려도 PC의 화 고침과 충돌 없이 둘 다 남음');
  const mtxt = await ph.c.file(id, r3.files[p1].h);
  ok(M.parse(new TextDecoder().decode(mtxt)).to.n === 2, '클라우드에서 받은 메모를 다시 읽음');
  const ap = M.appliedPath(p1), h1 = r3.files[p1].h;
  ok((await pc.c.missing([h1])).missing.length === 0, '적용함으로 옮길 때 같은 내용은 다시 올리지 않음(이미 있음)');
  const r4 = await pc.c.commit(id, r3.rev, [{ path: p1, h: null }, { path: ap, h: h1 }]);
  ok(!r4.files[p1] && r4.files[ap] && !r4.conflicts.length, 'PC가 메모를 적용함으로 옮김 (한 번에 확정)');
  const r5 = await putAll(ph.c, id, r3.rev, { [p1]: txt.replace('차갑게', '더 차갑게') });
  ok(r5.files[p1] && r5.files[ap], '옮긴 뒤 폰이 옛 메모를 고치면 고침이 이겨 되살아남(잃는 것 없음)');

  /* ===== 3. 앱 화면 ===== */
  require('../phone/build').build();
  const DIST = path.join(ROOT, 'dist', 'phone');
  let html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  html = html.replace(/<script src="([\w.-]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(DIST, f), 'utf8') + '</script>');
  ok(!/<script src="(?!cloud\/)/.test(html) && fs.existsSync(path.join(DIST, 'sw.js')) && /nadomemo-[0-9a-f]{10}/.test(fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8')) && fs.existsSync(path.join(DIST, 'icon-192.png')), '묶기: dist/phone 에 화면·엔진·서비스 워커(판 번호)·아이콘');
  const man = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
  ok(man.name === '나도메모' && man.display === 'standalone' && man.icons.some(i => i.sizes === '512x512'), '설치형 웹앱 manifest');
  ok(!/김|igokim|atr2023/.test(fs.readFileSync(path.join(ROOT, 'phone/index.html'), 'utf8').replace(/atr2023korea\.workers\.dev/g, '')), '개인 이름·메일 없음(서버 주소 제외)');

  const fetched = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://nadotool.com/memo/', beforeParse(w) {
    w.localStorage.setItem('nadomemo', JSON.stringify({ token: ph.j.token, email: 'w@example.com', api: API, lang: 'ko' }));
    w.fetch = (u, o) => { fetched.push(u); return fetchApp(u, o); };
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true });
    w.Blob = Blob; w.URL.createObjectURL = () => 'blob:x';
  } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  const I = run('I18N');
  const ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => k in I.en), `번역 짝: 한국어 ${ko.length}개 = 영어 ${en.length}개`);
  const src = fs.readFileSync(path.join(ROOT, 'phone/index.html'), 'utf8');
  const used = [...new Set([...src.matchAll(/(?:data-i18n(?:-ph)?|data-tip-key)="([\w.]+)"|(?:(?<![\w.])t\(|key:|tip: |'data-tip-key': )'([\w.]+)'/g)].map(m => m[1] || m[2]))];
  // 'tree.variant.' + 매체 처럼 앞부분만 쓰는 키는 그 앞부분으로 시작하는 키가 있으면 된다
  const missing = used.filter(k => !(k in I.ko) && !(/\.$/.test(k) && ko.some(x => x.startsWith(k))));
  ok(!missing.length, '쓰는 문구 키가 모두 사전에 있음' + (missing.length ? ': ' + missing.join(', ') : ''));
  ok(await until(() => $$('#works .card').length === 1), '첫 화면: 클라우드 작품 목록');
  const cnt = b => Number(b.querySelector('.ct').textContent || 0);
  const PICTO = /[\p{Extended_Pictographic}\u2190-\u21FF\u2500-\u27BF\u2B00-\u2BFF]/u;
  ok(!PICTO.test(Object.values(I.ko).join('') + Object.values(I.en).join('')) && !PICTO.test(src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')), '이모지·그림 기호 없음 (대표님 규칙: 이모지 아이콘 금지, 선 아이콘만)');
  const allBtnTip = () => $$('button').every(b => b.dataset.tipKey && I.ko[b.dataset.tipKey] && I.en[b.dataset.tipKey]);
  ok(allBtnTip(), '모든 버튼에 말풍선(한/영)');
  ok(await until(() => /메모 1/.test($('#works').textContent)), '작품 카드에 적용 안 된 메모 수');
  ok($('#b-sync').dataset.state === 'ok' && $('#b-sync svg.ic') && $('#b-sync').getAttribute('aria-label') === '모두 올림', '상태: 구름+체크 선 아이콘 (모두 올림)');
  // 말풍선: 길게 누르기
  const pev = type => Object.assign(new w.Event(type, { bubbles: true }), { pointerType: 'touch' });
  w.document.querySelector('#b-reload').dispatchEvent(pev('pointerdown'));
  await wait(600);
  ok(!$('#tip').hidden && $('#tip').textContent.startsWith('새로 고침'), '길게 누르면 말풍선(이름 + 사용법)');
  w.document.dispatchEvent(pev('pointerup')); await wait(1000);
  // 작품 열기 → 목차
  $$('#works .card button.pri')[0].click();
  ok(await until(() => $$('#tree .node').length >= 2), '작품 화면: 마스터 차례대로 화 목록');
  const epBtn = $$('#tree .node').find(b => b.textContent.includes('들킨') || b.textContent.startsWith(e1.order + '화'));
  const epNode = $$('#tree .node').find(b => b._node && b._node.file === '나도웹툰_1화.ndc');
  ok(epNode && cnt(epNode) === 1, '목차의 화에 메모 수');
  epNode.click();
  ok(await until(() => $$('#tree .node').some(b => b._node && b._node.kind === 'scene')), '화를 누르면 그 화 파일만 받아 씬을 펼침');
  ok($('#memo-title').textContent === `${e1.order}화` && !$('#editor').hidden, '화를 고르면 메모장, 제목 자동');
  const sc2 = $$('#tree .node').find(b => b._node && b._node.kind === 'scene' && b._node.n === 2);
  sc2.querySelector('.tw').click();
  ok(await until(() => $$('#tree .node').some(b => b._node && b._node.kind === 'cut' && b._node.n === 2 && b._node.m === 1)), '씬을 펼치면 컷');
  const cut = $$('#tree .node').find(b => b._node && b._node.kind === 'cut' && b._node.n === 2 && b._node.m === 1);
  cut.click(); await wait();
  ok($('#memo-title').textContent === `${e1.order}화 · 씬 2 · #2-1` && $('#memo-hint').textContent.includes('창밖이 밝다'), '컷 메모장 제목 "1화 · 씬 2 · #2-1"과 그 컷 글');
  ok($$('#memo-list .mc').length === 2 && $$('#memo-list .mc.done').length === 1 && $('#memo-list').textContent.includes('더 차갑게') && $('#memo-list .mc.done').textContent.includes('적용됨'), '그 컷의 기존 메모 보기 (적용한 메모는 흐리게 ✓ 적용됨, 고치기·지우기 없음)');
  ok(!$('#memo-list .mc.done button'), '적용한 메모는 고치기·지우기 버튼 없음');
  ok(allBtnTip(), '작품 화면의 모든 버튼(목차·메모 카드)에도 말풍선');
  // 새 메모 저장 → 올리기
  $('#memo-text').value = '여기서 컷을 하나 더 넣자';
  $('#b-save').click(); await wait(150);
  ok($('#b-sync').dataset.state === 'up' && $('#b-sync').textContent === '1' && Object.keys((await ph.c.manifest(id)).files).filter(p => M.isMemoPath(p) && !M.isMemoPath(p).applied).length === 1, '저장만 하면 폰에만 두고 저절로 올리지 않음 (구름에 숫자 1)');
  $('#b-sync').click();
  ok(await until(async () => { const mf = await ph.c.manifest(id); return Object.keys(mf.files).filter(p => M.isMemoPath(p) && !M.isMemoPath(p).applied).length === 2; }), '구름 버튼을 누르면 메모 파일이 클라우드에 올라감');
  const mf = await ph.c.manifest(id);
  const np = Object.keys(mf.files).find(p => M.isMemoPath(p) && !M.isMemoPath(p).applied && p !== p1);
  const nm = M.parse(new TextDecoder().decode(await ph.c.file(id, mf.files[np].h)));
  ok(/^메모\/나도웹툰_1화_2-1_\d{4}-\d{4}\.md$/.test(np) && nm.to.n === 2 && nm.to.m === 1 && nm.hint.startsWith('창밖이 밝다') && nm.body === '여기서 컷을 하나 더 넣자', '올라간 메모: 이름·to·hint·본문');
  ok(mf.files['나도웹툰_1화.ndc'].h === r2.files['나도웹툰_1화.ndc'].h, '폰은 화 파일을 고치지 않음');
  ok(await until(() => $$('#memo-list .mc').length === 3 && cnt(cut) === 2), '저장 뒤 메모 목록·메모 수 갱신');
  // 음성: 브라우저가 지원하지 않으면 가운데 창
  $('#b-mic').click(); await wait();
  ok(!$('#dlg-back').hidden && $('#dlg').classList.contains('bad') && $('#dlg').textContent.includes('키보드'), '말로 쓰기를 못 쓰면 가운데 창으로 키보드 마이크 안내');
  $('#dlg .btns button').click(); await wait();
  // 음성 지원: 받아 적기 + 기호
  let recog = null;
  w.webkitSpeechRecognition = class { constructor() { recog = this; } start() { } stop() { } };
  $('#memo-text').value = '';
  $('#b-mic').click();
  ok(recog && recog.lang === 'ko-KR' && $('#b-mic').textContent.includes('그만'), '말로 쓰기: 한국어로 듣기 시작');
  recog.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: '팀장이 들어온다 마침표 줄 바꿈 민수 놀람' }], { isFinal: true })] });
  ok($('#memo-text').value === '팀장이 들어온다.\n민수 놀람', '말한 글이 메모에 적히고 "마침표"·"줄 바꿈"은 기호로');
  // 안드로이드식: 앞을 품은 확정본이 여러 번 와도 되풀이되지 않음 (2026-12-03 대표님 폰에서 "내가 내가 보기에는 내가 보기에는…")
  const fin = s => Object.assign([{ transcript: s }], { isFinal: true }), mid = s => Object.assign([{ transcript: s }], { isFinal: false });
  recog.onend(); $('#memo-text').value = '앞 메모';
  $('#memo-text').setSelectionRange(4, 4);
  const said = [fin('내가'), fin('내가 보기에는'), fin('내가 보기에는 눈이')];
  for (let i = 1; i <= said.length; i++) recog.onresult({ resultIndex: i - 1, results: said.slice(0, i) });
  recog.onresult({ resultIndex: 0, results: [...said, fin('내가'), mid('없나')] });
  ok($('#memo-text').value === '앞 메모 내가 보기에는 눈이', '안드로이드 음성: 앞을 품은 확정본은 갈아 끼워 한 번만 적힘');
  recog.onend(); recog.onresult({ resultIndex: 0, results: [fin('다음 말')] });
  ok($('#memo-text').value === '앞 메모 내가 보기에는 눈이 다음 말', '다시 듣기 시작하면 지금 글 끝에 이어 적음');
  // 설정 "말로 쓰기 고쳐 적기" (2026-12-03 대표님: "눈까리"가 "눈깔이"로 적힘)
  $('#b-set').click(); await wait();
  $$('#dlg button').find(b => b.dataset.tipKey === 'tip.fixAdd').click();
  const fx = $('#p-fixes .fix'); fx.children[0].value = '눈깔이'; fx.children[1].value = '눈까리'; fx.children[1].dispatchEvent(new w.Event('change'));
  ok(JSON.stringify(w.eval('prefs.fixes')) === '[{"from":"눈깔이","to":"눈까리"}]' && allBtnTip(), '설정: 바꿀 말 한 줄 더해 저장 (버튼마다 말풍선)');
  recog.onend(); $('#memo-text').value = ''; recog.onresult({ resultIndex: 0, results: [fin('너 눈깔이 삐었지')] });
  ok($('#memo-text').value === '너 눈까리 삐었지', '말로 쓸 때 고쳐 적기 목록대로 바꿔 적음');
  $$('#dlg button').find(b => b.dataset.tipKey === 'tip.fixDel').click();
  ok(JSON.stringify(w.eval('prefs.fixes')) === '[]', '지우기로 그 줄을 목록에서 뺌');
  $$('#dlg button').find(b => b.dataset.tipKey === 'tip.close').click(); await wait();
  $('#b-mic').click();
  ok($('#b-mic').textContent.includes('말로 쓰기'), '다시 누르면 그만 듣기');
  // 오프라인: 쌓아 두었다가 올리기
  Object.defineProperty(w.navigator, 'onLine', { value: false, configurable: true });
  $('#memo-text').value = '지하철에서 쓴 메모';
  $('#b-save').click(); await wait(100);
  ok($('#b-sync').dataset.state === 'off' && $('#b-sync').textContent === '1', '인터넷이 없으면 구름+빗금 + 올릴 메모 수');
  Object.defineProperty(w.navigator, 'onLine', { value: true, configurable: true });
  w.dispatchEvent(new w.Event('online'));
  w.dispatchEvent(new w.Event('online')); await wait(150);
  ok($('#b-sync').dataset.state === 'up' && $('#b-sync').textContent === '1', '인터넷이 다시 돼도 저절로 올리지 않음 (자동 동기화 없음)');
  $('#b-sync').click();
  ok(await until(async () => Object.keys((await ph.c.manifest(id)).files).filter(p => M.isMemoPath(p)).length === 4), '구름 버튼을 누르면 한 번 올림');
  // 부·작품 전체도 고를 수 있음
  const workNode = $$('#tree .node').find(b => b._node && b._node.kind === 'work');
  const partNode = $$('#tree .node').find(b => b._node && b._node.kind === 'part' && b._node.n === 1);
  ok(workNode && partNode && $$('#tree .node')[0] === workNode && cnt(workNode) > 0, '목차 맨 위에 작품 전체, 부도 목차 줄 (작품 전체 📝 = 모든 메모)');
  ok((cnt(partNode) > 0) === mst.parts[0].eps.some(e => e.file === '나도웹툰_1화.ndc'), '부의 메모 수는 그 부의 화 메모까지 셈');
  partNode.click(); await wait();
  ok($('#memo-title').textContent === mst.parts[0].title && $('#memo-hint').textContent === '이 부 전체에 남기는 메모' && !$('#editor').hidden, '부를 고르면 메모장, 제목은 부 제목');
  $('#memo-text').value = '1부는 더 밝게';
  $('#b-save').click();
  await wait(100); $('#b-sync').click(); // 올리기는 구름 버튼을 누를 때만
  let pp = null;
  ok(await until(async () => { const f = (await ph.c.manifest(id)).files; pp = Object.keys(f).find(p => /^메모\/_마스터_부1_/.test(p)); return !!pp; }), '부 메모가 클라우드에 올라감');
  const pmm = M.parse(new TextDecoder().decode(await ph.c.file(id, (await ph.c.manifest(id)).files[pp].h)));
  ok(pmm.to.kind === 'part' && pmm.to.file === '_마스터.ndc' && pmm.to.n === 1 && pmm.hint === M.normHint(mst.parts[0].title), '부 메모: to _마스터.ndc 부1, hint = 부 제목');
  workNode.click(); await wait();
  ok($('#memo-title').textContent === '작품 전체', '작품 전체를 고르면 "작품 전체" 메모장');
  $('#memo-text').value = '전체적으로 대사를 줄이자';
  $('#b-save').click();
  await wait(100); $('#b-sync').click(); // 올리기는 구름 버튼을 누를 때만
  ok(await until(async () => Object.keys((await ph.c.manifest(id)).files).some(p => /^메모\/_마스터_\d{4}-\d{4}\.md$/.test(p))), '작품 전체 메모가 클라우드에 올라감');
  ok(allBtnTip(), '부·작품 목차 줄에도 말풍선');
  // 매체 판: 화 아래 [소설 판] 줄 → 펼치면 장면, 메모 제목 "1화 소설 판 · 장면 2"
  ok(!$$('#tree .node').some(b => b._node && b._node.kind === 'ep' && b._node.file === '나도웹툰_1화_소설.ndc' && b.parentElement === $('#tree')), '소설 판 파일은 따로 된 화로 나오지 않음');
  const vNode = $$('#tree .node').find(b => b._node && b._node.file === '나도웹툰_1화_소설.ndc' && b._node.kind === 'ep');
  ok(vNode && vNode.textContent.includes('소설 판'), '화를 펼치면 그 아래 [소설 판] 줄');
  vNode.querySelector('.tw').click();
  ok(await until(() => $$('#tree .node').some(b => b._node && b._node.file === '나도웹툰_1화_소설.ndc' && b._node.kind === 'scene' && b._node.n === 2)), '소설 판을 펼치면 장면');
  const vs = $$('#tree .node').find(b => b._node && b._node.file === '나도웹툰_1화_소설.ndc' && b._node.kind === 'scene' && b._node.n === 2);
  ok(vs.textContent.startsWith('장면 2'), '소설 판 목차 줄은 "장면 N"');
  vs.click(); await wait();
  ok($('#memo-title').textContent === `${e1.order}화 소설 판 · 장면 2`, '소설 판 장면 메모 제목 자동');
  $('#memo-text').value = '팀장 장면을 더 길게';
  $('#b-save').click();
  await wait(100); $('#b-sync').click(); // 올리기는 구름 버튼을 누를 때만
  let vp = null;
  ok(await until(async () => { const f = (await ph.c.manifest(id)).files; vp = Object.keys(f).find(p => /^메모\/나도웹툰_1화_소설_장면2_/.test(p)); return !!vp; }), '소설 판 메모가 클라우드에 올라감 (메모/나도웹툰_1화_소설_장면2_…)');
  const vmm = M.parse(new TextDecoder().decode(await ph.c.file(id, (await ph.c.manifest(id)).files[vp].h)));
  ok(vmm.to.file === '나도웹툰_1화_소설.ndc' && vmm.to.kind === 'scene' && vmm.to.novel && vmm.hint === '팀장이 원고를 넘겼다.', '판 메모: to 나도웹툰_1화_소설.ndc 장면2, hint = 장면 첫 문단');
  ok(await until(() => cnt(epNode) >= 3), '판 메모도 원래 화의 메모 수에 셈');
  // 폰 실기기 시험에서 찾은 6개 (569b0cf)
  {
    // 4) 마스터에만 있고 화 파일이 없는 화(3·4·5화)도 목차에 흐린 줄 (누를 수 없음)
    const todo = $$('#tree .node.todo');
    ok(todo.length === 3 && todo[0].textContent.includes('들킨 비밀') && todo[0].textContent.includes('아직 안 쓴 화 (메모는 위의 부에)') && todo.every(x => x.tagName === 'DIV'), '아직 안 쓴 화(3·4·5화)도 목차에 흐린 줄로, 누를 수 없음');
    // 1) [고치기]: [새 메모]는 글 칸 위 #edit-bar 안 ([저장]과 같은 줄에 없음)
    cut.click(); await wait();
    const live = $$('#memo-list .mc:not(.done)').find(c => c.querySelector('[data-tip-key="tip.edit"]'));
    live.querySelector('[data-tip-key="tip.edit"]').click(); await wait();
    ok(!$('#edit-bar').hidden && $('#edit-bar').contains($('#b-new')) && !$('#b-save').parentElement.contains($('#b-new')) && $('#memo-text').value !== '', '[고치기]: 글 칸 위에 "고치는 중"과 [새 메모], [저장] 줄에는 [새 메모]가 없음');
    $('#b-new').click(); await wait();
    ok($('#edit-bar').hidden && $('#memo-text').value === '', '[새 메모]를 누르면 빈 메모장, 고치는 중 표시 숨김');
    // 3) 아직 클라우드에 없는 메모(올릴 차례에만) 지우기 → "되살릴 수 없어요", 클라우드에 있는 메모는 예전 문구
    $('#memo-text').value = '아직 안 올린 메모'; $('#b-save').click(); await wait(150);
    const localCard = $$('#memo-list .mc').find(c => c.textContent.includes('아직 안 올린 메모'));
    localCard.querySelector('[data-tip-key="tip.del"]').click(); await wait();
    ok(!$('#dlg-back').hidden && $('#dlg').classList.contains('bad') && $('#dlg').textContent.includes('지우면 되살릴 수 없어요'), '올리기 전 메모 지우기: 가운데 창 "되살릴 수 없어요" (빨간 창)');
    $$('#dlg button').find(b => b.dataset.tipKey === 'tip.delYes').click(); await wait(500);
    const cloudCard = $$('#memo-list .mc:not(.done)').find(c => c.textContent.includes('여기서 컷을 하나 더 넣자'));
    cloudCard.querySelector('[data-tip-key="tip.del"]').click(); await wait();
    ok(!$('#dlg-back').hidden && $('#dlg').textContent.includes('지난 판에서 되살릴 수 있어요') && !$('#dlg').textContent.includes('되살릴 수 없어요'), '클라우드에 있는 메모 지우기: 예전 문구 "지난 판에서 되살릴 수 있어요"');
    $$('#dlg button').find(b => b.dataset.tipKey === 'tip.cancel').click(); await wait(500);
    ok(w.eval('S.queue.length') === 0, '지운 로컬 메모는 올릴 차례에서도 빠짐');
    // 2) 창이 열린 채 폰 [뒤로](popstate) → 창만 닫히고 화면은 그대로
    const v0 = w.eval('S.view');
    $('#b-set').click(); await wait();
    ok(!$('#dlg-back').hidden, '설정 창 열림');
    w.dispatchEvent(new w.PopStateEvent('popstate', { state: null })); await wait();
    ok($('#dlg-back').hidden && w.eval('S.view') === v0, '창이 열린 채 [뒤로] → 창만 닫히고 뒤 화면은 그대로');
    $('#b-set').click(); await wait();
    $$('#dlg button').find(b => b.dataset.tipKey === 'tip.close').click(); await wait(600);
    ok($('#dlg-back').hidden && w.eval('S.view') === v0 && !w.eval('DLG.pop'), '버튼으로 닫아도 창이 쌓은 기록만 되돌리고 화면은 그대로');
    // 5) 창은 맨 위부터 (마지막 버튼에 포커스를 줘도 스크롤하지 않음)
    ok(/focus\(\{ preventScroll: true \}\); box\.scrollTop = 0/.test(fs.readFileSync(path.join(ROOT, 'phone/index.html'), 'utf8')), '창은 맨 위부터 (포커스에 preventScroll, scrollTop 0)');
  }
  // 그림 폴더
  $('#b-back').click(); await until(() => $$('#works .card').length === 1);
  $$('#works .card button')[0].click();
  ok(await until(() => $$('#assets .cell').length === 1 && $('#assets-sum').textContent.includes('그림 1개')), '그림 폴더: assets 그림 목록');
  ok(allBtnTip(), '그림 폴더 버튼 말풍선');
  ok($('#h-title').textContent === '나도웹툰 · 그림' && !$('#h-title').textContent.includes('assets'), '그림 화면 제목 "작품 · 그림" (assets 아님)');
  // 영상: 창 안에서 바로 재생 (2026-12-03 대표님 "응, 만들어")
  { const mf0 = await pc.c.manifest(id); await putAll(pc.c, id, mf0.rev, { 'assets/영상1.mp4': new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]) }); }
  $('#b-back').click(); await until(() => $$('#works .card').length === 1);
  $$('#works .card button')[0].click();
  ok(await until(() => $$('#assets .cell').length === 2), '그림 폴더에 영상도 보임');
  $$('#assets .cell').find(c => c.textContent.includes('영상1.mp4')).click();
  ok(await until(() => { const v = $('#dlg video.big'); return v && v.hasAttribute('controls') && v.hasAttribute('playsinline') && /^blob:/.test(v.getAttribute('src')); }), '영상을 누르면 창 안에서 바로 재생 (재생 단추·화면 안 재생)');
  $$('#dlg button').find(b => b.dataset.tipKey === 'tip.close').click(); await wait();
  // 소설 이어 읽기 (2026-12-03 대표님: 동기화한 소설만, 모든 화를 한 번에 이어 보기)
  let scrolled = null; w.Element.prototype.scrollIntoView = function () { scrolled = this; };
  const rev0 = (await ph.c.manifest(id)).rev, q0 = w.eval('S.queue.length');
  $('#b-back').click(); await until(() => $$('#works .card').length === 1);
  const readBtn = () => $$('#works .card button').find(b => b.dataset.tipKey === 'tip.read');
  ok(await until(() => readBtn() && !readBtn().hidden), '소설 판이 클라우드에 있는 작품에 [이어 읽기] 버튼');
  readBtn().click();
  ok(await until(() => $$('#read p[data-k]').length === 2), '이어 읽기: 화 순서대로 소설 판 글을 문단으로');
  const eps0 = NM.episodes(NM.resolveFiles(NM.parse(MASTER), ['나도웹툰_1화.ndc', '나도웹툰_2화.ndc']));
  ok($$('#read section.ep').length === eps0.length && $$('#read section.ep h2')[0].textContent.startsWith(`${eps0[0].order}화`), '마스터의 모든 화가 차례대로 (화 제목)');
  ok($('#read').textContent.includes('불 꺼진 방에 모니터 불빛만 남아 있었다.') && $$('#read .scene hr').length === 1 && $$('#read .scene .muted').map(x => x.textContent).join() === '원룸,회사', '장면 이름은 작게, 둘째 장면부터 구분선');
  ok($('#read').textContent.includes(`${eps0[1].order}화 소설은 아직 클라우드에 없어요`), '소설 판이 아직 없는 화는 [동기화] 안내만');
  ok(!$('#v-read').hidden && allBtnTip(), '읽기 화면 버튼마다 말풍선');
  const fs0 = $('#read').style.fontSize; $('#b-rbig').click(); $('#b-rgap').click();
  ok($('#read').style.fontSize !== fs0 && w.eval('prefs.readSize') === 3 && w.eval('prefs.readGap') === 2, '글자 크게·줄 간격 (이 폰에 기억)');
  $('#b-rsmall').click(); $('#b-rgap').click(); $('#b-rgap').click();
  ok((await ph.c.manifest(id)).rev === rev0 && w.eval('S.queue.length') === q0 && $('#b-sync').dataset.state === 'ok', '읽기만 함 — 아무것도 올리지 않음 (자동 동기화 없음)');
  // 클라우드에 없는 작품(지워졌거나 다른 계정)의 메모가 다른 메모 올리기까지 막지 않음 (8a9d936, 대표님 폰 실기기에서 발견)
  {
    const revA = (await ph.c.manifest(id)).rev;
    const live = M.serialize({ to: { file: '나도웹툰_1화.ndc', kind: 'ep' }, body: '살아 있는 작품 메모' });
    await w.eval(`(async () => { S.queue.push({ work: 'no-such-work-9z', path: '메모/없는작품_1화_1203-0900.md', text: 'x', m: Date.now() }, { work: ${JSON.stringify(id)}, path: '메모/나도웹툰_1화_1203-0901.md', text: ${JSON.stringify(live)}, m: Date.now() }); await kv.set('q', S.queue); renderSync(); })()`);
    ok($('#b-sync').textContent === '2', '올릴 차례: 없는 작품 메모 1개 + 있는 작품 메모 1개');
    $('#b-sync').click();
    ok(await until(async () => (await ph.c.manifest(id)).rev > revA), '없는 작품 메모가 있어도 있는 작품 메모는 올라감 (rev 오름)');
    ok(await until(() => !$('#dlg-back').hidden && $('#dlg h2')?.textContent === '메모 1개는 올리지 못했어요'), '가운데 창: "메모 1개는 올리지 못했어요"');
    ok(w.eval('S.queue.length') === 1 && w.eval('S.queue[0].work') === 'no-such-work-9z', '못 올린 메모만 올릴 차례에 남음');
    ok(['tip.lostDrop', 'tip.lostKeep'].every(k => $$('#dlg button').some(b => b.dataset.tipKey === k)), '창 버튼: [올릴 차례에서 빼기]·[그대로 두기] (말풍선)');
    $$('#dlg button').find(b => b.dataset.tipKey === 'tip.lostDrop').click();
    ok(await until(() => w.eval('S.queue.length') === 0 && $('#b-sync').dataset.state === 'ok'), '[올릴 차례에서 빼기]: 그 메모만 지우고 구름은 "모두 올림"');
  }
  // 예전 소설 작품(작품설정 medium: novel) — 나도리: 24살 신입 드라마 작가
  const nid = (await pc.c.createWork('나도리의 첫 대본')).id;
  const NMASTER = '---\nformat: ndc-master\nversion: 0.3\ntitle: 나도리의 첫 대본\nlang: ko\n---\n\n## 1부 · 신입\n\n### 1화 · 첫 출근\n- 요약: 24살 신입 드라마 작가 나도리가 첫 회의에 들어간다\n\n### 2화 · 코스프레\n- 요약: 세일러복은 코스프레였다\n\n### 3화 · 첫 방송\n- 요약: 첫 방송 날\n';
  const NEP = n => `---\nformat: ndc\nepisode: ${n}\nlang: ko\n---\n\n<!-- 나도콘티 소설: 한 줄 = 한 문단. 구조는 _마스터.ndc -->\n\n`;
  await putAll(pc.c, nid, 0, { '_마스터.ndc': NMASTER, '작품설정.md': '---\nformat: ndc-setting\nmedium: novel\nlang: ko\n---\n',
    '나도리의첫대본_1화.ndc': NEP(1) + '나도리는 스물네 살, 오늘이 첫 출근이다.\n"나도… 할 수 있을까?"\n\\# 이건 샵으로 시작하는 문단\n![](assets/a.png)\n### 메모\n작가만 보는 메모\n\n## 장면 2 · 회의실 · 오전\n선배 작가가 대본을 넘겼다.\n',
    '나도리의첫대본_2화.ndc': NEP(2) + '세일러복은 코스프레였다.\n' });
  $('#b-back').click();
  ok(await until(() => $$('#works .card').length === 2 && $$('#works .card').filter(c => [...c.querySelectorAll('button')].some(b => b.dataset.tipKey === 'tip.read' && !b.hidden)).length === 2), '예전 소설 작품(작품설정 medium: novel)도 [이어 읽기]');
  w.eval(`prefs.readPos = { [${JSON.stringify(nid)}]: '1:0' }`);
  $$('#works .card').find(c => c.textContent.includes('나도리의 첫 대본')).querySelector('[data-tip-key="tip.read"]').click();
  ok(await until(() => $$('#read p[data-k]').length === 5), '소설 작품: 화 파일 글을 차례로');
  const ntext = $('#read').textContent;
  ok(ntext.includes('# 이건 샵으로 시작하는 문단') && !ntext.includes('\\#') && !ntext.includes('작가만 보는 메모') && !ntext.includes('나도콘티 소설') && !ntext.includes('assets/a.png') && !ntext.includes('format:'), '머리말·주석·### 메모·그림 줄은 빼고, \\ 붙은 문단은 \\ 떼고');
  ok(ntext.includes('3화 소설은 아직 클라우드에 없어요') && $$('#read section.ep').length === 3, '클라우드에 없는 화는 안내');
  ok(scrolled && scrolled.dataset.k === '1:0' && $('#toast').textContent === '지난번에 읽던 곳이에요', '지난번에 읽던 곳(2화 첫 문단)으로');
  $('#b-rtop').click();
  ok(w.eval(`prefs.readPos[${JSON.stringify(nid)}]`) === '', '[처음부터]는 읽던 곳을 지움');
  // 덩어리 나누기·화 고르기 (순수 함수)
  ok(JSON.stringify(w.eval(`novelParas('---\\nmedium: novel\\n---\\n## 장면 1\\n가\\n### 메모\\n나\\n## 장면 2 · 밤\\n다')`)) === '[{"scene":"","first":true},{"p":"가"},{"scene":"밤","first":false},{"p":"다"}]', 'novelParas: 장면·문단·메모 나누기');
  ok(JSON.stringify(w.eval(`novelPlan([{ file: 'a_1화.ndc' }, { file: 'a_2화.ndc' }, {}], { 'a_1화.ndc': {}, 'a_1화_소설.ndc': {}, 'a_2화.ndc': {} }, false).map(x => x.file)`)) === '["a_1화_소설.ndc","",""]', 'novelPlan: 웹툰 작품은 소설 판만');
  // 19세 작품은 먼저 묻기
  $('#b-back').click(); await until(() => $$('#works .card').length === 2);
  w.eval(`openRead({ id: ${JSON.stringify(nid)}, name: 'x', rating: '19' })`); await wait();
  ok(!$('#dlg-back').hidden && $('#dlg').textContent.includes('19세 작품이에요') && w.eval('S.view') === 'works', '19세 작품은 읽기 전에 묻기 (성인 설정이 꺼져 있을 때)');
  $$('#dlg button').find(b => b.dataset.tipKey === 'tip.cancel').click(); await wait();
  // 로그인 만료 → 가운데 창
  w.eval("prefs.token = 'bad'; makeClient()");
  $('#b-reload') && w.eval('showWorks()'); await wait(150);
  ok(!$('#dlg-back').hidden && $('#dlg').textContent.includes('다시 로그인'), '로그인이 끝나면 가운데 창으로 다시 로그인 안내');
  dom.window.close();
  // 시험용 ?api=same: localhost 에서만 그 주소를 서버로 (다른 곳에서는 무시 — 링크로 로그인을 딴 서버에 보내지 못하게)
  const apiAt = async url => { const d2 = new JSDOM(html, { runScripts: 'dangerously', url, beforeParse(x) { x.fetch = async () => ({ ok: false, status: 401, headers: { get: () => 'application/json' }, json: async () => ({ error: 'no_auth' }) }); } }); await wait(80); const a = d2.window.eval('apiOf()'); d2.window.close(); return a; };
  // 시험 모드 구글 로그인(phone/serve.js 의 /dev-login): 돌아온 #login=열쇠 로 토큰을 한 번 받아 로그인, #loginerr 는 가운데 창
  const asked = [];
  const d3 = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost:8080/#login=k1', beforeParse(x) {
    x.localStorage.setItem('nadomemo', JSON.stringify({ api: 'http://localhost:8080' }));
    x.TextEncoder = TextEncoder; x.TextDecoder = TextDecoder;
    x.fetch = async u => { asked.push(String(u)); const j = String(u).includes('/dev-login/take?key=k1') ? { token: 'tk-dev', user: { email: 'me@example.com' } } : { used: 0, quota: 1, works: [] };
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => j }; };
  } });
  await wait(200);
  ok(d3.window.eval('devLoginMode()') && d3.window.eval('prefs.token') === 'tk-dev' && asked[0] === '/dev-login/take?key=k1' && d3.window.location.hash === '' && !d3.window.document.querySelector('#v-works').hidden, '시험 모드 로그인: #login=열쇠 → 토큰 받아 작품 목록으로 (주소의 열쇠는 지움)');
  d3.window.close();
  const d4 = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost:8080/#loginerr=bad_google', beforeParse(x) { x.localStorage.setItem('nadomemo', JSON.stringify({ api: 'http://localhost:8080', lang: 'ko' })); x.fetch = async () => ({ ok: false, status: 404, headers: { get: () => 'application/json' }, json: async () => ({}) }); } });
  await wait(150);
  ok(!d4.window.document.querySelector('#dlg-back').hidden && d4.window.document.querySelector('#dlg').textContent.includes('로그인하지 못했어요') && !d4.window.document.querySelector('#v-login').hidden, '시험 모드 로그인 실패는 가운데 창');
  ok(d4.window.document.querySelector('#b-sync').hidden, '로그인 화면에서는 누를 수 없는 구름 버튼을 감춤');
  d4.window.close();
  ok(await apiAt('http://localhost:8080/?api=same') === 'http://localhost:8080' && await apiAt('https://evil.example/?api=same') === 'https://nado-api.atr2023korea.workers.dev', '?api=same 은 localhost 에서만 (다른 주소는 기본 서버)');

  /* ===== 4. 배포 준비 (nadotool.com/memo) ===== */
  const devBoxAt = async url => { const d5 = new JSDOM(html, { runScripts: 'dangerously', url, beforeParse(x) { x.fetch = async () => ({ ok: false, status: 401, headers: { get: () => 'application/json' }, json: async () => ({}) }); } }); await wait(80); const h = d5.window.document.querySelector('#dev-box').hidden, pc = d5.window.document.querySelector('#b-pclogin').hidden; d5.window.close(); return { h, pc }; };
  const prod = await devBoxAt('https://nadotool.com/memo/'), loc = await devBoxAt('http://localhost:8080/?api=same');
  ok(prod.h && prod.pc && !loc.h && !loc.pc, '배포판에는 개발자용 이메일 코드·PC에서 로그인이 안 보임 (실제 서버는 구글 로그인만), 시험 서버에서는 보임');
  ok((html.match(/\bflush\(/g) || []).length === 3 && /\$\('#b-sync'\)\.onclick = \(\) => flush\(true\)/.test(html) && !/setInterval/.test(html), '자동 동기화 없음: 올리기는 구름 버튼(과 실패 때 다시 하기)에서만 (대표님 결정 12-03)');
  ok(/use_fedcm_for_prompt: true/.test(html) && /use_fedcm_for_button: true/.test(html), '구글 로그인 FedCM 켬 (설치형 앱 안에서 팝업 없이)');
  ok(!/(src|href)="\//.test(fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')) && man.start_url === './' && man.scope === './', '배포판은 상대 주소만 → nadotool.com/memo/ 같은 하위 폴더에서도 그대로');
  const os = require('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nadomemo-'));
  fs.writeFileSync(path.join(tmp, 'index.html'), '다른 것');
  let refused = false; try { require('../phone/build').build(tmp); } catch { refused = true; }
  const other = fs.existsSync(path.join(tmp, 'index.html'));
  fs.rmSync(path.join(tmp, 'index.html')); require('../phone/build').build(tmp); require('../phone/build').build(tmp);
  ok(refused && other && fs.existsSync(path.join(tmp, 'sw.js')), '묶기 폴더 안전장치: 나도메모 묶음이 아닌 폴더는 지우지 않고, 예전 묶음은 새로 만듦');
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch(e => { console.log('FAIL 실행 오류: ' + (e && e.stack || e)); process.exitCode = 1; });
