// 2안 화면: 머리 막대(아이콘·색·펼침 메뉴), 가운데 [Claude에게 물어보기], 왼쪽 씬 목록, 대본대로 그림·영상 만들기, 어둡게·적녹 테마, 성인 장르
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.Blob = globalThis.Blob; } });
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));

(async () => {
  await wait(200);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));

  // 1. 머리 막대: 아이콘 + 한글 이름, 모든 도구에 말풍선
  const tools = $$('.toolbar .tool');
  ok(tools.length >= 13 && tools.every(b => b.dataset.ic && b.dataset.tip), '도구마다 색 아이콘과 말풍선 ' + tools.filter(b => !b.dataset.tip).map(b => b.id));
  ok($('#t-genall').textContent === '대본대로 그림' && $('#t-videoall').textContent === '영상 만들기', '머리 막대에 [🎨 대본대로 그림] [🎥 영상 만들기]');
  // 펼침 메뉴
  $('#b-more').click();
  ok($('#m-more').classList.contains('open') && $('#b-more').getAttribute('aria-expanded') === 'true' && $$('#m-more .dd button').every(b => b.dataset.ic && b.dataset.tip), '더보기 메뉴: 아이콘·말풍선 있는 항목');
  w.document.body.click();
  ok(!$('#m-more').classList.contains('open'), '바깥을 누르면 메뉴가 닫힘');
  $('#b-view').click(); $('#v-doc').click();
  ok(w.document.body.classList.contains('no-rail') && $('#v-doc').classList.contains('on') && run('prefs.rail') === false, '보기 → 원고만 보기 (기억)');
  $('#v-rail').click();
  ok(!w.document.body.classList.contains('no-rail'), '보기 → 씬 목록과 원고');

  // 2. 씬 목록
  $('#t-addscene').click(); await wait();
  ok($$('#rail-list button').length === run('doc.scenes.length') && $('#rail-list button').dataset.tip.startsWith('씬으로 가기\n'), '씬 목록 = 대본의 씬 (말풍선)');
  const head = $$('.scene-head')[1]; head.value = '옥상 · 밤'; head.dispatchEvent(new w.Event('input'));
  ok($$('#rail-list button')[1].textContent.includes('옥상 · 밤'), '씬 제목을 쓰면 목록도 바로 바뀜');

  // 3. Claude에게 묻기: 연결 없으면 질문 복사, 있으면 답 창
  ok($('#askc-q').placeholder.startsWith('Claude에게 무엇이든') && $('#b-askc').dataset.tip.startsWith('Claude에게 물어보기'), '가운데 [Claude에게 물어보기] 칸');
  const seen = [];
  w.__seen = seen;
  run(`ask = async (m, o) => { __seen.push({ m, o }); return true; }`);
  $('#askc-q').value = '컷 순서는 어떻게 바꿔?';
  $('#askc').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(60);
  ok(seen.length === 1 && seen[0].m.startsWith('Claude가 아직 연결되지') && seen[0].o.input.includes('컷 순서는 어떻게 바꿔?'), 'Claude 없으면 질문을 복사해 건넴');
  const pr = seen[0].o.input;
  ok(pr.includes('## 관련 기능') && pr.length < 2500, '관련 기능 설명만 짧게 (토큰 최소) ' + pr.length);
  run(`sampleFn = async (input, o) => { o.onText?.({ text: '컷 머리의 ↑↓ 를 누르세요' }); return { text: '컷 머리의 [↑] [↓]를 누르세요', truncated: false }; }`);
  $('#askc-q').value = '컷 옮기기';
  $('#askc').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(60);
  ok($('#askc-dlg').open && $('#askc-a').textContent === '컷 머리의 [↑] [↓]를 누르세요', 'Claude가 있으면 답 창에 답');
  run('sampleFn = null'); $('#askc-dlg').close();

  // 4. 대본대로 그림: 나도 AI 없으면 컷별 프롬프트 목록을 건넴
  run(`doc.scenes[0].cuts[0].scene = '비 오는 골목, 우산 쓴 민수'; doc.scenes[0].cuts.push(newCut()); doc.scenes[0].cuts[1].scene = '편의점 안'; render();`);
  ok($$('#rows .cut-gen').length === run('doc.scenes.reduce((n, s) => n + s.cuts.length, 0)') && $('#rows .cut-gen').dataset.tip.startsWith('이 컷 그림 만들기\n'), '컷마다 [🎨 그림] (말풍선)');
  seen.length = 0;
  $('#t-genall').click(); await wait(80);
  ok(seen.length === 1 && seen[0].m.includes('2개') && seen[0].o.input.includes('#1-1: 비 오는 골목') && seen[0].o.input.includes('#1-2: 편의점 안'), '나도 AI 없이: 장면이 있는 2컷의 프롬프트 목록');
  // 나도 AI 있으면: 확인 후 컷마다 그림이 결과 칸에
  run(`nado.token = 'x'; nado.credits = 50; nadoImage = async p => ({ src: 'blob:r', path: '' });`);
  seen.length = 0;
  $('#t-genall').click(); await wait(80);
  ok(seen[0]?.m.startsWith('2컷의 그림을 만들까요?') && run('doc.scenes[0].cuts.every(c => c.results.length === 1)'), '나도 AI: 크레딧 확인 → 2컷 모두 결과 그림');
  // 영상 만들기 대상: 결과 그림이 있고 영상 없는 컷
  run(`makeVideo = async (c) => { c.results.push({ img: { src: 'blob:v', path: 'assets/v.mp4' }, role: '영상' }); return true; };`);
  seen.length = 0;
  $('#t-videoall').click(); await wait(80);
  ok(seen[0]?.m.startsWith('2컷의 영상을 만들까요?') && run('doc.scenes[0].cuts.every(c => c.results.length === 2)'), '영상 만들기: 확인 → 컷마다 영상');

  // 5. 어둡게·적녹 테마
  $('#p-theme').value = 'forest'; $('#p-theme').dispatchEvent(new w.Event('change'));
  ok(w.document.documentElement.getAttribute('data-theme') === 'forest', '어둡게·적녹 테마 고르기');

  // 6. 성인 장르
  ok(run("Object.values(GENRES).filter(g => g.adult).length") === 6 && run("GENRES.adult.label") === true && run("['adultRomance','affair','adultBl','harem','eroticThriller','sexyComedy'].every(k => GENRES[k]?.hints?.peak?.ko && GENRES[k].name.en)"), '성인 장르 6개 (한국어 + 영어)');

  // 6-2. 오른쪽 컷 속성 패널 + 컷 메뉴
  run(`setInsp(true)`);
  const rows = $$('#rows tr[data-cut]');
  rows[1].querySelector('textarea').dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  ok($('#insp-sel').textContent === '#1-2' && rows[1].classList.contains('current') && $$('.insp-tabs button').every(b => b.dataset.tip), '표에서 컷을 고르면 패널 대상이 바뀜 (탭 말풍선)');
  $('#it-gen').click();
  ok($('#insp-body textarea') && $$('#insp-body button').some(b => b.textContent === '🎨 그림'), '생성 탭: 프롬프트 칸과 [🎨 그림]');
  rows[1].querySelector('.cut-more').click();
  const menu = $$('#cut-ctx button');
  ok($('#cut-ctx').classList.contains('open') && menu.length === 8 && menu.every(b => b.dataset.tip && b.dataset.ic), '⋯ 컷 메뉴: 8개 항목 (아이콘·말풍선)');
  menu.find(b => b.textContent === '레퍼런스 관리').click();
  ok(!$('#cut-ctx').classList.contains('open') && $('#it-refs').classList.contains('on'), '메뉴에서 레퍼런스 관리 → 패널 레퍼런스 탭');
  $('#insp-close').click();
  ok($('#insp').hidden && run('prefs.insp') === false, '패널 닫기 (기억)');

  // 6-3. 태블릿판: 보내기 버튼은 nadoTablet.share 가 있을 때만, 설정 줄 이름, 터치 기기 붙여넣기 문구
  ok($('#b-share').hidden && $('#b-share').dataset.tip.startsWith('보내기\n'), '[보내기]는 태블릿판에서만 보임 (말풍선)');
  run(`window.nadoDesktop = { version: '0.1.0', platform: 'android', tablet: true }; renderDesktop();`);
  ok($('#desk-h').textContent === '태블릿판' && $('#desk-folder').dataset.tip.includes('문서/NadoBoard'), '설정의 앱 줄: 태블릿판, 폴더 말풍선도 태블릿 문구');
  ok(run("t('ref.hint')").includes('길게 눌러 붙여넣기') && !run("t('ref.hint')").includes('Ctrl+V'), '터치 기기에서는 (Ctrl+V) 대신 길게 눌러 붙여넣기');
  run(`window.nadoDesktop = undefined;`);

  // 6-1. 성인 라벨: 맨 앞, 다른 장르와 함께(3개 제한에 안 셈), 고르면 등급 19, 라벨 없으면 수위 안내
  run(`openSyn(false)`); await wait();
  const chips = $$('#syn-genres .chip');
  ok(chips[0].classList.contains('adult-label') && chips[0].textContent === '성인 (19)' && chips[0].dataset.tip.includes('잔혹한'), '성인 라벨이 맨 앞 (말풍선에 수위 설명)');
  ok($('#syn-adult-note').textContent.startsWith('성인 라벨 없이(15세까지) 만들 수 없는 것'), '라벨이 없으면 어느 선까지 안 되는지 안내');
  ok(run("buildPrompt('webtoonEp', [], 30)").includes('- 수위: 15세까지'), '얼개 요청에 수위 한 줄 (15세)');
  const pick = name => { const c = chips.find(c => c.textContent.startsWith(name)); const i = c.querySelector('input'); i.checked = true; i.dispatchEvent(new w.Event('change')); return c; };
  pick('공포'); pick('스릴러'); pick('심리');
  pick('성인 (19)');
  ok(run('synGenres.length') === 4 && run('workRating()') === '19' && $('#syn-adult-note').textContent.startsWith('19세 작품이어도'), '공포+스릴러+심리에 성인 라벨도 함께 (중복 선택), 등급 19');
  ok(run("buildPrompt('webtoonEp', synGenres, 30)").includes('- 수위: 19세 작품'), '얼개 요청 수위가 19세로');
  run(`synGenres = []; setting.taste.genres = []; setting.rating = ''; renderSynDialog();`);
  const c2 = $$('#syn-genres .chip').find(c => c.textContent.startsWith('치정·불륜')); const i2 = c2.querySelector('input'); i2.checked = true; i2.dispatchEvent(new w.Event('change'));
  ok(run("synGenres.includes('adult')") && run('workRating()') === '19', '성인 장르를 고르면 성인 라벨이 자동으로 붙음');
  run(`$('#syn-dlg').close()`);

  // 7. 영어판
  run(`prefs.lang = 'en'; render();`);
  ok($('#t-genall').textContent === 'Images from script' && $('#askc-q').placeholder.startsWith('Ask Claude'), '영어판 번역');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
