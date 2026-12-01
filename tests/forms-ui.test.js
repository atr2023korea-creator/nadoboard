// 편집기의 캐릭터 변신(모습): 작품설정 읽기·쓰기(#### 변신:), 캐릭터 시트 탭 [+ 변신 추가](제한 없음), 컷의 모습 꼬리표·고르기(표기는 자동과 다를 때만),
// 그림 요청에는 그 컷 모습 하나만, 목차 화의 '때', 화를 옮기면 모습의 때 번호도
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const SET = ['---', 'format: ndc-setting', 'title: 나도', '---', '', '## 캐릭터', '', '### 민수', '- 역할: 주인공', '- 외모: 20대 후반 남성, 둥근 안경', '- 시트: ![](assets/캐릭터_민수_시트.png)',
  '', '#### 변신: 각성 후', '- 때: 3화부터', '- 외모: 은빛 눈, 검은 전투복', '- 시트: ![](assets/캐릭터_민수_각성-후_시트.png)', '', '#### 변신: 어린 시절', '- 때: 10년 전', '- 외모: 열 살 소년, 노란 우비', ''].join('\n');
const MASTER = ['---', 'format: ndc-master', 'title: 나도', 'lang: ko', '---', '', '## 1부', '', '### 1화 · 시작', '- 요약: a', '', '### 2화 · 회상', '- 요약: b', '- 때: 10년 전', '', '### 3화 · 각성', '- 요약: c', ''].join('\n');
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.Blob = Blob; } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  w.__autoAsk = true;
  // 1. 읽기: 모습은 따로 (기본 외모를 덮지 않음)
  w.__set = SET;
  run(`setting = parseSetting(__set).setting`);
  const ch = run('setting.characters[0]');
  ok(ch.look === '20대 후반 남성, 둥근 안경' && ch.sheets.length === 1 && ch.forms.length === 2, '#### 변신: 은 모습으로 따로 읽음 (기본 외모·시트는 그대로)');
  ok(ch.forms[0].name === '각성 후' && ch.forms[0].when === '3화부터' && ch.forms[0].look === '은빛 눈, 검은 전투복' && ch.forms[0].sheets.length === 1 && ch.forms[1].name === '어린 시절', '모습마다 이름·때·외모·시트');
  // 2. 쓰기: 왕복
  const out = run('serializeSetting()');
  ok(out.includes('### 민수\n- 역할: 주인공\n- 외모: 20대 후반 남성, 둥근 안경') && out.includes('#### 변신: 각성 후\n- 때: 3화부터\n- 외모: 은빛 눈, 검은 전투복\n- 시트: ![](assets/캐릭터_민수_각성-후_시트.png)') && out.includes('#### 변신: 어린 시절'), '작품설정에 #### 변신: 으로 다시 씀 (바뀌는 칸만)');
  w.__out = out;
  ok(run('JSON.stringify(parseSetting(__out).setting.characters[0].forms.map(f => [f.name, f.when, f.look]))') === JSON.stringify([['각성 후', '3화부터', '은빛 눈, 검은 전투복'], ['어린 시절', '10년 전', '열 살 소년, 노란 우비']]), '다시 읽어도 같음');
  // 3. 캐릭터 시트 탭: [+ 변신 추가] (제한 없음)
  run(`showTab('chars')`);
  const add = $('#s-chars .add-form');
  ok(add && add.textContent === '+ 변신 추가' && add.dataset.tip.startsWith('변신 추가\n') && $$('#s-chars .form-card').length === 2, '캐릭터 카드에 모습 카드 2개와 [+ 변신 추가] (말풍선)');
  for (let i = 0; i < 5; i++) $('#s-chars .add-form').click();
  ok($$('#s-chars .form-card').length === 7 && run('setting.characters[0].forms.length') === 7, '[+ 변신 추가]는 개수 제한 없음 (7개)');
  ok($$('#s-chars .form-card')[0].querySelector('.sheetbox') && $$('#s-chars .form-card')[0].querySelector('input[list=when-list]').dataset.tip.startsWith('때\n'), '모습마다 시트 상자와 때 칸 (목록에서 고르기)');
  run(`setting.characters[0].forms.splice(2); renderSetting();`);
  // 새 모습 시트 그림 이름
  run(`setting.characters[0].forms[1].sheets.push({ img: imgFromBlob(new Blob(['x'], { type: 'image/png' })), role: '', note: '' })`);
  ok(run(`allImgs().some(([i, label]) => label === '캐릭터_민수_어린-시절_시트')`), '모습 시트 그림 이름: 캐릭터_민수_어린-시절_시트');
  // 4. 컷의 모습: 목차 차례 3화 → 각성 후 (자동)
  w.__m = MASTER;
  run(`outlineText = stripFrontMatter(__m); fileName = '나도_3화.ndc'; folderFiles = ['나도_1화.ndc', '나도_2화.ndc', '나도_3화.ndc']; doc.scenes[0].cuts[0].scene = '민수가 일어선다'; showTab('conti'); render();`);
  let chip = $('#rows tr[data-cut="0,0"] .form-chip');
  ok(chip && chip.textContent === '민수: 각성 후' && !chip.classList.contains('marked') && chip.dataset.tip.startsWith('이 컷의 모습\n'), '3화 컷: 모습 꼬리표 "민수: 각성 후" (자동, 표기 없음)');
  const pr = run('buildCutPrompt(doc.scenes[0].cuts[0], [])');
  ok(pr.includes('- 민수(각성 후): 은빛 눈, 검은 전투복') && !pr.includes('둥근 안경') && !pr.includes('노란 우비'), '그림 요청에는 그 컷 모습 하나만 (다른 모습 외모는 안 보냄)');
  // 모습 고르기: 기본 → 장면에 '민수(기본)', 다시 자동 → 표기 빠짐
  chip.click();
  let items = $$('#cut-ctx button');
  ok(items.length === 3 && items[1].textContent === '각성 후 · 자동' && items.every(b => b.dataset.tip), '모습 고르기 메뉴: 기본·모습들 (자동 표시, 말풍선)');
  items[0].click(); await wait();
  ok(run('doc.scenes[0].cuts[0].scene') === '민수(기본)가 일어선다' && $('#rows tr[data-cut="0,0"] .form-chip').textContent === '민수: 기본' && $('#rows tr[data-cut="0,0"] .form-chip').classList.contains('marked'), '기본으로 바꾸면 장면에 "민수(기본)" 표기');
  ok(!run('buildCutPrompt(doc.scenes[0].cuts[0], [])').includes('은빛 눈'), '표기대로 기본 외모');
  $('#rows tr[data-cut="0,0"] .form-chip').click();
  $$('#cut-ctx button')[1].click(); await wait();
  ok(run('doc.scenes[0].cuts[0].scene') === '민수가 일어선다', '자동과 같은 모습으로 되돌리면 표기를 뺌 (토큰 최소)');
  // 시트가 없는 모습: 기본 시트를 얼굴만 참고
  run(`setting.characters[0].forms[0].sheets = []; setting.characters[0].sheets[0].img.blob = new Blob(['x'], { type: 'image/png' }); sampleImgMax = 4;`);
  ok(run(`cutImages(doc.scenes[0].cuts[0]).map(x => x.what).join()`) === '캐릭터 시트(민수(각성 후)): 얼굴만 참고, 옷·몸은 외모 글을 따를 것', '모습에 시트가 없으면 기본 시트를 "얼굴만 참고"로');
  // 5. 목차 화의 '때' → 같은 때의 모습
  run(`fileName = '나도_2화.ndc'; render();`);
  ok($('#rows tr[data-cut="0,0"] .form-chip').textContent === '민수: 어린 시절', '2화(때: 10년 전) 컷 → 같은 때의 모습 "어린 시절"');
  run(`openSyn(false); $('#syn-ep').value = '1'; renderEpInfo();`);
  ok($('#syn-ep-when').dataset.tip.startsWith('이 화의 때\n') && $('#syn-ep-when').value === '', '목차 화 편집에 "이 화의 때" 칸 (말풍선)');
  $('#syn-ep-when').value = '10년 전'; $('#syn-ep-when').dispatchEvent(new w.Event('change'));
  ok(run('outlineText').includes('### 1화 · 시작\n- 요약: a\n- 때: 10년 전'), '때를 쓰면 목차(마스터)에 "- 때:" 로');
  // 6. 화를 옮기면 모습의 때 번호도
  run(`$('#syn-dlg').close(); outlineText = stripFrontMatter(__m); dir = null;`);
  await run('moveEp(3, 1)'); await wait();
  ok(run('setting.characters[0].forms[0].when') === '1화부터' && run('setting.characters[0].forms[1].when') === '10년 전' && run('dirty') === true, '3화를 1화 앞으로 → 모습의 때 "3화부터"가 "1화부터"로');
  // 7. 영어
  run(`prefs.lang = 'en'; showTab('chars'); render();`);
  ok($('#s-chars .add-form').textContent === '+ Add form' && run('serializeSetting()').includes('#### Form: Awakened') === false && run('serializeSetting()').includes('#### Form: 각성 후'), '영어판: [+ Add form], #### Form:');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
