// 안 되는 알림은 화면 가운데 큰 창(showProblem): 무엇이 · 왜 · 어떻게 + [다시 하기]/[설정 열기]/[닫기]. 성공·진행은 작게 그대로
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
let imgErr = 'not_ready', imgCalls = 0;
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => ({ ok: status < 400, status, json: async () => j });
      if (p === '/v1/ai/image') { imgCalls++; return res(imgErr === 'not_ready' ? 501 : 402, { error: imgErr }); }
      if (p === '/v1/me') return res(200, { email: 'a@b.co', plan: 'basic', credits: 100 });
      return res(404, { error: 'not_found' });
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
(async () => {
  await wait(200);
  const D = $('#prob-dlg');
  ok(D && D.getAttribute('role') === 'alertdialog' && ['#prob-retry', '#prob-set', '#prob-close'].every(s => $(s).dataset.tip), '가운데 큰 창(alertdialog), 버튼 모두 말풍선');
  // 1. 크레딧 모자람: 설정 열기
  let pr = run(`showProblem('시험이 안 됐어요', { code: 'no_credits' })`);
  ok(D.open && $('#prob-h').textContent === '시험이 안 됐어요' && $('#prob-why').textContent === run(`aiErrMsg('no_credits')`) && $('#prob-do').textContent.startsWith('어떻게 하면 되나요: [설정 열기]') && !$('#prob-set').hidden && $('#prob-retry').hidden, '무엇이 · 왜 · 어떻게 + [설정 열기] (크레딧 부족)');
  $('#prob-set').click(); await wait(100);
  ok(await pr === 'set' && !D.open && $('#prefs').open, '[설정 열기] → 설정 창');
  $('#prefs').close();
  // 2. 인터넷 끊김: 다시 하기
  let again = 0; w.__again = () => again++;
  pr = run(`showProblem('시험', { code: 'network', retry: __again })`);
  ok(!$('#prob-retry').hidden && $('#prob-set').hidden && $('#prob-do').textContent.includes('[다시 하기]') && $('#prob-why').textContent.includes('나도 AI 서버에'), '인터넷 문제: [다시 하기]');
  $('#prob-retry').click();
  ok(await pr === 'retry' && again === 1, '[다시 하기] → 다시 실행');
  // 3. 취소는 창을 띄우지 않음
  ok(await run(`showProblem('x', { code: 'cancelled' })`) === null && !D.open, '취소(cancelled)는 창 없음');
  // 4. Claude 요청 실패 → 창 (조용히 쓰는 내부 요청은 제외)
  run(`sampleFn = async () => { throw { code: 'rate_limited' }; }`);
  const st = w.document.createElement('div'); w.__st = st;
  await run(`runClaude('x', { status: __st })`);
  ok(D.open && $('#prob-h').textContent === 'Claude 요청이 안 됐어요' && $('#prob-why').textContent === run(`aiErrMsg('rate_limited')`) && st.textContent === $('#prob-why').textContent, 'Claude 요청 실패: 가운데 창 (상태 글자도 그대로)');
  $('#prob-close').click(); await wait();
  run(`sampleFn = async (i, o) => { throw { code: 'cancelled' }; }`);
  await run(`runClaude('x', { status: __st })`);
  ok(!D.open, '멈춤(취소)은 창 없음');
  run(`sampleFn = async () => { throw { code: 'other' }; }`);
  await run(`runClaude('x', { status: __st, quiet: true })`);
  ok(!D.open, '틀로 대신하는 내부 요청(quiet)은 창 없음');
  run(`sampleFn = null`);
  // 5. 캐릭터 이미지: 서버 준비 안 됨 → 시트 칸 아래 작은 글씨만이 아니라 가운데 창
  w.__autoAsk = true;
  run(`nado.token = 'tok'; nado.credits = 100; setting.characters = [Object.assign(newChar('민수'), { look: '단발' })]; showTab('chars')`);
  const mk = [...w.document.querySelectorAll('#setting button')].find(b => b.dataset.aiKey?.startsWith('img:'));
  mk.click(); await wait(150);
  ok(imgCalls === 1 && D.open && $('#prob-h').textContent === '「민수」 캐릭터 이미지를 만들지 못했어요' && $('#prob-why').textContent.includes(run(`t('charImg.notReady')`)) && !$('#prob-set').hidden, '캐릭터 이미지 "준비 안 됨": 가운데 창 (무엇·왜·[설정 열기])');
  $('#prob-close').click(); await wait();
  // 6. 컷 그림 실패 → 창 + [다시 하기] (인터넷·서버 문제일 때)
  imgErr = 'ai_failed';
  run(`doc.scenes[0].cuts[0].scene = '옥상'; doc.scenes[0].cuts[0].prompt = 'roof'`);
  await run('makeCutImage(doc.scenes[0].cuts[0], 0, 0, null, null)'); await wait();
  ok(D.open && $('#prob-h').textContent === '#1-1 그림을 만들지 못했어요' && !$('#prob-retry').hidden, '컷 그림 실패: 가운데 창 + [다시 하기]');
  $('#prob-retry').click(); await wait(150);
  ok(imgCalls === 3, '[다시 하기] → 그 컷 그림을 다시 요청');
  $('#prob-close').click(); await wait();
  // 7. 이용권: 로그인 전이면 창
  run(`nado.token = ''; renderNado()`);
  $('#nado-pass-code').value = 'NADO-AAAA-BBBB-CCCC'; await run('nadoPassRedeem()');
  ok(D.open && $('#prob-h').textContent === '이용권 코드를 넣지 못했어요' && $('#prob-why').textContent.includes('[Google로 로그인]'), '이용권: 로그인 전이면 "먼저 Google로 로그인" 창');
  $('#prob-close').click();
  // 7-1. 서버 점검(503 maintenance): 크레딧 안 빠짐, 가운데 창 + [다시 하기], 진행 채움은 실패(빨강)
  imgErr = 'maintenance';
  run(`nado.token = 'tok'`);
  const cb = w.document.createElement('button'); w.__cb = cb; $('#pane-conti').append(cb);
  await run('makeCutImage(doc.scenes[0].cuts[0], 0, 0, null, __cb)'); await wait();
  ok(D.open && $('#prob-why').textContent.includes('지금은 잠시 AI를 쓸 수 없어요') && $('#prob-why').textContent.includes('크레딧은 빠지지 않았어요') && !$('#prob-retry').hidden && cb.classList.contains('ai-fail'), '서버 점검(maintenance): 쉬운 안내 + [다시 하기], 버튼 진행은 빨강(실패)');
  $('#prob-close').click();
  ok(run(`t('ai.err.maintenance')`) !== run(`t('ai.err.other')`), 'maintenance 문구');
  // 8. 영어판
  run(`prefs.lang = 'en'; applyStatic()`);
  ok($('#prob-close').textContent === 'Close' && $('#prob-retry').dataset.tip.startsWith('Try again\n') && run(`t('prob.cloudGone')`) === 'This work is not in the cloud', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
