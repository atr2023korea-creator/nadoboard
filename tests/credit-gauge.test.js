// AI 크레딧 확인 창의 [다음부터 묻지 않기] + 설정에서 다시 켜기, 오른쪽 위 둥근 크레딧 게이지, 창으로 돌아오면 크레딧 다시 읽기 (2026-12-03 대표님)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
let me = { email: 'a@b.c', plan: 'basic', credits: 300, periodEnd: Date.UTC(2026, 11, 31, 3) }, meCalls = 0;
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => ({ ok: status < 400, status, json: async () => j });
      if (p === '/v1/me') { meCalls++; return res(200, me); }
      if (p === '/v1/pricing') return res(200, { plans: { basic: { krw: 9900, monthlyCredits: 1000 } } });
      return res(404, { error: 'not_found' });
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.onclose?.(); };
(async () => {
  await wait(200);
  // 1. 게이지: 로그인 전 회색
  const g = $('#credit-g');
  ok(g && g.closest('.tb-right') && g.previousElementSibling?.id === 'cloud-st', '오른쪽 위 클라우드 옆에 둥근 게이지');
  ok(g.dataset.state === 'off' && g.dataset.tip.startsWith('크레딧\n') && g.dataset.tip.includes('로그인'), '로그인 전: 회색, 말풍선 "로그인하지 않아"');
  // 로그인 → 남은/전체·다음 충전일
  run(`nado.token = 'tok'; nado.api = 'http://localhost:8787'`);
  await run('nadoRefresh()'); await wait();
  ok(g.dataset.state === 'ok' && g.querySelector('.cg-fg').getAttribute('stroke-dasharray') === '30 100', '로그인: 300/1000 → 고리 30% (' + g.querySelector('.cg-fg').getAttribute('stroke-dasharray') + ')');
  ok(g.dataset.tip.includes('남은 크레딧 300 / 1000 (30%)') && g.dataset.tip.includes('다음 충전: 2026'), '말풍선: 남은/전체 크레딧·다음 충전일 (' + g.dataset.tip.replace(/\n/g, ' / ') + ')');
  // AI 일을 하면 바로 줄어듦 (서버 답의 credits → renderNado)
  run(`nado.credits = 50; renderNado()`);
  ok(g.dataset.state === 'low' && g.querySelector('.cg-fg').getAttribute('stroke-dasharray') === '5 100', '크레딧이 줄면 바로 고리도 줄고, 10% 밑이면 빨강');
  // 창으로 돌아오면 다시 읽기 (결제하고 돌아올 때)
  me = { ...me, credits: 1300 }; const before = meCalls;
  run(`creditReadAt = 0`); w.dispatchEvent(new w.Event('focus')); await wait(80);
  ok(meCalls === before + 1 && run('nado.credits') === 1300 && g.querySelector('.cg-fg').getAttribute('stroke-dasharray') === '100 100' && g.dataset.tip.includes('1300 / 1300'), '창으로 돌아오면 요금제·크레딧을 다시 읽음 (추가 크레딧이 많으면 전체도 그만큼)');
  w.dispatchEvent(new w.Event('focus')); await wait(40);
  ok(meCalls === before + 1, '너무 잦게는 안 읽음 (10초 간격)');
  // 2. 크레딧 확인 창: [다음부터 묻지 않기]
  delete w.__autoAsk;
  let p = run(`creditAsk('#1-1 그림을 만들까요? 약 10크레딧이 들어요')`); await wait();
  ok($('#ask-dlg').open && !$('#ask-quiet').hidden && $('#ask-quiet').dataset.tip.startsWith('다음부터 묻지 않기\n') && $('#ask-quiet').textContent.includes('다음부터 묻지 않기'), '크레딧 확인 창에 [다음부터 묻지 않기] 체크 (말풍선)');
  $('#ask-yes').click(); ok(await p === true && run('prefs.creditAsk') !== false, '체크 안 하고 [확인]: 다음에도 물음');
  p = run(`ask('그냥 확인')`); await wait();
  ok($('#ask-quiet').hidden, '크레딧과 상관없는 확인 창에는 체크 없음');
  $('#ask-no').click(); await p;
  p = run(`creditAsk('또 만들까요?')`); await wait();
  $('#ask-quiet-cb').checked = true; $('#ask-yes').click();
  ok(await p === true && run('prefs.creditAsk') === false && JSON.parse(w.localStorage.getItem('nadoboard-prefs')).creditAsk === false && !$('#p-creditask').checked, '체크하고 [확인]: 설정에 저장, 설정 칸도 꺼짐');
  p = run(`creditAsk('또또 만들까요?')`); await wait();
  ok(await p === true && !$('#ask-dlg').open, '그 뒤로는 묻지 않고 바로');
  // 설정에서 다시 켜기
  $('#p-creditask').checked = true; $('#p-creditask').dispatchEvent(new w.Event('change'));
  p = run(`creditAsk('다시 묻나요?')`); await wait();
  ok($('#ask-dlg').open && run('prefs.creditAsk') === true, '설정의 "AI 크레딧 확인 묻기"를 켜면 다시 물음');
  $('#ask-no').click(); ok(await p === false, '[취소]면 만들지 않음');
  // 그림·영상 크레딧 확인 자리 모두 creditAsk
  const src = html;
  ok(['charImg.confirm', 'video.confirm', 'vall.confirm'].every(k => src.includes(`creditAsk(t('${k}'`)) && (src.match(/creditAsk\(t\('gen\.confirm'/g) || []).length === 2 && src.includes('risk ? ask(regenMsg) : creditAsk(regenMsg)'), '크레딧이 드는 그림·영상 확인은 모두 이 설정을 따름 (위험 안내가 있으면 그래도 물음)');
  ok(run(`I18N.en['ask.quiet']`) && run(`I18N.en['tip.credit']`) && run(`I18N.en['prefs.creditAsk']`), '영어판 문구');
})();
