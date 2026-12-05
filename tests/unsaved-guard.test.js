// 2026-12-05 점검(워드·포토샵: 저장 안 한 문서를 닫거나 바꿀 때 [저장] [저장 안 함] [취소]): 다른 화를 열 때 "그래도 열까요?" [확인]/[취소]뿐이라
// 저장하려면 취소 → 저장 → 다시 열기를 해야 했다. → 가운데 창 [저장하고 열기] [저장 안 함] [취소].
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  ok(!html.includes("(dirty && !(await ask(t('confirm.unsavedOpen'))))"), '다른 것을 열기 전 확인은 모두 세 갈래 창으로');
  const w = mk(); await wait(300);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  const acts = () => [...w.document.querySelectorAll('#prob-acts button')];
  run(`fileName = '나도웹툰_1화.ndc'; dirty = true; window.__saved = 0; save = async () => { window.__saved++; if (!window.__saveFails) dirty = false; }`);
  // 1. 취소
  let p = run('unsavedGuard()'); await wait();
  ok($('#prob-dlg').open && $('#prob-h').textContent === '저장하지 않은 고침이 있어요' && $('#prob-why').textContent.includes('나도웹툰_1화.ndc') && acts().map(b => b.textContent).join('|') === '저장하고 열기|저장 안 함' && $('#prob-close').textContent === '취소', '가운데 창: [저장하고 열기] [저장 안 함] [취소]');
  ok(acts().every(b => b.dataset.tip && b.dataset.tip.includes('\n')) && $('#prob-close').dataset.tip.startsWith('취소\n'), '세 단추 모두 말풍선');
  $('#prob-close').click(); let r = await p;
  ok(r === false && run('dirty') && run('window.__saved') === 0 && $('#prob-close').textContent !== '취소', '[취소]: 열지 않음, 닫기 단추 글자는 원래대로');
  // 2. 저장하고 열기
  p = run('unsavedGuard()'); await wait(); acts()[0].click(); r = await p;
  ok(r === true && run('window.__saved') === 1 && !run('dirty'), '[저장하고 열기]: 저장한 뒤 엶');
  // 3. 저장 실패면 열지 않음
  run('dirty = true; window.__saveFails = true');
  p = run('unsavedGuard()'); await wait(); acts()[0].click(); r = await p;
  ok(r === false && run('dirty'), '저장하지 못하면 열지 않음 (고친 것을 잃지 않게)');
  // 4. 저장 안 함
  p = run('unsavedGuard()'); await wait(); acts()[1].click(); r = await p;
  ok(r === true && run('window.__saved') === 2, '[저장 안 함]: 저장하지 않고 엶');
  // 5. 고친 것이 없으면 묻지 않음
  run('dirty = false'); r = await run('unsavedGuard()');
  ok(r === true && !$('#prob-dlg').open, '저장 안 한 고침이 없으면 묻지 않음');
  // 영어판
  run(`prefs.lang = 'en'; dirty = true`); p = run('unsavedGuard()'); await wait();
  ok(acts().map(b => b.textContent).join('|') === "Save and open|Don't save" && $('#prob-close').textContent === 'Cancel', '영어판');
  $('#prob-close').click(); await p;
  // 새 화·새 작품 만들기 전에도 같은 세 갈래 (4곳)
  ok(!html.includes("(dirty && !(await ask(t('confirm.unsavedNew'))))"), '새로 만들기 전 확인도 모두 세 갈래 창으로');
  run(`prefs.lang = 'ko'; dirty = true; window.__saveFails = false; doc.episode = '1'; fileName = '나도웹툰_1화.ndc'`);
  p = run('newEpisode()'); await wait();
  ok(acts().map(b => b.textContent).join('|') === '저장하고 만들기|저장 안 함' && $('#prob-why').textContent.includes('새로 만들기 전에'), '새 화: [저장하고 만들기] [저장 안 함] [취소]');
  acts()[0].click(); await p; await wait();
  ok(run('window.__saved') === 3 && run('doc.episode') === '2' && !run('fileName'), '[저장하고 만들기]: 저장한 뒤 새 화(2화)');
  process.exit();
})();
