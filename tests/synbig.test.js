// 탐색기식 화면 (2026-12-01 화이트보드): 글자 메뉴(홈·파일·편집·보기) · 가운데 Claude 대화창 · 설정 / 탭(콘티 표·시놉시스·작품 설정·캐릭터 시트·파일 내용) / 목차 | 컷 표 | 미리보기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const key = (k, o = {}) => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, ...o }));
setTimeout(() => {
  // 1. 맨 위 줄: 글자 메뉴 넷, 가운데 Claude, 오른쪽 설정. 늘 보이는 버튼은 최소
  ok($$('.menubar .mb').map(b => b.textContent).join() === '홈,파일,편집,보기' && $$('.menubar .mb').every(b => !b.dataset.tip), '글자 메뉴: 홈·파일·편집·보기 (이름에는 말풍선 없음 — 대표님 2026-12-01, 펼친 항목에만)');
  ok($('.titlebar #askc') && $('.tb-right #b-prefs').textContent === '설정', '가운데 Claude 대화창, 오른쪽 [설정]');
  const items = $$('.menubar .dd button');
  ok(items.length >= 28 && items.every(b => b.dataset.tip && b.textContent.trim()), `메뉴 항목 ${items.length}개 모두 말풍선·이름`);
  ok(['#b-new', '#b-open', '#b-save', '#b-saveas', '#b-copy', '#b-fb'].every(id => $('#m-file ' + id)) && $('#m-file #b-syn') && ['#t-addscene', '#t-addcut', '#b-gaps', '#b-check', '#t-genall', '#t-videoall'].every(id => $('#m-edit ' + id)), '파일 메뉴(새 화·열기·작품 설정 한번에·저장…), 편집 메뉴(씬·컷·빈 칸·검사·그림·영상) — 홈 메뉴 항목을 나눠 넣음');
  ok($('#b-save').dataset.kbd === 'Ctrl+S' && $('#b-open').dataset.kbd === 'Ctrl+O' && $('#v-conti').dataset.kbd === 'Alt+1', '메뉴에 단축키 표시');
  // Alt+F 로 파일 메뉴, 화살표, Esc
  key('f', { altKey: true });
  ok($('#m-file').classList.contains('open') && $('#mb-file').getAttribute('aria-expanded') === 'true', 'Alt+F → 파일 메뉴');
  key('Escape');
  ok(!$('#m-file').classList.contains('open'), 'Esc → 닫힘');
  // 2. 탭
  ok($$('.tabs [role=tab]:not([hidden])').map(b => b.textContent).join() === '시놉시스,캐릭터 시트,목차 만들기,작품 연출,파일 내용 보기,그림판,영상 편집' && $$('#quick-new [data-qn]').map(b => b.textContent).join() === '웹툰,소설,영상' && $$('.tabs [role=tab]').every(b => b.dataset.tip), '탭: [웹툰][소설][영상] · 시놉시스·캐릭터 시트·작품 연출·파일 내용 보기 (말풍선, 작품 설정은 오른쪽 창으로)');
  ok($$('.prev-tabs [role=tab]:not(#cloudp-h):not(#memo-h):not(#check-h)').map(b => b.textContent).join() === '미리보기,AI,AI 프롬프트,작품 설정' && $$('.prev-tabs [role=tab]').every(b => b.dataset.tip), '오른쪽 창 탭: 미리보기·AI·작품 설정 (말풍선)');
  ok(!$('#pane-conti').hidden && $('#pane-syn').hidden && $('#setting').hidden && $('#tab-conti').classList.contains('on'), '처음엔 콘티 표');
  $('#b-syn').click();
  ok(!$('#pane-syn').hidden && $('#syn-dlg').open && $('#pane-syn #syn-dlg') && $('#tab-syn').classList.contains('on') && $('#syn-dlg h3').textContent === '작품 설정 한번에 넣기', '[작품 설정 한번에 넣기] → 시놉시스 탭 안에 그대로 펼침');
  $('#set-h').click();
  ok(!$('#setting').hidden && !$('#set-body').hidden && $('#set-body #setting') && $('#syn-dlg').open && $('#tab-syn').classList.contains('on') && $('#b-setting').classList.contains('on') && $('#set-h').getAttribute('aria-selected') === 'true', '[작품 설정] → 오른쪽 창 탭 (가운데 시놉시스는 그대로)');
  const vt = $$('#set-vtabs [role=tab]').filter(b => !b.hidden); // 소설 문체 탭은 소설일 때만
  ok(vt.map(b => b.dataset.sec).join() === 'info,style,world,chars,balloons' && vt.every(b => b.dataset.tip && b.textContent.trim()) && $('#set-vtabs').getAttribute('aria-orientation') === 'vertical', '세로 탭: 기본·그림체·세계관·캐릭터·말풍선 (말풍선 글)');
  ok(vt[0].classList.contains('on') && $('#set-sec-info').classList.contains('on') && !$('#set-sec-style').classList.contains('on') && w.getComputedStyle($('#set-sec-style')).display === 'none', '처음엔 [기본]만 보임');
  vt[0].focus(); vt[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  ok(w.document.activeElement.id === 'set-vt-style' && $('#set-sec-style').classList.contains('on') && w.getComputedStyle($('#set-sec-info')).display === 'none', '↓ → 그림체 탭으로 (키보드)');
  $('#set-vt-chars').click();
  ok($('#set-sec-chars').classList.contains('on') && $('#set-vt-chars').getAttribute('aria-selected') === 'true', '세로 탭 누르기 → 캐릭터');
  key('5', { altKey: true });
  ok(!$('#set-body').hidden && $('#tab-syn').classList.contains('on'), 'Alt+5 → 오른쪽 작품 설정 (가운데 그대로)');
  $('#tab-chars').click();
  ok(!$('#setting').hidden && $('#pane-setting #setting') && $('#setting').classList.contains('only-chars') && $('#setting .chars-block #b-sheet').previousElementSibling === $('#b-addchar') && $('#set-h').getAttribute('aria-selected') === 'false', '캐릭터 시트 탭: 캐릭터 카드와 [캐릭터 시트 넣기] (작품 설정을 가운데로 빌려 옴)');
  $('#set-h').click();
  ok($('#set-body #setting') && !$('#setting').classList.contains('only-chars') && $('#tab-conti').classList.contains('on'), '캐릭터 시트 탭에서 [작품 설정] → 오른쪽으로 돌려받고 가운데는 콘티 표');
  $('#tab-chars').click();
  key('6', { altKey: true });
  ok(!$('#textview').hidden && !$('#pane-text').hidden && $('#tab-text').classList.contains('on'), 'Alt+6 → 파일 내용 보기 탭');
  $('#b-tv-close').click();
  ok(!$('#pane-conti').hidden && $('#textview').hidden, '[닫기] → 콘티 표로');
  // 3. 목차 나무 · 미리보기 · 칸 너비
  w.eval(`doc.scenes[0].heading = '골목 · 밤'; doc.scenes[0].cuts[0].scene = '비 오는 골목'; doc.scenes[0].cuts[0].dialogue = '지우: 아직 있네\\n효과음: 똑'; addCut(); render(); setPane('rail', true); setPane('prev', true);`);
  const tree = $$('#rail-list [role=treeitem]:not(.tr-step)'); // 맨 위 단계(시놉시스·목차 만들기)는 따로
  ok(tree.length === 4 && tree[0].classList.contains('tr-ep') && tree[1].textContent.includes('골목 · 밤') && tree[2].textContent.includes('#1-1') && tree.every(b => b.dataset.tip), '목차: 화 → 씬 → 컷 (말풍선)');
  tree[3].click();
  ok($('#rows tr[data-cut="0,1"]').classList.contains('current') && $('#rail-list .tr-cut.on').dataset.cut === '0,1', '목차의 컷을 누르면 표에서 그 컷');
  tree[1].click();
  ok($$('#rail-list [role=treeitem]:not(.tr-step)').length === 2 && $$('#rail-list [role=treeitem]:not(.tr-step)')[1].getAttribute('aria-expanded') === 'false', '씬을 누르면 접힘 (탐색기처럼)');
  w.eval(`selectCut(0, 0); $('#prev-ep').click();`);
  ok($$('#prev-body .wb-cut').length === 2 && $('#prev-body .wb-say').textContent.includes('아직 있네') && $('#prev-body .wb-sfx').textContent === '똑' && $('#prev-body .wb-cut.on').dataset.cut === '0,0', '미리보기: 이 화 전체를 웹툰처럼 (말풍선·효과음)');
  ok($('#split-l').dataset.tip.startsWith('칸 너비\n') && $('#split-l').getAttribute('role') === 'separator', '칸 사이를 끌어 너비 바꾸기 (말풍선)');
  $('#split-l').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok(typeof JSON.parse(w.localStorage.getItem('nadoboard-prefs')).wRail === 'number', '바꾼 너비 기억');
  // 4. 편집 메뉴: 고른 컷
  w.eval('selectCut(0, 0)'); $('#e-ins').click();
  ok(w.eval('doc.scenes[0].cuts.length') === 3, '편집 → 아래에 컷 넣기 (고른 컷 아래)');
  // 5. 영어
  w.eval(`prefs.lang = 'en'; render();`);
  ok($$('.menubar .mb').map(b => b.textContent).join() === 'Home,File,Edit,View' && $('#tab-chars').textContent === 'Character sheets', '영어판 메뉴·탭');
}, 200);
