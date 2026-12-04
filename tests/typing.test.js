// 표 칸 쓰기 (2026-12-02 대표님: "장면이나 연출칸에 글자 들여쓰기가 안되고 반응도 엄청 느렸어", "만든 그림이 어디 있는지 알 수 없어",
// "반복을 줄여야 그림AI도 헷갈리지 않을테니"): 칠 때 미리보기는 그 컷만·한글 조합 중엔 미루기, Tab 들여쓰기, 장면 칸의 만든 그림 카드,
// 컷 프롬프트 요청은 고정 순서·60~100단어, 다시 만들기에도 캐릭터 시트
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
const inp = (ta, composing) => ta.dispatchEvent(new w.InputEvent('input', { bubbles: true, isComposing: !!composing }));
const keyOn = (x, key, o = {}) => { const e = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o }); x.dispatchEvent(e); return e; };
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  run(`doc = newDoc(); doc.scenes[0].cuts[0].scene = '골목'; addCut(); doc.scenes[0].cuts[1].scene = '옥상'; render(); setPane('prev', true); prevMode = 'ep'; setPrevTab('view');`);
  await wait();
  // A. 칠 때 미리보기는 그 컷 하나만 바꾼다 (다른 컷 그림 요소는 그대로)
  const other = $('#prev-body .wb-cut[data-cut="0,1"]');
  const ta = $('#rows tr[data-cut="0,0"] td.scene textarea');
  run('dirty = false'); ta.value = '비 오는 골목'; inp(ta, true); await wait(350);
  ok(run('doc.scenes[0].cuts[0].scene') !== '비 오는 골목' && !run('dirty') && !$('#prev-body .wb-cut[data-cut="0,0"]').textContent.includes('비 오는'), '한글 조합 중: 칸 처리를 하나도 돌리지 않음 (조합 중인 글자가 바로 그려지게)');
  ta.dispatchEvent(new w.CompositionEvent('compositionend', { bubbles: true })); await wait(350);
  ok(run('doc.scenes[0].cuts[0].scene') === '비 오는 골목', '조합이 끝나면 한 번에 칸 값으로');
  ok(run('dirty') && $('#prev-body .wb-cut[data-cut="0,0"]').textContent.includes('비 오는 골목'), '조합이 끝나면 한 번에 반영 (미리보기에 새 글)');
  ok($('#prev-body .wb-cut[data-cut="0,1"]') === other, '다른 컷 미리보기는 다시 만들지 않음');
  // B. Tab 들여쓰기 (장면·연출 의도)
  ta.value = '첫 줄\n둘째 줄'; ta.selectionStart = 0; ta.selectionEnd = ta.value.length;
  const e1 = keyOn(ta, 'Tab');
  ok(e1.defaultPrevented && ta.value === '  첫 줄\n  둘째 줄' && run('doc.scenes[0].cuts[0].scene') === '  첫 줄\n  둘째 줄', 'Tab: 고른 줄 모두 들여쓰기 (칸 값에도)');
  ta.selectionStart = 0; ta.selectionEnd = ta.value.length; keyOn(ta, 'Tab', { shiftKey: true });
  ok(ta.value === '첫 줄\n둘째 줄', 'Shift+Tab: 내어쓰기');
  ta.selectionStart = ta.selectionEnd = 1; keyOn(ta, 'Tab');
  ok(ta.value === '첫   줄\n둘째 줄' && ta.selectionStart === 3, '고른 것 없으면 커서 자리에 공백 두 칸');
  keyOn(ta, 'Escape'); const e2 = keyOn(ta, 'Tab');
  ok(!e2.defaultPrevented, 'Esc 다음 Tab 은 다음 칸으로 (키보드로 칸을 빠져나갈 수 있음)');
  const it = $('#rows tr[data-cut="0,0"] td.intent textarea'), dl = $('#rows tr[data-cut="0,0"] td.dialogue textarea');
  ok(keyOn(it, 'Tab').defaultPrevented && !keyOn(dl, 'Tab').defaultPrevented, '연출 의도 칸도 들여쓰기, 대사 칸은 그대로');
  ok(run(`t('tip.th.scene')`).includes('Tab은 들여쓰기') && run(`t('tip.th.intent')`).includes('Esc를 누른 다음 Tab'), '말풍선에 Tab 안내');
  run(`doc.scenes[0].cuts[0].scene = '  들여쓴 줄'`);
  ok(run(`parseNdc(serialize()).scenes[0].cuts[0].scene`) === '  들여쓴 줄', '파일에 앞 공백이 남음');
  // C. 만든 그림 카드
  ok($('#rows tr[data-cut="0,0"] .res-cards').hidden, '만든 그림이 없으면 카드 없음');
  run(`const c = doc.scenes[0].cuts[0]; c.results = [1,2,3,4,5,6].map(i => ({ img: imgFromBlob(new Blob(['p' + i], { type: 'image/png' })), role: i === 2 ? '채택' : '', note: '' })); render();`);
  const cards = $$('#rows tr[data-cut="0,0"] td.scene .res-card');
  ok(cards.length === 4 && cards[0].classList.contains('pick') && cards.every(c => c.dataset.tip?.startsWith('만든 그림 (6장)\n') && c.tabIndex === 0), '장면 칸에 작은 카드 4장 (채택 먼저, 말풍선, 키보드)');
  const more = $('#rows tr[data-cut="0,0"] .res-more');
  ok(more && more.textContent === '+2' && more.dataset.tip, '더 있으면 [+2] (말풍선)');
  cards[1].querySelector('img').click(); await wait();
  ok(run('prevFocus') && run('prevFocus.items.length') === 4 && run('prevFocus.items[1].ref.kind') === 'cut' && !$('#prev-body .prev-big') === false, '카드를 누르면 오른쪽 창에 크게 (다시 만들기·속성이 그 그림으로)');
  keyOn(cards[0], 'Enter'); await wait();
  ok(run('prevFocus.i') === 0, 'Enter 로도 크게 보기');
  more.click(); await wait();
  ok(run('doc.scenes[0].cuts[0].open') === true, '[+2] → 프롬프트·결과 줄 펼침');
  ok(/@media \(pointer:coarse\)\{[^\n]*\.res-card\{width:44px;height:44px\}/.test(html), '터치 화면에서는 44px');
  // D. 프롬프트 요청: 고정 순서·60~100단어·반복 없이
  const pr = run(`buildCutPrompt(doc.scenes[0].cuts[0], [])`);
  ok(pr.includes('60~100단어') && pr.includes('순서 고정: 숏 크기·앵글 → 인물마다 고정 외모') && pr.includes('no text, no watermark') && pr.includes('같은 말을 두 번 쓰지 않는다') && !pr.includes('장면이 본체'), '컷 프롬프트 요청: 고정 순서·60~100단어·반복 없이');
  // 방향·손발 규칙 (스킬 image-prompt.md): 고정 앞부분에 한 번, 같은 씬 앞 컷을 짧게
  ok(pr.includes('- 방향: 자리·이동·시선은 화면 기준(frame-left/right') && pr.includes('her right hand (on frame-left)') && pr.includes('마주 보는 두 사람은 서로를 향한다') && pr.includes('- 몸: 몸통 방향을 먼저') && pr.includes('엄지'), '방향·손발 규칙 (화면 기준·180도·엄지)');
  ok(pr.indexOf('- 방향:') < pr.indexOf('\n장면:') && pr.split('- 방향:').length === 2, '규칙은 요청 앞부분에 한 번만');
  ok(!pr.includes('같은 씬 앞 컷 ('), '씬 첫 컷은 앞 컷 없음');
  run(`addCut(); doc.scenes[0].cuts[2].scene = '하루가 뒤돌아본다'; doc.scenes[0].cuts[0].prompt = 'wide shot, girl on frame-left, door on frame-right'; doc.scenes[0].cuts[1].prompt = ''; doc.scenes[0].cuts[1].scene = '태구가 다가온다'`);
  const pr3 = run(`buildCutPrompt(doc.scenes[0].cuts[2], [])`);
  ok(pr3.includes('같은 씬 앞 컷 (인물·고정물의 화면 쪽 기준):\n#1-1 wide shot, girl on frame-left, door on frame-right\n#1-2 태구가 다가온다') && pr3.indexOf('같은 씬 앞 컷') < pr3.indexOf('\n장면: 하루가 뒤돌아본다'), '같은 씬 첫 컷·바로 앞 컷 (프롬프트가 있으면 그것)');
  ok(run(`sceneAnchor(doc.scenes[0].cuts[2])`).length < 300, '앞 컷은 짧게 (토큰 최소)');
  // 다시 만들기에도 캐릭터 시트
  run(`setting.characters = [Object.assign(newChar('민수'), { look: '단발', sheets: [{ img: imgFromBlob(new Blob(['s'], { type: 'image/png' })), path: 'assets/s.png', role: '', note: '' }] })];
       doc.scenes[0].cuts[1].scene = '민수가 웃는다'; doc.scenes[0].cuts[1].prompt = 'a smiling girl'; doc.scenes[0].cuts[1].results = [{ img: imgFromBlob(new Blob(['r'], { type: 'image/png' })), role: '', note: '' }];
       nado.token = 'tok'; nado.credits = 50; shrink = async b => b; blobB64 = async () => 'eA=='; imgBlob = async () => new Blob(['r'], { type: 'image/png' }); keepNewImgs = async () => {};
       window.__sent = []; nadoImage = async (p, refs) => { window.__sent.push({ p, refs }); return imgFromBlob(new Blob(['n'], { type: 'image/png' })); };`);
  const R = `{ kind: 'cut', cut: doc.scenes[0].cuts[1], si: 0, ci: 1, arr: doc.scenes[0].cuts[1].results, j: 0 }`;
  await run(`regenImage(${R}, false)`); await wait();
  const s1 = w.__sent[0];
  ok(s1 && s1.refs.length === 2 && s1.p.startsWith('a smiling girl') && s1.p.includes('previous panel of the same scene') && s1.p.includes('The other attached image(s) are character sheets'), '다시 만들기: 같은 씬 앞 컷 그림(첫 장) + 캐릭터 시트를 참고 그림으로 + 안내');
  run(`fbText.set(doc.scenes[0].cuts[1], '눈을 크게')`);
  await run(`regenImage(${R}, true)`); await wait();
  const s2 = w.__sent[1];
  ok(s2 && s2.refs.length === 2 && s2.p.includes('Revise the first attached reference image: 눈을 크게') && s2.p.includes('The other attached image(s) are character sheets'), '고쳐서 다시: 고칠 그림이 첫 장, 그다음 시트');
  // 오른쪽 창 탭 줄: 좁으면 아이콘만 (글자·말풍선은 남김)
  const head = $('#preview .prev-head'), tabs = $('.prev-tabs');
  const size = (x, k, v) => Object.defineProperty(x, k, { configurable: true, get: () => v });
  [...tabs.children].forEach(b => size(b, 'scrollWidth', 90)); run(`$('#cloudp-h').hidden = false`);
  size(head, 'clientWidth', 600); run('fitPrevTabs()');
  ok(!tabs.classList.contains('compact'), '넓으면 탭 글자 그대로');
  size(head, 'clientWidth', 320); run('fitPrevTabs()');
  const tb = [...tabs.children];
  ok(tabs.classList.contains('compact') && tb.every(b => b.dataset.ic && b.textContent.trim() && b.dataset.tip), '좁으면 아이콘만 (☁ 클라우드 탭도), 글자·말풍선은 남김');
  ok(html.includes('.prev-tabs.compact button{font-size:0') && html.includes('.prev-head .prev-tabs{flex:0 1 auto;min-width:0;overflow-x:auto'), '잘리지 않게: 아이콘만, 그래도 넘치면 탭 줄 안에서 가로로');
  size(head, 'clientWidth', 600); run('fitPrevTabs()');
  ok(!tabs.classList.contains('compact'), '다시 넓히면 글자로');
  run(`prevFocus = null; setPrevTab('set'); setPane('prev', true, false); renderPreview();`);
  ok($('#prev-seg').hidden && !$('#set-body').hidden, '작품 설정 탭에서는 [이 컷][이 화 전체]가 드러나지 않음');
  // 시놉시스 칸 (대표님 2026-12-03: 마지막 글자가 안 보이던 칸)
  run(`openSyn(false)`); await wait();
  const syn = $('#syn-text'); const h0 = syn.style.height; run(`dirty = false; setting.synopsis = ''`);
  syn.value = '하루가 집을'; syn.dispatchEvent(new w.InputEvent('input', { bubbles: true, isComposing: true }));
  ok(run('setting.synopsis') === '' && !run('dirty') && syn.style.height === h0, '시놉시스 칸: 조합 중엔 값·높이·저장 표시를 건드리지 않음');
  syn.dispatchEvent(new w.CompositionEvent('compositionend', { bubbles: true })); await wait(30);
  ok(run('setting.synopsis') === '하루가 집을' && run('dirty'), '조합이 끝나면 한 번에 반영');
  syn.value = '하루가 집을 나'; syn.dispatchEvent(new w.InputEvent('input', { bubbles: true }));
  ok(run('setting.synopsis') === '하루가 집을 나', '조합이 아닌 입력은 바로');
  run(`$('#syn-dlg').open = false; curTab = 'conti'; showTab('conti')`);
  // 표 칸 너비 조절 (대표님 11)
  run(`render()`);
  const rs = $$('.sheet thead .col-rs');
  ok(rs.length === 4 && rs.every(h => h.dataset.tip?.startsWith('칸 너비 조절\n') && h.getAttribute('role') === 'separator' && h.tabIndex === 0), '머리 칸 사이마다 너비 손잡이 4개 (말풍선·키보드)');
  run(`prefs.colW = [100, 200, 200, 200, 300]; setColPair(1, 50)`);
  ok(run('prefs.colW.join()') === '100,250,150,200,300' && $$('.sheet colgroup col')[1].style.width === '250px', '끌면 그 칸과 오른쪽 칸 너비를 나눠 바꿈 (전체는 그대로)');
  run(`setColPair(1, 500)`);
  ok(run('prefs.colW[2]') === 100, '오른쪽 칸은 최소 너비 아래로 안 줄어듦');
  rs[1].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  ok(run('prefs.colW[1]') === 284, '← 키로도 조절');
  rs[1].dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  ok(!run('prefs.colW') && $$('.sheet colgroup col')[1].style.width === '', '두 번 누르면 처음 너비');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
  await wait(60); w.close();
}, 400);
