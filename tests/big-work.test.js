// 2026-12-05 점검 5차(큰 작품: 50화·컷 수백 개): 오피스처럼 많아도 창이 넘치지 않고, 지금 자리를 놓치지 않게.
// 1) 바깥 변경 확인 창이 파일 이름 50개로 가득 찼다 → 앞 세 개 + '외 N개'
// 2) 인쇄 표지가 화 이름 50개로 가득 찼다 → 넷 이상은 '처음 ~ 끝'
// 3) 컷 400개 화에서 컷 하나 더하기가 0.9초 → 칸 높이를 한 번에 잰다(growAll)
// 4) 영상편집기: 나도보드에서 46화로 열어도 위쪽 화 고르기가 1화로 남았다
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ved = fs.readFileSync(path.join(__dirname, '..', 'video', 'editor.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.localStorage.setItem('nadoboard-prefs', JSON.stringify({ tips: true, lang: 'ko', creditAsk: true, guideSeen: 1 })); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  await wait(400);
  const run = s => w.eval(s);
  const names = Array.from({ length: 50 }, (_, i) => `큰작품_${i + 1}화.ndc`);
  const s50 = run(`fewNames(${JSON.stringify(names)})`);
  ok(s50 === '큰작품_1화.ndc, 큰작품_2화.ndc, 큰작품_3화.ndc 외 47개', '파일 50개: 앞 세 개 + 외 47개 → ' + s50);
  ok(run(`fewNames(['a.ndc','b.ndc'])`) === 'a.ndc, b.ndc', '두세 개는 그대로');
  run(`prefs.lang = 'en'`);
  ok(run(`fewNames(['a','b','c','d','e'])`) === 'a, b, c and 2 more', '영어: and N more');
  run(`prefs.lang = 'ko'`);
  // 인쇄 표지
  const eps = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ label: `${i + 1}화` })));
  const cover = run(`(() => { const e = ${eps}.map(x => ({ ...x, doc: { scenes: [], episode: x.label } })); return printHtml(e, 'drama', { title: '큰 작품' }); })()`);
  ok(cover.includes('1화 ~ 50화') && !cover.includes('1화, 2화, 3화'), '인쇄 표지: 50화는 1화 ~ 50화');
  const cover3 = run(`printHtml([1,2,3].map(n => ({ label: n + '화', doc: { scenes: [], episode: n } })), 'drama', { title: 'x' })`);
  ok(cover3.includes('1화, 2화, 3화'), '인쇄 표지: 셋까지는 이름을 모두');
  // 칸 높이: 표 전체를 그릴 때 칸마다 재지 않는다
  ok(/growAll\(tb\.querySelectorAll\('textarea\.cell'\)\)/.test(html) && !/querySelectorAll\('textarea\.cell'\)\.forEach\(grow\)/.test(html), '표를 그릴 때 칸 높이는 한 번에 (growAll)');
  run(`for (let i = 0; i < 60; i++) doc.scenes[0].cuts.push(newCut ? newCut() : JSON.parse(JSON.stringify(doc.scenes[0].cuts[0]))); render()`);
  ok([...w.document.querySelectorAll('#rows textarea.cell')].every(t => /px$/.test(t.style.height)), '컷 60개를 더해도 모든 칸에 높이가 들어감');
  // 영상편집기 화 고르기
  ok(/ep = \{ path, ndc, ed, tl: null, editFile: ef \};\n\s*if \(\[\.\.\.\$\('#ep-sel'\)\.options\]\.some\(o => o\.value === path\)\) \$\('#ep-sel'\)\.value = path;/.test(ved), '영상편집기: 화를 열면 위쪽 화 고르기도 그 화로');
  // 5) 화 고르기 창: 화가 10개 넘으면 찾기 칸, 마스터의 화 제목
  const rows = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ n: `큰작품_${i + 1}화.ndc`, vers: [{ v: 'webtoon', open: 'webtoon' }], at: 0, ep: String(i + 1), epTitle: '시험 화 ' + (i + 1), title: '큰작품' })));
  const pr = run(`chooseEp(${rows})`); await wait(30);
  const q = w.document.querySelector('#picker-list .pk-find');
  ok(q && w.document.activeElement === q && q.dataset.tip, '50화: 찾기 칸이 맨 위에, 바로 칠 수 있게(말풍선 있음)');
  ok(w.document.querySelector('#picker-list .pk-open').textContent === '1화 · 시험 화 1', '줄 이름은 마스터의 화 제목 (1화 · 시험 화 1)');
  q.value = '45'; q.dispatchEvent(new w.Event('input'));
  const vis = [...w.document.querySelectorAll('#picker-list .pk-row:not([hidden]) .pk-open')].map(x => x.textContent);
  ok(vis.length === 1 && vis[0] === '45화 · 시험 화 45', '45를 치면 45화만 남음');
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  ok((await pr)?.name === '큰작품_45화.ndc', 'Enter 로 남은 화를 엶');
  const pr2 = run(`chooseEp(${JSON.stringify(JSON.parse(rows).slice(0, 5))})`); await wait(30);
  ok(!w.document.querySelector('#picker-list .pk-find'), '다섯 화면 찾기 칸 없음');
  w.document.querySelector('#picker-cancel').click(); await pr2;
  // 6) 목차 나무: ↑↓ 키
  ok(/\$\('#rail-list'\)\?\.addEventListener\('keydown'/.test(html) && /\['ArrowUp', 'ArrowDown', 'Home', 'End'\]/.test(html), '목차 나무 ↑↓·Home·End');
  // 7) 웹툰뷰어: 마스터의 화 제목을 머리·화 고르기에
  const vw = fs.readFileSync(path.join(__dirname, '..', 'viewer.html'), 'utf8');
  ok(/e\.epTitle = tt\.get\(epNum\(e\.doc\)\)/.test(vw) && /el\('h2', \{\}, e\.epTitle \|\| d\.title \|\| work\.title\)/.test(vw), '웹툰뷰어: 화 머리에 마스터의 화 제목');
  // 8) 탭마다 굴린 자리를 따로: 캐릭터 시트에서 내린 만큼 작품 연출이 내려가 열리지 않게
  const m = w.document.querySelector('main');
  run(`showTab('chars')`); m.scrollTop = 300; const kept = m.scrollTop;
  run(`showTab('dir')`); const atDir = m.scrollTop;
  run(`showTab('chars')`);
  ok(atDir === 0 && m.scrollTop === kept, '탭을 바꾸면 그 탭의 자리로 (처음 여는 탭은 맨 위)');
  run(`showTab('conti')`);
  // 9) 그림판 컷 크기·캐릭터 비중 고르기도 다른 칸과 같은 모양, 캐릭터 시트 머리 글은 한 줄
  ok(/\.board-head select\{font:inherit/.test(html) && /\.char-head \.cf-cast\{font:inherit/.test(html) && /\.sheetbox-head b\{[^}]*white-space:nowrap/.test(html), '그림판·캐릭터 시트 고르기 모양, 시트 머리 한 줄');
  // 10) 소설 글 칸은 흰 종이, 영상 판은 '시청자' 안내, 판을 바꾸면 위 탭 불도 맞게
  ok(/\.nv-text\{[^}]*background:var\(--paper\)/.test(html), '소설 글 칸 바탕은 종이색');
  run(`medView = 'video'; render()`);
  ok(w.document.querySelectorAll('#rows textarea.cell')[1]?.placeholder.startsWith('시청자'), '웹툰 작품의 영상 판: 연출 의도 안내는 시청자');
  run(`medView = 'webtoon'; render()`);
  ok(/render\(\); renderMed\(\);\n  showTab\(curTab\);/.test(html), '판을 바꾸면 위 탭 불을 다시 맞춤');
  // 11) 마우스로 창을 열어 첫 칸에 저절로 커서가 가면 말풍선을 띄우지 않음(키보드로 옮기면 뜸), 작품 설정 창 고르기 글 잘림
  ok(/if \(Date\.now\(\) - lastNav > 1000\) return;/.test(html) && /lastNav = \/\^\(Tab\|ArrowUp/.test(html), '포커스 말풍선은 Tab·화살표로 옮겼을 때만 (열며 저절로 간 포커스엔 X)');
  ok(run(`I18N.ko['syn.h']`) === run(`I18N.ko['tab.syn']`) && run(`I18N.en['syn.h']`) === run(`I18N.en['tab.syn']`), '시놉시스 머리 글 = 탭 이름');
  ok(/#set-body \.rating-row select\{font-size:14px/.test(html), '좁은 작품 설정 창의 고르기 글씨');
  // 12) 캐릭터 카드 보기에서도 칸마다 이름표(역할·외모·말투…)가 보이게
  ok(/\.char:not\(\.board\) \.cf \.cf-l\{/.test(html), '캐릭터 카드 보기: 칸 이름표');
  run(`if (!setting.characters.length) setting.characters.push(newChar()); showTab('conti'); renderSetting()`);
  const cardLabels = w.document.querySelectorAll('.char:not(.board) .cf-l').length;
  ok(cardLabels > 0, '캐릭터 카드에 칸 이름표가 그려짐 (' + cardLabels + ')');
    ok([...w.document.querySelectorAll('input.scene-head')].every(x => x.dataset.tip), '씬 머리 칸에도 말풍선');
  ok(/\.syn-row>label\{min-width:0;max-width:100%\}/.test(html), "목차 만들기 '펼칠 화'가 상자 밖으로 나가지 않음");
  run(`renderWinfo(); prefs.lang = 'en'; applyStatic()`);
  const wl = [...w.document.querySelectorAll('[data-wl]')].map(x => x.textContent);
  ok(wl.length && wl.every(x => !/[가-힣]/.test(x)) && !/[가-힣]/.test(w.document.querySelector('#b-syn-big').textContent), '영어로 바꾸면 작품명·작가·화 이름표와 [크게 보기]도 영어 → ' + wl.slice(0, 3).join(','));
  run(`prefs.lang = 'ko'; applyStatic()`);
  process.exit();
})();
