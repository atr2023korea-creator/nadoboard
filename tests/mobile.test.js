// 휴대폰 모드: 좁은 화면 카드 표시, 메뉴 접기, 길게 눌러 말풍선, 전체 화면 파일 내용 보기, 열기 창
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const errors = [];
let narrow = true;
const mqListeners = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    // 좁은 화면(폭 700px 이하)을 흉내 낸다
    w.matchMedia = q => ({ get matches() { return /max-width:\s*700px/.test(q) && narrow; }, media: q, addEventListener: (_, f) => mqListeners.push(f), removeEventListener() {} });
  },
});
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const $ = s => w.document.querySelector(s);
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const run = s => w.eval(s);
const touch = (el, type) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e; };

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  const body = w.document.body;

  // 1. 좁은 화면이면 카드 모드
  ok(body.classList.contains('narrow'), '폭 700px 이하면 휴대폰 모드(body.narrow)');
  run(`doc.scenes[0].cuts[0].scene = '민수가 앉아 있다'; addCut(); render();`);
  const labels = [...w.document.querySelectorAll('#rows tr:not(.scene-row):not(.gen-row)')[0].querySelectorAll('td')].map(td => td.dataset.label);
  ok(labels.join(',') === '장면,연출 의도,대사(효과음),레퍼런스', '카드의 칸마다 이름표 (표 머리 칸 대신): ' + labels.join(','));
  ok(w.document.querySelectorAll('#rows .row-tools button').length === 10 && w.document.querySelectorAll('#rows .gen-toggle').length === 2, '카드에서도 컷 도구(옮기기·넣기·지우기·⋯ 메뉴)와 프롬프트·결과 펼치기');
  const css = [...w.document.querySelectorAll('style')].map(s => s.textContent).join('\n');
  ok(/body\.narrow table[^{]*\{display:block/.test(css) && /body\.narrow thead\{display:none\}/.test(css), '좁은 화면 CSS: 표를 위아래로 쌓고 머리 줄을 숨김');
  ok(run('serialize()').includes('#### 장면\n민수가 앉아 있다'), '보여 주는 방식만 바뀌고 .ndc는 그대로');

  // 2. 헤더 메뉴 접기
  const bar = $('header.bar');
  ok(!bar.classList.contains('menu-open') && $('#b-menu').dataset.tip.startsWith('메뉴\n'), '메뉴 버튼(말풍선 있음), 처음엔 접힘');
  ok([...w.document.querySelectorAll('header.bar .hm')].map(b => b.id).join(',') === 'f-newwork,b-new,b-open,f-recent,b-cloudw,b-aiget,b-syn,b-save,b-saveas,f-print,b-epver,b-restore,b-copy,b-share,b-notice,b-bug,b-fb,t-addscene,t-addcut,t-genall,t-videoall,b-gaps,b-check,e-aikeep,b-text,b-prefs', '메뉴 안 항목: 파일(새 화·열기·작품 설정 한번에·저장·다른 이름·인쇄·AI용 복사·보내기·의견), 편집(씬·컷·그림·영상·빈 칸·검사·최근 AI 결과), 파일 내용, 설정');
  $('#b-menu').click();
  ok(bar.classList.contains('menu-open') && $('#b-menu').getAttribute('aria-expanded') === 'true', '메뉴를 누르면 펼쳐짐');

  // 3. 파일 내용 보기: 메뉴에서 열면 메뉴는 접히고, 전체 화면 + 닫기 버튼
  $('#b-text').click();
  ok(!bar.classList.contains('menu-open') && !$('#textview').hidden, '메뉴 항목을 누르면 실행되고 메뉴는 접힘');
  ok(/body\.narrow aside#textview:not\(\[hidden\]\)\{position:fixed;inset:0/.test(css), '좁은 화면에서 파일 내용 보기는 전체 화면');
  ok(!!$('#b-tv-close').dataset.tip, '파일 내용 보기 닫기 버튼과 말풍선');
  $('#b-tv-close').click();
  ok($('#textview').hidden && !$('#b-text').classList.contains('on'), '닫기를 누르면 닫힘');

  // 4. 길게 누르면 말풍선, 그때는 버튼이 눌리지 않음
  const tip = $('#tip');
  touch($('#b-menu'), 'touchstart'); await wait(650);
  ok(tip.classList.contains('show') && tip.textContent.startsWith('메뉴'), '0.5초 길게 누르면 말풍선이 뜸');
  const te = touch($('#b-menu'), 'touchend');
  ok(te.defaultPrevented, '길게 누른 뒤 손을 떼면 버튼이 눌리지 않게 막음');
  $('#b-menu').click();
  ok(!bar.classList.contains('menu-open'), '길게 누른 직후의 누름은 무시');
  ok(tip.classList.contains('show'), '손을 떼도 말풍선이 잠시 남음');
  await wait(2600);
  ok(!tip.classList.contains('show'), '잠시 뒤 말풍선이 사라짐');

  // 짧게 누르기: 말풍선 없이 바로 눌림, 터치 뒤의 가짜 마우스 올리기는 무시
  await wait(1100);
  touch($('#b-menu'), 'touchstart'); await wait(100);
  const te2 = touch($('#b-menu'), 'touchend');
  $('#b-menu').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  $('#b-menu').click(); await wait(450);
  ok(!te2.defaultPrevented && bar.classList.contains('menu-open') && !tip.classList.contains('show'), '짧게 누르면 말풍선 없이 바로 눌림');
  $('#b-menu').click();

  // 설정에서 말풍선을 끄면 길게 눌러도 안 뜸
  run('prefs.tips = false');
  touch($('#b-save'), 'touchstart'); await wait(650);
  ok(!tip.classList.contains('show'), '말풍선 끄기는 길게 누르기에도 적용');
  touch($('#b-save'), 'touchend');
  run('prefs.tips = true');

  w.__autoAsk = true; // 저장 안 한 내용 확인 창은 자동으로 "예"
  // 5. 열기 창: 휴대폰에서는 zip/.ndc 고르기가 먼저, 파일 종류 제한 없음
  await run('openFolder()');
  const first = $('#open-dlg .open-choices').firstElementChild;
  ok($('#open-dlg').open && first.id === 'b-open-zip' && first.classList.contains('primary'), '휴대폰 열기 창: zip/.ndc 고르기가 맨 위');
  ok(!$('#zip-in').hasAttribute('accept'), '휴대폰에서는 파일 종류 제한을 풀어 .ndc도 고를 수 있음');
  ok($('#img-in').getAttribute('accept') === 'image/*', '그림 넣기: 카메라·사진첩 모두 고를 수 있음');
  $('#open-cancel').click();

  // 6. 넓은 화면으로 돌아가면 표 모드
  $('#b-menu').click();
  narrow = false; mqListeners.forEach(f => f());
  ok(!body.classList.contains('narrow') && !bar.classList.contains('menu-open'), '넓어지면 표 모드로, 메뉴는 접힘');
  await run('openFolder()');
  ok($('#zip-in').getAttribute('accept') === '.zip,.ndc', '넓은 화면 열기 창은 원래대로');
  $('#open-cancel').click();

  // 7. 철칙
  run(`prefs.lang = 'en'; render();`);
  ok($('#b-menu').textContent === 'Menu' && w.document.querySelector('#rows td').dataset.label === 'Scene', '영어판: 메뉴, 카드 이름표');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && !['picker-cancel', 'prefs-close'].includes(b.id));
  ok(noTip.length === 0, '모든 버튼 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 300);
