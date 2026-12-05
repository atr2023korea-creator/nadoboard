// 소설 (매체 novel): 화 파일 = 통 글(.ndc v0.4), [소설] 탭(화 목록 + 통 글 편집기), 작품설정 ## 문체(분류 칩), AI 이 화 쓰기·이어 쓰기·풀어 쓰기 제안,
// 시놉시스 매체 버튼 막기, 다른 매체로 다시 만들기(새 작품 폴더)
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

// 메모리 폴더 (FileSystemDirectoryHandle 흉내): 다시 만들기 시험용
function memDir(name, files = {}) {
  const kids = new Map();
  const h = {
    kind: 'directory', name, _kids: kids,
    async getDirectoryHandle(n, o = {}) { if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, memDir(n)); } return kids.get(n); },
    async getFileHandle(n, o = {}) {
      if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, { kind: 'file', name: n, data: '' }); }
      const f = kids.get(n);
      return { kind: 'file', name: n, async getFile() { const x = new w.File([f.data], n); x.text = async () => f.data; return x; }, async createWritable() { let buf = ''; return { async write(x) { buf += typeof x === 'string' ? x : await x.text(); }, async close() { f.data = buf; } }; } };
    },
    async *entries() { for (const [n, v] of kids) yield [n, v.kind === 'directory' ? v : { kind: 'file', name: n }]; },
    async removeEntry(n) { kids.delete(n); },
  };
  for (const [n, d] of Object.entries(files)) kids.set(n, { kind: 'file', name: n, data: d });
  return h;
}

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  ok(run(`!!MEDIA.novel && MEDIA.novel.name.ko === '소설' && !!MEDIA.novel.guide`), '매체 목록에 소설');

  // 1. 화 파일 = 통 글
  run(`setting.medium = 'novel'; doc = { ...newDoc(), title: '나도 소설', episode: '1', scenes: parseNovelBody('불 꺼진 방에 모니터 불빛만 남아 있었다.\\n\\n민수는 펜을 내려놓았다.\\n"나도… 할 수 있을까?"\\n\\\\# 해시로 시작하는 문단\\n### 메모\\n다음 장면에서 팀장 등장\\n## 회사 · 아침\\n팀장이 민수의 책상 앞에 섰다.') }; render();`);
  const text = run(`serialize()`);
  ok(/^version: 0\.4$/m.test(text) && text.includes('<!-- 나도콘티 소설:'), '머리말 v0.4·한 줄 안내');
  ok(text.includes('-->\n\n불 꺼진 방에 모니터 불빛만 남아 있었다.\n민수는 펜을 내려놓았다.\n"나도… 할 수 있을까?"\n\\# 해시로'), '첫 장면은 머리 줄 없이 통 글, 빈 줄 없음, 줄 보호');
  ok(text.includes('### 메모\n다음 장면에서 팀장 등장\n\n## 장면 2 · 회사 · 아침\n팀장이'), '장면 나누기·메모는 쓰고 싶을 때만');
  ok(!/^### #/m.test(text) && !/^####/m.test(text), '컷·칸 없음');
  ok(run(`serialize()`) === run(`(doc = parseNdc(serialize()), serialize())`), '저장 → 열기 → 저장 같음');
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n그냥 글만 있는 화.\\n둘째 문단.').scenes[0].prose`) === '그냥 글만 있는 화.\n둘째 문단.', '머리 줄 없는 통 글 화 읽기');
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n## Scene 1 · Office\\nShe sat down.\\n### Memo\\nnote').scenes[0].memo`) === 'note', '영어 소설 화 읽기');
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n## 씬 1\\n### #1-1\\n#### 장면\\n책상.').scenes[0].cuts[0].scene`) === '책상.', '웹툰 화는 그대로 웹툰으로');
  run(`setting.medium = ''`);
  ok(run(`novelMode()`), '작품설정 없이 연 소설 화도 소설 화면');
  run(`setting.medium = 'novel'; render();`);

  // 2. [소설] 탭: 화 목록 + 통 글 편집기
  ok(w.document.body.classList.contains('novel') && !$('#novel-body').hidden && $('#pane-conti .sheet') && w.getComputedStyle($('#pane-conti .sheet')).display === 'none', '소설 화면 (콘티 표 숨김)');
  ok($('#tab-conti').textContent === '소설', '탭 이름: 소설 — ' + $('#tab-conti').textContent);
  ok($('#nv-text').value === run(`novelBody()`) && $('#nv-text').value.startsWith('불 꺼진 방'), '편집기 글 = 파일 본문 그대로');
  run(`outlineText = '## 1부\\n\\n### 1화 · 들킨 비밀\\n- 요약: 팀장이 콘티를 본다\\n- 끝 훅: 마감 14일\\n- 줄거리:\\n  민수가 밤새 그린다\\n  팀장이 본다\\n\\n### 2화 · 빈 원고\\n- 요약: 결심'; render();`);
  ok(!$('#novel-body .nv-ep') && [...w.document.querySelectorAll('#rail-list .tr-ep.cur b, #rail-list .tr-epi b')].map(b => b.textContent).join(',').startsWith('1화') && $('#rail-list .tr-ep.cur').textContent.includes('1화'), '화 목록은 왼쪽 목차 하나 (소설 탭 안에 또 두지 않음)');
  const tools = [...w.document.querySelectorAll('#novel-body .nv-tools button')];
  ok(tools.some(b => b.textContent === 'AI 이 화 전체 쓰기') && tools.some(b => b.textContent.includes('AI 이어 쓰기')) && tools.every(b => b.dataset.tip), '눈에 보이는 [AI 이 화 전체 쓰기]·[AI 이어 쓰기] 버튼 (말풍선)');
  ok(/1화 · 들킨 비밀 — 팀장이 콘티를 본다/.test($('#novel-body .nv-plan summary').textContent) && $('#novel-body .nv-plan').textContent.includes('끝 훅: 마감 14일'), '이 화의 계획(마스터 요약·끝 훅·줄거리)');
  const ta = $('#nv-text');
  ta.value = ta.value + '\n민수는 고개를 숙였다.'; ta.dispatchEvent(new w.Event('input'));
  ok(run(`doc.scenes[1].prose`).endsWith('민수는 고개를 숙였다.') && run('dirty'), '편집기에 쓰면 바로 저장 글에');
  ok(/공백 포함 \d+자/.test($('#nv-count').textContent), '글자 수: ' + $('#nv-count').textContent);
  const keepBody = run('novelBody()');
  // 태블릿 한글 깨짐(2026-12-03 '놓ㄱ 는ㄱ'): 치는 중(조합 중)에 render()가 불려도 글칸을 새로 만들지 않고 값도 덮지 않는다
  { ta.focus(); ta.dispatchEvent(new w.Event('compositionstart', { bubbles: true }));
    ta.value += '놓ㄱ'; // 조합 중인 글자 (doc 에는 아직 없음)
    run('render()');
    const same = $('#nv-text') === ta && ta.value.endsWith('놓ㄱ');
    ta.dispatchEvent(new w.Event('compositionend', { bubbles: true }));
    ok(same && run('typingNow()'), '조합 중 render(): 같은 글칸·조합 중인 글자 그대로');
    run('lastTyped = -1e9'); ta.blur(); run('render()');
    ok($('#nv-text') !== ta && !run('typingNow()'), '치는 중이 아니면 render()가 글칸을 새로 그림');
    // 쓰고 있는 글칸(포커스): 글이 그대로면 손을 멈춘 뒤 render()가 와도 같은 칸 → 줄 처음 공백만 친 줄(들여쓰기 시작)·빈 줄이 지워지지 않음
    const t3 = $('#nv-text'); t3.focus(); t3.value += '\n\n  '; t3.dispatchEvent(new w.Event('input', { bubbles: true })); run('lastTyped = -1e9; render()');
    const kept = $('#nv-text') === t3 && t3.value.endsWith('\n\n  ') && w.document.activeElement === t3 && w.document.querySelectorAll('#novel-body .nv-tools').length === 1 && !!$('#nv-count').textContent;
    run(`doc.scenes = parseNovelBody(novelBody() + '\\n다른 기기에서 받은 글.'); render()`);
    ok(kept && $('#nv-text') !== t3 && $('#nv-text').value.endsWith('다른 기기에서 받은 글.'), '포커스 글칸: 글이 그대로면 같은 칸(들여쓰기 공백·빈 줄 유지, 둘레만 새로), 글이 바뀌면 새 칸'); }
  // 들여쓰기: 소설 글칸도 Tab = 들여쓰기, Shift+Tab = 내어쓰기
  { const t2 = $('#nv-text'); t2.value = '첫 문단.\n둘째 문단.'; t2.setSelectionRange(0, 0);
    t2.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    const inBody = run('novelBody()').startsWith('  첫 문단.');
    t2.setSelectionRange(0, t2.value.length); t2.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    ok(inBody && t2.value === '첫 문단.\n둘째 문단.', '소설 글칸 Tab 들여쓰기·Shift+Tab 내어쓰기 — ' + JSON.stringify(t2.value)); }
  // 미리보기·목차는 치는 중이면 미룬다 (예전 300·600ms는 다음 글자 조합 중에 돌았다)
  { let n = 0; const orig = w.renderPreview; w.renderPreview = () => { n++; };
    run('imeOn = true; novelPrevSoon()'); await new Promise(r => setTimeout(r, 900)); const during = n;
    run('imeOn = false; lastTyped = -1e9'); await new Promise(r => setTimeout(r, 500));
    w.renderPreview = orig; ok(during === 0 && n === 1, `미리보기: 조합 중엔 안 그리고 끝나면 한 번 (${during}, ${n})`); }
  run(`doc.scenes = parseNovelBody(${JSON.stringify(keepBody)}); render();`);
  ok(w.document.querySelectorAll('#rail-list .tr-cut').length === 0 && w.document.querySelectorAll('#rail-list .tr-scene').length === 2, '목차 나무: 화 → 장면');
  run(`prevMode = 'ep'; renderPreview();`);
  ok(w.document.querySelectorAll('#prev-body .nv-read p').length === 6, '미리보기: 웹소설 읽기 (문단 6개)');
  $('#rail-list .tr-epi').click(); await new Promise(r => setTimeout(r, 50));
  ok(run(`doc.episode`) === '2' && run(`novelBody()`) === '' && $('#rail-list .tr-ep.cur').textContent.includes('2화') && $('#pane-dir').hidden, '목차에서 글 없는 화를 누르면 연출 설정이 아니라 빈 글로 시작');
  run(`doc.scenes = parseNovelBody('첫 문단.\\n둘째 문단.'); render(); novelCaret = 5; novelAddScene();`);
  ok(run(`novelBody()`) === '첫 문단.\n\n## 장면 2\n둘째 문단.', '장면 나누기: 커서 자리에 ## 장면 — ' + JSON.stringify(run('novelBody()')));

  // 3. 작품설정 '문체' 세로 탭: 분류 칩
  ok(!$('#s-prose-block').hidden && !$('#set-vt-prose').hidden && $('#set-vt-prose').dataset.tip.startsWith('문체\n'), '문체 세로 탭 (말풍선)');
  ok([...w.document.querySelectorAll('#set-vtabs button')].map(b => b.dataset.sec).join(',').startsWith('info,style,prose,'), '문체 탭은 그림체 뒤');
  const rowNames = [...w.document.querySelectorAll('#s-prose .nv-prose-h')].map(x => x.textContent.replace(/ \(.*\)$/, ''));
  ok(rowNames.join(',') === '시점,시제,서술 어미,문장,어조,꾸밈,서술,속마음,문단,느낌,말투,한 회 분량', '문체 축 12개: ' + rowNames.join(','));
  const chip = (row, name) => [...w.document.querySelectorAll('#s-prose .nv-prose-row')][row].querySelectorAll('button.chip');
  [...chip(0)].find(b => b.textContent === '3인칭 관찰자').click();
  [...chip(7)].find(b => b.textContent === '자유 간접').click();
  ok(run(`setting.prose.pov`) === '3인칭 관찰자' && $('#s-prose .nv-warn') && $('#s-prose .nv-warn').textContent.includes('속마음'), '칩 고르기 + 맞지 않는 조합 알림');
  [...chip(7)].find(b => b.textContent === '자유 간접').click();
  ok(run(`setting.prose.thought`) === undefined && !$('#s-prose .nv-warn'), '다시 누르면 풀림');
  for (const n of ['담담한', '서정적인', '어두운']) [...chip(9)].find(b => b.textContent === n).click();
  ok(run(`setting.prose.feel`) === '서정적인, 어두운', '느낌은 2개까지 (먼저 고른 것이 빠짐)');
  [...chip(2)].find(b => b.textContent === '-했다').click();
  run(`setting.prose.length = '5000자'; setting.prose.tone = '사투리 없음'; setting.source = '나도 웹툰 작가'`);
  const st = run(`serializeSetting()`);
  ok(st.includes('## 문체\n- 시점: 3인칭 관찰자\n- 서술 어미: -했다\n- 느낌: 서정적인, 어두운\n- 말투: 사투리 없음\n- 한 회 분량: 5000자'), '## 문체 (고른 것만, 정해진 순서)');
  ok(/^source: 나도 웹툰 작가$/m.test(st) && /^medium: novel$/m.test(st), '머리말 medium: novel, source:');
  ok(run(`(() => { const s = parseSetting(serializeSetting()).setting; const sort = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])); return sort(s.prose) === sort(setting.prose) && s.source === '나도 웹툰 작가'; })()`), '작품설정 왕복');
  ok(run(`(prefs.lang = 'en', serializeSetting())`).includes('## Prose\n- POV: Third person objective\n- Register: Plain written\n- Feel: Lyrical, Dark'), '영어판: 같은 고름을 영어 이름으로');
  ok(run(`JSON.stringify(proseOpts('pov', 'Third person objective'))`) === '["thirdObj"]' && run(`parseSetting('---\\nformat: ndc-setting\\nmedium: novel\\n---\\n## Prose\\n- POV: First person (protagonist)\\n- Tense: present').setting.prose.pov`) === 'First person (protagonist)', '영어 ## Prose 읽기');
  run(`prefs.lang = 'ko'; setting.prose.pov = '1인칭 (민수)'; render();`);
  ok($('#s-prose .nv-custom')?.textContent === '1인칭 (민수)', '목록에 없는 값은 그대로 보여 줌');
  ok(run(`JSON.stringify(novelCount('가 나\\n다'))`) === JSON.stringify({ all: 4, bare: 3, sheets: 1 }), '글자 수 (공백 포함·제외·원고지)');
  run(`window.__d = doc; doc = newDoc(); setting.medium = 'webtoon'; renderSetting();`);
  ok($('#s-prose-block').hidden && $('#set-vt-prose').hidden, '소설이 아니면 문체 탭 숨김');
  run(`doc = window.__d; setting.medium = 'novel'; render();`);

  // 4. 메뉴: 크레딧 드는 것엔 AI, 아닌 것엔 없음 (철칙 1)
  ok(['#nv-write', '#nv-cont', '#nv-rewrite'].every(s => /AI/.test($(s).textContent)), 'AI 이 화 쓰기·이어 쓰기·풀어 쓰기 글자에 AI');
  ok(!/AI/.test($('#nv-addscene').textContent) && !/AI/.test($('#f-remake').textContent), '크레딧 없는 항목엔 AI 없음');
  const noTip = [...w.document.querySelectorAll('#novel-body button, #novel-body summary, #novel-body textarea, #nv-write, #nv-cont, #nv-rewrite, #nv-addscene, #f-remake, #s-prose button, #s-prose input')].filter(b => !b.dataset.tip);
  ok(noTip.length === 0, '소설 화면 모든 버튼·칸에 말풍선 ' + noTip.map(b => b.id || b.className).join('|'));
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(run(`(prefs.lang = 'en', render(), document.querySelector('#tab-conti').textContent)`) === 'Novel', '영어판 탭 Novel');
  run(`prefs.lang = 'ko'; render();`);

  // 5. AI 요청: 고정된 앞부분(캐시) + 필요한 맥락만 (철칙 3)
  run(`doc.episode = '1'; doc.scenes = parseNovelBody('민수가 앉았다.\\n## 회사\\n팀장이 섰다.'); setting.taste = { genres: ['thriller'], audience: '', mood: '', direction: '' }; render();`);
  const head = run(`novelPromptHead()`), p1 = run(`novelWritePrompt()`), p2 = run(`novelContPrompt(4, novelBody())`), p3 = run(`novelRewritePrompt('뼈대')`);
  ok([p1, p2, p3].every(p => p.startsWith(head)), '세 요청의 앞부분이 같음 (캐시)');
  ok(head.includes('## 문체 (반드시 따를 것)\n- 시점: 1인칭 (민수)\n- 서술 어미: 서술은 해라체(-다)') && head.includes('### 스릴러') && head.includes(run('MEDIA.novel.guide')), '문체 분류의 짧은 안내 + 장르 지식 재사용');
  ok(p1.includes('## 이 화 (마스터)') && p1.includes('팀장이 콘티를 본다') && p1.includes('끝 훅으로 끊는다'), '이 화 쓰기: 마스터의 이 화만');
  ok(p2.includes('## 바로 뒤에 오는 글') && !p2.includes('## 회사'), '이어 쓰기: 장면 머리 줄은 빼고 앞뒤 글만');

  // 6. AI → 제안 → 넣기 / 바꾸기 (Claude 없으면 붙여 넣기 창, 시험은 __pasteAnswer)
  w.__pasteAnswer = '```\n# 제목\n팀장은 대답을 기다렸다.\n\n민수는 고개를 들었다.\n```';
  await run(`novelAi('write', null)`);
  ok(run(`novelProp && novelProp.text`) === '팀장은 대답을 기다렸다.\n민수는 고개를 들었다.' && !!$('#aip-body .nv-prop') && !run(`novelBody()`).includes('기다렸다'), '바로 넣지 않고 정리된 제안으로');
  $('#aip-body .nv-prop button.primary').click();
  ok(run(`novelBody()`).endsWith('팀장이 섰다.\n팀장은 대답을 기다렸다.\n민수는 고개를 들었다.'), '[넣기] → 끝에');
  w.__pasteAnswer = '그 사이 한 문장.';
  run(`doc.scenes = parseNovelBody('첫째.\\n둘째.'); render(); novelCaret = 3;`);
  await run(`novelAi('cont', null)`); run(`novelPut()`);
  ok(run(`novelBody()`) === '첫째.\n그 사이 한 문장.\n둘째.', '이어 쓰기는 커서 자리에');
  w.__pasteAnswer = '## 장면 1 · 방\n불 꺼진 방, 민수는 숨을 죽였다.';
  run(`doc.scenes = parseNovelBody('민수가 앉았다.\\n### 메모\\n외로움'); render();`);
  await run(`novelAi('rewrite', null)`);
  ok($('#aip-body .nv-prop button.primary').textContent === '바꾸기', '풀어 쓰기 제안은 [바꾸기]');
  run(`novelPut()`);
  ok(run(`novelBody()`) === '## 장면 1 · 방\n불 꺼진 방, 민수는 숨을 죽였다.', '고른 글이 없으면 이 화 전체를 바꿈');
  delete w.__pasteAnswer;
  // 6-2. 이 화 쓰기가 끝에서 잘리던 것 (2026-12-03): 출력 한도를 분량에 맞게 넘기고, 잘리면 못 마친 문단을 빼고 가운데 창으로 안내
  // 6-3. 잘리면 끊긴 문단을 버리고 그 뒤를 이어서 받아 붙임 (2026-12-03 태블릿: 소설 여러 화가 "사장이 힐"처럼 문장 중간에서 끝남)
  run(`window.__nvIn = []; sampleFn = async (input, o) => { window.__nvIn.push(input); return window.__nvIn.length === 1 ? { text: '첫 문단이다.\\n감정 곡선의 상승 지점: 여기서 긴장.\\n사장이 힐', truncated: true } : { text: '사장이 힐끗 쳐다봤다.\\n끝 문단이다.', truncated: false }; }; doc.scenes = parseNovelBody(''); render();`);
  await run(`novelAi('write', null)`);
  ok(w.__nvIn.length === 2 && w.__nvIn[1].includes('길이 한도로 여기서 끊겼다') && w.__nvIn[1].includes('첫 문단이다.') && !w.__nvIn[1].includes('사장이 힐\n'), '잘리면 끊긴 문단을 뺀 끝부분을 주고 이어서 받음');
  ok(run(`novelProp.text`) === '첫 문단이다.\n사장이 힐끗 쳐다봤다.\n끝 문단이다.' && !$('#prob-dlg').open, '이어 받은 글을 붙여 문장 중간에서 끝나지 않음, 작법 메모 줄("감정 곡선…")은 뺌');
  ok(run('novelPromptHead()').includes('작법 설명 문단을 본문에 섞지 않는다'), '요청에도 "작법 메모를 본문에 섞지 않기"');
  run(`novelProp = null; render();`);
  // 계속 잘리면 3번까지 이어 받고, 그래도 잘리면 못 마친 문단을 빼고 가운데 창
  run(`window.__nvOpts = null; window.__nvN = 0; sampleFn = async (input, o) => { window.__nvN++; window.__nvOpts = window.__nvOpts || o; return { text: '첫 문단이다.\\n둘째 문단이다.\\n마지막 문단은 쓰다가', truncated: true }; }; doc.scenes = parseNovelBody(''); render();`);
  await run(`novelAi('write', null)`);
  ok(w.__nvN === 4, '계속 잘리면 이어 받기는 3번까지 (모두 4번 요청)');
  ok(run(`window.__nvOpts.maxTokens`) >= 9000 && run(`window.__nvOpts.maxTokens`) <= 16000, '이 화 쓰기는 기본 4000토큰이 아니라 분량(5000자)에 맞는 출력 한도');
  ok(run(`novelProp.text`).endsWith('둘째 문단이다.') && !run(`novelProp.text`).includes('쓰다가') && $('#prob-dlg').open && $('#prob-dlg').textContent.includes('끝에서 잘렸어요'), '잘린 답은 못 마친 마지막 문단을 빼고 가운데 창으로 [AI 이어 쓰기]·[AI 앞 화에 이어 쓰기] 안내');
  try { $('#prob-dlg').close(); } catch { $('#prob-dlg').open = false; }
  run(`novelProp = null; sampleFn = null; render();`);
  ok(run(`novelTokens(5000)`) === 9800 && run(`novelTokens(100)`) === 2000 && run(`novelTokens(20000)`) === 16000, '출력 한도: 글자×1.8+800, 2000~16000');
  ok(!$('#novel-body [data-tip^="AI 앞 화에 이어 쓰기"]'), '앞 화가 없으면 [AI 앞 화에 이어 쓰기] 버튼 없음');
  // 6-4. AI 글 넣기 중복 (2026-12-03 대표님 16번)
  run(`doc.scenes = parseNovelBody('민수가 문을 열었다.'); novelProp = { kind: 'write', text: '팀장이 고개를 끄덕였다.', at: 9999, end: 9999 }; render();`);
  run(`novelPut()`); run(`novelProp = { kind: 'write', text: '팀장이 고개를 끄덕였다.', at: 9999, end: 9999 }; novelPut()`);
  ok(run(`novelBody()`) === '민수가 문을 열었다.\n팀장이 고개를 끄덕였다.', '같은 제안을 두 번 넣지 않음');
  run(`doc.scenes = parseNovelBody('민수가 문을 열었다.\\n팀장이 고개를 끄덕였다.\\n팀장이 고개를 끄덕였다.\\n## 둘\\n민수가 문을 열었다.\\n네.\\n네.'); render();`);
  ok($('#novel-body .nv-fix .nv-dup')?.textContent === '같은 문단이 2개 더 있어요', '겹친 문단이 있으면 [같은 문단 한 번에 지우기] 줄');
  [...w.document.querySelectorAll('#novel-body .nv-fix button')].find(b => b.textContent === '같은 문단 한 번에 지우기').click();
  ok(run(`novelBody()`) === '민수가 문을 열었다.\n팀장이 고개를 끄덕였다.\n\n## 장면 2 · 둘\n네.\n네.' &&!$('#novel-body .nv-fix'), '처음 것만 남기고 지움 (짧은 줄·장면 머리 줄은 그대로)');
  run(`novelProp = { kind: 'write', text: '새 글이다.', at: 9999, end: 9999 }; render();`);
  const fix = $('#novel-body .nv-fix'), clr = fix && fix.lastElementChild;
  ok(clr?.textContent === '원래 글 모두 지우기' && fix.nextElementSibling.classList.contains('aip-ptr') && !!$('#aip-body .nv-prop') && fix.previousElementSibling.classList.contains('nv-status'), '제안이 뜨면 글칸과 제안 창 사이 오른쪽 끝 [원래 글 모두 지우기]');
  w.__autoAsk = true; clr.click(); await new Promise(r => setTimeout(r, 30)); delete w.__autoAsk;
  ok(run(`novelBody()`) === '' && run(`!!novelProp`), '확인 뒤 원래 글만 지우고 제안은 남음');
  run(`novelProp = null; render();`);
  // 6-3. 소설엔 필요 없는 칸 숨김 (2026-12-03 대표님 3·4·13번)
  run(`prevTab = 'prop'; renderProp(); renderPreview()`);
  ok([...$('#prop-body').querySelectorAll('.ai-grp')].map(g => g.dataset.tab).join() === 'novel' && !$('#prop-body').textContent.includes('컷 그림') && $('#prop-body [data-ai-act="nvWrite"]') && !$('#prop-body [data-ai-act="nvWrite"]').disabled, 'AI 탭: 소설 AI 버튼만 (콘티표·연출 설정·시놉시스·캐릭터 시트 없음), 버튼이 살아 있음');
  run(`prevTab = 'prev'; renderPreview()`);
  ok($('#prev-seg').hidden, '미리보기: 소설엔 [이 컷]/[이 화 전체] 줄 없음');
  run(`renderSetting()`);
  ok($('#setting [data-sec="style"]').hidden && $('#s-balloon-block').hidden && !$('#s-prose-block').hidden, '작품설정: 그림 스타일·말풍선 칸 숨김, 문체 칸은 보임');
  ok($('#novel-body .nv-bottom .nv-save')?.textContent === '저장' && $('#novel-body .nv-bottom').lastElementChild.classList.contains('nv-save'), '소설 맨 아래 [이전 화][다음 화] 줄 오른쪽 끝에 [저장]');
  ok(!$('#rail-ai-all').classList.contains('nv-only') && $('#rail-ai-all').textContent.includes('AI') && $('#rail-ai-all').dataset.tip.startsWith('AI로 작품 전체 자동 만들기\n목차에 있는 화 가운데 아직 글이 없는'), '목차 칸 오른쪽 위 [AI 작품 전체] (모든 판, 소설에선 글 쓰기로, 크레딧이라 AI)');
  run(`window.__dirSave = dir; dir = null;`); await run(`novelWriteAll(null)`);
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('작품 폴더를 먼저'), '작품 폴더가 없으면 가운데 창 안내');
  try { $('#prob-dlg').close(); } catch { $('#prob-dlg').open = false; } run(`dir = window.__dirSave;`);
  { const css = [...w.document.querySelectorAll('style')].map(x => x.textContent).join(''); ok(css.includes('body.novel #pane-conti .meta>label,body.novel #setting .sheetbox{display:none}'), '작품명·화·작가·컷 그림 크기 줄과 캐릭터 시트 그림 상자는 소설에서 숨김'); }
  ok(run(`novelPrevPrompt('앞 화 마지막 문장.')`).includes('## 앞 화의 끝부분\n앞 화 마지막 문장.') && run(`novelWritePrompt('앞 화 끝.')`).includes('## 앞 화의 끝부분 (이어지게)'), '앞 화에 이어 쓰기·빈 화 쓰기는 앞 화 끝부분을 보냄');

  // 7. 뼈대 옮기기 규칙
  run(`setting.characters = [{ ...newChar('민수'), aka: '김민수' }, newChar('팀장')]`);
  const cuts = JSON.parse(run(`JSON.stringify(proseToCuts('팀장이 민수의 책상 앞에 섰다.\\n"이거 네가 그린 거야?"\\n민수는 얼굴이 빨개졌다.\\n“네…”\\n그는 "그래" 하고 웃었다.', charNames()).map(c => [c.scene, c.dialogue]))`));
  ok(JSON.stringify(cuts) === JSON.stringify([['팀장이 민수의 책상 앞에 섰다.', '민수: 이거 네가 그린 거야?'], ['민수는 얼굴이 빨개졌다.', '민수: 네…'], ['그는 "그래" 하고 웃었다.', '']]), '소설 → 콘티: 문단 = 컷 장면, 따옴표 = 대사');
  ok(run(`JSON.stringify(cutsToProse([{ ...newCut(), scene: '불 꺼진 방.', intent: '외로움', dialogue: '민수(속마음): 할 수 있을까?\\n효과음: 딸깍\\n나레이션: 새벽이었다.' }]))`) === JSON.stringify({ prose: '불 꺼진 방.\n"할 수 있을까?"\n딸깍\n새벽이었다.', memo: '외로움' }), '콘티 → 소설: 대사는 따옴표, 연출 의도는 메모로');
  ok(run(`shotSeconds({ dialogue: '' })`) === 2.5 && run(`shotSeconds({ dialogue: '민수: ' + '가'.repeat(30) })`) === 4.5, '샷 길이 어림 (최소 2.5초)');

  // 8. 시놉시스 매체 버튼: 웹툰 컷이 있으면 [소설]을 막고 다시 만들기로 안내
  run(`setting.medium = 'webtoon'; setting.characters = [newChar('거북')]; doc = { ...newDoc(), title: '거북이날다', episode: '1' }; Object.assign(doc.scenes[0].cuts[0], { scene: '거북이가 하늘을 난다.', intent: '자유', dialogue: '거북: "날자!"' }); doc.scenes[0].heading = '바다'; dirty = false; render(); openSyn?.();`);
  const novelChip = [...w.document.querySelectorAll('#syn-media .chip')].find(b => b.textContent === '소설');
  // 2026-12-05 대표님 "웹툰으로 열었다가 소설로 바꿀수있는 방법": [소설]은 이 작품을 소설 판으로 바꿈 (묻고, 쓴 웹툰 대본은 웹툰 화 파일에 남김). [아니오]면 그대로
  const aa = w.__autoAsk; w.__autoAsk = false;
  novelChip.click(); await new Promise(r => setTimeout(r, 50));
  ok(run(`setting.medium`) === 'webtoon' && run('medView') === 'webtoon' && run('doc.scenes[0].cuts[0].scene') === '거북이가 하늘을 난다.', '[소설]을 누르면 바꿀지 먼저 묻고, 아니오면 매체·대본 그대로');
  w.__autoAsk = aa;
  ok(/btn\.remake/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'nadoboard.html'), 'utf8')), '다른 폴더로 다시 만들기는 그대로 [다른 매체로 다시 만들기…]');
  run(`openRemake('novel')`);
  ok($('#remake-dlg').open && $('#remake-dlg .chip.on').textContent === '소설', '다시 만들기 창 (소설 골라 둠)');
  ok([...w.document.querySelectorAll('#remake-dlg button')].every(b => b.dataset.tip), '다시 만들기 창 버튼 말풍선');
  try { $('#remake-dlg').close(); } catch { }
  try { $('#syn-dlg').close(); } catch { }

  // 9. 다시 만들기 (웹툰 작품 → 소설·영상): 같은 폴더의 판 파일, 모든 화, 원작·목차·작품설정은 그대로
  const ep2 = '---\nformat: ndc\nversion: 0.2\ntitle: 거북이날다\nepisode: 2\n---\n\n## 씬 1 · 하늘\n\n### #1-1\n#### 장면\n구름 위.\n#### 대사\n거북: 높다!\n';
  const master = '---\nformat: ndc-master\nversion: 0.3\ntitle: 거북이날다\nlang: ko\n---\n\n## 1부\n\n### 1화 · 날다\n- 요약: 거북이가 난다\n- 연출: 침묵 컷\n- 컷 수: 30\n\n### 2화 · 높다\n- 요약: 더 높이\n';
  const src = memDir('거북이날다', { '거북이날다_1화.ndc': run('serialize()'), '거북이날다_2화.ndc': ep2, '_마스터.ndc': master, '작품설정.md': run('serializeSetting()') });
  const parent = memDir('문서');
  w.showDirectoryPicker = async () => parent;
  w.__src = src;
  await run(`openDirHandle(window.__src, '거북이날다_1화.ndc')`);
  ok(run('fileName') === '거북이날다_1화.ndc' && run('folderFiles.length') === 2, '원작 폴더 열기');
  run(`openRemake('novel')`);
  ok($('#remake-where')?.textContent.includes('거북이날다_1화_소설.ndc') && !!$('#remake-dlg details.rm-split #remake-name'), '다시 만들기 창: 같은 폴더 판 파일로 만든다고 알림 (새 폴더 이름은 접힌 [다른 작품으로 떼어 내기] 안에만)');
  try { $('#remake-dlg').close(); } catch { }
  const set0 = src._kids.get('작품설정.md').data;
  await run(`remakeWork('novel', true, '')`);
  ok(!parent._kids.size, '새 폴더를 만들지 않음');
  const n1 = src._kids.get('거북이날다_1화_소설.ndc')?.data || '', n2 = src._kids.get('거북이날다_2화_소설.ndc')?.data || '';
  ok(n1.includes('## 장면 1 · 바다\n거북이가 하늘을 난다.\n"날자!"\n### 메모\n자유') && n2.includes('구름 위.\n"높다!"') && /medium: novel/.test(n1), '화마다 같은 폴더에 소설 판 (대사 따옴표, 연출 의도는 메모)');
  ok(src._kids.get('거북이날다_1화.ndc').data.includes('### #1-1') && src._kids.get('작품설정.md').data === set0 && src._kids.get('_마스터.ndc').data.includes('- 연출: 침묵 컷'), '원작 화·작품설정·마스터는 그대로');
  ok(run('medView') === 'novel' && run('fileName') === '거북이날다_1화.ndc' && $('#nv-text').value.startsWith('## 장면 1 · 바다'), '소설 판이 열림');
  // 이미 글이 있는 판: 묻고, 아니요면 빈 판만
  src._kids.get('거북이날다_2화_소설.ndc').data = n2.replace('구름 위.', '내가 고친 글.');
  w.__autoAsk = false;
  await run(`remakeWork('novel', true, '')`);
  delete w.__autoAsk;
  ok(src._kids.get('거북이날다_2화_소설.ndc').data.includes('내가 고친 글.'), '이미 쓴 판은 [취소]면 그대로 둠');
  // 영상 판: 컷 = 샷, 길이 어림, 같은 폴더 _영상.ndc
  await run(`remakeWork('anime', false, '')`);
  const v1 = src._kids.get('거북이날다_1화_영상.ndc')?.data || '';
  ok(/medium: video/.test(v1) && /#### 연출 의도\n자유\n길이: \d+(\.\d)?초/.test(v1) && run('medView') === 'video', '영상 판: 같은 폴더 _영상.ndc, 연출 의도에 길이 어림, 영상 판이 열림');
  ok(!parent._kids.size, '여전히 새 폴더 없음');
  // 소설 작품(medium: novel) → 숏폼: 예전처럼 새 작품 폴더
  run(`medView = 'webtoon'; prefs.medView = 'webtoon'`);
  const nov = memDir('거북이날다 소설', { '작품설정.md': '---\nformat: ndc-setting\ntitle: 거북이날다\nmedium: novel\n---\n\n## 시놉시스\n거북이가 난다\n', '거북이날다_1화.ndc': '---\nformat: ndc\ntitle: 거북이날다\nepisode: 1\n---\n\n## 장면 1 · 바다\n거북이가 하늘을 난다.\n"날자!"\n' });
  w.__nov = nov;
  await run(`openDirHandle(window.__nov, '거북이날다_1화.ndc')`);
  ok(run('novelMode()'), '소설 작품 열기');
  await run(`remakeWork('short', false, '거북이날다 (숏폼)')`);
  const out = parent._kids.get('거북이날다 (숏폼)');
  const sh = out?._kids.get('거북이날다_1화.ndc')?.data || '';
  ok(sh.includes('#### 장면\n거북이가 하늘을 난다.') && /#### 대사\n[^:\n]+: 날자!/.test(sh), '소설 → 숏폼: 새 작품 폴더, 문단 = 컷, 따옴표 = 대사');
  ok(/#### 연출 의도\n길이: \d+(\.\d)?초/.test(sh) && /^source: 거북이날다$/m.test(out?._kids.get('작품설정.md')?.data || ''), '영상 매체: 연출 의도에 길이 어림, 원작 이어 둠');

  // 10. 소설 판에만 있는 화 (2026-12-03 거북이날다 3~9화 '날아감'): 웹툰 화 파일 없이 작품_3화_소설.ndc 만 있어도 그 화를 열면 저장한 글이 보인다
  { const m3 = master + '\n### 3화 · 다시 바다\n- 요약: 돌아온다\n';
    const f = memDir('나도리 소설', { '_마스터.ndc': m3, '거북이날다_1화.ndc': run(`(medView='webtoon', serialize())`), '거북이날다_2화.ndc': ep2 });
    w.__f3 = f; w.__autoAsk = true;
    await run(`openDirHandle(window.__f3, '거북이날다_1화.ndc')`);
    await run(`switchMed('novel')`);
    const ep3 = () => run(`novelEps().eps.find(e => e.order === 3)`);
    ok(run('medView') === 'novel' && !ep3().file, '시작: 3화는 웹툰 파일이 없음');
    await run(`novelOpenEp(novelEps().eps.find(e => e.order === 3))`);
    const ta3 = $('#nv-text'); ta3.value = '나도리는 3화에서 바다로 돌아왔다.'; ta3.dispatchEvent(new w.Event('input', { bubbles: true }));
    await run('save(false)');
    const saved = f._kids.get('거북이날다_3화_소설.ndc')?.data || '';
    ok(saved.includes('나도리는 3화에서 바다로 돌아왔다.') && run('fileName') === '거북이날다_3화.ndc' && ep3().file === '거북이날다_3화.ndc', '저장: 거북이날다_3화_소설.ndc 에 써지고, 목차의 3화가 그 파일을 가리킴');
    await run(`novelOpenEp(novelEps().eps.find(e => e.order === 1))`);
    ok(run('fileName') === '거북이날다_1화.ndc', '다른 화(1화)로 감');
    await run(`novelOpenEp(novelEps().eps.find(e => e.order === 3))`);
    ok(run('fileName') === '거북이날다_3화.ndc' && $('#nv-text').value.includes('나도리는 3화에서 바다로 돌아왔다.'), '3화로 돌아오면 저장한 글이 그대로 (예전엔 빈 글)');
    // 작품을 다시 열어도(클라우드 받은 뒤 다시 열기와 같은 길) 3화 소설 그대로, 다른 화를 고르게 하지 않음
    await run(`openDirHandle(window.__f3, '거북이날다_3화.ndc')`);
    ok(run('fileName') === '거북이날다_3화.ndc' && $('#nv-text').value.includes('나도리는 3화에서 바다로 돌아왔다.') && !f._kids.has('거북이날다_3화.ndc'), '다시 열기: 3화 소설 그대로 (웹툰 화 파일은 만들지 않음)');
    // 클라우드 충돌 사본은 화가 아님 + 작품·화를 열 때 동기화하지 않음 + [따로 남긴 판 쓰기]로 바로 되돌리기
    const copy = '거북이날다_3화_소설 (충돌 태블릿 12-03 15-42).ndc', copyText = saved.replace('바다로 돌아왔다.', '바다로 돌아와 다시 날았다.');
    f._kids.set(copy, { kind: 'file', name: copy, data: copyText });
    f._kids.get('거북이날다_3화_소설.ndc').data = saved.replace('나도리는 3화에서 바다로 돌아왔다.', '(옛 판)');
    let syncCalls = 0; const sc = w.scheduleCloud; w.scheduleCloud = () => { syncCalls++; };
    await run(`openDirHandle(window.__f3, '거북이날다_3화.ndc')`);
    await run(`novelOpenEp(novelEps().eps.find(e => e.order === 1))`); await run(`novelOpenEp(novelEps().eps.find(e => e.order === 3))`);
    ok(syncCalls === 0 && !run('folderFiles').includes(copy) && !run('viewFiles').includes(copy) && run('folderFiles').length === 2, '충돌 사본은 화 목록·판 목록에 없음, 작품·화를 열 때 동기화 안 함');
    ok($('#nv-text').value.includes('(옛 판)'), '(시작) 원래 이름 파일은 옛 판');
    { const D = w.HTMLDialogElement.prototype; if (!D.showModal) D.showModal = function () { this.open = true; }; if (!D.close) D.close = function () { this.open = false; }; }
    run(`cloud.conflicts = [{ path: '거북이날다_3화_소설.ndc', savedAs: ${JSON.stringify(copy)} }]; showConflicts()`);
    const useB = [...w.document.querySelectorAll('#cloud-conf button')].find(b => b.textContent === '따로 남긴 판 쓰기');
    ok($('#cloud-dlg').open && !!useB && !!useB.dataset.tip && [...w.document.querySelectorAll('#cloud-conf button')].every(b => b.dataset.tip), '충돌 창(가운데)에 [따로 남긴 판 쓰기]·[지금 판 쓰기] (말풍선)');
    useB.click(); await new Promise(r => setTimeout(r, 100));
    ok(f._kids.get('거북이날다_3화_소설.ndc').data.includes('다시 날았다.') && !f._kids.has(copy) && $('#nv-text').value.includes('다시 날았다.') && !run('cloud.conflicts.length') && !$('#cloud-dlg').open,
      '[따로 남긴 판 쓰기]: 사본 내용을 원래 파일로, 사본 지움, 열린 화를 다시 엶, 창 닫힘');
    w.scheduleCloud = sc;
    run(`medView = 'webtoon'; prefs.medView = 'webtoon'`); delete w.__autoAsk; }
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
}, 300);
