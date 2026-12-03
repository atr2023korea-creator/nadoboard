// 나도 서버 요청: 시간 제한·다시 보내기(안전한 것만), 모르는 오류 코드 표시, 90일 로그인 기한 알림
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const DAY = 86400000;
let mode = 'ok', calls = [], me = { email: 'nadori@nado.test', plan: 'basic', credits: 100 };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.fetch = (url, o = {}) => new Promise((resolve, reject) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => resolve({ ok: status < 400, status, json: async () => j });
      calls.push({ p, method: o.method || 'GET' });
      const n = calls.filter(c => c.p === p).length;
      o.signal?.addEventListener('abort', () => reject(Object.assign(new Error('abort'), { name: 'AbortError' })));
      if (p === '/v1/me') return mode === 'expired' ? res(401, { error: 'no_auth' }) : res(200, me);
      if (p === '/v1/flaky') return n < 3 ? reject(new TypeError('Failed to fetch')) : res(200, { ok: true });
      if (p === '/v1/slow') return; // 답하지 않음 → 시간 초과
      if (p === '/v1/odd') return res(400, { error: 'weird_new_code' });
      if (p === '/v1/boom') return res(500, {});
      return res(404, { error: 'not_found' });
    });
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
const code = async s => { try { await run(s); return 'ok'; } catch (e) { return e?.code || String(e); } };
(async () => {
  await wait(200);
  w.__nadoRetryMs = 1;
  const D = $('#prob-dlg');
  // 1. 끊기면 다시 보낸다: GET 은 세 번째에 성공
  calls = [];
  const r = await run(`nadoFetch('/v1/flaky')`);
  ok(r.ok && calls.filter(c => c.p === '/v1/flaky').length === 3, '끊김(GET): 잠깐 쉬고 다시 보내 성공');
  // 2. requestId 없는 POST 는 다시 보내지 않는다 (두 번 처리될 수 있음)
  calls = [];
  ok(await code(`nadoFetch('/v1/flaky', { method: 'POST', body: { a: 1 } })`) === 'network' && calls.length === 1, 'requestId 없는 POST: 한 번만');
  // 3. requestId 가 있으면 다시 보낸다 (서버가 같은 요청은 한 번만 처리)
  calls = [];
  ok(await code(`nadoFetch('/v1/flaky', { method: 'POST', body: { requestId: 'abcdefgh1' } })`) === 'ok' && calls.length === 3, 'requestId 있는 POST: 다시 보내 성공');
  // 4. 시간 초과 → timeout, 정해진 횟수만
  calls = [];
  ok(await code(`nadoFetch('/v1/slow', { timeout: 20, tries: 2 })`) === 'timeout' && calls.length === 2, '시간 초과: timeout 코드, 횟수 제한');
  ok(run(`aiErrMsg('timeout')`).includes('너무 오래'), '시간 초과 안내 문구');
  // 5. 멈춤(사용자 취소)은 다시 보내지 않는다
  calls = [];
  ok(await code(`(() => { const c = new AbortController(); setTimeout(() => c.abort(), 10); return nadoFetch('/v1/slow', { signal: c.signal }); })()`) === 'cancelled' && calls.length === 1, '사용자 멈춤: cancelled, 다시 안 보냄');
  // 6. 모르는 오류 코드는 코드를 보여 준다, 5xx 는 server
  const odd = await code(`nadoFetch('/v1/odd')`);
  ok(odd === 'weird_new_code' && run(`aiErrMsg('weird_new_code')`).includes('오류 코드: weird_new_code'), '모르는 오류 코드: 안내 + 코드 표시');
  ok(!run(`aiErrMsg('ai_failed')`).includes('오류 코드') && !run(`aiErrMsg('no_credits')`).includes('오류 코드'), '아는 코드에는 코드를 붙이지 않음');
  ok(await code(`nadoFetch('/v1/boom')`) === 'server' && run(`aiErrMsg('server')`).includes('크레딧은 빠지지 않았어요'), '서버 500: server 코드와 안내');
  ok(run(`aiErrMsg('wait')`) === run(`t('ai.err.busy')`) && run(`aiErrMsg('network')`).includes('연결하지 못했어요'), 'wait·network 안내');
  // 7. 90일 기한: 7일 남으면 하루 한 번 가운데 창 (+ [설정 열기])
  run(`nado.token = 'tok'; nado.loginAt = Date.now() - 85 * ${DAY}`);
  await run('nadoRefresh()'); await wait();
  ok(D.open && $('#prob-h').textContent === '곧 나도 AI 로그인이 끝나요' && /5일 뒤/.test($('#prob-why').textContent) && !$('#prob-set').hidden, '90일 기한 7일 전: 가운데 창으로 알림 (남은 날)');
  $('#prob-close').click();
  await run('nadoRefresh()'); await wait();
  ok(!D.open, '같은 날에는 다시 띄우지 않음');
  ok(JSON.parse(w.localStorage.getItem('nadoboard-nado-ai')).loginAt > 0, '로그인한 때를 기기에 저장');
  // 서버가 끝나는 때를 주면 그것을 쓴다
  w.localStorage.removeItem('nadoboard-session-warn');
  me = { ...me, sessionEnds: Date.now() + 60 * DAY };
  await run('nadoRefresh()'); await wait();
  ok(!D.open, '서버 sessionEnds 가 멀면 알리지 않음');
  // 8. 기한이 지나 끊기면 로그아웃 + 가운데 창
  me = { ...me, sessionEnds: 0 };
  run(`nado.sessionEnds = 0; nado.loginAt = Date.now() - 91 * ${DAY}`); mode = 'expired';
  await run('nadoRefresh()'); await wait();
  ok(!run('nado.token') && D.open && $('#prob-why').textContent.includes('90일이 지나'), '90일 지나 끊김: 로그아웃 + 가운데 창');
  $('#prob-close').click();
  ok(!('loginAt' in JSON.parse(w.localStorage.getItem('nadoboard-nado-ai'))), '로그아웃하면 로그인한 때도 지움');
  // 9. 영어판·번역 짝
  run(`prefs.lang = 'en'`);
  ok(run(`aiErrMsg('weird_new_code')`).includes('Error code: weird_new_code') && run(`t('nado.sessionSoon.h')`) === 'Your Nado AI login ends soon', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
