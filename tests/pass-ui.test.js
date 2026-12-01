// 나도 AI 이용권: 설정 '나도 AI' 칸의 [이용권 코드 넣기] (POST /v1/pass/redeem), 평생권·기간권 표시, 오류 안내. 서버는 흉내
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const DAY = 86400000, NOW = Date.UTC(2026, 11, 1, 3, 0);
(async () => {
  const calls = []; let me = { email: 'a@b.co', plan: 'basic', periodEnd: NOW + 30 * DAY, credits: 50, pass: null };
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
    beforeParse(w) {
      w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost:8787', token: 'tok1', email: 'a@b.co' }));
      w.fetch = async (url, o = {}) => {
        const body = o.body ? JSON.parse(o.body) : null, p = url.replace(/^https?:\/\/[^/]+/, '');
        calls.push({ p, body, auth: (o.headers || {}).authorization });
        const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
        if (p === '/v1/me') return res(200, me);
        if (p === '/v1/pricing') return res(200, {});
        if (p === '/v1/pass/redeem') {
          const c = String(body.code).toUpperCase().replace(/[\s-]/g, '');
          const err = { NADOBAD00000000: ['bad_pass', 400], NADOUSED0000000: ['pass_used', 409], NADOLATE0000000: ['pass_late', 410], NADOWAIT0000000: ['wait', 429], NADOLIFE2000000: ['pass_active', 409] }[c];
          if (err) return res(err[1], { error: err[0], message: '서버 안내' });
          if (c === 'NADODAYS1111222') me = { ...me, plan: 'writer', periodEnd: NOW + 3 * DAY, credits: 300, pass: { type: 'days', plan: 'writer', credits: 300, since: NOW, until: NOW + 3 * DAY, nextRefill: 0 } };
          if (c === 'NADOLIFE1111222') me = { ...me, plan: 'studio', periodEnd: 8.64e15, credits: 2700, pass: { type: 'lifetime', plan: 'studio', credits: 2700, since: NOW, until: 0, nextRefill: NOW + 30 * DAY } };
          return res(200, me);
        }
        return res(404, { error: 'not_found' });
      };
    },
  });
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  await run('nadoRefresh()'); await wait();
  ok(!$('#nado-pass').hidden && $('#nado-pass-code').dataset.tip.startsWith('이용권 코드\n') && $('#nado-pass-go').dataset.tip.startsWith('이용권 코드 넣기\n') && $('#nado-pass-go').textContent === '이용권 코드 넣기', '로그인하면 이용권 코드 칸과 [이용권 코드 넣기] (말풍선)');
  ok(!$('#nado-status').textContent.includes('이용권'), '이용권이 없으면 이용권 줄 없음');
  // 빈 코드
  $('#nado-pass-go').click(); await wait();
  ok($('#nado-status').textContent.includes('이용권 코드를 써 주세요') && !calls.some(c => c.p === '/v1/pass/redeem'), '코드가 없으면 안내만');
  // 오류
  const tryCode = async c => { $('#prob-close').click(); $('#nado-pass-code').value = c; $('#nado-pass-go').click(); await wait(); return $('#nado-status').textContent; };
  ok((await tryCode('NADO-BAD0-0000-000')).includes('이용권 코드가 맞지 않아요'), '틀린 코드 (bad_pass)');
  ok((await tryCode('NADO-USED-0000-000')).includes('이 계정에 이미 들어 있는 이용권이에요') && !$('#prob-dlg')?.open, '이미 넣은 코드(pass_used): 오류 창이 아니라 "이미 들어 있어요" 안내 + 새로고침');
  ok((await tryCode('NADO-LATE-0000-000')).includes('기간이 지났어요'), '기한 지남 (pass_late)');
  ok((await tryCode('NADO-WAIT-0000-000')).includes('15분 뒤에'), '여러 번 틀림 (wait)');
  ok($('#nado-pass-code').value === 'NADO-WAIT-0000-000', '실패하면 코드를 지우지 않음');
  // 기간권 (소문자·띄어쓰기도)
  ok((await tryCode('nado days 1111 222')).includes('이용권을 넣었어요'), '기간권 넣기 (소문자·띄어쓰기 그대로 보냄)');
  const r = calls.filter(c => c.p === '/v1/pass/redeem').pop();
  ok(r.body.code === 'nado days 1111 222' && r.auth === 'Bearer tok1', 'POST /v1/pass/redeem {code} (Bearer)');
  let st = $('#nado-status').textContent;
  ok(st.includes('writer 요금제 · 남은 크레딧 300') && /2026.*까지 이용권 · 남은 크레딧 300/.test(st) && $('#nado-pass-code').value === '', '기간권: "{날짜 시각}까지 이용권 · 남은 크레딧"');
  // 평생권
  await tryCode('NADO-LIFE-1111-222'); st = $('#nado-status').textContent;
  ok(st.includes('평생 이용권 · 매달 2700 크레딧') && st.includes('다음 채움') && !/275\d{3}|\+275760/.test(st), '평생권: "평생 이용권 · 매달 2700 크레딧 (다음 채움 날짜)" (먼 periodEnd 날짜는 안 보임)');
  ok((await tryCode('NADO-LIFE-2000-000')).includes('평생 이용권을 쓰고 있어서'), '평생권이 있으면 (pass_active)');
  // /v1/me 의 pass 도 표시
  run(`nado.pass = null`); await run('nadoRefresh()'); await wait();
  ok($('#nado-status').textContent.includes('평생 이용권'), '/v1/me 로 다시 읽어도 이용권 표시');
  // 영어판
  run(`prefs.lang = 'en'; renderNado();`);
  ok($('#nado-status').textContent.includes('Lifetime pass · 2700 credits every month'), '영어판 표시');
  // 로그아웃하면 숨김
  run('nadoLogout(true)');
  ok($('#nado-pass').hidden && run('nado.pass') === null, '로그아웃하면 이용권 칸 숨김');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
