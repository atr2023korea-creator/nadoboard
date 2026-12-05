// 철칙 4: 작품 탭을 닫을 때 '내 작품 스타일 정하기' 창 (2026-12-04부터 저장할 때는 작품 이름·화 창만). 작품설정.md의 ## 스타일, Claude 안에서는 db로 나누기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));

function page(claude) {
  const errors = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: claude ? 'https://claude.ai/' : 'http://localhost/',
    beforeParse(w) { if (claude) w.claude = claude; w.Blob = globalThis.Blob; },
  });
  const w = dom.window;
  let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++); w.URL.revokeObjectURL = () => { };
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.addEventListener('error', e => errors.push(e.message));
  return { w, errors, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}

(async () => {
  const A = page(null), { $, run, w } = A;
  await wait(200);
  ok(A.errors.length === 0, '스크립트 오류 없음 ' + A.errors.join('|'));
  w.__styleTest = true;
  run(`setting.style = '굵은 선, 흑백 위주'; synAudience = 'seinen';`);

  // 1. 처음 저장: 정하기 창 (닫아도 다음에 또)
  let done = false;
  run('askStyle()').then(() => { done = true; });
  await wait();
  ok($('#style-dlg').open && !$('#style-form').hidden && $('#style-confirm').hidden, '저장하면 스타일 창이 뜸 (처음은 고르는 화면)');
  ok($('#style-genres').children.length === run('Object.keys(GENRES).length') && run('Object.keys(GENRES).length') >= 34 && $('#style-aud').children.length === 5, '장르는 GENRES 전부, 독자층 5개');
  ok($('#style-art').value === '굵은 선, 흑백 위주' && $('#style-aud .chip.on').textContent === '청년', '이미 있는 그림체·독자층은 미리 채움');
  ok([...w.document.querySelectorAll('#style-dlg button')].every(b => b.dataset.tip), '창 안 모든 버튼 말풍선');
  ok(![...w.document.querySelectorAll('#style-dlg button')].some(b => /나중에/.test(b.textContent)), '[나중에] 없이 [보내기]·[닫기]만');
  $('#style-aud .chip.on').click();
  $('#style-send').click();
  ok($('#style-dlg').open && $('#style-msg').textContent === '장르나 독자층을 하나 이상 골라 주세요', '아무것도 안 고르면 보내지 않고 안내');
  $('#style-close').click(); await wait();
  ok(done && !$('#style-dlg').open && !run('tasteSet(setting.taste)'), '[닫기]: 저장은 계속, 스타일은 비어 있음');

  // 2. 다시 저장: 또 고르는 화면. 장르 3개까지
  done = false;
  run('askStyle()').then(() => { done = true; });
  await wait();
  ok(!$('#style-form').hidden, '닫았으면 다음 저장 때 다시 뜸');
  const chip = name => [...w.document.querySelectorAll('#style-genres .chip')].find(b => b.textContent === name);
  for (const g of ['스릴러', '공포', '미스터리·추리', '로맨스']) chip(g)?.click();
  ok($('#style-msg').textContent === '장르는 3개까지 고를 수 있어요' && w.document.querySelectorAll('#style-genres .chip.on').length === 3, '장르는 3개까지');
  $('#style-mood').value = '어둡고 축축한'; $('#style-dir').value = '긴 여백, 클로즈업';
  $('#style-send').click(); await wait();
  ok(done && !$('#style-dlg').open, '[보내기] 하면 저장이 이어짐');
  ok(run('(({ pace, tidy, ...x }) => JSON.stringify(x))(setting.taste)') === JSON.stringify({ genres: ['thriller', 'horror', 'mystery'], audience: 'seinen', mood: '어둡고 축축한', direction: '긴 여백, 클로즈업' }), '작품 설정에 스타일이 들어감 (키로)');
  const text = run('serializeSetting()');
  ok(text.includes('## 스타일\n- 장르: 스릴러, 공포, 미스터리·추리\n- 독자층: 청년\n- 분위기: 어둡고 축축한\n- 연출: 긴 여백, 클로즈업'), '작품설정.md: ## 스타일, 한 줄씩');
  ok((text.match(/굵은 선, 흑백 위주/g) || []).length === 1, '그림체는 그림체 절에만 (두 번 쓰지 않음)');
  ok(run('JSON.stringify(parseSetting(serializeSetting()).setting.taste)') === run('JSON.stringify(setting.taste)'), '다시 읽으면 스타일 그대로');
  ok(run(`(({ pace, tidy, ...x }) => JSON.stringify(x))(parseSetting('## Style\\n- Genre: Thriller, Horror\\n- Audience: Seinen (young men)\\n').setting.taste)`) === JSON.stringify({ genres: ['thriller', 'horror'], audience: 'seinen', mood: '', direction: '' }), '영어 파일의 Style 절도 읽음 (Art style 절과 헷갈리지 않음)');

  // 3. 이미 정한 작품: "그대로 맞나요?"
  done = false;
  run('askStyle()').then(() => { done = true; });
  await wait();
  ok(!$('#style-confirm').hidden && $('#style-form').hidden && $('#style-sum').textContent.startsWith('장르: 스릴러, 공포, 미스터리·추리\n독자층: 청년'), '이미 정했으면 짧은 확인 (지금 스타일 보여 줌)');
  $('#style-keep').click(); await wait();
  ok(done, '[그대로] 하면 바로 저장');
  run('askStyle()'); await wait();
  $('#style-edit').click();
  ok(!$('#style-form').hidden && w.document.querySelectorAll('#style-genres .chip.on').length === 3, '[고치기] 하면 고르는 화면 (지금 값으로)');
  $('#style-close').click();

  // 4. 저장 버튼과 연결
  run('fileName = "나도_1화.ndc"; offerFile = async () => true;');
  w.JSZip = require('jszip');
  run('saveZip(false)'); await wait();
  ok(!$('#style-dlg').open, '저장할 때는 스타일 창이 뜨지 않음 (대표님 12-04)');
  done = false; run('dirty = false; dtCanClose()').then(v => { done = v; }); await wait();
  ok($('#style-dlg').open && !done, '작품 탭을 닫을 때 스타일 창');
  $('#style-keep').click(); await wait();
  ok(done === true, '[그대로] 하면 탭이 닫힘');
  // 처음 저장: 작품 이름·화 창
  run('fileName = ""; doc.title = ""; doc.episode = "1"');
  let got; run('askSaveName()').then(v => { got = v; }); await wait();
  ok($('#savename-dlg').open && $('#sn-file').textContent.includes('_1화.ndc'), '저장 창: 작품 이름·화, 저장할 파일 이름 미리 보기');
  ok([...w.document.querySelectorAll('#savename-dlg button')].every(b => b.dataset.tip) && $('#sn-title').dataset.tip && $('#sn-ep').dataset.tip, '저장 창 말풍선');
  $('#sn-yes').click();
  ok($('#savename-dlg').open && $('#sn-file').textContent === '작품 이름을 적어 주세요', '작품 이름이 없으면 안내');
  $('#sn-title').value = '밤의 원고'; $('#sn-ep').value = '3'; $('#sn-ep').dispatchEvent(new w.Event('input'));
  ok($('#sn-file').textContent === '저장할 파일: 밤의_원고_3화.ndc', '적는 대로 파일 이름: ' + $('#sn-file').textContent);
  $('#sn-yes').click(); await wait();
  ok(got === '밤의_원고_3화.ndc' && run('doc.title') === '밤의 원고' && run('doc.episode') === '3', '저장 → 작품 제목·화가 작품에 들어감');

  // 5. Claude 안: styles/<사람 id>/items 로 나눔
  const writes = [];
  const doc = p => ({ get: async () => ({ exists: false }), set: async d => { writes.push({ op: 'set', p, d }); }, collection: c => ({ add: async d => { writes.push({ op: 'add', p: p + '/' + c, d }); } }) });
  const B = page({ use: async n => ({ db: { doc }, user: { id: async () => 'u_9' } })[n] ?? null });
  await wait(200);
  B.w.__styleTest = true;
  B.run(`doc.title = '밤의 원고'`);
  B.run('askStyle()'); await wait();
  [...B.w.document.querySelectorAll('#style-genres .chip')].find(b => b.textContent === '공포').click();
  B.$('#style-send').click(); await wait(80);
  const add = writes.find(x => x.op === 'add');
  ok(add && add.p === 'styles/u_9/items' && add.d.title === '밤의 원고' && add.d.genres.join() === 'horror' && typeof add.d.at === 'number', 'Claude 안에서는 styles/<사람 id>/items 에 작품 제목과 스타일');
  ok(!/name|email|@/.test(Object.keys(add.d).join() + JSON.stringify(add.d).replace(/"title":"[^"]*"/, '')), '이름·이메일은 보내지 않음');
  ok(writes.some(x => x.op === 'set' && x.p === 'styles/u_9' && x.d.n === 1), '사람 문서에 마지막 시각과 개수');

  // 6. 번역 짝
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
