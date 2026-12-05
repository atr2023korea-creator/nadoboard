// 새 방향 1·4·5·6: 시놉시스부터, 매체(웹툰·만화·애니·실사·숏폼) 고르기, 매체에 맞는 칸 이름과 Claude 요청
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const errors = []; w.addEventListener('error', e => errors.push(e.message));

(async () => {
  await wait(200);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  // 1. 시놉시스부터
  run('closeHome(); synFirst()'); // 2026-12-05: 켤 때 홈이 떠 있으면 홈 그대로 (닫은 뒤에만 시놉시스부터)
  ok($('#syn-dlg').open && !$('#syn-first').hidden && $('#syn-first').textContent.startsWith('1단계: 시놉시스부터'), '새 작품은 시놉시스 창이 먼저 (1단계 안내)');
  $('#syn-dlg').open = false;
  run(`setting.synopsis = '한 줄 시놉시스'`); run('synFirst()');
  ok(!$('#syn-dlg').open, '시놉시스가 있으면 먼저 띄우지 않음');
  run(`setting.synopsis = ''`);
  $('#b-syn').click();
  ok($('#syn-first').hidden, '[시놉시스로 얼개 만들기] 버튼으로 열면 1단계 안내 없음');

  // 2. 매체
  const media = [...w.document.querySelectorAll('#syn-media .chip')];
  ok(media.length === 6 && media.map(b => b.textContent).join() === '웹툰,출판 만화,애니메이션,실사 영화·드라마,숏폼,소설' && media.every(b => b.dataset.tip.includes('\n')), '매체 6가지(소설 포함), 말풍선');
  ok($('#syn-media .chip.on').textContent === '웹툰' && run('mediumKey()') === 'webtoon', '기본은 웹툰');
  ok($('thead th').textContent === '컷', '웹툰: 컷');
  w.__autoAsk = true; media[3].click(); await wait(150); // 2026-12-05: 다른 판(영상)이면 이 작품을 영상 판으로 바꿈 (묻고)
  ok(run('medView') === 'video' && run('setting.medium') === 'live' && $('#syn-media .chip.on').textContent === '실사 영화·드라마', '실사 고르기');
  const heads = [...w.document.querySelectorAll('thead th')].map(e => e.textContent).join();
  ok(heads === '샷,화면,연출·카메라,대사·소리,레퍼런스' && $('thead th').dataset.tip.startsWith('샷\n'), '영상 매체: 칸 이름과 말풍선이 샷·화면·연출·카메라·대사·소리로');
  ok(run(`doc.scenes[0].cuts.length`) && $('#rows td.scene').getAttribute('data-label') === '화면', '휴대폰 카드의 칸 이름도');
  run(`doc.scenes[0].cuts[0].scene = '옥상'`);
  ok(run('serialize()').includes('#### 장면\n') && !run('serialize()').includes('#### 화면'), '파일 형식은 하나: 칸 제목은 그대로 (장면)');
  ok(run('buildCutPrompt(doc.scenes[0].cuts[0], [])').startsWith('실사 영화·드라마 한 샷을 만들 영상 생성 AI용 프롬프트'), '컷 프롬프트 요청이 실사 영상용으로');
  ok(run('mediumText()').includes('## 매체: 실사 영화·드라마'), '얼개 요청에 매체 한 줄');
  const st = run('serializeSetting()');
  ok(/^---\nformat: ndc-setting\n[^]*\nmedium: live\n---/.test(st), '작품설정.md 머리말에 medium: live');
  ok(run(`parseSetting(serializeSetting()).setting.medium`) === 'live' && run(`parseSetting('---\\nformat: ndc-setting\\nmedium: 이상한값\\n---\\n').setting.medium`) === '', '다시 읽음, 모르는 매체는 버림');
  run(`doc.scenes[0].cuts[0].scene = ''; dirty = false`); // 빈 화로 (대본이 있으면 먼저 저장을 거침: med-convert.test.js)
  [...w.document.querySelectorAll('#syn-media .chip')][1].click(); await wait(150);
  ok(run('medView') === 'webtoon' && $('thead th').textContent === '칸', '출판 만화: 칸');
  [...w.document.querySelectorAll('#syn-media .chip')][0].click(); await wait(50);
  ok($('thead th').textContent === '컷' && run('mediumText()') === '', '웹툰이면 요청에 매체 줄을 넣지 않음 (토큰 최소)');

  // 3. 장르 3개까지, 작품 스타일과 같은 값
  const chip = name => [...w.document.querySelectorAll('#syn-genres .chip')].find(c => c.textContent === name).querySelector('input');
  for (const g of ['스릴러', '공포', '로맨스', '개그']) { const i = chip(g); i.checked = true; i.dispatchEvent(new w.Event('change')); }
  ok(run('synGenres.length') === 3 && $('#toast').textContent === '장르는 3개까지 고를 수 있어요' && !chip('개그').checked, '장르는 3개까지');
  ok(run('setting.taste.genres.join()') === 'thriller,horror,romance', '시놉시스 창에서 고른 장르 = 작품 스타일 장르');
  $('#syn-audience').value = 'josei'; $('#syn-audience').dispatchEvent(new w.Event('change'));
  ok(run('setting.taste.audience') === 'josei', '독자층도 같은 값');

  // 4. 영어
  run(`prefs.lang = 'en'; setting.medium = 'anime'; render();`);
  ok($('thead th').textContent === 'Shot', '영어판: Shot');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
