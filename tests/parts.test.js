// 시놉시스 창: 연출 장치 고르기(칩, 하나만 묶음, 기억) + 요청에 넣을 것(켜고 끄기, 끈 항목은 요청에서 빠짐, 글자 수)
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
  run(`setting.synopsis = '비 오는 밤, 편의점 알바생 지우가 수상한 편지를 받는다.'; setting.style = '굵은 먹선'; setting.world = '현대 서울'; setting.characters.push({ ...newChar(), name: '지우', look: '20대 여성, 단발' }); synGenres = ['thriller']; openSyn(false);`);
  await wait();

  // 1. 연출 장치
  const chips = $$('#syn-devices button.chip');
  ok(chips.length === run('DIRECTING.devices.length') && chips.every(b => b.dataset.tip) && $$('#syn-devices .dev-cat').every(c => c.dataset.tip), '연출 장치 칩 전부, 칩과 묶음 이름에 말풍선');
  ok(JSON.stringify(run('synDevices')) === JSON.stringify(run("defaultDevices(['thriller'])")) && run("synDevices.includes('suspense')"), '처음에는 장르(스릴러) 기본값: 서스펜스');
  const byName = n => $$('#syn-devices button.chip').find(b => b.textContent === n);
  byName('호기심').click();
  ok(run("synDevices.includes('curiosity') && !synDevices.includes('suspense')") && JSON.parse(w.localStorage.getItem('nadoboard-prefs')).devices.includes('curiosity'), '하나만 묶음(주 장치): 호기심을 고르면 서스펜스가 꺼짐, 기억');
  ok(run("buildOutlinePrompt('webtoonEp', synGenres, 10)").includes('주 장치 호기심'), '고른 장치가 목차 요청에 들어감');
  $('#dev-reset').click();
  ok(run("synDevices.includes('suspense')") && run('prefs.devices') === null, '[장르 기본값으로]');

  // 2. 요청에 넣을 것
  const parts = $$('#syn-parts button.chip');
  ok(parts.length === 12 && parts.every(b => b.classList.contains('on') && b.dataset.tip), '요청 항목 12개, 처음엔 모두 켬 (말풍선)');
  const full = run("buildPrompt('webtoonEp', synGenres, 30)");
  ok(/요청 [\d,]+자$/.test($('#parts-sum').textContent), '요청 글자 수 표시');
  const off = name => $$('#syn-parts button.chip').find(b => b.textContent === name).click();
  off('장르 요령'); off('그림체'); off('세계관'); off('등장인물'); off('연출 규칙'); off('스크롤 안내'); off('이야기 구조');
  const cut = run("buildPrompt('webtoonEp', synGenres, 30)");
  ok(!cut.includes('## 장르 지식') && !cut.includes('## 그림체') && !cut.includes('## 세계관') && !cut.includes('## 캐릭터') && !cut.includes('## 이야기 구조') && !cut.includes(run('SCROLL_GUIDE')) && !cut.includes(run('`- ${DIRECTING.episode[0]}`')), '끈 항목은 화 요청에서 빠짐');
  ok(cut.includes('## 출력 규칙') && cut.includes('## 시놉시스') && cut.includes('format: ndc') && cut.includes('편의점 알바생'), '출력 규칙·형식·시놉시스는 그대로');
  ok(cut.length < full.length * 0.6 && /\(([\d,]+)자 줄임\)$/.test($('#parts-sum').textContent), `요청이 짧아지고 줄인 글자 수 표시 (${full.length} → ${cut.length})`);
  const ol = run("buildOutlinePrompt('webtoonEp', synGenres, 10)");
  ok(!ol.includes('## 장르 지식') && !ol.includes('## 세계관') && !ol.includes('## 전체 이야기 구조') && ol.includes('## 시놉시스'), '목차 요청에서도 빠짐');
  const cp = run("buildCutPrompt({ ...newCut(), scene: '지우가 편지를 연다' }, [])");
  ok(!cp.includes('그림체: ') && !cp.includes('등장인물:') && cp.includes('장면: 지우가 편지를 연다'), '컷 그림 요청에서도 그림체·등장인물이 빠짐');
  ok(JSON.parse(w.localStorage.getItem('nadoboard-prefs')).promptOff.genre === true, '끈 항목 기억');
  $('#parts-reset').click();
  ok(run("buildPrompt('webtoonEp', synGenres, 30)") === full && $$('#syn-parts button.chip.on').length === 12, '[모두 켜기]: 처음과 같은 요청');

  // 3. 영어판
  run(`prefs.lang = 'en'; render(); renderSynDialog(); renderParts();`);
  ok($('#syn-dir summary b').textContent === '🎬 Pick directing devices' && $$('#syn-parts button.chip')[0].textContent === 'Story structure', '영어판 번역');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
