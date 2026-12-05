// 캐릭터 시트 보드형·AI 캐릭터 심화·주연/조연/단역 수·새 인물 묻기·창 순서와 [다음 단계] (2026-12-04 대표님 1~4번)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const errs = []; w.addEventListener('error', e => errs.push(e.message));

(async () => {
  await wait(200);
  w.__autoAsk = true;
  const calls = []; let answer = '';
  w.__sample = async input => { calls.push(input); return { text: typeof answer === 'function' ? answer(input) : answer }; };
  run(`sampleFn = (i, o) => window.__sample(i, o); document.body.classList.add('has-claude');`);

  // 4. 창 순서: 시놉시스 → 캐릭터 시트 → 작품 연출, 새 작품은 시놉시스부터
  ok($$('.tabs [role=tab]:not([hidden])').map(b => b.dataset.tab).slice(0, 4).join() === 'syn,chars,outline,dir', '탭 순서: 시놉시스 · 캐릭터 시트 · 목차 만들기 · 작품 연출');
  ok($('#v-syn').dataset.kbd === 'Alt+2' && $('#v-chars').dataset.kbd === 'Alt+3' && $('#v-dir').dataset.kbd === 'Alt+4' && $('#tab-chars').dataset.tip.startsWith('캐릭터 시트 (Alt+3)'), '보기 메뉴·단축키도 같은 순서 (Alt+2·3·4)');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '3', altKey: true, bubbles: true }));
  ok(!$('#pane-setting').hidden, 'Alt+3 → 캐릭터 시트');
  run(`dirty = false; quickStart('webtoon')`); await wait(20);
  ok(run('curTab') === 'syn' && $('#syn-dlg').open, '새 작품을 열면 무조건 시놉시스 창부터');
  const nx = $('#b-syn-next');
  ok(nx && nx.textContent === '저장하고 다음 단계: 캐릭터 시트' && nx.dataset.tip.startsWith('저장하고 다음 단계: 캐릭터 시트\n'), '시놉시스 창 끝에 [다음 단계: 캐릭터 시트] (말풍선)');
  run(`prefs.charView = 'card'; setting.synopsis = '웹툰 작가를 꿈꾸는 민수와 편집자 서연의 이야기'; setting.characters = [Object.assign(newChar('민수'), { role: '주인공', look: '둥근 안경' })];`);
  nx.click(); await wait(20);
  ok(run('curTab') === 'chars' && run('prefs.charView') === 'board' && $('#s-chars').classList.contains('board') && $('#s-chars .char.board'), '[다음 단계] → 캐릭터 시트, 무조건 보드형');

  // 1. 보기 방법: 보드형(나이·외모·특징·성격·말투·목소리 톤) / 카드형
  const card = $('#s-chars .char.board'), labels = [...card.querySelectorAll('.cf-l')].map(x => x.textContent);
  ok(['나이', '외모', '특징', '성격', '말투', '목소리 톤'].every(x => labels.includes(x)), '보드형 칸: ' + labels.join('·'));
  ok(card.querySelector('input').value === '민수' && card.querySelector('.sheetbox'), '보드형에도 이름·시트 그림 상자');
  const cv = $$('#char-view [data-cv]');
  ok(cv.length === 2 && cv.every(b => b.dataset.tip) && cv.find(b => b.dataset.cv === 'board').classList.contains('on'), '[보드형][카드형] 고르기 (말풍선, 지금 보드형)');
  cv.find(b => b.dataset.cv === 'card').click();
  ok(!$('#s-chars').classList.contains('board') && !$('#s-chars .char.board') && $('#s-chars .cf-l') && run('prefs.charView') === 'card', '카드형으로 바꾸면 작은 카드 (기억, 칸 이름표는 카드에도 — 2026-12-05 점검 10차)');
  cv.find(b => b.dataset.cv === 'board').click();
  // 칸 고치기 → 저장 글
  const persona = [...$$('#s-chars .cf')].find(l => l.querySelector('.cf-l').textContent === '성격').querySelector('textarea');
  persona.value = '겉은 소심, 속은 단단'; persona.dispatchEvent(new w.Event('input'));
  const sel = $('#s-chars .cf-cast'); sel.value = 'main'; sel.dispatchEvent(new w.Event('change'));
  const txt = run('serializeSetting()');
  ok(txt.includes('- 비중: 주연') && txt.includes('- 성격: 겉은 소심, 속은 단단') && !txt.includes('- 나이:'), '저장: 비중·성격 (빈 칸은 쓰지 않음)');
  const back = run(`JSON.stringify(parseSetting(serializeSetting()).setting.characters[0])`);
  ok(JSON.parse(back).cast === 'main' && JSON.parse(back).persona === '겉은 소심, 속은 단단', '다시 읽어도 같음');
  run(`prefs.lang = 'en'`);
  const en = run('serializeSetting()'); run(`prefs.lang = 'ko'`);
  ok(en.includes('- Cast: Lead') && en.includes('- Personality: ') && run(`parseSetting(${JSON.stringify(en)}).setting.characters[0].persona`) === '겉은 소심, 속은 단단', '영어 저장·읽기 (Cast·Personality)');
  // 카드형에서 오른쪽 작품 설정은 늘 카드형
  run(`showTab('conti'); openSetting()`); await wait(10);
  ok(!$('#s-chars').classList.contains('board'), '오른쪽 작품 설정 창은 카드형');
  run(`showTab('chars')`);

  // 2. [AI 캐릭터 심화]: 빈 칸만이 아니라 적힌 칸도 더 자세히 + 메모에 새 설정 더하기 (대표님 12-04 "더 추가하는 기능")
  const deep = [...$$('#s-chars button')].find(b => b.textContent === 'AI 캐릭터 심화');
  ok(deep && deep.dataset.tip.startsWith('AI 캐릭터 심화\n') && deep.dataset.tip.includes('크레딧') && deep.dataset.tip.includes('더 자세하고 풍성하게') && deep.dataset.tip.includes('빈 칸 채우기가 아니에요'), '보드형에 [AI 캐릭터 심화] (AI 글자, 말풍선: 더 자세하고 풍성하게·크레딧)');
  run(`setting.characters[0].memo = '편집부 막내'`);
  answer = '나이: 27살\n- 외모: 둥근 안경, 늘 구겨진 셔츠, 마른 체형\n- 특징: 늘 펜을 귀에 꽂고 다님\n- 성격: 겉은 소심, 속은 단단. 칭찬받으면 귀가 빨개짐\n- 말투: "괜찮아요, 제가 할게요"\n- 목소리 톤: 낮고 조용함\n더할 설정:\n- 아버지가 그만둔 만화가였다\n- 서연에게 원고를 처음 보여 준 사람';
  deep.click(); await wait(80);
  const q = calls[calls.length - 1];
  ok(q.includes('- 외모: 둥근 안경') && q.includes('- 성격: 겉은 소심, 속은 단단') && q.includes('- 메모: 편집부 막내') && q.includes('더할 설정') && q.includes('덧붙여') && q.includes('### 민수') && q.includes('## 시놉시스'), '요청: 적힌 칸·메모를 보내고 더 자세히 + 더할 설정');
  const c0 = JSON.parse(run(`JSON.stringify(setting.characters[0])`));
  ok(c0.age === '27살' && c0.look.startsWith('둥근 안경,') && c0.persona.includes('귀가 빨개짐') && c0.trait.includes('펜') && c0.voice.includes('제가 할게요') && c0.tone === '낮고 조용함', '적힌 칸도 더 자세하게 (외모·성격), 빈 칸은 새로');
  ok(c0.memo === '편집부 막내\n- 아버지가 그만둔 만화가였다\n- 서연에게 원고를 처음 보여 준 사람', '메모는 그대로 두고 새 설정을 덧붙임: ' + JSON.stringify(c0.memo));
  // 다 찬 인물도 또 누르면 AI를 부른다 (누를 때마다 더 깊게)
  const deep2 = [...$$('#s-chars button')].find(b => b.textContent === 'AI 캐릭터 심화'); const n = calls.length;
  deep2.click(); await wait(80);
  ok(calls.length === n + 1 && calls[n].includes('- 메모: 편집부 막내'), '다 찬 인물도 다시 심화 (지금 내용으로)');
  // 보드형 두 열: 왼쪽 = 시트 그림·짧은 칸(역할·나이·부르는 이름·그림체), 오른쪽 = 긴 칸 (대표님 12-05)
  const bd = $('#s-chars .char.board'), side = [...bd.querySelectorAll('.cb-side .cf-l')].map(x => x.textContent), main = [...bd.querySelectorAll('.cb-main .cf-l')].map(x => x.textContent);
  ok(side.join() === '역할,나이,부르는 이름,그림체' && ['외모', '특징', '성격', '말투', '목소리 톤', '메모'].every(x => main.includes(x)) && !main.includes('나이'), '왼쪽 짧은 칸 ' + side.join('·') + ' / 오른쪽 긴 칸 ' + main.join('·'));
  // [AI 캐릭터 전체 심화]: [보드형][카드형]과 같은 줄 오른쪽, 이름 있는 인물마다 한 번씩
  const all = $('#b-deep-all');
  ok(all && all.parentElement === $('#char-view') && all.textContent === 'AI 캐릭터 전체 심화' && all.dataset.tip.startsWith('AI 캐릭터 전체 심화\n') && all.dataset.tip.includes('크레딧'), '[AI 캐릭터 전체 심화]가 보드형·카드형 버튼 줄 오른쪽 (말풍선)');
  run(`setting.characters.push(Object.assign(newChar('서연'), { role: '편집자' }), newChar('')); renderSetting();`);
  answer = q => q.includes('### 서연') ? '- 나이: 31살\n- 성격: 냉정하지만 다정함\n더할 설정:\n- 민수의 첫 담당 편집자' : '- 나이: 28살';
  const na = calls.length; all.click(); await wait(150);
  ok(calls.length === na + 2 && calls[na].includes('### 민수') && calls[na + 1].includes('### 서연'), '이름 있는 인물 2명을 차례로 (이름 없는 칸은 건너뜀)');
  ok(run(`setting.characters[0].age`) === '28살' && run(`setting.characters[1].memo`) === '- 민수의 첫 담당 편집자' && run(`setting.characters[1].persona`) === '냉정하지만 다정함', '모든 인물이 보충됨');
  run(`setting.characters.splice(1); renderSetting();`);

  // 3. 시놉시스: 주연·조연·단역 수, AI 인물 더하기
  run(`openSyn(false)`); await wait(10);
  ok($('#syn-cast-main').value === '2' && $('#syn-cast-sub').value === '3' && $('#syn-cast-extra').value === '2' && $('#syn-cast-main').dataset.tip, '등장인물 단계에 주연·조연·단역 수 (말풍선)');
  $('#syn-cast-main').value = '1'; $('#syn-cast-sub').value = '1'; $('#syn-cast-extra').value = '1';
  answer = '### 민수\n- 비중: 주연\n- 역할: 주인공\n\n### 서연\n- 비중: 조연\n- 역할: 편집자\n- 나이: 30대 초반\n- 성격: 냉정하지만 다정함\n\n### 분식집 사장\n- 비중: 단역\n- 역할: 단골 가게 주인';
  $('#b-ai-chars').click(); await wait(80);
  const q2 = calls[calls.length - 1];
  ok(q2.includes('주연 1명, 조연 1명, 단역 1명') && q2.includes('- 비중: 주연|조연|단역'), '요청에 정한 수와 비중 칸');
  ok(run(`setting.characters.map(c => c.name + ':' + c.cast).join()`) === '민수:main,서연:sub,분식집 사장:extra' && run(`setting.characters[1].persona`) === '냉정하지만 다정함', '답 → 비중·성격까지 들어간 캐릭터 시트');
  const add = $('#b-ai-chars-add');
  ok(add && add.textContent.includes('AI') && add.dataset.tip.includes('크레딧'), '[AI 인물 더하기] (AI 글자·말풍선)');
  $('#syn-cast-main').value = '0'; $('#syn-cast-sub').value = '0'; $('#syn-cast-extra').value = '1'; $('#syn-cast-memo').value = '민수의 라이벌';
  answer = '### 강태오\n- 비중: 단역\n- 역할: 라이벌 작가';
  add.click(); await wait(80);
  const q3 = calls[calls.length - 1];
  ok(q3.includes('새로 더할 인물: 주연 0명, 조연 0명, 단역 1명') && q3.includes('이미 있는 인물(다시 쓰지 않고') && q3.includes('민수(주연)') && q3.includes('이런 인물로: 민수의 라이벌'), '더하기 요청: 있는 인물 이름·비중만, 메모');
  ok(run(`setting.characters.length`) === 4 && run(`setting.characters[3].name`) === '강태오' && $('#syn-cast-memo').value === '', '새 인물이 더해지고 메모는 비움');
  $('#syn-cast-extra').value = '0'; const n2 = calls.length;
  add.click(); await wait(30);
  ok(calls.length === n2 && $('#problem-dlg')?.open !== false, '수가 모두 0이면 AI를 부르지 않음');
  run(`$('#problem-dlg')?.close?.()`);

  // 3. 대본에 시트가 없는 인물이 나오면 단역 시트를 만들지 묻는다 (한 번만)
  run(`doc.scenes = [{ heading: '분식집', cuts: [Object.assign(newCut(), { scene: '가게', dialogue: '민수: 떡볶이 하나요\\n배달 기사: 여기 놓고 갈게요!\\n나레이션: 그날 밤' })] }]`);
  ok(run(`unknownSpeakers().join()`) === '배달 기사', '대본의 새 인물 찾기 (있는 인물·나레이션 빼고)');
  answer = '### 배달 기사\n- 비중: 단역\n- 역할: 배달원\n- 외모: 헬멧, 형광 조끼';
  await run('askNewChars()'); await wait(40);
  const q4 = calls[calls.length - 1];
  ok(q4.includes('배달 기사: 여기 놓고 갈게요!') && !q4.includes('떡볶이'), '요청에는 그 인물의 대사만');
  ok(run(`setting.characters.find(c => c.name === '배달 기사')?.cast`) === 'extra', '단역 시트가 만들어짐');
  const n3 = calls.length; await run('askNewChars()');
  ok(calls.length === n3, '이미 있는 인물은 다시 묻지 않음');

  // 4. 캐릭터 시트 끝 [다음 단계: 작품 연출]
  run(`showTab('chars')`);
  const nd = $('#b-chars-next');
  ok(nd && !nd.closest('.chars-only').hidden && nd.textContent === '저장하고 다음 단계: 목차 만들기' && nd.dataset.tip.startsWith('저장하고 다음 단계: 목차 만들기\n'), '캐릭터 시트 끝에 [저장하고 다음 단계: 목차 만들기] (말풍선)');
  nd.click(); await wait(20);
  await wait(40); ok(run('curTab') === 'outline' && !$('#pane-syn').hidden, '[저장하고 다음 단계] → 목차 만들기');

  // 5. 소설 작품: '작품 연출' 자리 탭 = '소설 쓰기' → 소설 글 쓰는 화면 (대표님 12-05 "소설은 어디다가 쓰라고??")
  run(`setting.medium = 'novel'; doc.scenes = [newNovelScene('')]; render(); applyStatic(); showTab('chars')`);
  ok($('#tab-dir').textContent === '소설 쓰기' && $('#tab-dir').dataset.tip.startsWith('소설 쓰기 (Alt+4)\n'), '소설에서는 탭 이름이 "소설 쓰기" (말풍선)');
  $('#tab-dir').click(); await wait(40);
  ok(run('curTab') === 'conti' && !$('#pane-conti').hidden && run('novelMode()') && $('#tab-dir').classList.contains('on') && $('#pane-dir').hidden, '소설 쓰기 탭 → 소설 글 쓰는 화면 (탭에 불)');
  run(`showTab('chars')`); w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '4', altKey: true, bubbles: true })); await wait(40);
  ok(run('curTab') === 'conti', 'Alt+4도 소설 쓰는 화면');
  run(`outlineText = ['## 1부', '', '### 1화 · 시작', '- 줄거리: 시작', ''].join(String.fromCharCode(10)); openOutline()`); await wait(20);
  ok($('#b-outline-next').textContent === '저장하고 다음 단계: 소설 쓰기' && !$('#b-outline-next').hidden, '소설: 목차 만들기 끝 버튼 = [저장하고 다음 단계: 소설 쓰기]');
  $('#b-outline-next').click(); await wait(40);
  ok(run('curTab') === 'conti', '목차 만들기 [저장하고 다음 단계]는 소설 쓰는 화면');
  run(`openDirTab(1)`); ok(run('curTab') === 'dir', '화 계획 고치기(번호를 준 열기)는 그대로 작품 연출 화면');
  run(`setting.medium = 'webtoon'; applyStatic()`);

  // 영어 짝
  ok(['cv.board', 'btn.charDeep', 'btn.aiCharsAdd', 'chars.newAsk', 'btn.nextChars', 'btn.nextOutline', 'btn.nextWrite', 'tab.outline', 'outline.h', 'cf.tone', 'cast.extra', 'btn.charDeepAll', 'deep.allDone', 'tab.dir@n', 'tip.tab.dir@n'].every(k => run(`!!I18N.en['${k}'] && !!I18N.ko['${k}']`)), '새 문구 한국어·영어 짝');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})();
