// 나도 웹툰 뷰어 (viewer.html): 작품 폴더 열기, 화 고르기, 컷 그림 고르기(채택 → 콘티 → 빈 칸), 대사 말풍선, 말풍선·번역 짝
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'viewer.html'), 'utf8');
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
let blobN = 0;
w.URL.createObjectURL = () => 'blob:x' + blobN++;
w.URL.revokeObjectURL = () => {};
w.scrollTo = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const $ = s => w.document.querySelector(s);
const $$ = s => [...w.document.querySelectorAll(s)];
const run = s => w.eval(s);

// 작품 폴더를 경로 → Blob 묶음으로 (폴더 고르기와 같은 모양)
function folderMap(dir, extra = {}) {
  const map = new w.Map();
  const walk = (d, pre) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n), rel = pre + n;
      if (fs.statSync(p).isDirectory()) walk(p, rel + '/');
      else map.set(rel, new w.Blob([fs.readFileSync(p)]));
    }
  };
  walk(dir, '');
  for (const [k, v] of Object.entries(extra)) map.set(k, new w.Blob([v]));
  return map;
}

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(!$('#start').hidden && $('#strip').hidden, '처음에는 열기 화면');

  // 1. 철칙 1: 모든 버튼·고르기·체크 칸에 말풍선
  const ctrls = $$('button,select,input:not([type=file])');
  const noTip = ctrls.filter(e => !e.dataset.tip);
  ok(ctrls.length >= 8 && !noTip.length, `모든 버튼·메뉴에 말풍선 (${ctrls.length}개) ${noTip.map(e => e.id).join(',')}`);
  ok(!$$('[title]').length, '브라우저 기본 title 툴팁은 쓰지 않음');

  // 2. 철칙 2: 번역 짝
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length} / en ${en.length})`);
  const used = [...html.matchAll(/(?:data-i18n|data-tip-key)="([^"]+)"|\bt\('([\w.]+)'/g)].map(m => m[1] || m[2]);
  const missing = [...new Set(used)].filter(k => !ko.includes(k));
  ok(!missing.length, '쓰는 문구가 모두 사전에 있음 ' + missing.join(','));

  // 3. 형식 읽기와 대사 종류
  const d = run(`parseNdc(${JSON.stringify(fs.readFileSync(path.join(SAMPLE, '나도웹툰_1화.ndc'), 'utf8').replace(/\n/g, '\r\n'))})`);
  ok(d.episode === '1' && d.scenes.length === 2 && d.scenes[0].cuts.length === 3 && d.scenes[0].heading === '원룸 · 새벽 2시', '1화: 씬 2개, 첫 씬 컷 3개, 씬 제목 (CRLF도 읽음)');
  ok(d.scenes[0].cuts[0].sketch === 'assets/1화_1-1_콘티.svg', '콘티 그림 경로');
  const pl = s => JSON.stringify(run(`parseLine(${JSON.stringify(s)})`));
  ok(pl('민수(속마음): 나도... 할 수 있을까?') === JSON.stringify({ type: 'say', who: '민수', kind: 'thought', text: '나도... 할 수 있을까?' }), '속마음 → 생각 말풍선');
  ok(JSON.parse(pl('효과음: 딸깍')).type === 'sfx' && JSON.parse(pl('나레이션: 첫 컷이었다.')).type === 'narr' && JSON.parse(pl('Narration: hi')).type === 'narr', '효과음·나레이션 (영어도)');
  ok(JSON.parse(pl('민수(외침): 야!')).kind === 'shout' && JSON.parse(pl('지은: 안녕')).kind === '', '외침, 보통 대사');
  ok(run(`cutImage({ sketch: 'a.svg', results: [{ role: '', path: 'r1.png' }, { role: '채택', path: 'r2.png' }] })`) === 'r2.png', '컷 그림: 채택한 결과가 먼저');
  ok(run(`cutImage({ sketch: 'a.svg', results: [{ role: '', path: 'r1.png' }] })`) === 'a.svg' && run(`cutImage({ sketch: '', results: [] })`) === '', '채택이 없으면 콘티, 둘 다 없으면 빈 칸');

  // 4. 예시 작품 폴더 열기 (+ 채택 그림이 있는 3화를 시험용으로 덧붙임. samples는 바꾸지 않음)
  const ep3 = '---\nformat: ndc\nversion: 0.2\ntitle: 나도 웹툰 작가\nepisode: 3\n---\n\n## 씬 1\n\n### #1-1\n#### 콘티\n![](assets/1화_1-1_콘티.svg)\n#### 장면\n아침\n#### 결과\n- ![후보](assets/3화_후보.png)\n- 채택: ![](assets/3화_1-1_결과.png)\n';
  const map = folderMap(SAMPLE, { '나도웹툰_3화.ndc': ep3, 'assets/3화_1-1_결과.png': 'png' });
  const opened = await run('openFiles')(map);
  ok(opened && $('#start').hidden && !$('#strip').hidden, '작품 폴더를 열면 웹툰 화면');
  ok($('#w-title').textContent === '나도 웹툰 작가' && w.document.title.startsWith('나도 웹툰 작가'), '작품 제목');
  ok($$('#ep-sel option').map(o => o.textContent).join(',') === '1화,2화,3화' && !$('#ep-sel').hidden, '화 고르기: 1화, 2화, 3화 (화 번호 순)');

  // 5. 1화 그리기
  const cuts = $$('#strip .cut');
  ok(cuts.length === 5 && $$('#strip .scene').length === 2, '1화: 씬 2개, 컷 5개를 세로로');
  ok(!!cuts[0].querySelector('.panel img') && /^blob:/.test(cuts[0].querySelector('img').src), '#1-1: 콘티 그림 표시 (assets에서)');
  ok(cuts[1].querySelector('.panel.empty .desc')?.textContent === '모니터 화면. 빈 원고 파일.', '#1-2: 그림이 없으면 장면 글을 담은 빈 칸');
  const l1 = cuts[0].querySelector('.lines');
  ok(l1.querySelector('.say.thought .who').textContent === '민수' && l1.querySelector('.say.thought .bubble').textContent === '나도... 할 수 있을까?', '속마음 말풍선 (이름 + 대사)');
  ok(l1.querySelector('.sfx')?.textContent === '딸깍', '효과음은 다른 모양');
  ok(cuts[1].querySelector('.narr')?.textContent === '처음은 언제나 빈 칸이다.', '나레이션 상자');
  ok(!cuts[3].querySelector('.lines'), '대사 없는 컷은 말풍선 없음');
  ok($('#strip').textContent.indexOf('불 꺼진 방') === -1 && $('#strip').textContent.indexOf('외롭지만') === -1 && $('#strip').textContent.indexOf('webtoon panel') === -1, '그림이 있는 컷은 장면 글·연출 의도·프롬프트를 보이지 않음 (독자 화면)');
  ok(!w.document.body.classList.contains('show-ids'), '씬·컷 번호는 기본으로 숨김');
  const nextB = $$('#strip .ep-end button');
  ok(nextB.length === 2 && nextB.every(b => b.dataset.tip) && nextB[1].textContent.includes('다음 화'), '화 끝: 맨 위로·다음 화 (말풍선 있음)');

  // 6. 다음 화, 3화의 채택 그림
  nextB[1].click();
  ok($('#ep-sel').value === '1' && $('.ep-head .ep-no').textContent === '2화', '다음 화 → 2화');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok($('.ep-head .ep-no').textContent === '3화', '→ 키로 다음 화');
  const img3 = $('#strip .cut img');
  ok(!!img3 && run(`urls.get('assets/3화_1-1_결과.png')`) === img3.src, '3화: 콘티보다 채택한 결과 그림');
  ok($('#strip .ep-end').textContent.includes('마지막 화'), '마지막 화 안내');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  ok($('.ep-head .ep-no').textContent === '2화', '← 키로 이전 화');

  // 7. 설정: 말풍선 끄기, 번호 보이기, 영어
  $('#b-prefs').click();
  ok($('#prefs-dlg').open, '설정 창');
  $('#p-tips').checked = false; $('#p-tips').dispatchEvent(new w.Event('change'));
  run('showTip(document.querySelector("#b-open"))');
  ok(!$('#tip').classList.contains('show'), '설정에서 말풍선을 끄면 뜨지 않음');
  $('#p-tips').checked = true; $('#p-tips').dispatchEvent(new w.Event('change'));
  run('showTip(document.querySelector("#b-open"))');
  ok($('#tip').classList.contains('show') && $('#tip b').textContent === '열기', '켜면 말풍선 (첫 줄은 이름)');
  $('#p-ids').checked = true; $('#p-ids').dispatchEvent(new w.Event('change'));
  ok(w.document.body.classList.contains('show-ids'), '씬·컷 번호 보이기');
  $('#p-lang').value = 'en'; $('#p-lang').dispatchEvent(new w.Event('change'));
  ok($('#b-open').textContent === 'Open' && $('.ep-head .ep-no').textContent === 'Ep. 2' && $('#b-open').dataset.tip.startsWith('Open\n'), '영어로 바꾸면 버튼·말풍선·화 이름이 영어');
  ok(JSON.parse(w.localStorage.getItem('nadoviewer-prefs')).lang === 'en', '설정은 이 브라우저에 저장');
  $('#p-lang').value = 'ko'; $('#p-lang').dispatchEvent(new w.Event('change'));

  // 8. .ndc 하나만 열기, 잘못된 파일
  ok(await run('openFiles')(new w.Map([['나도웹툰_2화.ndc', new w.Blob([fs.readFileSync(path.join(SAMPLE, '나도웹툰_2화.ndc'))])]])), '.ndc 하나만 열기');
  ok($('#ep-sel').hidden && $$('#strip .cut').length > 0, '화가 하나면 화 고르기를 숨김');
  ok(!(await run('openFiles')(new w.Map([['x.ndc', new w.Blob(['그냥 글'])]]))) && $('#toast').textContent.includes('.ndc'), '머리말 없는 파일은 안내만 하고 열지 않음');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 50);
