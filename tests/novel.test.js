// 소설 (매체 novel): .ndc 소설 화 쓰기·읽기, 작품설정 ## 문체, 장면 카드 화면, AI 장면 쓰기·이어 쓰기 제안, AI 없는 뼈대 옮기기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const run = s => w.eval(s);
const $ = s => w.document.querySelector(s);

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  ok(run(`!!MEDIA.novel && MEDIA.novel.name.ko === '소설' && !!MEDIA.novel.guide`), '매체 목록에 소설');

  // 1. 소설 작품: 장면 카드 화면
  run(`setting.medium = 'novel'; doc = { ...newDoc(), title: '나도 소설', episode: '1', scenes: [
    { heading: '원룸 · 새벽 2시', cuts: [newCut()], prose: '불 꺼진 방에 모니터 불빛만 남아 있었다.\\n\\n민수는 펜을 내려놓았다.\\n"나도… 할 수 있을까?"\\n# 해시로 시작하는 문단' , memo: '다음 장면에서 팀장 등장' },
    { heading: '회사 · 아침', cuts: [newCut()], prose: '팀장이 민수의 책상 앞에 섰다.\\n"이거 네가 그린 거야?"' } ] }; render();`);
  ok(w.document.body.classList.contains('novel'), '소설 화면 켜짐 (body.novel)');
  ok(w.document.querySelectorAll('#novel-body .nv-card').length === 2 && !$('#novel-body').hidden, '장면 카드 2개');
  ok($('#tab-conti').textContent === '본문', '탭 이름: 본문 — ' + $('#tab-conti').textContent);
  ok(w.document.querySelectorAll('#rail-list .tr-cut').length === 0 && [...w.document.querySelectorAll('#rail-list .tr-scene b')].map(b => b.textContent).join(',') === '장면 1,장면 2', '목차 나무: 화 → 장면 (컷 없음)');
  ok(/공백 포함 \d+자/.test($('#nv-count').textContent), '글자 수 표시: ' + $('#nv-count').textContent);
  run(`prevMode = 'ep'; renderPreview();`);
  ok(w.document.querySelectorAll('#prev-body .nv-read p').length === 6, '미리보기: 웹소설 읽기 화면 (문단 6개, 빈 줄 뺌)');

  // 2. 저장 형식
  const text = run(`serialize()`);
  ok(/^version: 0\.4$/m.test(text) && text.includes('<!-- 나도콘티 소설:'), '머리말 v0.4·한 줄 안내');
  ok(text.includes('## 장면 1 · 원룸 · 새벽 2시\n불 꺼진 방에 모니터 불빛만 남아 있었다.\n민수는 펜을 내려놓았다.'), '장면 아래 한 줄 = 한 문단, 빈 줄 없음');
  ok(text.includes('\\# 해시로 시작하는 문단'), '줄 보호 (\\#)');
  ok(text.includes('### 메모\n다음 장면에서 팀장 등장') && !/^### #/m.test(text) && !/^####/m.test(text), '### 메모만, 컷·칸 없음');
  const back = run(`JSON.stringify(parseNdc(serialize()).scenes.map(s => [s.heading, s.prose, s.memo || '']))`);
  const want = JSON.stringify([['원룸 · 새벽 2시', '불 꺼진 방에 모니터 불빛만 남아 있었다.\n민수는 펜을 내려놓았다.\n"나도… 할 수 있을까?"\n# 해시로 시작하는 문단', '다음 장면에서 팀장 등장'], ['회사 · 아침', '팀장이 민수의 책상 앞에 섰다.\n"이거 네가 그린 거야?"', '']]);
  ok(back === want, '소설 화 저장 → 열기 왕복');
  if (back !== want) { console.log(back); console.log(want); }
  // 작품설정 없이 연 소설 화도 소설로 (웹툰 작품이라도 본문이 있으면 지우지 않음)
  run(`setting.medium = ''`);
  ok(run(`(doc = parseNdc(${JSON.stringify(text)}), novelMode())`), '작품설정 없이 연 소설 화도 소설 화면');
  ok(run(`serialize()`).includes('## 장면 2 · 회사 · 아침'), '그때 저장해도 본문을 잃지 않음');
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n## Scene 1 · Office\\nShe sat down.\\n### Memo\\nnote').scenes[0].prose`) === 'She sat down.', '영어 소설 화 읽기');
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n## 씬 1\\n### #1-1\\n#### 장면\\n책상.').scenes[0].cuts[0].scene`) === '책상.', '웹툰 화는 그대로 웹툰으로');
  run(`setting.medium = 'novel'`);

  // 3. 작품설정 ## 문체
  run(`setting.prose = { pov: '1인칭 (민수)', tense: '과거형', tone: '', length: '5000자' }; setting.source = '나도 웹툰 작가';`);
  const st = run(`serializeSetting()`);
  ok(st.includes('## 문체\n- 시점: 1인칭 (민수)\n- 시제: 과거형\n- 한 회 분량: 5000자') && !st.includes('- 말투:'), '## 문체 (빈 칸 생략): ' + (st.match(/## 문체[\s\S]*?(\n\n|$)/) || [''])[0].replace(/\n/g, ' / '));
  ok(/^source: 나도 웹툰 작가$/m.test(st) && /^medium: novel$/m.test(st), '머리말 medium: novel, source:');
  ok(run(`(() => { const s = parseSetting(serializeSetting()).setting; return s.medium === 'novel' && s.prose.pov === '1인칭 (민수)' && s.prose.length === '5000자' && s.source === '나도 웹툰 작가'; })()`), '작품설정 왕복 (문체·원작)');
  ok(run(`parseSetting('---\\nformat: ndc-setting\\nmedium: novel\\n---\\n## Prose\\n- POV: first person\\n- Tense: past').setting.prose.tense`) === 'past', '영어 ## Prose 읽기');
  run(`render()`);
  ok(!$('#s-prose-block').hidden && w.document.querySelectorAll('#s-prose input').length === 4 && !$('#set-vt-prose').hidden && $('#set-vt-prose').textContent.includes('문체') && $('#set-vt-prose').dataset.tip.startsWith('문체\n'), '작품설정 세로 탭 "문체" (칸 4개, 말풍선)');
  ok([...w.document.querySelectorAll('#set-vtabs button')].map(b => b.dataset.sec).join(',').startsWith('info,style,prose,'), '문체 탭은 그림체 뒤');
  run(`window.__d = doc; doc = newDoc(); setting.medium = 'webtoon'; renderSetting();`);
  ok($('#s-prose-block').hidden && $('#set-vt-prose').hidden, '소설이 아니면 문체 탭 숨김');
  run(`doc = window.__d; setting.medium = 'novel'; render();`);
  ok(/목표 5,000자의 \d+%/.test($('#nv-count').textContent), '목표 분량 %: ' + $('#nv-count').textContent);
  ok(run(`JSON.stringify(novelCount('가 나\\n다'))`) === JSON.stringify({ all: 4, bare: 3, sheets: 1 }), '글자 수 (공백 포함·제외·원고지)');

  // 4. 메뉴: 크레딧 드는 것엔 AI, 아닌 것엔 없음 (철칙 1)
  ok(/AI/.test($('#nv-write').textContent) && /AI/.test($('#nv-cont').textContent), 'AI 장면 쓰기·이어 쓰기 글자에 AI');
  ok(!/AI/.test($('#nv-addscene').textContent) && !/AI/.test($('#f-toconti').textContent) && !/AI/.test($('#f-tonovel').textContent), '크레딧 없는 항목엔 AI 없음');
  const noTip = [...w.document.querySelectorAll('#novel-body button, #novel-body summary, #nv-write, #nv-cont, #nv-addscene, #f-toconti, #f-tonovel, #s-prose input, #novel-body input, #novel-body textarea')].filter(b => !b.dataset.tip);
  ok(noTip.length === 0, '소설 화면 모든 버튼·칸에 말풍선 ' + noTip.map(b => b.id || b.className).join('|'));
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(run(`(prefs.lang = 'en', render(), document.querySelector('#tab-conti').textContent)`) === 'Text' && run(`serialize()`).includes('## Scene 1 · '), '영어판: 탭 Text, 파일 ## Scene');
  run(`prefs.lang = 'ko'; render();`);

  // 5. AI 요청: 고정된 앞부분(캐시) + 필요한 맥락만 (철칙 3)
  const p1 = run(`novelScenePrompt(1)`), p2 = run(`novelContPrompt(0, 5)`), head = run(`novelPromptHead()`);
  ok(p1.startsWith(head) && p2.startsWith(head), '두 요청의 앞부분이 같음 (캐시)');
  ok(head.includes('## 문체 (반드시 따를 것)\n- 시점: 1인칭 (민수)') && head.includes('한 줄에 한 문단'), '문체·출력 규칙');
  ok(p1.includes('## 앞 장면 끝부분') && p1.includes('장면 2 (회사 · 아침)') && !p1.includes('assets/'), '장면 쓰기: 앞 장면 끝 + 할 일, 그림 없음');
  ok(p2.includes('## 바로 뒤에 오는 글') && p2.includes('3~6개'), '이어 쓰기: 커서 뒤 글도');
  run(`setting.taste = { genres: ['thriller'], audience: '', mood: '', direction: '' }`);
  ok(run(`novelPromptHead()`).includes('### 스릴러') && run(`novelPromptHead()`).includes(run('MEDIA.novel.guide')), '장르 지식(GENRES) 재사용 + 소설 한 줄');

  // 6. AI 장면 쓰기 → 제안 → 넣기 (Claude 없으면 붙여 넣기 창, 시험은 __pasteAnswer)
  w.__pasteAnswer = '```\n## 제목\n팀장은 대답을 기다렸다.\n\n민수는 고개를 들었다.\n```';
  run(`novelSel = 1; doc.scenes[1].prose = '팀장이 섰다.'`);
  await run(`novelAi('write', null)`);
  ok(run(`novelProp && novelProp.text`) === '팀장은 대답을 기다렸다.\n민수는 고개를 들었다.', 'AI 답 정리 (코드 블록·제목·빈 줄 뺌)');
  ok(run(`doc.scenes[1].prose`) === '팀장이 섰다.' && !!$('#novel-body .nv-card[data-scene="1"] .nv-prop'), '바로 넣지 않고 제안으로');
  $('#novel-body .nv-prop button.primary').click();
  ok(run(`doc.scenes[1].prose`) === '팀장이 섰다.\n팀장은 대답을 기다렸다.\n민수는 고개를 들었다.' && run(`novelProp`) === null, '[넣기] → 장면 끝에');
  w.__pasteAnswer = '그 사이 한 문장.';
  run(`novelSel = 0; doc.scenes[0].prose = '첫째.\\n둘째.'`);
  await run(`(async () => { render(); const ta = document.querySelector('#novel-body .nv-card[data-scene="0"] .nv-text'); ta.focus(); ta.setSelectionRange(3, 3); await novelAi('cont', null); })()`);
  run(`novelPut()`);
  ok(run(`doc.scenes[0].prose`) === '첫째.\n그 사이 한 문장.\n둘째.', '이어 쓰기는 커서 자리에: ' + JSON.stringify(run(`doc.scenes[0].prose`)));
  delete w.__pasteAnswer;

  // 7. AI 없이 뼈대 옮기기
  run(`setting.characters = [{ ...newChar('민수'), aka: '김민수' }, newChar('팀장')]`);
  const cuts = JSON.parse(run(`JSON.stringify(proseToCuts('팀장이 민수의 책상 앞에 섰다.\\n"이거 네가 그린 거야?"\\n민수는 얼굴이 빨개졌다.\\n“네…”\\n그는 "그래" 하고 웃었다.', charNames()).map(c => [c.scene, c.dialogue]))`));
  ok(JSON.stringify(cuts) === JSON.stringify([['팀장이 민수의 책상 앞에 섰다.', '민수: 이거 네가 그린 거야?'], ['민수는 얼굴이 빨개졌다.', '민수: 네…'], ['그는 "그래" 하고 웃었다.', '']]), '소설 → 콘티: 문단 = 컷 장면, 따옴표 = 대사 (앞 문단의 인물) ' + JSON.stringify(cuts));
  ok(run(`cutsToProse([{ ...newCut(), scene: '불 꺼진 방.', intent: '외로움', dialogue: '민수(속마음): 할 수 있을까?\\n효과음: 딸깍\\n나레이션: 새벽이었다.' }])`) === '불 꺼진 방.\n"할 수 있을까?"\n딸깍\n새벽이었다.', '콘티 → 소설: 대사는 따옴표, 연출 의도는 뺌');
  // 옮기기: 새 작품 (폴더 고르기는 시험에서 막혀 저장은 못 하지만 상태는 새 작품)
  run(`dirty = false; doc.scenes = [{ heading: '원룸', cuts: [newCut()], prose: '민수가 앉았다.\\n"좋아."' }]; render();`);
  run(`window.showDirectoryPicker = undefined;`);
  await run(`convertWork(false).catch(() => {})`);
  ok(run(`setting.medium`) === 'webtoon' && run(`setting.source`) === '나도 소설' && !run(`novelMode()`), '웹툰 콘티 뼈대로: 새 작품(매체 웹툰, 원작 이어 둠)');
  ok(run(`doc.scenes[0].cuts.map(c => c.scene + '|' + c.dialogue).join('/')`) === '민수가 앉았다.|민수: 좋아.', '옮긴 컷: ' + run(`doc.scenes[0].cuts.map(c => c.scene + '|' + c.dialogue).join('/')`));
  ok(!w.document.body.classList.contains('novel') && w.document.querySelectorAll('#rows tr.scene-row').length === 1, '콘티 표로 돌아옴');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
}, 300);
