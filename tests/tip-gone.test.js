// 2026-12-05 점검: 소설 글 칸에 말풍선이 뜬 채 영상으로 바꾸면 칸은 없어졌는데 '이 화의 글' 말풍선이 화면에 남았다 → 칸이 사라지면 말풍선도 닫음.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  await wait(300);
  const run = s => w.eval(s);
  run(`window.__b = document.createElement('button'); __b.dataset.tip = '시험 단추 설명'; document.querySelector('main').append(__b); tipTarget = __b; showTip(__b)`);
  ok(run(`document.querySelector('#tip').classList.contains('show')`), '말풍선이 뜸');
  await wait(500);
  ok(run(`document.querySelector('#tip').classList.contains('show')`), '칸이 그대로면 말풍선도 그대로');
  run(`__b.remove()`); await wait(500);
  ok(!run(`document.querySelector('#tip').classList.contains('show')`), '칸이 사라지면 말풍선도 닫힘');
  process.exit();
})();
