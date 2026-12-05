// 2026-12-05 점검(워드·인디자인과 비교): 이 화의 글에서 낱말을 찾거나 바꿀 방법이 없었다.
// → 편집 > 찾기(Ctrl+F)·바꾸기(Ctrl+H). 바꾼 것은 되돌리기(Ctrl+Z) 한 번에 돌아간다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const w = mk(); await wait(300);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  const key = (target, k, o = {}) => target.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  ok(['#e-find', '#e-replace', '#find-q', '#find-prev', '#find-next', '#find-r', '#find-one', '#find-all', '#find-x'].every(s => $(s)?.dataset.tip), '찾기·바꾸기 단추와 칸 모두 말풍선');
  ok($('#e-find').dataset.kbd === 'Ctrl+F' && $('#e-replace').dataset.kbd === 'Ctrl+H', '편집 메뉴에 찾기(Ctrl+F)·바꾸기(Ctrl+H)');
  run(`addCut(); doc.scenes[0].cuts[0].scene = '민수가 걷는다. 민수는 웃는다.'; doc.scenes[0].cuts[1].dialogue = '민수: 안녕'; render()`); await wait(900);
  key(w.document.body, 'f', { ctrlKey: true });
  ok(!$('#findbar').hidden && $('#findbar').classList.contains('no-rep') && w.document.activeElement === $('#find-q'), 'Ctrl+F: 찾기 막대가 뜨고 찾을 칸에 포커스 (바꾸기 칸은 숨김)');
  $('#find-q').value = '민수'; $('#find-q').dispatchEvent(new w.Event('input', { bubbles: true }));
  ok($('#find-n').textContent === '1/3', '치는 대로 찾음: 3곳 중 첫째');
  const first = run('findHits[0].f');
  ok(first.classList.contains('find-on') && first.selectionStart === 0 && first.selectionEnd === 2, '찾은 칸 강조 + 글 고르기');
  key($('#find-q'), 'Enter'); ok($('#find-n').textContent === '2/3', 'Enter: 다음');
  key($('#find-q'), 'Enter'); key($('#find-q'), 'Enter'); ok($('#find-n').textContent === '1/3', '끝에서 처음으로 돎');
  key($('#find-q'), 'Enter', { shiftKey: true }); ok($('#find-n').textContent === '3/3', 'Shift+Enter: 앞');
  $('#find-q').value = '없는말'; $('#find-q').dispatchEvent(new w.Event('input', { bubbles: true }));
  ok($('#find-n').textContent === '없음' && $('#find-next').disabled && $('#find-all').disabled, '없으면 "없음", 단추 꺼짐');
  key($('#find-q'), 'Escape');
  ok($('#findbar').hidden && !w.document.querySelector('.find-on'), 'Esc: 닫힘, 강조도 지움');

  // 바꾸기
  key(w.document.body, 'h', { ctrlKey: true });
  ok(!$('#findbar').hidden && !$('#findbar').classList.contains('no-rep'), 'Ctrl+H: 바꾸기 칸까지');
  $('#find-q').value = '민수'; $('#find-q').dispatchEvent(new w.Event('input', { bubbles: true }));
  $('#find-r').value = '지훈';
  $('#find-one').click();
  ok(run('doc.scenes[0].cuts[0].scene') === '지훈가 걷는다. 민수는 웃는다.' && $('#find-n').textContent.endsWith('/2'), '[바꾸기]: 고른 곳 하나만 바꾸고 다음으로');
  $('#find-all').click(); await wait(30);
  ok(run('doc.scenes[0].cuts[0].scene') === '지훈가 걷는다. 지훈는 웃는다.' && run('doc.scenes[0].cuts[1].dialogue') === '지훈: 안녕' && $('#find-n').textContent === '없음', '[모두 바꾸기]: 모든 칸에서 바꿈');
  ok(run('dirty'), '바꾸면 저장 안 한 상태');
  await wait(900);
  run('undoApply(-1)');
  ok(run('doc.scenes[0].cuts[0].scene') === '지훈가 걷는다. 민수는 웃는다.' && run('doc.scenes[0].cuts[1].dialogue') === '민수: 안녕', '모두 바꾸기는 되돌리기 한 번에 돌아감');

  // 소설 본문
  run(`quickStart('novel')`); await wait(60);
  run(`(() => { const ta = $('#nv-text'); ta.value = '거북이는 하늘을 보았다. 거북이는 날고 싶었다.'; ta.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  run('openFind(false)'); $('#find-q').value = '거북이'; $('#find-q').dispatchEvent(new w.Event('input', { bubbles: true }));
  ok($('#find-n').textContent === '1/2' && run('findHits[0].f.id') === 'nv-text', '소설 본문에서도 찾음');
  process.exit();
})();
