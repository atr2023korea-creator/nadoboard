// 일관성 검사: Claude 항목 클릭 = 의견 고치기, 우클릭 = 그 컷으로, [의견대로 고치기]·[되돌리기]
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = [];
const answers = ['#1-1 | 민수 말투가 반말이다 | 민수는 존댓말을 쓴다', '```\n#### 대사\n민수: 안녕하세요, 나도 할 수 있을까요?\n```'];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const sample = async (input) => { calls.push(input); return { text: answers[Math.min(calls.length - 1, answers.length - 1)], truncated: false }; };
    sample.limits = async () => ({ images: null });
    w.claude = { use: async n => (n === 'sample' ? sample : null) };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
(async () => {
  await wait(250);
  run(`setting.characters = [Object.assign(newChar('민수'), { look: '20대', voice: '존댓말' })]; Object.assign(doc.scenes[0].cuts[0], { scene: '옥상', dialogue: '민수: 안녕, 나도 할 수 있을까?' }); render();`);
  await run('openCheck()'); await wait();
  const row = $('#check-list .issue-row');
  const main = row && row.querySelector('.issue-head'), ta = row && row.querySelector('textarea.issue-fix-ta'), fix = row && row.querySelector('.issue-fix');
  ok(main && main.textContent === '#1-1  민수 말투가 반말이다' && ta.value === '민수는 존댓말을 쓴다', 'Claude가 찾은 항목: 문제 + 바로 고쳐 쓰는 의견 칸');
  ok(main.dataset.tip.includes('누르면 표의 그 컷으로') && ta.dataset.tip.startsWith('고칠 의견\n') && ta.getAttribute('aria-label') === '#1-1 고칠 의견' && fix.textContent === 'AI 의견대로 고치기' && fix.dataset.tip.startsWith('AI 의견대로 고치기\n'), '말풍선: 머리(그 컷으로)·의견 칸·[AI 의견대로 고치기]');
  // 의견 칸에서 바로 고쳐 쓰기 (새 창 없이), Tab 들여쓰기
  let asked = false; run(`ask = async () => { window.__asked = true; return null; }`);
  ta.value = '민수는 존댓말을 쓰고 끝을 "요"로'; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  ta.selectionStart = ta.selectionEnd = 0; const tabE = new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); ta.dispatchEvent(tabE);
  ok(tabE.defaultPrevented && ta.value === '  민수는 존댓말을 쓰고 끝을 "요"로' && !w.__asked && !$('#check-body').hidden, '의견 칸에서 바로 고쳐 씀 (Tab 들여쓰기, 새 창 없음)');
  ta.value = ''; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(fix.disabled, '의견이 비면 [AI 의견대로 고치기] 꺼짐');
  ta.value = '민수는 존댓말을 쓰고 끝을 "요"로'; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(!fix.disabled, '다시 쓰면 켜짐');
  // 의견대로 고치기
  $('#check-list .issue-fix').click(); await wait(80);
  const req = calls[1];
  ok(req.includes('의견: 민수는 존댓말을 쓰고 끝을 "요"로') && req.includes('#### 대사\n민수: 안녕, 나도 할 수 있을까?') && req.length < 500, '고칠 요청: 고친 의견 + 그 컷의 칸만 (짧게)');
  ok(run('doc.scenes[0].cuts[0].dialogue') === '민수: 안녕하세요, 나도 할 수 있을까요?' && run('doc.scenes[0].cuts[0].scene') === '옥상', '답의 칸만 바뀜 (다른 칸은 그대로)');
  ok($('#check-ai').textContent === '#1-1의 대사(효과음) 칸을 고쳤어요' && $('#check-list .issue-row').classList.contains('applied') && $('#check-list .issue-fix').textContent === '되돌리기', '알림, 고친 항목 표시, [되돌리기]로 바뀜');
  $('#check-list .issue-fix').click(); await wait();
  ok(run('doc.scenes[0].cuts[0].dialogue') === '민수: 안녕, 나도 할 수 있을까?' && $('#check-list .issue-fix').textContent === 'AI 의견대로 고치기', '[되돌리기]로 원래대로');
  // 머리 글 누르기 = 그 컷으로
  $('#check-list .issue-head').click();
  ok(!$('#check-body').hidden && !$('#check-h').hidden, '머리 글을 누르면 그 컷으로, 검사 결과는 미리보기 칸에 남음 (돌아올 수 있게)');
  // 검사 대상: 성 뺀 이름·부르는 이름만 쓴 컷도 (작품 설정의 지금 외모가 기준)
  run(`setting.characters = [Object.assign(newChar('강하루'), { look: '10대 후반 여자, 흰 크록스', aka: '꼬맹이' })]; doc = newDoc(); doc.scenes[0].cuts[0].scene = '하루가 뛴다. 운동화'; addCut(); doc.scenes[0].cuts[1].scene = '빈 골목'; addCut(); doc.scenes[0].cuts[2].dialogue = '태구: 꼬맹이 어디 갔어'; render();`);
  const cp = run('buildCheckPrompt()');
  ok(cp.includes('#1-1 인물: 강하루 | 장면: 하루가 뛴다. 운동화') && cp.includes('- 강하루 (=꼬맹이, 하루): 외모 10대 후반 여자, 흰 크록스') && cp.includes('작품 설정의 지금 글이 기준') && !cp.includes('#1-2'), '일관성 검사: "하루"만 쓴 컷도 강하루로 검사 (부르는 이름 함께, 인물 없는 컷은 빼고)');
  ok(cp.includes('#1-3') , '부르는 이름(꼬맹이)이 나오는 대사 컷도');
  ok(run(`JSON.stringify(parseFix('#### 장면\\n바다\\n#### 연출 의도\\n쓸쓸함'))`) === JSON.stringify({ scene: '바다', intent: '쓸쓸함' }) && run(`parseFix('그냥 말')`) === null, '답 읽기: 칸 제목 있는 것만');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
