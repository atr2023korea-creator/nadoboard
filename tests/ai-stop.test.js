// AI로 만드는 중 [멈춤] (대표님 8번) · 쓰는 동안 다른 화를 열면 그 화에 AI 글을 넣지 않음 (대표님 4번)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome',
  beforeParse(w) { w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
(async () => {
  await tick(100);
  // 늦게 답하는 가짜 Claude: 끊으면(signal) cancelled
  run(`window.__gate = null; sampleFn = (input, o) => new Promise((res, rej) => {
    window.__gate = () => res({ text: '1화를 위해 쓴 글이다.' });
    o.signal?.addEventListener('abort', () => rej({ code: 'cancelled' }));
  });`);

  // 1) 글 요청에는 [멈춤]이 있고, 누르면 바로 끊고 오류 창은 띄우지 않음
  const p1 = run(`runClaude('안녕', { task: 'free' })`);
  await tick();
  const stopBtn = $('#ai-jobs .ai-job-stop');
  ok(!!stopBtn && stopBtn.textContent === '멈춤' && stopBtn.dataset.tipKey === 'tip.ai.stop', 'AI 글 요청 중에는 AI 작업 칸에 [멈춤] 버튼 (말풍선 있음)');
  stopBtn?.click();
  ok(await p1 === null, '[멈춤]을 누르면 바로 끊김');
  ok(!$('#prob-dlg').open, '사용자가 멈춘 것은 오류 창을 띄우지 않음');
  ok(run(`t('tip.ai.stop')`).split('\n').length >= 2 && run(`I18N.en['ai.stopped']`) && run(`I18N.en['nv.late']`) && run(`I18N.en['all.moved']`) && run(`I18N.en['nv.all.moved']`), '새 문구는 한국어·영어 짝');

  // 2) 소설: 1화에서 [AI 이 화 쓰기] → 답이 오기 전에 2화로 옮김 → 2화에는 넣지 않고, 1화로 돌아오면 보임
  run(`setting.medium = 'novel'; fileName = '작품_1화.ndc'; doc = { ...newDoc(), episode: '1', scenes: parseNovelBody('1화 원래 글.') }; render();`);
  const k1 = run('novelEpKey()');
  const p2 = run(`novelAi('write', null)`);
  await tick();
  run(`fileName = '작품_2화.ndc'; doc = { ...newDoc(), episode: '2', scenes: parseNovelBody('2화 원래 글.') }; render();`);
  run('__gate()'); await p2; await tick();
  ok(run('novelProp') === null && run('novelBody()') === '2화 원래 글.', '다른 화(2화)를 보고 있으면 AI 글을 그 화에 띄우거나 넣지 않음');
  ok(run(`novelLate.has(${JSON.stringify(k1)})`), '1화 몫으로 보관');
  run(`fileName = '작품_1화.ndc'; doc = { ...newDoc(), episode: '1', scenes: parseNovelBody('1화 원래 글.') }; render();`);
  ok(run('novelProp?.text') === '1화를 위해 쓴 글이다.', '1화로 돌아오면 그 제안이 다시 보임');
  run(`fileName = '작품_2화.ndc'; doc = { ...newDoc(), episode: '2', scenes: parseNovelBody('2화 원래 글.') }; novelPut();`);
  ok(run('novelBody()') === '2화 원래 글.', '[넣기]가 다른 화에서 눌려도 그 화에 넣지 않음');

  // 3) 소설 작품 전체 [멈춤]: 지금 쓰는 화를 끊고 멈춤 (가운데 창으로 몇 화까지 했는지)
  ok(/kind: 'chain:novel'[^\n]*stop: \(\) => \{ halt = true; aiAbort\(\); \}/.test(html), '소설 [AI 작품 전체]에도 [멈춤] (쓰는 화를 바로 끊음)');
  // 2026-12-05 대표님 7번: 작가가 다른 화를 열어 읽어도 멈추지 않는다 → 화 파일을 뒤에서 쓰고(편집기에 연 화는 그대로) 쓰는 화는 목차에서 반짝임 (자세한 시험: work-bg.test.js)
  ok(/const r = await novelWriteEpBg\(e, /.test(html) && !/if \(novelEpKey\(\) !== key\) \{ moved = true; break; \}/.test(html), '소설 작품 전체: 뒤에서 써서 다른 화를 열어도 멈추지 않음');
  ok(/const r = await scriptWriteEpBg\(e, /.test(html) && !/if \(fileName !== here\) \{ moved = true; break; \}/.test(html), '웹툰·영상 작품 전체: 대본도 뒤에서 써서 다른 화를 열어도 멈추지 않음');
  ok(/kind: 'image', tab: 'conti', est: aiEst\('claude:cut-prompt'\), stop:/.test(html) && /kind: 'video', tab: 'conti', stop:/.test(html), '컷 그림 전체·컷 영상 전체에도 [멈춤]');
  // 6번: 소설에서 작품 연출의 화 버튼은 콘티 표 대신 소설 쓰기
  run(`setting.medium = 'novel'; fileName = ''; doc = { ...newDoc(), episode: '1', scenes: parseNovelBody('') }; novelProp = null; render();`);
  ok(run(`t('btn.dirMake')`) === 'AI 이 화 소설 쓰기' && run(`t('tip.dirMake')`).startsWith('AI 이 화 소설 쓰기\n') && run(`I18N.en['btn.dirMake@n']`) === 'AI write this episode', '소설이면 작품 연출의 화 버튼이 [AI 이 화 소설 쓰기] (영어판)');
  const p6 = run(`dirNovelEp({ order: 1, title: '' }, null)`); await tick();
  ok(run('curTab') === 'conti', '누르면 소설 화면으로');
  run('__gate()'); await p6; await tick();
  ok(run('novelProp?.text') === '1화를 위해 쓴 글이다.' && !run('doc.scenes.some(s => s.cuts.some(cutHasContent))'), 'AI가 소설 글을 씀 (웹툰 콘티를 만들지 않음)');
  ok(/const more = isCur && !novelMode\(\) && want/.test(html), '소설에서는 [AI 대본 이어서 만들기]를 보이지 않음');
  run(`novelProp = null; setting.medium = 'webtoon'; render();`);
  // 11번: AI 프롬프트 탭 — 보낸 프롬프트와 대답이 모두 남음
  ok($('#aip-h').textContent === 'AI 프롬프트' && $('#aip-h').dataset.tip.startsWith('AI 프롬프트\n') && run(`I18N.en['aip.h']`) === 'AI prompts', '오른쪽 창에 [AI 프롬프트] 탭 (말풍선, 영어판)');
  ok(run(`aiLog.some(e => e.q === '안녕' && e.st === 'stop')`) && run(`aiLog.some(e => e.a === '1화를 위해 쓴 글이다.' && e.st === 'done')`), '멈춘 요청·끝난 요청 모두 프롬프트·대답과 함께 기록');
  run(`setPrevTab('view')`); $('#aip-h').click();
  ok(run('prevTab') === 'aip' && !$('#aip-body').hidden, '[AI 프롬프트] 탭을 누르면 열림');
  ok($$('#aip-list .aip-e').length === run('aiLog.length') && $('#aip-list .aip-e .aip-acts button')?.dataset.tip.startsWith('대답 복사'), '탭에 기록이 새것부터, [대답 복사] 버튼');
  process.exit();
})();
