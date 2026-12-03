// 빈 칸 채우기 · 일관성 검사 (Claude 없이 + Claude 안에서)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const errors = [], calls = [];
let reply = '';
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const sample = async (input, opts) => {
      calls.push(input);
      await new Promise(r => setTimeout(r, 5));
      opts.onText({ text: reply.slice(0, 5), delta: '' });
      return { text: reply, truncated: false };
    };
    sample.limits = async () => ({ images: { maxCount: 3 } });
    w.claude = { use: async name => ({ sample })[name] ?? null };
    w.Blob = globalThis.Blob; // 시험 환경: text()가 있는 Blob (브라우저와 같게)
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
const SETUP = `
  doc = newDoc(); doc.episode = '2';
  setting = newSetting();
  setting.synopsis = '웹툰 작가를 꿈꾸는 민수의 이야기';
  setting.characters = [{ name:'민수', look:'둥근 안경, 회색 후드티', voice:'', memo:'소심함', refs:[] }, { name:'수아', look:'', voice:'반말, 짧게', memo:'', refs:[] }];
  doc.scenes[0].cuts = [
    Object.assign(newCut(), { scene:'민수가 모니터 앞에 앉아 있다.', dialogue:'민수: 해 보자.' }),
    Object.assign(newCut(), { scene:'수아가 문을 연다.', intent:'놀람', dialogue:'수아: 뭐 해?\\n팀장: 늦었네\\n효과음: 끼익' }),
    newCut(),
    Object.assign(newCut(), { intent:'쓸쓸함', dialogue:'나레이션: 밤이 길다.' }),
  ];
  outlineText = '## 1부\\n\\n### 2화 · 들킴\\n- 요약: 수아에게 들킨다\\n- 끝 훅: 팀장의 한마디';
  render();`;

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  run(SETUP);

  // 1. 빈 칸 찾기 (편집기 안, 토큰 0)
  const gaps = run('findGaps().map(gapLabel).join(",")');
  ok(gaps === '작품 설정 · 그림체,민수 · 말투,수아 · 외모,#1-1 · 연출 의도,#1-4 · 장면', '빈 칸: 그림체, 인물 외모·말투, 내용 있는 컷의 장면·의도 (빈 컷은 뺌): ' + gaps);
  ok(run(`gapContext(findGaps()[3])`) === '장면: 민수가 모니터 앞에 앉아 있다. | 대사: 민수: 해 보자.', '질문에 붙는 주변 글은 그 컷의 다른 칸만');

  // 2. Claude 없이: 기본 질문으로 하나씩 채우기
  run('window.__sf = sampleFn; sampleFn = null;');
  $('#b-gaps').click(); await wait();
  ok($('#gap-dlg').open && $('#gap-q').textContent === '어떤 그림체로 그리고 싶나요? (선, 색, 분위기)' && $('#gap-progress').textContent === '1 / 5', 'Claude 없이도 기본 질문으로 열림');
  ok(calls.length === 0, 'Claude 없으면 부르지 않음');
  $('#gap-ans').value = '흑백 펜선'; $('#b-gap-next').click();
  ok(run('setting.style') === '흑백 펜선' && $('#gap-q').textContent === '민수은(는) 어떤 말투로 말하나요?', '답이 그림체 칸에 들어가고 다음 질문');
  $('#b-gap-skip').click();
  ok(run('setting.characters[0].voice') === '', '건너뛰기는 비워 둠');
  $('#b-gap-prev').click();
  ok($('#gap-where').textContent === '민수 · 말투', '이전으로 돌아감');
  $('#gap-ans').value = '존댓말, 말끝을 흐림';
  $('#gap-ans').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
  ok(run('setting.characters[0].voice') === '존댓말, 말끝을 흐림', 'Ctrl+Enter로 넣고 다음');
  $('#gap-close').click(); await wait();
  ok(!$('#gap-dlg').open && $('#toast').textContent === '칸 2개를 채웠어요. 남은 빈 칸: 3개', '닫으면 채운 수와 남은 빈 칸 알림: ' + $('#toast').textContent);

  // 3. Claude 안에서: 맞춤 질문과 예시 답
  run('sampleFn = window.__sf;');
  reply = '1. 수아는 민수와 어떻게 달라 보이나요? | 단발, 운동복 / 긴 생머리, 정장\n2. 결심하는 순간, 어떤 느낌? | 비장함 / 설렘\n3. 무엇이 보이나요? | 창밖 야경 / 빈 책상';
  $('#b-gaps').click(); await wait(80);
  const req = calls[calls.length - 1];
  ok(req.includes('1. 수아 · 외모') && req.includes('2. #1-1 · 연출 의도 — 장면: 민수가 모니터') && req.includes('그림체: 흑백 펜선') && !req.includes('#1-2'), '요청에 빈 칸과 주변 글만 (채워진 컷은 안 보냄)');
  ok($('#gap-q').textContent === '수아는 민수와 어떻게 달라 보이나요?' && $('#gap-opts').children.length === 2, 'Claude의 맞춤 질문과 예시 답 버튼');
  ok([...$('#gap-opts').children].every(b => b.dataset.tip), '예시 답 버튼에도 말풍선');
  $('#gap-opts').children[0].click();
  ok($('#gap-ans').value === '단발, 운동복', '예시 답을 누르면 답 칸에 들어감');
  $('#b-gap-next').click(); $('#b-gap-next').click(); $('#b-gap-next').click();
  ok(!$('#gap-dlg').open && run('setting.characters[1].look') === '단발, 운동복', '마지막 질문 뒤 창이 닫히고 답이 남음');
  run(`setting.characters[1].look = ''; render();`);

  // 4. 일관성 검사: 편집기가 바로 찾는 것
  const local = run('JSON.stringify(localIssues())');
  ok(local.includes('\\"팀장\\"이(가) 작품 설정의 등장인물에 없어요') && !local.includes('효과음') && !local.includes('나레이션'), '등장인물에 없는 말하는 사람 (나레이션·효과음은 뺌)');
  ok(local.includes('수아의 외모가 비어 있어요'), '외모가 빈 인물이 컷에 나옴');
  ok(run(`JSON.stringify(speakers('민수(속마음): 나도...\\n효과음: 딸깍\\n그냥 문장'))`) === '[{"name":"민수","line":"나도..."}]', '말하는 사람 읽기: 이름(속마음):');

  // 5. 앞 화 대사 표본 (말투 비교, 인물마다 몇 줄만)
  const prev = run(`parseNdc(['---','format: ndc','episode: 1','---','','## 씬 1','','### #1-1','#### 대사','민수: 저기요… 혹시','수아: 됐어.','','### #1-2','#### 대사','민수: 죄송해요','민수: 정말요','민수: 네','민수: 다섯째 줄'].join('\\n'))`);
  w.__prev = prev;
  const vs = run(`voiceSamples([window.__prev], ['민수','수아'], 3).join('\\n')`);
  ok(vs === '- 민수: "저기요… 혹시" / "죄송해요" / "정말요"\n- 수아: "됐어."', '앞 화 대사는 인물마다 3줄까지: ' + vs);
  run(`window.__d2 = doc; doc = window.__prev; otherFiles = new Map([['나도_1화.ndc', new Blob([serialize()])], ['나도_3화.ndc', new Blob(['---\\nformat: ndc\\nepisode: 3\\n---\\n'])]]); doc = window.__d2; fileName = '나도_2화.ndc';`);
  const pe = await run('prevEpisodes()');
  ok(pe.length === 1 && pe[0].episode === '1', 'zip으로 연 작품에서 앞 화만 고름 (뒤 화는 뺌)');

  // 6. Claude 일관성 검사
  reply = '#1-2 | 수아가 반말 설정인데 존댓말처럼 보임 | "뭐 해?" 유지\n- | 2화 요약과 끝 훅이 이어지지 않음 | 끝 컷에 팀장 등장\n#9-9 | 없는 컷 | x';
  $('#b-check').click(); await wait(100);
  const creq = calls[calls.length - 1];
  ok(creq.includes('- 민수: 외모 둥근 안경, 회색 후드티 / 말투 존댓말, 말끝을 흐림') && creq.includes('- 수아: 말투 반말, 짧게'), '검사 요청에 인물 외모·말투');
  ok(creq.includes('이 화 요약: 수아에게 들킨다 (끝 훅: 팀장의 한마디)') && creq.includes('앞 화 대사:\n- 민수: "저기요… 혹시"'), '검사 요청에 목차의 이 화 요약과 앞 화 대사');
  ok(creq.includes('#1-1 장면: 민수가') && !creq.includes('#1-3') && !creq.includes('#1-4'), '인물이 나오는 컷만 보냄 (토큰 최소)');
  const items = [...$('#check-list').querySelectorAll('.issue, .issue-head, .issue-note')].map(x => x.textContent);
  ok(items.some(x => x.startsWith('#1-2  수아가 반말')) && items.some(x => x.startsWith('2화 요약과')) && items.some(x => x.startsWith('없는 컷')), 'Claude가 찾은 것 표시 (없는 컷 번호는 이동 없이)');
  ok([...$('#check-list').querySelectorAll('button')].every(b => b.dataset.tip), '찾은 곳 버튼마다 말풍선');
  [...$('#check-list').querySelectorAll('button.issue')].find(b => b.textContent.startsWith('#1-2')).click();
  ok(!$('#check-body').hidden && w.document.activeElement === w.document.querySelectorAll('#rows tr:not(.scene-row):not(.gen-row)')[1].querySelector('textarea'), '누르면 그 컷으로 감 (검사 결과는 미리보기 칸에 남음)');
  ok(run(`parseCheck('없음').length`) === 0, '"없음"이면 찾은 것 없음');

  // 7. Claude 없이 검사: 편집기가 찾은 것 + 안내, 요청 복사
  run('sampleFn = null;');
  const n0 = calls.length;
  $('#b-check').click(); await wait();
  ok(!$('#check-body').hidden && calls.length === n0 && $('#check-ai').textContent.includes('검사 요청 복사') && $('#check-list').textContent.includes('팀장'), 'Claude 없이: 편집기가 찾은 것과 복사 안내');
  $('#check-close').click();

  // 8. 빈 칸이 없을 때, 영어판
  run(`setting.style='x'; setting.characters=[]; doc.scenes[0].cuts=[Object.assign(newCut(),{scene:'a',intent:'b'})]; render();`);
  $('#b-gaps').click(); await wait();
  ok(!$('#gap-dlg').open && $('#toast').textContent === '빈 칸이 없어요. 잘 채워져 있어요!', '빈 칸이 없으면 알림만');
  run(`prefs.lang = 'en'; render();`);
  ok($('#b-gaps').textContent === 'AI fill empty fields' && $('#b-check').textContent === 'AI consistency check', '영어판 버튼');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && !['picker-cancel', 'prefs-close'].includes(b.id));
  ok(noTip.length === 0, '모든 버튼 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 300);
