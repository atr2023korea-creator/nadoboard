// 2026-12-05 대표님: "ai가 쓴 글을 넣기 안하고 닫기 눌러서 저장하시겠나는 안내가 안나왔던거 같아. ai가 쓴글도 닫을 때 저장하는 방법을 알려 주던지 뭔가 안내를 해."
// + "미리보기 창에서 이 메뉴들이 스크롤 하니까 따라 올라가 버린다. 고정되게 해줘."
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const w = mk(); await wait(250);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  run(`quickStart('novel')`); await wait(30);
  const AI = 'AI가 쓴 첫 문단이다. 거북이는 하늘을 보았다.';
  const pend = () => run(`novelProp = { kind: 'write', text: ${JSON.stringify(AI)}, at: 0, end: 0, key: novelEpKey() }; aiKeepAdd('nv', t('nv.prop.write'), novelProp.text, { kind: 'write' }); dirty = false; render(); 1`);
  pend();
  ok(run('novelMode()') && run('aiPending().length') === 1 && !run('dirty'), '소설 AI 제안이 떠 있고, 글은 고치지 않은 상태(저장 확인이 안 뜨던 상태)');
  // 1. 탭 닫기 → 가운데 창, [취소]
  let p = run('dtCanClose()'); await wait(30);
  const acts = () => [...w.document.querySelectorAll('#prob-acts button')];
  ok($('#prob-dlg').open && $('#prob-h').textContent === 'AI가 쓴 글을 아직 넣지 않았어요' && acts().map(b => b.textContent).join('|') === '넣고 닫기|버리고 닫기' && $('#prob-close').textContent === '취소' && acts().every(b => b.dataset.tip) && $('#prob-close').dataset.tip.startsWith('취소\n'), '넣지 않은 AI 글이 있으면 닫을 때 가운데 창: [넣고 닫기] [버리고 닫기] [취소] (말풍선)');
  $('#prob-close').click(); let r = await p;
  ok(r === false && run('novelProp?.text') === AI && $('#prob-close').textContent !== '취소', '[취소]: 닫지 않고 제안 그대로');
  // 2. [넣고 닫기] → 글에 들어가고, 이어서 저장 확인
  w.eval(`ask = (m) => { window.__asked = (window.__asked || '') + m; return Promise.resolve(false); }`);
  p = run('dtCanClose()'); await wait(30);
  acts()[0].click(); r = await p;
  ok(run('novelBody()').includes(AI) && run('dirty') && /저장하지 않았어요/.test(run('window.__asked')), '[넣고 닫기]: 글에 넣은 뒤 저장할지 물음');
  ok(run('aiKeepList()[0].used') === true, '넣은 결과는 보관함에 "넣음"으로');
  // 3. [버리고 닫기] → 보관함에서 되살리기
  w.eval(`ask = () => Promise.resolve(true)`);
  run(`doc.scenes = [newNovelScene()]; dirty = false`);
  pend();
  p = run('dtCanClose()'); await wait(30);
  acts()[1].click(); r = await p; await wait(30);
  ok(r === true && !run('novelProp') && run('aiKeepList()[0].used') === false, '[버리고 닫기]: 제안은 닫히고 보관본은 "넣지 않음"으로 남음');
  run('openAiKeep()'); await wait(20);
  const e0 = $('#aikeep-list .aik-e');
  ok($('#aikeep-dlg').open && e0 && e0.textContent.includes(AI) && e0.textContent.includes('넣지 않음') && [...e0.querySelectorAll('button')].every(b => b.dataset.tip), '편집 > 최근 AI 결과 다시 보기: 버린 글이 남아 있음 (말풍선)');
  e0.querySelector('button').click(); await wait(20);
  ok(run('novelProp?.text') === AI && !$('#aikeep-dlg').open, '[다시 띄우기]: 오른쪽 AI 칸에 제안으로 다시 뜸');
  ok($('#e-aikeep') && $('#e-aikeep').dataset.tip.startsWith('최근 AI 결과 다시 보기\n'), '편집 메뉴에 [최근 AI 결과 다시 보기] (말풍선)');
  run(`renderAip()`);
  // 4. 프로그램·창 닫기(beforeunload)도 막음
  const ev = new w.Event('beforeunload', { cancelable: true }); w.dispatchEvent(ev);
  ok(ev.defaultPrevented, '넣지 않은 AI 글이 있으면 프로그램을 닫을 때도 묻게 (beforeunload)');
  // 5. 새로 만들기·열기·매체 바꾸기 등 모든 저장 확인 자리
  ok((html.match(/aiPendingGuard\(\)/g) || []).length >= 12, '열기·새 화·새 프로젝트·매체 바꾸기·탭 닫기 자리마다 같은 확인 (' + (html.match(/aiPendingGuard\(\)/g) || []).length + ')');
  // 6. 작품 연출 AI 제안도
  run(`novelProp = null; dirProp = { plot: '거북이가 난다', note: '' }; aiKeepAdd('dir', t('dir.prop'), dirPropText(dirProp), dirProp); 1`);
  ok(run('aiPending().join()') === '작품 연출 AI 제안' || run('aiPending().length') === 1, '작품 연출 AI 제안도 넣지 않은 결과로 셈');
  // 7. 미리보기 위쪽 두 줄 고정
  ok(/#preview>\.prev-head\{position:sticky/.test(html) && /#aip-body>\.aip-ask\{position:sticky;top:calc\(var\(--prev-head-h/.test(html) && /--prev-head-h/.test(html), '미리보기 아이콘 줄과 [AI에게 묻기] 줄이 스크롤해도 위에 붙어 있음');
  const keys = ['aiq.h', 'aiq.why', 'btn.aiqPut', 'tip.aiqPut', 'btn.aiqDrop', 'tip.aiqDrop', 'tip.aiqCancel', 'btn.aikeep', 'tip.aikeep', 'aik.h', 'aik.desc', 'aik.none', 'aik.used', 'aik.unused', 'aik.row', 'btn.aikBack', 'tip.aikBack', 'aik.backDone', 'aik.needNovel'];
  ok(keys.every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
