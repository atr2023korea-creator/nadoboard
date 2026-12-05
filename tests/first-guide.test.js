// 2026-12-05 점검(오피스 처음 실행 안내와 비교): 앱 안에 처음 쓰는 사람을 위한 안내가 없었다(홈 [시작하기]는 홈페이지로).
// → 처음 켜서 홈이 뜰 때 한 번, 네 단계 '첫걸음' 창. 건너뛸 수 있고 [설정 > 첫걸음 안내 > 다시 보기]로 다시 연다. 작품을 써 본 사람에게는 띄우지 않는다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = (seed = {}) => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(x) { for (const [k, v] of Object.entries(seed)) x.localStorage.setItem(k, v); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  let w = mk(); await wait(1400);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  ok(!$('#home').hidden && $('#guide-dlg').open, '처음 켜면 홈 위에 첫걸음 안내');
  ok($('#guide-step').textContent === '첫걸음 1/4' && $('#guide-h').textContent === '나도보드에 오신 것을 환영해요' && $('#guide-prev').hidden && $('#guide-next').textContent === '다음', '1단계: 이전 없음, [다음]');
  ok(['#guide-skip', '#guide-prev', '#guide-next'].every(s => $(s).dataset.tip && $(s).dataset.tip.includes('\n')), '세 단추 모두 말풍선');
  $('#guide-next').click(); $('#guide-next').click(); $('#guide-next').click();
  ok($('#guide-step').textContent === '첫걸음 4/4' && $('#guide-next').textContent === '시작하기' && !$('#guide-prev').hidden, '4단계: [시작하기]');
  $('#guide-prev').click(); ok($('#guide-step').textContent === '첫걸음 3/4', '[이전]으로 앞 단계');
  ok(/크레딧/.test($('#guide-body').textContent) && /"AI"/.test($('#guide-body').textContent), '3단계: AI 글자 버튼은 크레딧이 든다고 알려 줌');
  $('#guide-next').click(); $('#guide-next').click();
  ok(!$('#guide-dlg').open && run('prefs.guideSeen') === 1, '[시작하기]로 닫고 다시 띄우지 않음');
  w.close();
  // 다시 켜면 안 뜸
  w = mk({ 'nadoboard-prefs': JSON.stringify({ tips: true, lang: 'ko', creditAsk: true, guideSeen: 1 }) }); await wait(1400);
  ok(!w.document.querySelector('#guide-dlg').open, '한 번 본 뒤에는 켤 때 안 뜸');
  // 설정에서 다시 보기
  w.document.querySelector('#p-guide').click();
  ok(w.document.querySelector('#guide-dlg').open && w.document.querySelector('#guide-step').textContent === '첫걸음 1/4', '[설정 > 첫걸음 안내 > 다시 보기]로 다시 엶');
  w.document.querySelector('#guide-skip').click();
  ok(!w.document.querySelector('#guide-dlg').open, '[건너뛰기]로 닫음');
  w.close();
  // 작품을 써 본 사람(최근 작품이 있음)에게는 띄우지 않음
  w = mk({ 'nadoboard-home-recent': JSON.stringify([{ k: '거북이', name: '거북이', at: Date.now() }]) });
  await wait(1400);
  ok(!w.document.querySelector('#guide-dlg').open, '최근 작품이 있는 사람에게는 안 뜸 (' + w.eval('JSON.stringify(homeRecentLoad())').slice(0, 40) + ')');
  // 영어판
  w.eval(`prefs.lang = 'en'; openGuide()`);
  ok(w.document.querySelector('#guide-step').textContent === 'First steps 1/4' && w.document.querySelector('#guide-h').textContent === 'Welcome to NadoBoard', '영어판');
  process.exit();
})();
