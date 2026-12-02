// 소설 화 일관성 검사 (2026-12-02 대표님: "소설 탭의 일관성 검사에서 들여쓰기 안되고 AI가 제안한 내용 적용하는 버튼 없고")
// 장면 글을 보내고, 장면마다 고칠 의견 칸(Tab 들여쓰기) + [AI 의견대로 고치기](그 장면만)·[되돌리기]
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = [];
const answers = ['장면2 | 하루의 운동화가 설정(흰 크록스)과 다르다 | 운동화를 흰 크록스로\n- | 끝 훅이 약하다 | 마지막 문단을 더 세게', '하루는 흰 크록스 한 짝만 신은 채 뛰었다.\n발바닥이 젖었다.'];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const sample = async input => { calls.push(input); return { text: answers[Math.min(calls.length - 1, answers.length - 1)], truncated: false }; };
    sample.limits = async () => ({ images: null });
    w.claude = { use: async n => (n === 'sample' ? sample : null) };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
(async () => {
  await wait(300);
  run(`setting.medium = 'novel'; setting.characters = [Object.assign(newChar('강하루'), { look: '10대 후반 여자, 흰 크록스' })];
       doc.scenes = parseNovelBody('하루가 골목에 섰다.\\n\\n## 장면 2\\n하루는 운동화를 신고 뛰었다.\\n발바닥이 젖었다.'); render();`);
  ok(run('novelMode()'), '소설 화');
  await run('openCheck()'); await wait();
  const req = calls[0];
  ok(req.startsWith('소설 한 화의 일관성을 검사한다.') && req.includes('장면N | 문제 | 고칠 제안') && req.includes('## 장면 2\n하루는 운동화를 신고 뛰었다.') && req.includes('- 강하루 (=하루): 외모 10대 후반 여자, 흰 크록스') && !req.includes('인물이 나오는 컷 없음'), '검사 요청: 컷이 아니라 장면 글을 보냄 (부르는 이름 함께)');
  const rows = [...w.document.querySelectorAll('#check-list .issue-row')];
  ok(rows.length === 2 && rows[0].querySelector('.issue-head').textContent === '장면 2  하루의 운동화가 설정(흰 크록스)과 다르다' && rows[0].querySelector('textarea.issue-fix-ta').value === '운동화를 흰 크록스로', 'Claude가 찾은 곳: 장면마다 문제 + 의견 칸');
  const ta = rows[0].querySelector('textarea'), fix = rows[0].querySelector('.issue-fix');
  ok(fix.textContent === 'AI 의견대로 고치기' && fix.dataset.tip.startsWith('AI 의견대로 고치기\n') && !fix.disabled && rows[1].querySelector('.issue-fix').disabled, '[AI 의견대로 고치기] (장면 없는 의견은 꺼짐), 말풍선');
  ta.selectionStart = ta.selectionEnd = 0; const e = new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); ta.dispatchEvent(e);
  ok(e.defaultPrevented && ta.value === '  운동화를 흰 크록스로', '의견 칸 Tab 들여쓰기');
  fix.click(); await wait(80);
  ok(calls[1].includes('## 고칠 장면 (장면 2)\n하루는 운동화를 신고 뛰었다.') && calls[1].includes('의견: 운동화를 흰 크록스로') && !calls[1].includes('하루가 골목에 섰다'), '고칠 요청: 그 장면 글만');
  ok(run('doc.scenes[1].prose') === '하루는 흰 크록스 한 짝만 신은 채 뛰었다.\n발바닥이 젖었다.' && run('doc.scenes[0].prose') === '하루가 골목에 섰다.' && $('#check-ai').textContent === '장면 2의 글을 고쳤어요' && run('dirty'), '그 장면 글만 바뀜 + 알림');
  const undo = $('#check-list .issue-row .issue-fix');
  ok(undo.textContent === '되돌리기', '[되돌리기]로 바뀜');
  undo.click(); await wait();
  ok(run('doc.scenes[1].prose') === '하루는 운동화를 신고 뛰었다.\n발바닥이 젖었다.', '[되돌리기] → 원래 글');
  $('#check-list .issue-head').click();
  ok(!$('#check-dlg').open, '머리 글을 누르면 창을 닫고 그 장면으로');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
