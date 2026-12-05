// 2026-12-05 대표님: 홈 화면을 어도비 CC 앱 홈·오피스 시작 화면처럼 — 왼쪽 세로 메뉴, 새로 만들기 카드, 최근 작품 표(매체·화·마지막 작업, 고정, 검색, 목록에서 빼기), 배우기·새 기능
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const now = Date.now();
const RECENT = [
  { k: '하루의길', name: '하루의 길', med: 'novel', eps: 12, file: '하루의길_3화.ndc', at: now - 3600e3 },
  { k: '나도웹툰', name: '나도웹툰', med: 'webtoon', eps: 24, at: now - 30 * 3600e3 },
  { k: '골목', name: '골목의 밤', med: 'video', eps: 3, at: now - 40 * 864e5 },
];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.localStorage.setItem('nadoboard-home-recent', JSON.stringify(RECENT)); } });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {}; w.Element.prototype.scrollTo = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.addEventListener('error', e => errors.push(e.message));
const opened = []; w.open = u => { opened.push(u); return null; };
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  ok(!$('#home').hidden, '시작 첫 화면은 홈');
  // 1. 왼쪽 세로 메뉴 (기존 기능 빠짐없이: 새 작품·열기·클라우드·그림판·영상 편집·편집 화면으로)
  const nav = $$('#home-nav button').map(b => b.id);
  ok(['home-new', 'home-go-top', 'home-open', 'home-cloud', 'home-go-recent', 'home-board', 'home-ved', 'home-go-learn', 'home-close'].every(id => nav.includes(id)), '왼쪽 메뉴: 새 작품·홈·열기·클라우드·최근·그림판·영상 편집·배우기·편집 화면으로');
  ok($$('#home-nav .ico').length >= 9 && !/[\p{Extended_Pictographic}]/u.test($('#home-nav').textContent), '왼쪽 메뉴는 선 아이콘 (이모지 없음)');
  // 2. 새로 만들기 카드 (판 모양 미리보기)
  ok($$('#home-presets .home-preset .hp-thumb .shape').length === 6, '새로 만들기 카드 6개 (판 모양 미리보기)');
  // 3. 최근 작품 표
  await wait(30);
  const rows = () => $$('#home-recent .hr-row:not(.hr-head)');
  ok(rows().length === 3 && rows()[0].textContent.includes('하루의 길') && rows()[0].textContent.includes('소설') && rows()[0].textContent.includes('12화') && rows()[0].textContent.includes('오늘'), '최근 작품 표: 이름·매체·화 수·마지막 작업');
  ok($('#home-recent .hr-head').textContent.includes('마지막 작업') && rows()[1].textContent.includes('어제'), '표 머리 + 어제');
  $('#home-q').value = '골목'; $('#home-q').dispatchEvent(new w.Event('input')); await wait(30);
  ok(rows().length === 1 && rows()[0].textContent.includes('골목의 밤'), '검색: 이름에 든 글자로 거르기');
  $('#home-q').value = '없는이름'; $('#home-q').dispatchEvent(new w.Event('input')); await wait(30);
  ok($('#home-recent').textContent.includes('찾는 이름의 작품이 없어요'), '검색 결과 없음 안내');
  $('#home-q').value = ''; $('#home-q').dispatchEvent(new w.Event('input')); await wait(30);
  rows()[2].querySelector('.hr-pin').click(); await wait(30);
  ok($('#home-recent .hr-group').textContent === '고정한 작품' && rows()[0].textContent.includes('골목의 밤') && rows()[0].querySelector('.hr-pin.on') && JSON.parse(w.localStorage.getItem('nadoboard-home-recent')).find(x => x.k === '골목').pin === true, '고정: 맨 위 고정한 작품 묶음으로 (기억)');
  rows()[1].querySelector('.hr-rm').click(); await wait(30);
  ok(rows().length === 2 && !$('#home-recent').textContent.includes('하루의 길'), '목록에서 빼기 (파일은 그대로)');
  ok($$('#home button').every(b => b.dataset.tip && b.dataset.tip.includes('\n')), '홈 화면 모든 버튼 말풍선 (첫 줄 이름, 다음 줄 사용법)');
  // 4. 지금 연 작품을 기억 (홈을 열 때)
  run(`dir = { name: '새작품', entries: async function* () {} }; setting.title = '새 작품 제목'; openHome();`); await wait(30);
  ok(rows().some(r => r.textContent.includes('새 작품 제목')) && JSON.parse(w.localStorage.getItem('nadoboard-home-recent'))[0].k === '새작품', '지금 연 작품이 최근 목록 맨 앞에');
  run(`dir = null`);
  // 5. 배우기·새 기능
  ok($$('#home-learn button').length === 4 && $('#home-learn').textContent.includes('사용 설명서'), '배우기 카드 4개 (시작하기·사용 설명서·자주 묻는 질문·고객센터)');
  $$('#home-learn button')[1].click();
  ok(opened[0] === 'https://nadotool.com/guide.html', '사용 설명서 → 홈페이지 가이드');
  ok($$('#home-news li').length === 4 && $('#home-news').textContent.includes('핵심 대사'), '새 기능 소식 3개 + 모든 소식 보기');
  // 6. 영어판
  run(`prefs.lang = 'en'; renderHome();`); await wait(30);
  ok($('#home-learn').textContent.includes('User guide') && $('#home-recent .hr-head').textContent.includes('Last worked'), '영어판 문구');
  const I = run('I18N'); const ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => k in I.en), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
  process.exit();
}, 300);
