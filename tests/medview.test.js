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
  // 빠른 새 프로젝트 [+ 웹툰·소설·영상] (2번)·그림판·영상 편집은 오른쪽 끝 (5번)
  const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  ok($('#quick-new .qn-plus').textContent === '+' && $$('#quick-new [data-qn]').map(b => b.dataset.qn).join() === 'webtoon,novel,video' && $('#quick-new').getAttribute('aria-label') === '빠른 새 프로젝트', '왼쪽 위 + 묶음: 웹툰·소설·영상 빠른 새 프로젝트');
  ok($$('#quick-new [data-qn]').every(b => /^새 (웹툰|소설|영상) 프로젝트\n/.test(b.dataset.tip) && b.dataset.tip.includes('[매체]') && b.dataset.tip.includes('\n')), '말풍선: 이름 + 사용법 (지금 작품을 바꾸려면 시놉시스 [매체])');
  ok(/\.qn-webtoon\{background:#2fb35a\}\.qn-novel\{background:#e6b800/.test(w.document.documentElement.innerHTML) && /\.qn-video\{background:#e0453a\}/.test(w.document.documentElement.innerHTML), '색: 웹툰 녹색 · 소설 노랑 · 영상 빨강');
  ok($('#m-view #med-tabs') && !$('.tabbar #med-tabs'), '이 화의 판 바꾸기는 보기 메뉴 안으로 (기능 그대로)');
  const tb = $$('.tabbar > *').map(x => x.id || x.className);
  ok(tb.indexOf('fname') < tb.indexOf('tabs tabs-tools') && $('.tabs-tools #tab-board') && $('.tabs-tools #tab-veditor'), '그림판·영상 편집은 오른쪽 끝');
  // 9번: 미리보기를 닫으면 오른쪽 끝 띠로 접힘, 띠를 누르면 다시 펼침
  $('#prev-close').click();
  ok(!w.document.body.classList.contains('prev-on') && w.getComputedStyle($('#prev-fold')).display === 'block' && $('#prev-unfold').dataset.tip.startsWith('오른쪽 칸 펼치기'), '미리보기를 닫으면 사라지지 않고 오른쪽 끝 띠로 접힘 (말풍선 있음)');
  $('#prev-unfold').click();
  ok(w.document.body.classList.contains('prev-on') && w.getComputedStyle($('#prev-fold')).display === 'none', '띠를 누르면 다시 펼침');
  const n0 = run('__nadoHub.slots.filter(s => !s.free).length');
  $('#qn-novel').click(); await new Promise(r => setTimeout(r, 100));
  ok(run('__nadoHub.slots.filter(s => !s.free).length') === n0 + 1 && w.document.querySelectorAll('#doc-frames iframe').length >= 1, '[소설] 빠른 새 프로젝트 → 새 탭이 생김 (지금 탭은 그대로)');
  run(`dtShow(0); dirty = false; quickStart('novel')`);
  ok(run('medView') === 'novel' && run('novelMode()') && run('novelBody()') === '' && run('dir') === null && run('fileName') === '' && cur() === 'novel', '새 탭 안: 빈 소설 화면');
  run(`quickStart('video')`);
  ok(run('medView') === 'video' && run('dtMed()') === 'video', '[영상] → 영상 화면');
  run(`quickStart('webtoon')`);
  ok(run('medView') === 'webtoon' && !run('novelMode()'), '[웹툰] → 웹툰 표');
  process.exit();
})();
