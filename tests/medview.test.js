// 위쪽 [웹툰]·[소설] 버튼과 보이는 화면이 엇갈리던 것 (2026-12-04 대표님 7·10번)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) { w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, run = s => w.eval(s);
const cur = () => w.document.querySelector('#med-tabs [data-med].cur')?.dataset.med;
(async () => {
  await new Promise(r => setTimeout(r, 100));
  // 예전 소설 작품: 작품 설정이 소설, 웹툰 화 파일에 소설 글
  run(`setting.medium = 'novel'; doc.scenes = parseNovelBody('민수가 앉았다.'); render(); renderMed();`);
  ok(run('novelMode()') && cur() === 'novel', '소설 글이 보이면 위쪽 버튼도 [소설]이 켜짐 (웹툰이 켜진 채 소설이 보이지 않게)');
  ok(run('dtMed()') === 'novel', '탭 동그라미도 노랑');
  await run(`switchMed('novel')`);
  ok(run('medView') === 'webtoon' && run('novelMode()') && run('novelBody()') === '민수가 앉았다.', '[소설]을 다시 눌러도 다른 판(_소설) 파일을 열지 않고 같은 글 그대로');
  await run(`switchMed('webtoon')`);
  ok(run('novelMode()') && run('novelBody()') === '민수가 앉았다.' && w.document.querySelector('#prob-dlg').open && w.document.querySelector('#prob-dlg').textContent.includes('소설 글로 저장'), '소설 글이 든 화는 [웹툰]을 눌러도 표로 바꾸지 않고 가운데 창 안내 (저장하면 글이 지워지지 않게)');
  run(`$('#prob-dlg').close(); doc.scenes = parseNovelBody(''); render(); renderMed();`);
  ok(run('novelMode()') && cur() === 'novel', '작품 설정이 소설인 빈 화는 소설 화면');
  await run(`switchMed('webtoon')`);
  ok(!run('novelMode()') && cur() === 'webtoon', '빈 화에서 [웹툰]을 누르면 웹툰 표로 바뀜 (소설이 그대로 남지 않음)');
  ok(run('dtMed()') === 'webtoon', '탭 동그라미도 녹색');
  run(`doc.scenes = parseNovelBody('다른 화 글.'); render();`);
  ok(run('novelMode()') && run('serialize()').includes('다른 화 글.'), '[웹툰]을 고른 뒤 소설 글이 든 화를 열어도 글은 소설로 보이고 저장에서 지워지지 않음');
  run(`doc.scenes = parseNovelBody(''); render();`);
  // [AI 작품 전체]는 보이는 화면을 따름
  ok(run(`$('#rail-ai-all').dataset.tipKey`) === 'tip.all.webtoon', '웹툰 표에서는 [AI 작품 전체]가 웹툰 대본·그림');
  process.exit();
})();
