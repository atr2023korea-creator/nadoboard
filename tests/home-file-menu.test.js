// 2026-12-05 대표님 "홈화면에서 파일 왜 안눌러져?" (정식 0.1.9)
// 1) 홈 화면(z-index 40)이 머리 줄(z-index 20) 안의 파일 메뉴를 덮어 첫 줄 '새 화'만 보였다 → 홈이 열려 있으면 머리 줄을 홈 위로
// 2) 작품이 없을 때 못 쓰는 항목은 숨기지 않고 회색 + 말풍선에 이유 (오피스처럼), 새 작품·최근 작품을 파일 메뉴에
// 3) 메뉴 항목 말풍선은 메뉴 오른쪽에 (아래에 띄우면 다음 줄을 가림), 창보다 긴 메뉴는 메뉴 안에서 굴러감
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  ok(/body:has\(#home:not\(\[hidden\]\)\) header\.bar\{z-index:41\}/.test(html), '홈이 열려 있으면 머리 줄(메뉴)이 홈 위로');
  ok(/body:not\(\.narrow\) \.dd\{overflow-y:auto/.test(html) && /dd\.style\.maxHeight = /.test(html), '창보다 긴 메뉴는 메뉴 안에서 굴러감');
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.localStorage.setItem('nadoboard-prefs', JSON.stringify({ tips: true, lang: 'ko', guideSeen: 1 })); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  await wait(400);
  const d = w.document, $ = s => d.querySelector(s), run = s => w.eval(s);
  run(`dir = null; fileName = ''; doc = newDoc(); openHome()`);
  $('#mb-file').click(); await wait();
  ok($('#m-file').classList.contains('open'), '홈에서 파일 메뉴가 열림');
  for (const id of ['#f-newwork', '#b-open', '#b-aiget', '#b-save', '#b-saveas'])
    ok(!$(id).hidden && !$(id).disabled, id + ': 작품이 없어도 보이고 눌림');
  for (const id of ['#b-new', '#f-remake', '#b-pub', '#b-epver', '#b-restore'])
    ok($(id).disabled && /\n\(.+\)$/.test($(id).dataset.tip), id + ': 작품이 없으면 회색 + 말풍선에 이유');
  ok($('#b-new').dataset.tip.endsWith('(작품을 열거나 새로 만든 뒤에 쓸 수 있어요.)'), '새 화 말풍선: 작품을 열거나 새로 만든 뒤');
  run(`doc.title = '시험 작품'; updateTitle()`);
  ok(!$('#b-new').disabled && !$('#b-new').dataset.tip.includes('('), '작품이 생기면 새 화가 다시 눌리고 이유 글이 빠짐');
  // 단축키로 눌러도 회색이면 가운데 창으로 이유
  run(`doc.title = ''; updateTitle()`);
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n', ctrlKey: true, altKey: true, bubbles: true })); await wait();
  ok($('#prob-dlg').open && $('#prob-why').textContent.includes('작품을 열거나'), 'Ctrl+Alt+N: 작품이 없으면 가운데 창으로 이유');
  $('#prob-close')?.click();
  // 영어
  run(`prefs.lang = 'en'; applyStatic(); updateTitle()`);
  ok($('#f-newwork').textContent.includes('New work') && $('#b-new').dataset.tip.endsWith('(Available after you open or create a work.)'), '영어: New work, 이유 글도 영어');
  // 말풍선 자리: 메뉴 오른쪽
  ok(/const dd = target\.closest\('\.dd, \[role="menu"\]'\);/.test(html) && /m\.right \+ 6/.test(html), '메뉴 항목 말풍선은 메뉴 오른쪽에');
  // 11차: 홈에서 편집·보기 메뉴를 누르면 홈을 닫아 결과가 보이게 (파일 메뉴는 홈에 그대로)
  run(`prefs.lang = 'ko'; applyStatic(); doc.title = '시험'; updateTitle(); openHome()`);
  $('#v-rail').click(); await wait();
  ok($('#home').hidden, '홈에서 보기 > 목차 칸: 홈이 닫혀 결과가 보임');
  $('#v-rail').click();
  run(`openHome()`); $('#b-copy').click(); await wait();
  ok(!$('#home').hidden, '파일 메뉴 항목은 홈을 닫지 않음');
  // 11차: Alt 를 눌렀다 뗀 뒤(메뉴 줄 포커스) 글자만 눌러도 메뉴가 열림 (윈도우·오피스처럼 Alt → F)
  run(`closeMenus(); closeHome()`); $('#mb-home').focus();
  $('#mb-home').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'f', bubbles: true })); await wait();
  ok($('#m-file').classList.contains('open'), 'Alt → F: 파일 메뉴가 열림');
  run(`closeMenus()`); $('#mb-file').focus();
  $('#mb-file').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'v', bubbles: true })); await wait();
  ok($('#m-view').classList.contains('open'), '메뉴 줄에서 V: 보기 메뉴');
  run(`closeMenus()`);
  process.exit();
})();
