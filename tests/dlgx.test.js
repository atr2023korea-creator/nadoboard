// 작은 창(dialog) 안의 말풍선은 창 위에 (창 안으로 옮겨 띄움), 모든 창 오른쪽 위 ✕ = Esc
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
setTimeout(async () => {
  const dlgs = [...w.document.querySelectorAll('dialog')];
  ok(dlgs.length >= 10 && dlgs.every(d => d.firstElementChild.classList.contains('dlg-x') && d.firstElementChild.textContent === '✕'), `모든 작은 창(${dlgs.length}개) 맨 앞에 ✕`);
  ok(dlgs.every(d => d.querySelector('.dlg-x').dataset.tip.startsWith('닫기 (Esc)\n')), '✕ 말풍선');
  // 말풍선: 창 안에서는 창 안으로
  $('#b-syn').click();
  const chip = $('#syn-genres .chip');
  run('showTip')(chip);
  ok($('#tip').parentNode === $('#syn-dlg') && $('#tip').classList.contains('show'), '창 안 칩의 말풍선은 그 창 안에 띄움 (창 뒤에 깔리지 않게)');
  run('hideTip()'); run('showTip')($('#b-save'));
  ok($('#tip').parentNode === w.document.body, '창 밖 버튼은 다시 바깥에');
  // ✕ = Esc
  $('#syn-dlg .dlg-x').click();
  ok(!$('#syn-dlg').open, '✕로 닫힘');
  const p = run(`ask('지울까요?')`);
  $('#ask-dlg .dlg-x').click();
  ok(await p === false, '확인 창의 ✕는 "아니요"와 같음');
  w.__styleTest = true;
  let done = false; run('askStyle()').then(() => { done = true; });
  await new Promise(r => setTimeout(r, 20));
  $('#style-dlg .dlg-x').click(); await new Promise(r => setTimeout(r, 20));
  ok(done && !$('#style-dlg').open, '스타일 창 ✕는 그 창의 닫기와 같음 (저장은 이어짐)');
}, 200);
