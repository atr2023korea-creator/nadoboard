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
  // 영상 그림 크기: 홈 카드에 적힌 크기 그대로, 매체를 바꾸면 따라감
  await run(`homeStartHere(HOME_PRESETS.find(p => p.k === 'wide'))`); await wait(30);
  ok(run('setting.cutSize') === '1920x1080' && run('cutSize().w') === 1920, '[영상 · 가로] 카드 → 1920×1080 (예전: 휴대폰 1화면 800×1422)');
  await run(`homeStartHere(HOME_PRESETS.find(p => p.k === 'short'))`); await wait(30);
  ok(run('setting.cutSize') === '1080x1920', '[영상 · 세로 숏폼] 카드 → 1080×1920');
  await run(`quickStart('novel')`); run(`doc.scenes[0].cuts = []; setting.cutSize = '800x1422'`);
  run(`window.__autoAsk = true`); await run(`convertMedium('video')`); await wait(30);
  ok(run('setting.cutSize') === '1920x1080', '소설 → 영상으로 바꾸면 웹툰 크기 대신 영상 크기');
  await run(`convertMedium('webtoon')`); await wait(30);
  ok(!run('setting.cutSize') && run('cutSize().w') === 800, '영상 → 웹툰으로 바꾸면 웹툰 기본 크기로');
  run(`setting.cutSize = '1000x1000'`); await run(`convertMedium('video')`); await wait(30);
  ok(run('setting.cutSize') === '1000x1000', '사람이 직접 정한 크기는 그대로');
  process.exit();
})();
