// [시놉시스] 큰 버튼은 작품명 위에, 작품 설정·캐릭터 시트 넣기는 시놉시스 창 안에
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
  ok(big.textContent === '시놉시스' && big.classList.contains('syn-big') && big.dataset.tip.startsWith('시놉시스\n'), '버튼 이름은 "시놉시스", 큰 버튼, 말풍선');
  ok(big.nextElementSibling === $('.meta') && $('.meta #m-title'), '작품명 위에 있음');
  ok(!$('.meta #b-setting') && !$('.meta #b-sheet') && $('#syn-dlg #b-setting') && $('#syn-dlg #b-sheet'), '작품 설정·캐릭터 시트 넣기는 시놉시스 창 안으로');
  big.click();
  ok($('#syn-dlg').open, '누르면 시놉시스 창');
  $('#b-setting').click();
  ok(!$('#syn-dlg').open && !$('#setting').hidden, '[작품 설정]: 창을 닫고 작품 설정을 펼침');
  $('#b-setting').click();
  ok(!$('#setting').hidden, '다시 눌러도 펼친 채 (접기는 따로)');
  ok($('#b-setting-close').dataset.tip.startsWith('작품 설정 접기\n'), '[접기] 말풍선');
  $('#b-setting-close').click();
  ok($('#setting').hidden, '[접기]로 접힘');
}, 200);
