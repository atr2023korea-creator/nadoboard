// [작품 설정 한번에 넣기] 큰 버튼은 작품명 위에, [직접 작품 설정 ▾]은 작품명 줄에서 아래로 펼침, 캐릭터 시트 넣기는 작품 설정의 캐릭터 칸에
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
setTimeout(() => {
  const big = $('#b-syn');
  ok(big.textContent === '작품 설정 한번에 넣기' && big.classList.contains('syn-big') && big.dataset.tip.startsWith('작품 설정 한번에 넣기\n'), '큰 버튼 이름 "작품 설정 한번에 넣기", 말풍선');
  ok(big.nextElementSibling === $('.meta') && $('.meta #m-title'), '작품명 위에 있음');
  big.click();
  ok($('#syn-dlg').open && $('#syn-dlg h3').textContent === '작품 설정 한번에 넣기' && !$('#syn-dlg #b-setting') && !$('#syn-dlg #b-sheet'), '누르면 같은 이름의 창, 작품 설정 버튼은 창 안에 없음');
  $('#syn-dlg').open = false;
  const set = $('.meta #b-setting');
  ok(set && set.textContent === '직접 작품 설정' && set.classList.contains('drop') && set.dataset.tip.startsWith('직접 작품 설정\n'), '[직접 작품 설정]은 작품명 줄에, 아래로 펼치는 버튼 표시');
  const arrow = () => w.getComputedStyle(set, '::after').content;
  set.click();
  ok(!$('#setting').hidden && set.classList.contains('on') && set.getAttribute('aria-expanded') === 'true', '누르면 아래로 펼침');
  set.click();
  ok($('#setting').hidden && !set.classList.contains('on'), '다시 누르면 접힘');
  ok(/#b-setting::after\{content:' ▾'\}/.test(html.replace(/\r/g, '')) && /#b-setting\.on::after\{content:' ▴'\}/.test(html.replace(/\r/g, '')), '접혀 있으면 ▾, 펼치면 ▴');
  const sheet = $('#setting #b-sheet');
  ok(sheet && sheet.previousElementSibling === $('#b-addchar') && sheet.dataset.tip.startsWith('캐릭터 시트 넣기\n'), '캐릭터 시트 넣기는 작품 설정의 캐릭터 칸에 ([+ 캐릭터] 옆)');
}, 200);
