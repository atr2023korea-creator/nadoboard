// 2026-12-05 점검: 영상 작품의 컷 표 '연출·카메라' 칸 안내 글이 "독자가 무엇을 느껴야 하나요?"였다 → 영상은 "시청자".
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  await wait(300);
  const run = s => w.eval(s), phs = () => [...w.document.querySelectorAll('#rows textarea.cell')].map(x => x.placeholder).join('|');
  run(`addCut(); render()`);
  ok(phs().includes('독자가 무엇을'), '웹툰: 독자');
  await run(`quickStart('video')`); run(`addCut(); render()`); await wait(50);
  ok(run('mediumGroup()') === 'v' && phs().includes('시청자가 무엇을') && !phs().includes('독자가'), '영상: 시청자 (' + run('setting.medium') + ')');
  process.exit();
})();
