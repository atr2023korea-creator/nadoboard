// 캐릭터 시트: 카드 속 시트 상자, [🧍 캐릭터 시트 넣기] (여러 인물·새 캐릭터), 저장 형식, 컷 프롬프트 레퍼런스, Claude로 외모 채우기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.Blob = globalThis.Blob; } });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));
const png = name => new Blob([name], { type: 'image/png' });

(async () => {
  await wait(200);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  run('shrink = async b => b');

  // 1. 눈에 띄는 버튼
  const top = $('#b-sheet');
  ok(top && top.textContent === '캐릭터 시트 넣기' && top.dataset.tip.startsWith('캐릭터 시트 넣기\n') && top.closest('#setting'), '작품 설정의 캐릭터 칸에 [🧍 캐릭터 시트 넣기] 버튼과 말풍선');

  // 2. 그림 하나 → 새 캐릭터 두 명 (한 장에 여러 인물)
  w.__sheetBlob = png('both');
  await run('openSheetIn(__sheetBlob)');
  ok($('#sheet-dlg').open && $('#sheet-prev').src.startsWith('blob:') && $('#sheet-who').children.length === 0, '시트 창: 미리보기, 아직 캐릭터 없음');
  $('#sheet-ok').click();
  ok($('#sheet-dlg').open && $('#sheet-msg').textContent === '캐릭터를 고르거나 새 이름을 쓰세요', '아무도 안 고르면 안내');
  $('#sheet-new').value = '민수, 지연';
  $('#sheet-ok').click();
  ok(!$('#sheet-dlg').open && run('setting.characters.map(c => c.name).join()') === '민수,지연' && run('setting.characters[0].sheets[0].img === setting.characters[1].sheets[0].img'), '새 캐릭터 둘이 같은 시트 한 장을 나눠 가짐');
  ok(!$('#setting').hidden && $('#toast').textContent === '캐릭터 시트를 넣었어요: 민수, 지연', '작품 설정이 열리고 알림');

  // 3. 카드 속 시트 상자
  const box = $('#s-chars .char .sheetbox');
  ok(box && box.querySelector('img') && box.querySelector('.sheetbox-head b').textContent === '캐릭터 시트' && [...box.querySelectorAll('button')].every(b => b.dataset.tip), '카드 맨 위에 시트 상자 (큰 그림, 말풍선)');
  ok([...box.querySelectorAll('button')].some(b => b.textContent === 'AI(Claude)로 외모 채우기' && b.classList.contains('need-claude')), 'Claude 안에서만 보이는 [Claude로 외모 채우기]');
  const note = box.querySelector('input.ref-role'); note.value = '정면·옆·뒤'; note.dispatchEvent(new w.Event('input'));
  // 기존 캐릭터를 골라 한 장 더 (여러 장)
  w.__sheet2 = png('back');
  await run('openSheetIn(__sheet2)');
  ok($('#sheet-who').children.length === 2 && $('#sheet-who .chip').dataset.tip, '이미 있는 캐릭터는 골라 누르기');
  $('#sheet-who .chip').click();
  ok($('#sheet-who .chip.on').textContent === '민수', '고르면 표시');
  $('#sheet-ok').click();
  ok(run('setting.characters[0].sheets.length') === 2 && run('setting.characters[1].sheets.length') === 1, '한 캐릭터에 시트 여러 장');
  // 끌어다 놓기로도
  const box2 = $('#s-chars .char:nth-child(2) .sheetbox');
  const ev = new w.Event('drop', { bubbles: true, cancelable: true }); ev.dataTransfer = { files: [new w.File(['x'], 'j.png', { type: 'image/png' })] };
  w.__autoAsk = 'add'; // 시트가 이미 있으면 [맨 앞에 두기]/[뒤에 더하기]를 묻는다 (어디에나 끌어다 놓기, 12-05)
  box2.dispatchEvent(ev); await wait(); delete w.__autoAsk;
  ok(run('setting.characters[1].sheets.length') === 2, '시트 상자에 끌어다 놓기');

  // 4. 저장 형식: 용도 꼬리표 '시트', 여러 인물 시트는 이름을 모두 붙인 한 파일
  const text = run('serializeSetting()');
  ok(text.includes('### 민수\n- 시트: ![정면·옆·뒤](assets/캐릭터_민수_지연_시트.png)\n- 시트: ![](assets/캐릭터_민수_시트.png)'), '작품설정.md: - 시트: ![메모](assets/캐릭터_민수_지연_시트.png)');
  ok(text.includes('### 지연\n- 시트: ![](assets/캐릭터_민수_지연_시트.png)\n- 시트: ![](assets/캐릭터_지연_시트.png)'), '같은 그림은 같은 경로 (파일 하나)');
  ok(run('allImgs().filter(([i]) => i === setting.characters[0].sheets[0].img).length') === 1, '저장할 그림 목록에도 한 번만');
  const back = run(`JSON.stringify(parseSetting(serializeSetting()).setting.characters.map(c => [c.name, c.sheets.map(s => s.img.path + '|' + s.note), c.refs.length]))`);
  ok(back === JSON.stringify([['민수', ['assets/캐릭터_민수_지연_시트.png|정면·옆·뒤', 'assets/캐릭터_민수_시트.png|'], 0], ['지연', ['assets/캐릭터_민수_지연_시트.png|', 'assets/캐릭터_지연_시트.png|'], 0]]), '다시 읽으면 시트 그대로');
  const old = run(`JSON.stringify(parseSetting('## 캐릭터\\n\\n### 하나\\n- 정면: ![](assets/a.png)\\n- sheet: ![](assets/b.png)\\n').setting.characters[0], (k, v) => k === 'img' ? v.path : v)`);
  ok(/"sheets":\[\{"img":"assets\/b.png"/.test(old) && /"refs":\[\{"img":"assets\/a.png","role":"정면"/.test(old), '기존 캐릭터 그림은 그대로, 영어 꼬리표 sheet도 시트로 읽음');

  // 5. 컷 프롬프트: 그 컷에 나오는 인물의 시트만 레퍼런스로
  run(`sampleImgMax = 5; doc.scenes[0].cuts[0].scene = '민수가 창밖을 본다'; doc.scenes[0].cuts[0].dialogue = '';`);
  const imgs = run('cutImages(doc.scenes[0].cuts[0]).map(x => x.what)');
  ok(imgs.length === 2 && imgs.every(x => x.startsWith('캐릭터 시트(민수)')), '컷에 나오는 민수의 시트 2장만 (지연 것은 안 보냄)');
  run(`doc.scenes[0].cuts[0].scene = '빈 방'`);
  ok(run('cutImages(doc.scenes[0].cuts[0]).length') === 0, '인물이 안 나오면 시트도 안 보냄');

  // 6. Claude로 외모 채우기: 그 그림 하나와 이름만
  const calls = [];
  w.__calls = calls;
  run(`sampleFn = async (input, o) => { __calls.push({ input, n: (o.images || []).length }); return { text: '20대 남성, 짧은 검은 머리, 둥근 안경, 회색 후드티', truncated: false }; }; sampleImgMax = 3; document.body.classList.add('has-claude'); __autoAsk = true;`);
  const lookBtn = [...$('#s-chars .char .sheetbox').querySelectorAll('button')].find(b => (b.dataset.aiKey || '').includes('look') || b.textContent.includes('외모 채우기'));
  lookBtn.click(); await wait(80);
  ok(calls.length === 1 && calls[0].n === 1 && calls[0].input.includes('"민수"') && calls[0].input.length < 300 && !calls[0].input.includes('지연'), 'Claude에게는 그림 한 장과 이름만 (짧은 요청)');
  ok(run('setting.characters[0].look') === '20대 남성, 짧은 검은 머리, 둥근 안경, 회색 후드티', '확인하면 외모 칸에 들어감');

  // 6-1. 시놉시스 창 '등장인물' 단계: 뽑은 캐릭터마다 [🖼 이미지 만들기], 윤곽(외모)만 있고 시트가 없으면 눈에 띄게
  run(`mergeChars('### 서연\\n- 역할: 조력자\\n- 외모: 20대 여성, 긴 갈색 머리')`);
  const rows = [...$('#syn-chars').querySelectorAll('.syn-char')];
  const seo = rows.find(r => r.textContent.includes('서연')), mins = rows.find(r => r.textContent.includes('민수'));
  const seoBtn = seo?.querySelector('button');
  ok(rows.length === 3 && seoBtn?.textContent === 'AI 시트 만들기' && seoBtn.dataset.tip.startsWith('AI 캐릭터 시트 만들기 (정면·옆·뒤)\n') && seoBtn.classList.contains('primary'), '등장인물 단계에 캐릭터별 [ 이미지 만들기] (말풍선, 시트 없으면 강조)');
  ok(mins.textContent.includes('시트 2장') && !mins.querySelector('button').classList.contains('primary'), '시트가 이미 있으면 장수 표시, 강조 안 함');
  ok([...w.document.querySelectorAll('#s-chars .char')].find(c => c.querySelector('input').value === '서연').querySelector('.sheetbox-head button.ready')?.textContent === 'AI 캐릭터 시트 만들기', '카드의 [캐릭터 이미지 만들기]도 윤곽이 나오면 강조');
  run(`sampleFn = async () => ({ text: 'model sheet of Seoyeon', truncated: false }); __autoAsk = true; navigator.clipboard && (navigator.clipboard.writeText = async () => {});`);
  seoBtn.click(); await wait(80);
  ok(!w.document.querySelector('.syn-char .ai-status')?.textContent.includes('오류'), '나도 AI 없이 누르면 프롬프트를 건넴 (오류 없음)');

  // 7. 영어 파일
  run(`prefs.lang = 'en'; render();`);
  ok(run('serializeSetting()').includes('- sheet: ![front·side·back]'.replace('front·side·back', '정면·옆·뒤')) && $('#b-sheet').textContent === 'Add character sheet', '영어판: 꼬리표 sheet, 버튼 번역');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
