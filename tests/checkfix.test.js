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
  ok(row && row.querySelector('.issue').textContent.startsWith('#1-1  민수 말투가 반말이다\n→ 민수는 존댓말을 쓴다'), 'Claude가 찾은 항목: 문제와 고칠 의견');
  const main = row.querySelector('.issue'), fix = row.querySelector('.issue-fix');
  ok(main.dataset.tip.includes('클릭: 고칠 의견을 고쳐 써요') && main.dataset.tip.includes('우클릭: 창을 닫고 그 컷으로') && fix.textContent === 'AI 의견대로 고치기' && fix.dataset.tip.startsWith('AI 의견대로 고치기\n'), '말풍선에 클릭·우클릭·[의견대로 고치기] 안내');
  // 클릭 = 의견 고치기
  w.__autoAsk = undefined;
  run(`ask = async (m, o) => { __askMsg = m; return '민수는 존댓말을 쓰고 끝을 "요"로'; }`);
  main.click(); await wait();
  ok(w.__askMsg.startsWith('#1-1 고칠 의견을 고쳐 쓰세요') && $('#check-list .issue').textContent.endsWith('→ 민수는 존댓말을 쓰고 끝을 "요"로') && $('#check-dlg').open, '클릭: 의견을 고쳐 씀 (창은 그대로)');
  // 의견대로 고치기
  $('#check-list .issue-fix').click(); await wait(80);
  const req = calls[1];
  ok(req.includes('의견: 민수는 존댓말을 쓰고 끝을 "요"로') && req.includes('#### 대사\n민수: 안녕, 나도 할 수 있을까?') && req.length < 500, '고칠 요청: 고친 의견 + 그 컷의 칸만 (짧게)');
  ok(run('doc.scenes[0].cuts[0].dialogue') === '민수: 안녕하세요, 나도 할 수 있을까요?' && run('doc.scenes[0].cuts[0].scene') === '옥상', '답의 칸만 바뀜 (다른 칸은 그대로)');
  ok($('#check-ai').textContent === '#1-1의 대사(효과음) 칸을 고쳤어요' && $('#check-list .issue-row').classList.contains('applied') && $('#check-list .issue-fix').textContent === '되돌리기', '알림, 고친 항목 표시, [되돌리기]로 바뀜');
  $('#check-list .issue-fix').click(); await wait();
  ok(run('doc.scenes[0].cuts[0].dialogue') === '민수: 안녕, 나도 할 수 있을까?' && $('#check-list .issue-fix').textContent === 'AI 의견대로 고치기', '[되돌리기]로 원래대로');
  // 우클릭 = 그 컷으로
  $('#check-list .issue').dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  ok(!$('#check-dlg').open, '우클릭: 창을 닫고 그 컷으로');
  ok(run(`JSON.stringify(parseFix('#### 장면\\n바다\\n#### 연출 의도\\n쓸쓸함'))`) === JSON.stringify({ scene: '바다', intent: '쓸쓸함' }) && run(`parseFix('그냥 말')`) === null, '답 읽기: 칸 제목 있는 것만');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
